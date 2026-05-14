<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  const EMAILS = {
    '1': {
      from: 'Emma Chen',
      email: 'emma.chen@gmail.com',
      subject: 'Question about your return policy',
      date: 'Today at 2:14 PM',
      gmailUrl: 'https://mail.google.com',
      status: 'ready',
      body: `Hi there,

I hope you're doing well! I purchased one of your beautiful ceramic mugs last week (Order #CR-2847), but unfortunately it arrived with a small chip on the rim that wasn't visible in the product photos.

I'd love to either exchange it for a new one or get a refund if that's possible. Could you walk me through your return process?

Thanks so much for your time!

Best,
Emma`,
      draft: `Hi Emma,

Thank you for reaching out — and I'm really sorry to hear your mug arrived chipped. That's not the experience we want for you at all, and I want to make it right.

Since the damage happened during shipping, you're fully covered under our policy. Here's what happens next:

**No need to ship it back.** Since it arrived damaged, you're welcome to keep or recycle the piece.

I'll send you a replacement right away. Could you confirm the mug style and color from your order so I send exactly the right one? I can see Order #CR-2847 in our system.

You should receive the replacement within 5–7 business days once I process it.

Again, I'm so sorry about this — thank you for being patient, and please don't hesitate to reach out if there's anything else I can do.

Warm regards,
[Your Name]`,
    },
    '2': {
      from: 'Marcus Johnson',
      email: 'marcus.j@techinventory.com',
      subject: 'Bulk order inquiry — Q3 corporate gifting',
      date: 'Today at 11:02 AM',
      gmailUrl: 'https://mail.google.com',
      status: 'missing',
      body: `Hello,

My name is Marcus Johnson and I'm the procurement manager at TechInventory Inc. We're putting together our Q3 corporate gifting program and are very interested in ordering 500–750 units from your ceramics collection.

Do you offer bulk pricing or wholesale rates? If so, could you share a price list and your minimum order quantities?

We're also curious about custom branding options — specifically whether you can add our company logo to the pieces.

Looking forward to hearing from you.

Thanks,
Marcus Johnson
Procurement Manager, TechInventory Inc.`,
      draft: null,
      missingInfo: [
        'Do you offer wholesale or bulk pricing? What are your tiered rates?',
        'What are your minimum order quantities for bulk orders?',
        'Can you add custom logos or branding to pieces? What are the costs and lead times?',
      ],
    },
    '3': {
      from: 'Priya Sharma',
      email: 'priya@sharmadesigns.in',
      subject: 'Invoice #1284 — billing discrepancy',
      date: 'Yesterday at 4:33 PM',
      gmailUrl: 'https://mail.google.com',
      status: 'review',
      body: `Hi,

I hope this finds you well. I'm writing regarding invoice #1284 that I received on May 9th.

The total amount billed ($840) doesn't match the rate we agreed on in our email exchange from April 28th, where we discussed a rate of $720 for the full set.

Could you clarify this discrepancy and send a corrected invoice if needed?

Best regards,
Priya Sharma`,
      draft: `Hi Priya,

Thank you for flagging this — I want to make sure we get this sorted out quickly.

Let me pull up invoice #1284 and our April 28th email exchange to review the rate we discussed. I want to make sure we honor exactly what was agreed.

I'll follow up within 24 hours with a clear explanation. If there was an error on our end, I'll send a corrected invoice right away.

Thanks for your patience, and I'm sorry for any confusion this has caused.

Best,
[Your Name]`,
    },
    '4': {
      from: 'David Park',
      email: 'dpark@outlook.com',
      subject: 'Custom order — wedding registry set',
      date: 'Yesterday at 10:15 AM',
      gmailUrl: 'https://mail.google.com',
      status: 'ready',
      body: `Hi,

My fiancée and I have been admiring your work for a while now — we especially love the Ash Glaze collection. We're getting married in October and would love to commission a custom set for our wedding registry.

Specifically, we're interested in a set of 8 dinner plates, 8 bowls, and 8 mugs in a coordinating glaze. Is custom work something you take on?

Looking forward to hearing from you!

David and Hannah`,
      draft: `Hi David and Hannah,

Congratulations on your upcoming wedding — what a wonderful way to celebrate it!

Custom sets are absolutely something we love doing, and the Ash Glaze collection would be a beautiful choice for a coordinated table setting.

Here's how it typically works:

**Lead time:** Custom sets of this size usually take 6–8 weeks from confirmation.
**Deposit:** We require a 50% deposit to begin, with the remainder due on completion.
**Consultation:** I'd love to hop on a quick call to talk through glaze variations and any other details.

October is very doable if we start soon. Would you like to set up a time to chat? Just reply here with your availability and I'll send over a few time slots.

So excited to create something special for you both.

Warm regards,
[Your Name]`,
    },
    '5': {
      from: 'Sarah Okonkwo',
      email: 'sarahokonkwo@gmail.com',
      subject: 'Order update — still waiting on shipping?',
      date: 'Monday at 9:48 AM',
      gmailUrl: 'https://mail.google.com',
      status: 'ready',
      body: `Hello,

I placed an order 8 days ago (Order #CR-2891) and I haven't received a shipping confirmation yet. I just wanted to check in and make sure everything is okay on your end.

No rush — I just wanted to make sure the order didn't get lost!

Thanks,
Sarah`,
      draft: `Hi Sarah,

Thank you so much for checking in, and I'm sorry you haven't received an update yet!

I just looked up Order #CR-2891 and it's currently being packed and will ship within the next 1–2 business days. You'll receive a tracking number by email as soon as it's on its way.

I apologize for the delay — we had a slightly higher volume this week than usual. Your order is on its way and I'll make sure you have tracking info very soon.

Thank you for your patience!

Best,
[Your Name]`,
    },
  };

  $: email = EMAILS[$page.params.id];
  $: if (!email) goto('/inbox');

  const STATUS = {
    ready:   { label: 'Draft Ready',      color: 'sage',  note: 'Review, edit, then copy to Gmail when ready.' },
    missing: { label: 'Missing Info',     color: 'amber', note: 'Add context to Settings so Freely can generate a draft.' },
    review:  { label: 'Review Carefully', color: 'terra', note: 'This email may involve a dispute or sensitive issue.' },
  };

  let draftText = '';
  let editing = false;
  let copied = false;
  let copiedTimeout;

  $: if (email?.draft) draftText = email.draft;

  function toggleEdit() {
    editing = !editing;
  }

  function copyDraft() {
    if (!draftText) return;
    navigator.clipboard.writeText(draftText);
    copied = true;
    clearTimeout(copiedTimeout);
    copiedTimeout = setTimeout(() => { copied = false; }, 2200);
  }

  function openInGmail() {
    window.open(email?.gmailUrl || 'https://mail.google.com', '_blank', 'noopener,noreferrer');
  }

  function skipEmail() {
    goto('/inbox');
  }
