# Freely.email — Architecture & Product Decisions

---

## Core Concept

Freely is a **review-first** tool. It never sends email. Its job is to make reviewing and responding to customer email feel calmer, faster, and less mentally taxing. Gmail stays the source of truth; Freely is the workspace.

---

## Stack

| Layer        | Choice                                | Notes                                         |
|--------------|---------------------------------------|-----------------------------------------------|
| Frontend     | SvelteKit                             | SSR + client routing, fast, small bundle      |
| Backend API  | SvelteKit API routes (Node adapter)   | Keeps it one repo for MVP                     |
| Database     | PostgreSQL (Supabase for MVP speed)   | Supabase gives auth, DB, and row-level security out of the box |
| AI           | Claude Sonnet (Anthropic)             | Best instruction-following for tone/context   |
| Email sync   | Gmail API (OAuth2)                    | Read-only + draft creation scopes only        |
| Auth         | Google OAuth via Supabase Auth        | Covers Gmail OAuth in one flow                |
| Hosting      | Vercel (frontend) + Railway (worker)  | Fast deploys, cheap at MVP scale              |

---

## Architecture

```
Browser (SvelteKit)
    │
    ├── /login          → Google OAuth → Supabase Auth
    ├── /onboarding     → Save business_context to DB
    ├── /inbox          → Read emails + drafts from DB
    └── /inbox/[id]     → View email, edit/copy draft
         │
         └── SvelteKit API routes (/api/*)
                  │
                  ├── Gmail API   (sync emails, list threads)
                  └── Anthropic   (generate drafts)

Background worker (separate Node process or Vercel cron)
    └── Gmail sync (poll or webhook)
```

---

## Gmail Sync Strategy

### Two-phase approach

**Phase 1 — Initial sync (on first connect)**
- Call `users.messages.list` with `q: "in:inbox -category:promotions -category:social"`
- Fetch the last 50 messages
- Store `body_text`, `from_*`, `subject`, `snippet`, `received_at`, `gmail_message_id`
- Trigger async draft generation for each

**Phase 2 — Incremental sync (ongoing)**
- Use Gmail **push notifications** (Pub/Sub): register a watch on the inbox
  - Watches expire every 7 days — re-register via a daily cron
  - On webhook: call `history.list` with the stored `historyId` to get only new messages
- Fallback: poll every 5 minutes if webhook is not configured or fails

### What NOT to sync
- Sent mail, drafts, trash, spam
- Promotional / social / update categories (filter with `q:` param)
- Attachments (skip for MVP — just store text)

### Scope required
```
https://www.googleapis.com/auth/gmail.readonly
https://www.googleapis.com/auth/gmail.modify   (to mark as read — optional)
```

---

## AI Draft Generation

### When to generate
- Immediately after syncing a new inbox email
- On-demand if user requests "regenerate"

### Prompt structure

```
SYSTEM:
You are a helpful email assistant for a small business.

Business context:
- Company: {company_name}
- Description: {description}
- Tone: {tone_instructions}
- Business hours: {hours}
- FAQ / Policies:
{faq}

Your job: Write a draft reply to the customer email below.
Rules:
- Write in first person as the business owner
- Match the specified tone exactly
- Reference specific details from the customer's message
- Keep it concise and warm — no filler sentences
- If you cannot answer confidently due to missing information, say so in your response and list what's missing as a JSON array under the key "missing_fields"
- Never include a subject line
- End with a warm sign-off and [Your Name] placeholder

USER:
From: {from_name} <{from_email}>
Subject: {subject}

{body_text}
```

### Tone instructions by value
| Tone               | Instruction                                                              |
|--------------------|--------------------------------------------------------------------------|
| professional-warm  | Professional and helpful, but warm and human — like a trusted colleague  |
| casual             | Conversational and friendly, like texting a friend who happens to be a pro |
| formal             | Formal and precise, structured, no contractions                          |
| concise            | Extremely brief. 3–5 sentences max. No pleasantries beyond a brief greeting |

### Missing info detection
If the AI cannot answer because the business context is missing key info:
```json
{
  "status": "missing_info",
  "missing_fields": [
    "Do you offer bulk pricing? If yes, what are the tiered rates?",
    "What is your minimum order quantity for wholesale?"
  ]
}
```
Otherwise: `{ "status": "ready", "draft": "..." }`

### Classify email sensitivity
Add a second pass (or include in same prompt) to flag `"review_carefully"` for:
- Billing disputes / invoices
- Complaints mentioning legal / refund / chargeback
- Negative sentiment with specific dollar amounts

---

## Onboarding Flow

```
Step 1: Company name + description       → business_context table
Step 2: Tone preference                  → business_context.tone
Step 3: FAQ / policies (optional skip)   → business_context.faq
Step 4: Business hours                   → business_context.hours_*
Done  : Trigger initial Gmail sync
```

Design principle: **Don't gate on completion.** Let users skip Step 3 and add FAQ later. The app should work (with lower quality drafts) even with minimal context.

---

## MVP Scope — Aggressive Cuts

### Keep
- Google OAuth login
- Gmail sync (read-only, last 50 messages)
- Three draft statuses: Draft Ready / Missing Info / Review Carefully
- Editable draft textarea
- Copy to clipboard
- Open in Gmail
- Business context (name, description, tone, FAQ, hours)
- 4-step onboarding
- Inbox / Skipped tabs

### Cut for MVP
- ❌ Draft saving to Gmail as an actual draft (copy/paste is sufficient for trust)
- ❌ Email search / filtering
- ❌ Multiple Gmail accounts
- ❌ Team / multi-user per business
- ❌ Email analytics / reporting
- ❌ Mobile app
- ❌ Keyboard shortcuts (add post-MVP)
- ❌ Attachment handling
- ❌ Conversation threading (show only the first message for MVP)
- ❌ Custom AI model selection
- ❌ Webhook-based real-time sync (polling is fine for MVP)

---

## Fastest Path to Beta Testers

### Week 1 target: 10–20 paying or committed beta users

1. **Post to IndieHackers, r/smallbusiness, r/entrepreneur** with a 60-second Loom showing the draft flow. Lead with the "no auto-send" angle — it's the trust differentiator.

2. **Direct outreach** to small Shopify/Etsy sellers in your network. They get the most customer email and have the most pain.

3. **Twitter/X** — post the demo video. Tag it: #IndieHacker #SaaS #smallbiz #email

4. **ProductHunt** — launch after you have 3–5 real users who can comment on their experience.

5. **Beta pricing** — charge $15–19/mo from day one. Free users give you low-quality feedback. Paying users tell you what actually matters.

### What to promise in beta
- Direct access to the founder
- Permanent 30% discount if they stick around after v1
- Their feature requests prioritized

---

## Security & Privacy Notes

- Store OAuth tokens **encrypted at rest** (Supabase Vault or `pgcrypto`)
- Request **minimum Gmail scopes** — read-only for MVP
- Never log email body content outside of your own DB
- Add a clear privacy policy before beta: "We access your Gmail to read and categorize emails. We never store your email permanently beyond what's needed for drafts."
- Rate-limit `/api/generate` to prevent abuse
- All API routes require authenticated session (Supabase session cookie)

---

## Local Development

```bash
# Install
npm install

# Copy env
cp .env.example .env.local
# Fill in: DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ANTHROPIC_API_KEY

# Start
npm run dev
```

### Environment variables
```
DATABASE_URL=postgresql://...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
ANTHROPIC_API_KEY=sk-ant-...
PUBLIC_BASE_URL=http://localhost:5173
```
