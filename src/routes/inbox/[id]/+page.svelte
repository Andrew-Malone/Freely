<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { createSupabaseBrowserClient } from '$lib/supabase';

  export let data; // kept for form action results

  const supabase = createSupabaseBrowserClient();

  $: emailId = $page.params.id;
  $: isFirst = $page.url.searchParams.get('first') === '1';

  const STATUS = {
    pending:      { label: 'Not yet drafted', color: 'muted' },
    ready:        { label: 'Draft ready',     color: 'sage'  },
    draft_started:{ label: 'Draft started',   color: 'amber' },
    review_first: { label: 'Review first',    color: 'terra' },
  };

  let email        = null;
  let draft        = null;
  let loading      = true;
  let draftText    = '';
  let copied       = false;
  let copiedTimeout;
  let generating   = false;
  let generateError = '';

  $: status    = STATUS[email?.draft_status] ?? STATUS.pending;
  $: draftText = draft?.body ?? '';

  async function fetchData() {
    const [{ data: e }, { data: d }] = await Promise.all([
      supabase
        .from('emails')
        .select('id, subject, from_name, from_email, body_text, received_at, draft_status, gmail_thread_id, has_attachment')
        .eq('id', emailId)
        .single(),
      supabase
        .from('drafts')
        .select('id, body, context_used, generated_at, edited_at')
        .eq('email_id', emailId)
        .maybeSingle(),
    ]);
    email   = e ?? null;
    draft   = d ?? null;
    loading = false;
  }

  onMount(fetchData);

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
        body: JSON.stringify({ email_id: emailId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message ?? 'Generation failed');
      await fetchData();
    } catch (e) {
      generateError = e.message;
    } finally {
      generating = false;
    }
  }

  let textareaEl;
  $: if (textareaEl && draftText) {
    textareaEl.style.height = 'auto';
    textareaEl.style.height = textareaEl.scrollHeight + 'px';
  }

  function autosize(node) {
    textareaEl = node;
    function resize() {
      node.style.height = 'auto';
      node.style.height = node.scrollHeight + 'px';
    }
    resize();
    node.addEventListener('input', resize);
    return { destroy() { node.removeEventListener('input', resize); } };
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
            {#if loading}
              <div class="skel skel-subject" />
              <div class="meta">
                <div class="avatar-row">
                  <div class="skel skel-avatar" />
                  <div class="skel-sender">
                    <div class="skel skel-line-md" />
                    <div class="skel skel-line-sm" />
                  </div>
                </div>
                <div class="skel skel-line-sm" style="width:60px" />
              </div>
            {:else}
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
              {#if email.has_attachment}
                <div class="attachment-note">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                  Attachment not reviewed
                </div>
              {/if}
            {/if}
          </header>

          <div class="email-body">
            {#if loading}
              <div class="skel-body-lines">
                <div class="skel skel-line" style="width:92%" />
                <div class="skel skel-line" style="width:85%" />
                <div class="skel skel-line" style="width:88%" />
                <div class="skel skel-line" style="width:60%" />
                <div class="skel skel-line" style="width:78%;margin-top:14px" />
                <div class="skel skel-line" style="width:82%" />
                <div class="skel skel-line" style="width:45%" />
              </div>
            {:else if email.body_text}
              {#each email.body_text.split('\n') as line}
                {#if line.trim() === ''}<br />{:else}<p>{line}</p>{/if}
              {/each}
            {:else}
              <p class="no-body">No message body available.</p>
            {/if}
          </div>

          <footer class="email-foot">
            <button class="foot-link" on:click={openInGmail} disabled={loading}>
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

        {#if loading}
          <!-- Draft skeleton -->
          <div class="skel-draft-panel">
            <div class="skel skel-pill" />
            <div class="draft-box skel-draft-box">
              <div class="skel-body-lines" style="padding: 22px 24px">
                <div class="skel skel-line" style="width:88%" />
                <div class="skel skel-line" style="width:75%" />
                <div class="skel skel-line" style="width:82%" />
                <div class="skel skel-line" style="width:50%" />
                <div class="skel skel-line" style="width:70%;margin-top:14px" />
                <div class="skel skel-line" style="width:65%" />
              </div>
            </div>
          </div>
        {:else}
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

            {#if email.draft_status === 'pending'}
              <button class="btn-generate" on:click={generate} disabled={generating}>
                {#if generating}
                  <span class="spinner" aria-hidden="true" />
                  Preparing draft…
                {:else}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                    <path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>
                  </svg>
                  Prepare draft
                {/if}
              </button>
            {/if}
          </div>

          {#if generateError}
            <div class="gen-error">{generateError}</div>
          {/if}

          <!-- Review first — reason note -->
          {#if email.draft_status === 'review_first' && draft?.context_used?.review_reason}
            <div class="review-reason">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              {draft.context_used.review_reason}
            </div>
          {/if}

          <!-- Draft reply box -->
          {#if (email.draft_status === 'ready' || email.draft_status === 'draft_started' || email.draft_status === 'review_first') && draftText}
            <div class="draft-box">
              <textarea
                class="draft-textarea"
                bind:value={draftText}
                spellcheck="true"
                aria-label="Draft reply"
                use:autosize
              />
            </div>

            <!-- Draft started note -->
            {#if email.draft_status === 'draft_started'}
              <div class="draft-started-note">
                This draft includes a follow-up question. Review and edit as needed before sending.
              </div>
            {:else if email.draft_status === 'review_first'}
              <div class="draft-started-note draft-started-terra">
                Freely prepared a safe starting point. Edit carefully before sending.
              </div>
            {/if}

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

        {/if} <!-- end loading else -->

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
    color: var(--ready);
    border-color: var(--ready-border);
    background: var(--ready-bg);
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
    background: var(--ready-bg);
    color: var(--ready);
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

  .foot-link:hover { color: var(--ready); }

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
  .status-ready  { background: var(--ready-bg);   color: var(--ready);   }
  .status-started { background: var(--started-bg);  color: var(--started);  }
  .status-review { background: var(--review-bg);  color: var(--review);  }

  .btn-generate {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    background: var(--ready);
    color: white;
    border-radius: var(--radius);
    font-size: 13px;
    font-weight: 500;
    transition: all 0.2s var(--ease);
    box-shadow: 0 2px 8px rgba(92, 122, 110, 0.25);
  }

  .btn-generate:hover:not(:disabled) {
    background: var(--ready-hover);
    box-shadow: 0 4px 12px rgba(92, 122, 110, 0.30);
    transform: translateY(-1px);
  }

  .btn-generate:disabled { opacity: 0.6; cursor: not-allowed; box-shadow: none; }

  .gen-error {
    font-size: 13px;
    color: var(--review);
    background: var(--review-bg);
    border: 1px solid var(--review-border);
    padding: 10px 14px;
    border-radius: var(--radius);
  }

  /* ── Skeletons ── */
  .skel {
    background: linear-gradient(90deg, var(--surface) 25%, var(--border-light) 50%, var(--surface) 75%);
    background-size: 300% 100%;
    animation: shimmer 1.6s ease infinite;
    border-radius: 4px;
  }

  @keyframes shimmer {
    0%   { background-position: 100% 0; }
    100% { background-position: -100% 0; }
  }

  .skel-subject { height: 26px; width: 70%; margin-bottom: 18px; border-radius: 6px; }
  .skel-avatar  { width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; }
  .skel-sender  { display: flex; flex-direction: column; gap: 6px; flex: 1; }
  .skel-line    { height: 13px; }
  .skel-line-md { height: 13px; width: 130px; }
  .skel-line-sm { height: 11px; width: 90px; }
  .skel-body-lines { display: flex; flex-direction: column; gap: 10px; }
  .skel-pill    { height: 22px; width: 90px; border-radius: 99px; }
  .skel-draft-panel { display: flex; flex-direction: column; gap: 12px; }
  .skel-draft-box { box-shadow: var(--shadow); min-height: 220px; }

  /* Draft reply box */
  .draft-box {
    background: white;
    border: 1px solid var(--border-light);
    border-radius: var(--radius-lg);
    overflow: hidden;
    box-shadow: var(--shadow);
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .draft-box:focus-within {
    border-color: var(--ready-border);
    box-shadow: 0 0 0 3px rgba(92, 122, 110, 0.10), var(--shadow);
  }

  .draft-textarea {
    display: block;
    width: 100%;
    padding: 22px 24px;
    font-size: 14.5px;
    line-height: 1.78;
    color: var(--text);
    border: none;
    outline: none;
    resize: none;
    min-height: 200px;
    background: white;
    font-family: var(--font-body);
    overflow: hidden;
  }

  /* Actions */
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }

  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 20px;
    background: var(--ready);
    color: white;
    border-radius: var(--radius);
    font-size: 13.5px;
    font-weight: 500;
    transition: all 0.2s var(--ease);
    box-shadow: 0 2px 8px rgba(92, 122, 110, 0.28);
    cursor: pointer;
  }

  .btn-primary:hover { background: var(--ready-hover); box-shadow: 0 4px 14px rgba(92, 122, 110, 0.34); transform: translateY(-1px); }
  .btn-primary.success { background: var(--ready-hover); }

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

  .btn-ghost:hover { color: var(--text); border-color: var(--accent); background: rgba(232, 184, 109, 0.12); }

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

  .attachment-note {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 12px;
    font-size: 12px;
    color: var(--text-3);
    background: var(--surface);
    border: 1px solid var(--border-light);
    padding: 4px 10px;
    border-radius: 99px;
  }

  .review-reason {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 14px;
    background: var(--review-bg);
    border: 1px solid var(--review-border);
    border-radius: var(--radius);
    font-size: 13px;
    color: var(--review);
    line-height: 1.5;
  }

  .review-reason svg { flex-shrink: 0; margin-top: 1px; }

  .draft-started-note {
    font-size: 12.5px;
    color: var(--started);
    padding: 8px 12px;
    background: var(--started-bg);
    border: 1px solid var(--started-border);
    border-radius: var(--radius);
  }

  .draft-started-terra {
    color: var(--review);
    background: var(--review-bg);
    border-color: var(--review-border);
  }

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

  .chip svg { color: var(--ready); flex-shrink: 0; }

  /* First-draft banner */
  .first-banner {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 16px 18px;
    background: linear-gradient(135deg, var(--ready-bg) 0%, rgba(249, 246, 240, 0.6) 100%);
    border: 1px solid var(--ready-border);
    border-radius: var(--radius-lg);
    animation: up 0.5s var(--ease) both;
  }

  .first-banner-icon {
    color: var(--ready);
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
    color: var(--ready);
    margin-bottom: 3px;
    font-size: 14px;
  }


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