</script>

<svelte:head>
  <title>{email?.subject ?? 'Email'} — Freely</title>
</svelte:head>

{#if email}
<div class="shell">

  <!-- ─── Header ─────────────────────────────────────────── -->
  <header class="header">
    <span class="wordmark">freely.</span>
    <div class="header-right">
      <a
        href="https://mail.google.com"
        target="_blank"
        rel="noopener noreferrer"
        class="gmail-link"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        Open Gmail
      </a>
      <button class="avatar" aria-label="Account settings"><span>A</span></button>
    </div>
  </header>

  <!-- ─── Content ───────────────────────────────────────── -->
  <main class="main">

    <!-- Back -->
    <div class="back-row">
      <button class="back" on:click={() => goto('/inbox')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Inbox
      </button>
    </div>

    <!-- Split grid -->
    <div class="grid">

      <!-- ── Left: Original email ── -->
      <div class="pane-wrap">
        <div class="pane-label">Original Email</div>

        <article class="email-card">
          <header class="email-head">
            <h1>{email.subject}</h1>
            <div class="meta">
              <div class="avatar-row">
                <div class="sender-avatar" aria-hidden="true">{email.from[0]}</div>
                <div class="sender-detail">
                  <span class="sender-name">{email.from}</span>
                  <span class="sender-addr">{email.email}</span>
                </div>
              </div>
              <span class="email-date">{email.date}</span>
            </div>
          </header>

          <div class="email-body">
            {#each email.body.split('\n') as line}
              {#if line === ''}
                <br />
              {:else}
                <p>{line}</p>
              {/if}
            {/each}
          </div>

          <footer class="email-foot">
            <button class="foot-link" on:click={openInGmail}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                <polyline points="15 3 21 3 21 9"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
              View full thread in Gmail
            </button>
          </footer>
        </article>
      </div>

      <!-- ── Right: Draft ── -->
      <div class="draft-col">
        <div class="pane-label">Draft Reply</div>

        {#if STATUS[email.status]}
          {@const s = STATUS[email.status]}
          <div class="status-row">
            <span class="status-pill status-{s.color}">{s.label}</span>
            <span class="status-note">{s.note}</span>
          </div>
        {/if}

        {#if email.status === 'missing'}
          <!-- Missing info -->
          <div class="missing-card">
            <p class="missing-heading">To draft a reply, Freely needs:</p>
            <ul class="missing-list">
              {#each email.missingInfo as item}
                <li>{item}</li>
              {/each}
            </ul>
            <p class="missing-cta">
              Add this to your business context in
              <a href="/settings">Settings</a>, then regenerate.
            </p>
          </div>

          <div class="actions">
            <button class="btn-ghost" on:click={openInGmail}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                <polyline points="15 3 21 3 21 9"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
              Reply in Gmail
            </button>
          </div>

        {:else if email.draft}
          <!-- Draft editor -->
          <div class="draft-box" class:focus={editing}>
            {#if editing}
              <textarea
                class="draft-textarea"
                bind:value={draftText}
                rows="16"
                spellcheck="true"
                aria-label="Edit draft reply"
              />
            {:else}
              <div class="draft-preview" aria-label="Draft preview">
                {#each draftText.split('\n') as line}
                  {#if line === ''}
                    <br />
                  {:else if line.startsWith('**') && line.endsWith('**')}
                    <p><strong>{line.slice(2, -2)}</strong></p>
                  {:else}
                    <p>{line}</p>
                  {/if}
                {/each}
              </div>
            {/if}
          </div>

          <div class="actions">
            <button class="btn-ghost" on:click={toggleEdit}>
              {#if editing}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                Done
              {:else}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
                Edit
              {/if}
            </button>

            <button class="btn-primary" class:success={copied} on:click={copyDraft}>
              {#if copied}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                Copied!
              {:else}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
                Copy Draft
              {/if}
            </button>

            <button class="btn-ghost" on:click={openInGmail}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                <polyline points="15 3 21 3 21 9"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
              Open in Gmail
            </button>
          </div>

          <!-- Trust reminder -->
          <div class="trust-note">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            Freely never sends automatically. Copy the draft, paste into Gmail, and send when you're ready.
          </div>
        {/if}

        <!-- Skip -->
        <button class="skip-btn" on:click={skipEmail}>
          Skip this email
        </button>

      </div>
    </div>
  </main>
</div>
{/if}

<style>
  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }

  /* ── Header ── */
  .header {
    position: sticky;
    top: 0;
    z-index: 100;
    height: 58px;
    padding: 0 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(249, 246, 240, 0.90);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--border-light);
  }

  .wordmark {
    font-family: var(--font-display);
    font-size: 22px;
    letter-spacing: -0.3px;
    color: var(--text);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .gmail-link {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 14px;
    background: white;
    border: 1.5px solid var(--border);
    border-radius: var(--radius);
    font-size: 13px;
    font-weight: 500;
    color: var(--text-2);
    transition: all 0.2s var(--ease);
    box-shadow: var(--shadow-sm);
  }

  .gmail-link:hover {
    color: var(--sage);
    border-color: var(--sage-border);
    background: var(--sage-bg);
    box-shadow: var(--shadow);
    transform: translateY(-1px);
  }

  .avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--surface);
    border: 1px solid var(--border);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-2);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* ── Main ── */
  .main {
    flex: 1;
    padding: 24px 32px 64px;
    max-width: 1280px;
    margin: 0 auto;
    width: 100%;
  }

  /* Back */
  .back-row {
    margin-bottom: 18px;
    animation: up 0.3s var(--ease) both;
  }

  @keyframes up {
    from { opacity: 0; transform: translateY(6px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13.5px;
    color: var(--text-2);
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    transition: all 0.15s;
    margin-left: -10px;
  }

  .back:hover {
    color: var(--text);
    background: var(--surface);
  }

  /* Grid */
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    align-items: start;
    animation: up 0.4s var(--ease) 0.04s both;
  }

  @media (max-width: 860px) {
    .grid { grid-template-columns: 1fr; }
  }

  .pane-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-3);
    margin-bottom: 10px;
  }

  /* Email card */
  .pane-wrap {
    position: sticky;
    top: 74px;
  }

  .email-card {
    background: white;
    border: 1px solid var(--border-light);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
    overflow: hidden;
  }

  .email-head {
    padding: 24px 24px 20px;
    border-bottom: 1px solid var(--border-light);
  }

  h1 {
    font-family: var(--font-display);
    font-size: 20px;
    font-weight: 400;
    color: var(--text);
    letter-spacing: -0.2px;
    line-height: 1.3;
    margin-bottom: 16px;
  }

  .meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .avatar-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .sender-avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--sage-bg);
    color: var(--sage);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    flex-shrink: 0;
  }

  .sender-name {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--text);
  }

  .sender-addr {
    display: block;
    font-size: 12px;
    color: var(--text-3);
  }

  .email-date {
    font-size: 12px;
    color: var(--text-3);
    flex-shrink: 0;
  }

  .email-body {
    padding: 20px 24px 24px;
    font-size: 14.5px;
    line-height: 1.75;
    color: var(--text);
  }

  .email-body p { margin-bottom: 2px; }

  .email-foot {
    padding: 12px 24px;
    border-top: 1px solid var(--border-light);
    background: var(--bg-warm);
  }

  .foot-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    color: var(--text-2);
    transition: color 0.15s;
  }

  .foot-link:hover { color: var(--sage); }

  /* Draft column */
  .draft-col {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* Status row */
  .status-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 2px;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    padding: 4px 12px;
    border-radius: 99px;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    flex-shrink: 0;
  }

  .status-sage  { background: var(--sage-bg);  color: var(--sage);  }
  .status-amber { background: var(--amber-bg); color: var(--amber); }
  .status-terra { background: var(--terra-bg); color: var(--terra); }

  .status-note {
    font-size: 13px;
    color: var(--text-2);
    line-height: 1.5;
  }

  /* Draft box */
  .draft-box {
    background: white;
    border: 1px solid var(--border-light);
    border-radius: var(--radius-lg);
    overflow: hidden;
    box-shadow: var(--shadow);
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .draft-box.focus {
    border-color: var(--sage-border);
    box-shadow: 0 0 0 3px rgba(92, 122, 110, 0.10), var(--shadow);
  }

  .draft-preview {
    padding: 22px 24px;
    font-size: 14.5px;
    line-height: 1.78;
    color: var(--text);
    min-height: 260px;
  }

  .draft-preview p { margin-bottom: 2px; }

  .draft-textarea {
    display: block;
    width: 100%;
    padding: 22px 24px;
    font-size: 14.5px;
    line-height: 1.78;
    color: var(--text);
    border: none;
    outline: none;
    resize: vertical;
    min-height: 260px;
    background: white;
    font-family: var(--font-body);
  }

  /* Actions */
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 20px;
    background: var(--sage);
    color: white;
    border-radius: var(--radius);
    font-size: 13.5px;
    font-weight: 500;
    transition: all 0.2s var(--ease);
    box-shadow: 0 2px 8px rgba(92, 122, 110, 0.28);
  }

  .btn-primary:hover {
    background: var(--sage-hover);
    box-shadow: 0 4px 14px rgba(92, 122, 110, 0.34);
    transform: translateY(-1px);
  }

  .btn-primary:active { transform: translateY(0); }

  .btn-primary.success { background: var(--sage-hover); }

  .btn-ghost {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 16px;
    background: white;
    color: var(--text-2);
    border: 1.5px solid var(--border);
    border-radius: var(--radius);
    font-size: 13.5px;
    font-weight: 500;
    transition: all 0.18s var(--ease);
  }

  .btn-ghost:hover {
    color: var(--text);
    border-color: var(--sage-border);
    background: var(--sage-bg);
  }

  /* Trust note */
  .trust-note {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 11px 14px;
    background: var(--bg-warm);
    border: 1px solid var(--border-light);
    border-radius: var(--radius);
    font-size: 12.5px;
    color: var(--text-3);
    line-height: 1.55;
  }

  .trust-note svg { flex-shrink: 0; margin-top: 1px; }

  /* Missing info */
  .missing-card {
    padding: 18px 20px;
    background: var(--amber-bg);
    border: 1px solid var(--amber-border);
    border-radius: var(--radius-lg);
  }

  .missing-heading {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--amber);
    margin-bottom: 10px;
  }

  .missing-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-bottom: 14px;
  }

  .missing-list li {
    font-size: 13.5px;
    color: var(--text-2);
    padding-left: 16px;
    position: relative;
    line-height: 1.5;
  }

  .missing-list li::before {
    content: '·';
    position: absolute;
    left: 6px;
    color: var(--amber);
    font-weight: 700;
  }

  .missing-cta {
    font-size: 12.5px;
    color: var(--text-3);
  }

  .missing-cta a {
    color: var(--sage);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  /* Skip */
  .skip-btn {
    font-size: 13px;
    color: var(--text-3);
    text-decoration: underline;
    text-underline-offset: 2px;
    padding: 4px 0;
    transition: color 0.15s;
    align-self: flex-start;
  }

  .skip-btn:hover { color: var(--text-2); }
</style>
