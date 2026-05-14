<script>
  import { onMount } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';

  export let data;

  let tab = 'inbox';
  let syncing = false;
  let syncMsg = '';
  let setupMsg = '';
  let setupError = '';

  $: welcome  = $page.url.searchParams.get('welcome') === '1';
  $: setupMode = $page.url.searchParams.get('setup') === '1';

  onMount(async () => {
    if (!setupMode) return;

    try {
      setupMsg = 'Connecting to Gmail…';
      const syncRes = await fetch('/api/gmail/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_sync: true }),
      });
      const syncData = await syncRes.json();
      if (!syncRes.ok) throw new Error(syncData.message ?? 'Gmail sync failed');

      await invalidateAll(); // populate email list while we continue

      setupMsg = 'Learning your writing style…';
      await fetch('/api/identity/compress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style_signals: syncData.style_signals ?? null }),
      });

      if (syncData.best_email_id) {
        setupMsg = 'Preparing your first draft…';
        await fetch('/api/drafts/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email_id: syncData.best_email_id }),
        });
        goto(`/inbox/${syncData.best_email_id}?first=1`);
      } else {
        goto('/inbox?welcome=1', { replaceState: true });
      }
    } catch (err) {
      setupError = err.message || 'Something went wrong during setup.';
      setupMsg = '';
    }
  });

  const STATUS = {
    ready:         { label: 'Draft ready',   color: 'ready',   icon: '●' },
    draft_started: { label: 'Draft started', color: 'started', icon: '◐' },
  };

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const diffDays = Math.floor((now - d) / 86400000);
    if (diffDays === 0) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7)  return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  $: allEmails   = data.emails ?? [];
  $: inboxEmails = allEmails.filter(e => e.category === 'inbox');
  $: skipped     = allEmails.filter(e => e.category === 'skipped');
  $: displayed   = tab === 'inbox' ? inboxEmails : skipped;
  $: unread      = inboxEmails.filter(e => !e.is_read).length;

  async function sync() {
    syncing = true;
    syncMsg = '';
    try {
      const res = await fetch('/api/gmail/sync', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message ?? 'Sync failed');
      syncMsg = body.synced > 0 ? `${body.synced} new email${body.synced !== 1 ? 's' : ''} synced.` : 'Already up to date.';
      await invalidateAll();
    } catch (e) {
      syncMsg = e.message;
    } finally {
      syncing = false;
      setTimeout(() => { syncMsg = ''; }, 3000);
    }
  }

  function greet() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning.';
    if (h < 17) return 'Good afternoon.';
    return 'Good evening.';
  }
</script>

<svelte:head>
  <title>Inbox — Freely</title>
