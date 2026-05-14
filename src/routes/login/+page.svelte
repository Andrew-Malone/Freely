<script>
  import { createSupabaseBrowserClient } from '$lib/supabase';

  const supabase = createSupabaseBrowserClient();
  let loading = false;
  let error = '';

  async function signInWithGoogle() {
    loading = true;
    error = '';
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: 'https://www.googleapis.com/auth/gmail.readonly',
        queryParams: { access_type: 'offline', prompt: 'consent' },
      },
    });
    if (err) { error = err.message; loading = false; }
  }
</script>

<svelte:head>
  <title>Sign in — Freely</title>
</svelte:head>

<div class="root">
  <div class="noise" />

  <div class="shell">
    <!-- Wordmark -->
    <header class="header">
      <span class="wordmark">freely.</span>
      <p class="tagline">AI-drafted replies, human approved.</p>
    </header>

    <!-- Card -->
    <div class="card">
      <div class="card-inner">
        <h1>Welcome</h1>
        <p class="subtitle">Connect your Gmail inbox to get started.</p>

        <button class="google-btn" on:click={signInWithGoogle} disabled={loading}>
          {#if loading}
            <span class="spinner" aria-hidden="true" />
            <span>Connecting…</span>
          {:else}
            <svg class="g-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            <span>Continue with Google</span>
          {/if}
        </button>

        {#if error}
          <p class="error-msg">{error}</p>
        {/if}

        <p class="trust">
          Freely <strong>never auto-sends</strong> emails.<br />
          Every draft requires your review before anything leaves your inbox.
        </p>
      </div>
    </div>

    <!-- Footer -->
    <footer class="footer">
      <p>Free during beta &middot; No credit card required</p>
    </footer>
  </div>
</div>

<style>
  .root {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg);
    position: relative;
    overflow: hidden;
    padding: 24px;
  }

  /* Subtle radial glow behind card */
  .root::before {
    content: '';
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 700px;
    height: 500px;
    background: radial-gradient(ellipse at center, rgba(92, 122, 110, 0.08) 0%, transparent 70%);
    pointer-events: none;
  }

  .noise {
    position: fixed;
    inset: 0;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E");
    pointer-events: none;
  }

  .shell {
    width: 100%;
    max-width: 400px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 32px;
    position: relative;
    z-index: 1;
    animation: rise 0.65s var(--ease) both;
  }

  @keyframes rise {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .header {
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }

  .wordmark {
    font-family: var(--font-display);
    font-size: 42px;
    color: var(--text);
    letter-spacing: -0.5px;
    line-height: 1;
  }

  .tagline {
    font-size: 14px;
    color: var(--text-2);
    letter-spacing: 0.01em;
  }

  .card {
    width: 100%;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
  }

  .card-inner {
    padding: 40px 36px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
  }

  h1 {
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: 400;
    color: var(--text);
    letter-spacing: -0.3px;
  }

  .subtitle {
    font-size: 14.5px;
    color: var(--text-2);
    margin-top: -10px;
  }

  .google-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 13px 24px;
    background: white;
    border: 1.5px solid var(--border);
    border-radius: var(--radius);
    font-size: 15px;
    font-weight: 500;
    color: var(--text);
    transition: all 0.2s var(--ease);
    box-shadow: var(--shadow-sm);
    margin-top: 4px;
  }

  .google-btn:hover {
    border-color: var(--ready-border);
    background: var(--ready-bg);
    box-shadow: var(--shadow);
    transform: translateY(-1px);
  }

  .google-btn:active {
    transform: translateY(0);
    box-shadow: var(--shadow-sm);
  }

  .trust {
    font-size: 12.5px;
    color: var(--text-3);
    text-align: center;
    line-height: 1.65;
    max-width: 270px;
  }

  .trust strong {
    color: var(--text-2);
    font-weight: 500;
  }

  .footer {
    font-size: 12.5px;
    color: var(--text-3);
    letter-spacing: 0.01em;
  }

  .google-btn:disabled {
    opacity: 0.7;
    cursor: not-allowed;
    transform: none !important;
  }

  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid var(--border);
    border-top-color: var(--ready);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .error-msg {
    font-size: 13px;
    color: var(--review);
    text-align: center;
    background: var(--review-bg);
    border: 1px solid var(--review-border);
    padding: 8px 14px;
    border-radius: var(--radius-sm);
    width: 100%;
  }
</style>
