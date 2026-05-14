<script>
  import { goto, invalidateAll } from '$app/navigation';
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';

  export let data;

  $: isFirst = $page.url.searchParams.get('first') === '1';

  $: ({ email, draft } = data);

  const STATUS = {
    pending:          { label: 'Not yet drafted',   color: 'muted' },
    ready:            { label: 'Draft ready',        color: 'sage'  },
    missing_info:     { label: 'Needs more context', color: 'amber' },
    review_carefully: { label: 'Review carefully',   color: 'terra' },
  };

  let draftText = '';
  let editing = false;
  let copied = false;
  let copiedTimeout;
  let generating = false;
  let generateError = '';

  $: draftText = draft?.body ?? '';
  $: status = STATUS[email?.draft_status] ?? STATUS.pending;

  function formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString([], {
      month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit',
    });
  }

  function copyDraft() {
    if (!draftText) return;
    navigator.clipboard.writeText(draftText);
    copied = true;
    clearTimeout(copiedTimeout);
    copiedTimeout = setTimeout(() => { copied = false; }, 2200);
  }

  function openInGmail() {
    const threadId = email?.gmail_thread_id;
    const url = threadId
      ? `https://mail.google.com/mail/u/0/#inbox/${threadId}`
      : 'https://mail.google.com';
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function generate() {
    generating = true;
    generateError = '';
    try {
      const res = await fetch('/api/drafts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email_id: email.id }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message ?? 'Generation failed');
      await invalidateAll();
    } catch (e) {
      generateError = e.message;
    } finally {
      generating = false;
    }
  }
</script>

<svelte:head>
  <title>{email?.subject ?? 'Email'} — Freely</title>
</svelte:head>

<div class="shell">

  <!-- ─── Header ─────────────────────────────────────────── -->
  <header class="header">
    <span class="wordmark">freely.</span>
    <div class="header-right">
      <button class="gmail-link" on:click={openInGmail}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        Open Gmail
      </button>
      <form method="POST" action="/auth/signout">
        <button type="submit" class="avatar" aria-label="Sign out">
          <span aria-hidden="true">A</span>
        </button>
      </form>
    </div>
  </header>

  <!-- ─── Content ───────────────────────────────────────── -->
  <main class="main">

    <div class="back-row">
      <button class="back" on:click={() => goto('/inbox')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Inbox
      </button>
    </div>

    <div class="grid">

      <!-- ── Original email ── -->
      <div class="pane-wrap">
        <div class="pane-label">Original Email</div>
        <article class="email-card">
          <header class="email-head">
            <h1>{email.subject}</h1>
            <div class="meta">
              <div class="avatar-row">
                <div class="sender-avatar" aria-hidden="true">{(email.from_name || email.from_email || '?')[0].toUpperCase()}</div>
                <div class="sender-detail">
                  <span class="sender-name">{email.from_name || email.from_email}</span>
                  {#if email.from_name}
                    <span class="sender-addr">{email.from_email}</span>
                  {/if}
                </div>
              </div>
              <span class="email-date">{formatDate(email.received_at)}</span>
            </div>
          </header>

          <div class="email-body">
            {#if email.body_text}
              {#each email.body_text.split('\n') as line}
                {#if line.trim() === ''}<br />{:else}<p>{line}</p>{/if}
              {/each}
            {:else}
              <p class="no-body">No message body available.</p>
            {/if}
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

      <!-- ── Draft ── -->
      <div class="draft-col">
        <div class="pane-label">Draft Reply</div>

        <!-- First-draft celebration banner -->
        {#if isFirst && email.draft_status === 'ready'}
          <div class="first-banner">
            <div class="first-banner-icon" aria-hidden="true">✦</div>
            <div class="first-banner-text">
              <strong>Your first draft is ready.</strong>
              Freely learned your voice and prepared this reply. Read it over, edit if needed, then copy it into Gmail.
            </div>
          </div>
        {/if}

        <!-- Status + generate -->
        <div class="status-row">
          <span class="status-pill status-{status.color}">{status.label}</span>

          {#if email.draft_status === 'pending' || email.draft_status === 'missing_info'}
            <button class="btn-generate" on:click={generate} disabled={generating}>
              {#if generating}
                <span class="spinner" aria-hidden="true" />
                Generating…
              {:else}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                  <path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
                {email.draft_status === 'missing_info' ? 'Try again' : 'Write draft'}
              {/if}
            </button>
          {/if}
        </div>

        {#if generateError}
          <div class="gen-error">{generateError}</div>
        {/if}

        <!-- Missing info -->
        {#if email.draft_status === 'missing_info' && draft?.missing_fields?.length}
          <div class="missing-card">
            <p class="missing-heading">To draft a reply, Freely needs:</p>
            <ul class="missing-list">
              {#each draft.missing_fields as item}
                <li>{item}</li>
              {/each}
            </ul>
            <p class="missing-cta">
              Add this to your business context in <a href="/settings">Settings</a>, then regenerate.
            </p>
          </div>
        {/if}

        <!-- Draft editor -->
        {#if email.draft_status === 'ready' && draftText}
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
                  {#if line.trim() === ''}<br />{:else}<p>{line}</p>{/if}
                {/each}
              </div>
            {/if}
          </div>

          <!-- Context indicators -->
          {#if draft?.context_used}
            {@const c = draft.context_used}
            <div class="context-chips">
              {#if c.faq}
                <span class="chip">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                  Your FAQ
                </span>
              {/if}
              {#if c.hours}
                <span class="chip">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                  Business hours
                </span>
              {/if}
              {#if c.rules}
                <span class="chip">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                  Your tone
                </span>
              {/if}
            </div>
          {/if}

          <div class="actions">
            <button class="btn-ghost" on:click={() => { editing = !editing; }}>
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

          <div class="trust-note">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            Freely never sends. Copy the draft and paste it into Gmail when you're ready.
          </div>
        {/if}

        <!-- Skip -->
        <form method="POST" action="?/skip" use:enhance={() => () => goto('/inbox')}>
          <button type="submit" class="skip-btn">Skip this email</button>
        </form>

      </div>
    </div>
  </main>
</div>

<style>
  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }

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
    cursor: pointer;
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

  .main {
    flex: 1;
    padding: 24px 32px 64px;
    max-width: 1280px;
    margin: 0 auto;
    width: 100%;
  }

  .back-row { margin-bottom: 18px; animation: up 0.3s var(--ease) both; }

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

  .back:hover { color: var(--text); background: var(--surface); }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    align-items: start;
    animation: up 0.4s var(--ease) 0.04s both;
  }

  @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } }

  .pane-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-3);
    margin-bottom: 10px;
  }

  .pane-wrap { position: sticky; top: 74px; }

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

  .avatar-row { display: flex; align-items: center; gap: 10px; }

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

  .sender-name { display: block; font-size: 14px; font-weight: 600; color: var(--text); }
  .sender-addr { display: block; font-size: 12px; color: var(--text-3); }
  .email-date  { font-size: 12px; color: var(--text-3); flex-shrink: 0; }

  .email-body {
    padding: 20px 24px 24px;
    font-size: 14.5px;
    line-height: 1.75;
    color: var(--text);
    max-height: 420px;
    overflow-y: auto;
  }

  .email-body p { margin-bottom: 2px; }
  .no-body { color: var(--text-3); font-style: italic; }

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
    cursor: pointer;
  }

  .foot-link:hover { color: var(--sage); }

  /* Draft column */
  .draft-col { display: flex; flex-direction: column; gap: 12px; }

  .status-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    padding: 4px 12px;
    border-radius: 99px;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .status-muted { background: var(--surface);   color: var(--text-3); }
  .status-sage  { background: var(--sage-bg);   color: var(--sage);   }
  .status-amber { background: var(--amber-bg);  color: var(--amber);  }
  .status-terra { background: var(--terra-bg);  color: var(--terra);  }

  .btn-generate {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    background: var(--sage);
    color: white;
    border-radius: var(--radius);
    font-size: 13px;
    font-weight: 500;
    transition: all 0.2s var(--ease);
    box-shadow: 0 2px 8px rgba(92, 122, 110, 0.25);
  }

  .btn-generate:hover:not(:disabled) {
    background: var(--sage-hover);
    box-shadow: 0 4px 12px rgba(92, 122, 110, 0.30);
    transform: translateY(-1px);
  }

  .btn-generate:disabled { opacity: 0.6; cursor: not-allowed; box-shadow: none; }

  .gen-error {
    font-size: 13px;
    color: var(--terra);
    background: var(--terra-bg);
    border: 1px solid var(--terra-border);
    padding: 10px 14px;
    border-radius: var(--radius);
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
    min-height: 200px;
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
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }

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
    cursor: pointer;
  }

  .btn-primary:hover { background: var(--sage-hover); box-shadow: 0 4px 14px rgba(92, 122, 110, 0.34); transform: translateY(-1px); }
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
    cursor: pointer;
  }

  .btn-ghost:hover { color: var(--text); border-color: var(--sage-border); background: var(--sage-bg); }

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

  .missing-card {
    padding: 18px 20px;
    background: var(--amber-bg);
    border: 1px solid var(--amber-border);
    border-radius: var(--radius-lg);
  }

  .missing-heading { font-size: 13.5px; font-weight: 600; color: var(--amber); margin-bottom: 10px; }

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

  .missing-list li::before { content: '·'; position: absolute; left: 6px; color: var(--amber); font-weight: 700; }

  .missing-cta { font-size: 12.5px; color: var(--text-3); }
  .missing-cta a { color: var(--sage); text-decoration: underline; text-underline-offset: 2px; }

  /* Context chips */
  .context-chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 4px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    background: var(--surface);
    border: 1px solid var(--border-light);
    border-radius: 99px;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--text-2);
  }

  .chip svg { color: var(--sage); flex-shrink: 0; }

  /* First-draft banner */
  .first-banner {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 16px 18px;
    background: linear-gradient(135deg, var(--sage-bg) 0%, rgba(249, 246, 240, 0.6) 100%);
    border: 1px solid var(--sage-border);
    border-radius: var(--radius-lg);
    animation: up 0.5s var(--ease) both;
  }

  .first-banner-icon {
    color: var(--sage);
    font-size: 18px;
    flex-shrink: 0;
    line-height: 1.4;
    opacity: 0.85;
  }

  .first-banner-text {
    font-size: 13.5px;
    color: var(--text-2);
    line-height: 1.6;
  }

  .first-banner-text strong {
    display: block;
    font-weight: 600;
    color: var(--sage);
    margin-bottom: 3px;
    font-size: 14px;
  }

  .skip-btn {
    font-size: 13px;
    color: var(--text-3);
    text-decoration: underline;
    text-underline-offset: 2px;
    padding: 4px 0;
    transition: color 0.15s;
    cursor: pointer;
  }

  .skip-btn:hover { color: var(--text-2); }

  .spinner {
    width: 13px;
    height: 13px;
    border: 2px solid rgba(255,255,255,0.4);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin { to { transform: rotate(360deg); } }
</style>