</svelte:head>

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
        title="Open Gmail Inbox"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        Open Gmail
      </a>

      <form method="POST" action="/auth/signout">
        <button type="submit" class="avatar" aria-label="Sign out">
          <span aria-hidden="true">A</span>
        </button>
      </form>
    </div>
  </header>

  <!-- ─── Main ───────────────────────────────────────────── -->
  <main class="main">
    <div class="content">

      <!-- Greeting -->
      <section class="greeting" style="animation-delay: 0ms">
        <div class="greeting-row">
          <div>
            <h1>{greet()}</h1>
            {#if tab === 'inbox'}
              <p>
                {#if unread > 0}
                  {unread} email{unread !== 1 ? 's' : ''} need your attention.
                {:else if inboxEmails.length === 0}
                  Sync your inbox to get started.
                {:else}
                  You're all caught up.
                {/if}
              </p>
            {:else}
              <p>{skipped.length} email{skipped.length !== 1 ? 's' : ''} skipped.</p>
            {/if}
          </div>
          <div class="sync-area">
            {#if syncMsg}
              <span class="sync-msg">{syncMsg}</span>
            {/if}
            <button class="sync-btn" on:click={sync} disabled={syncing}>
              {#if syncing}
                <span class="spinner" aria-hidden="true" />
                Syncing…
              {:else}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.3"/>
                </svg>
                Sync inbox
              {/if}
            </button>
          </div>
        </div>
      </section>

      <!-- Setup banner (shown immediately after onboarding while pipeline runs) -->
      {#if setupMode && !setupError}
        <div class="setup-banner" style="animation-delay: 50ms">
          <span class="spinner-sm" aria-hidden="true" />
          <span>{setupMsg || 'Getting your inbox ready…'}</span>
        </div>
      {:else if setupError}
        <div class="setup-banner setup-banner-error" style="animation-delay: 50ms">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span>{setupError} — you can <button class="setup-retry" on:click={() => goto('/inbox?setup=1')}>try again</button> or sync manually below.</span>
        </div>
      {/if}

      <!-- Welcome banner (shown after onboarding fallback) -->
      {#if welcome}
        <div class="welcome-banner" style="animation-delay: 50ms">
          <div class="welcome-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              <polyline points="9 22 9 12 15 12 15 22"/>
            </svg>
          </div>
          <div class="welcome-text">
            <strong>You're all set.</strong>
            We're still getting familiar with your inbox — pick any email below to prepare a draft.
          </div>
        </div>
      {/if}

      <!-- Tabs -->
      <nav class="tabs" style="animation-delay: 40ms">
        <div class="tabs-left">
          <button class="tab" class:active={tab === 'inbox'} on:click={() => (tab = 'inbox')}>
            Inbox
            <span class="badge" class:active={tab === 'inbox'}>{inboxEmails.length}</span>
          </button>
          <button class="tab" class:active={tab === 'skipped'} on:click={() => (tab = 'skipped')}>
            Filtered out
            <span class="badge" class:muted={true}>{skipped.length}</span>
          </button>
        </div>

        <!-- Status legend -->
        {#if tab === 'inbox' && inboxEmails.length > 0}
          <div class="legend">
            <div class="legend-item">
              <span class="legend-icon status-ready">{STATUS.ready.icon}</span>
              <span>{STATUS.ready.label}</span>
            </div>
            <div class="legend-item">
              <span class="legend-icon status-started">{STATUS.draft_started.icon}</span>
              <span>{STATUS.draft_started.label}</span>
            </div>
          </div>
        {/if}
      </nav>

      <!-- List -->
      <ul class="list" role="list">
        {#each displayed as email, i (email.id)}
          {@const s = STATUS[email.draft_status]}
          <li
            class="card"
            style="animation-delay: {60 + i * 35}ms"
          >
            <button class="card-btn" on:click={() => goto(`/inbox/${email.id}`)}>

              <div class="card-body">
                <div class="row1">
                  <span class="sender" class:bold={!email.is_read}>{email.from_name || email.from_email}</span>
                  <div class="subject" class:bold={!email.is_read}>{email.subject}</div>
                  {#if s}
                    <div class="status status-{s.color}" title={s.label}>
                      <span class="status-icon" aria-hidden="true">{s.icon}</span>
                    </div>
                  {/if}
                  <span class="date">{formatDate(email.received_at)}</span>
                </div>
              </div>

            </button>
          </li>
        {/each}

        {#if displayed.length === 0}
          <li class="empty">
            {#if tab === 'inbox'}
              No emails yet — hit "Sync inbox" to pull from Gmail.
            {:else}
              Nothing filtered out.
            {/if}
          </li>
        {/if}
      </ul>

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
    color: var(--accent);
    border-color: var(--accent);
    background: rgba(232, 184, 109, 0.12);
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
    transition: background 0.15s;
  }

  .avatar:hover { background: var(--surface-2); }

  /* ── Main ── */
  .main {
    flex: 1;
    padding: 44px 32px 64px;
    display: flex;
    justify-content: center;
  }

  .content {
    width: 100%;
    max-width: 660px;
  }

  /* Greeting */
  .greeting {
    margin-bottom: 28px;
    animation: up 0.5s var(--ease) both;
  }

  .greeting-row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  .sync-area {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  .sync-msg {
    font-size: 12.5px;
    color: var(--ready);
  }

  .sync-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    background: white;
    border: 1.5px solid var(--border);
    border-radius: var(--radius);
    font-size: 13px;
    font-weight: 500;
    color: var(--text-2);
    transition: all 0.2s var(--ease);
    box-shadow: var(--shadow-sm);
  }

  .sync-btn:hover:not(:disabled) {
    color: var(--accent);
    border-color: var(--accent);
    background: rgba(232, 184, 109, 0.12);
  }

  .sync-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .spinner {
    width: 13px;
    height: 13px;
    border: 2px solid var(--border);
    border-top-color: var(--ready);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  @keyframes up {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  h1 {
    font-family: var(--font-display);
    font-size: 34px;
    font-weight: 400;
    color: var(--text);
    letter-spacing: -0.5px;
    line-height: 1.15;
  }

  .greeting p {
    font-size: 15px;
    color: var(--text-2);
    margin-top: 4px;
  }

  /* Tabs */
  .tabs {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 24px;
    border-bottom: 1px solid var(--border-light);
    margin-bottom: 18px;
    animation: up 0.5s var(--ease) both;
  }

  .tabs-left {
    display: flex;
    gap: 2px;
  }

  .tab {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 16px 11px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-2);
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    transition: all 0.2s var(--ease);
    border-radius: 6px 6px 0 0;
  }

  .tab:hover { color: var(--text); }
  .tab.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }

  /* Legend */
  .legend {
    display: flex;
    gap: 18px;
    padding: 8px 0;
    font-size: 12px;
    color: var(--text-2);
    flex-shrink: 0;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .legend-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    font-size: 13px;
  }

  .legend-icon.status-ready   { background: var(--ready-bg);   color: var(--ready);   }
  .legend-icon.status-started { background: var(--started-bg); color: var(--started); }

  .badge {
    font-size: 11px;
    font-weight: 600;
    padding: 1px 7px;
    border-radius: 99px;
    background: var(--surface);
    color: var(--text-3);
    transition: all 0.2s;
  }

  .badge.active {
    background: rgba(232, 184, 109, 0.12);
    color: var(--accent);
  }

  /* Email list */
  .list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0;
    border: 1px solid var(--border-light);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .card {
    animation: up 0.4s var(--ease) both;
  }

  .card-btn {
    width: 100%;
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 14px;
    text-align: left;
    padding: 12px 16px;
    background: white;
    border: none;
    border-bottom: 1px solid var(--border-light);
    border-radius: 0;
    position: relative;
    overflow: hidden;
    transition: all 0.15s var(--ease);
    box-shadow: none;
    cursor: pointer;
  }

  /* Left accent bar */
  .card-btn::before {
    content: '';
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 2px;
    background: transparent;
    transition: background 0.15s;
  }

  .card-btn:hover {
    transform: none;
    background: var(--surface);
    box-shadow: none;
  }

  .card-btn:hover::before { background: var(--accent); }

  /* Status pill */
  .status {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    padding: 4px 6px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    width: fit-content;
    flex-shrink: 0;
    margin-left: 4px;
  }

  .status-icon { font-size: 13px; }

  .status-ready   { background: var(--ready-bg);   color: var(--ready);   }
  .status-started { background: var(--started-bg); color: var(--started); }

  /* Card content */
  .card-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .row1 {
    display: flex;
    gap: 8px;
    align-items: baseline;
  }

  .sender {
    font-size: 14px;
    font-weight: 500;
    color: var(--text-2);
    white-space: nowrap;
    flex-shrink: 0;
    width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sender.bold { color: var(--text); font-weight: 700; }

  .date {
    font-size: 12px;
    color: var(--text-3);
    flex-shrink: 0;
    margin-left: auto;
    white-space: nowrap;
  }

  .subject {
    font-size: 14px;
    color: var(--text-2);
    line-height: 1.3;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .subject.bold { color: var(--text); font-weight: 600; }

  .snippet {
    display: none;
    overflow: hidden;
  }

  /* Chevron */
  .chevron {
    position: absolute;
    right: 18px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-3);
    opacity: 0;
    transition: opacity 0.2s, transform 0.2s;
  }

  .card-btn:hover .chevron {
    opacity: 1;
    transform: translateY(-50%) translateX(2px);
  }

  .empty {
    text-align: center;
    padding: 60px 0;
    color: var(--text-3);
    font-size: 14px;
  }

  /* Setup banner */
  .setup-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 18px;
    background: white;
    border: 1px solid var(--border-light);
    border-radius: var(--radius-lg);
    margin-bottom: 16px;
    font-size: 14px;
    color: var(--text-2);
    animation: up 0.4s var(--ease) both;
    box-shadow: var(--shadow-sm);
  }

  .setup-banner-error {
    background: #FDF0ED;
    border-color: #EDD0C8;
    color: #9B4A3A;
  }

  .setup-retry {
    font-size: 14px;
    color: var(--ready);
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .spinner-sm {
    width: 14px;
    height: 14px;
    border: 2px solid var(--border);
    border-top-color: var(--ready);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  /* Welcome banner */
  .welcome-banner {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px 20px;
    background: var(--ready-bg);
    border: 1px solid var(--ready-border);
    border-radius: var(--radius-lg);
    margin-bottom: 20px;
    animation: up 0.5s var(--ease) both;
  }

  .welcome-icon {
    color: var(--ready);
    flex-shrink: 0;
    margin-top: 1px;
  }

  .welcome-text {
    font-size: 14px;
    color: var(--text-2);
    line-height: 1.6;
  }

  .welcome-text strong {
    display: block;
    font-weight: 600;
    color: var(--ready);
    margin-bottom: 2px;
  }
</style>
