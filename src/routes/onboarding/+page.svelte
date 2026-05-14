<script>
  import { createSupabaseBrowserClient } from '$lib/supabase';

  const supabase = createSupabaseBrowserClient();

  let step = 1;
  const TOTAL = 4;
  let saving = false;
  let saveError = '';

  let form = {
    companyName: '',
    description: '',
    tone: 'professional-warm',
    faq: '',
    hours: {
      timezone: 'America/New_York',
      days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false },
      start: '09:00',
      end: '17:00'
    }
  };

  const tones = [
    { value: 'professional-warm', label: 'Professional & Warm',  desc: 'Helpful, friendly, and businesslike' },
    { value: 'casual',            label: 'Casual & Friendly',    desc: 'Conversational and approachable' },
    { value: 'formal',            label: 'Formal & Precise',     desc: 'Structured, clear, authoritative' },
    { value: 'concise',           label: 'Brief & Direct',       desc: 'Short responses, no unnecessary words' },
  ];

  const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const dayLabel = { mon: 'M', tue: 'T', wed: 'W', thu: 'T', fri: 'F', sat: 'S', sun: 'S' };
  const dayFull  = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

  $: canContinue = step === 1 ? form.companyName.trim().length > 1 : true;

  let savingStep = ''; // shows progress message during final step

  async function next() {
    if (step < TOTAL) { step++; return; }

    saving = true;
    saveError = '';

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in');

      // 1. Save business context
      savingStep = 'Saving your profile…';
      const { error: ctxErr } = await supabase
        .from('business_context')
        .upsert({
          user_id:         user.id,
          company_name:    form.companyName,
          description:     form.description,
          tone:            form.tone,
          faq:             form.faq,
          hours_timezone:  form.hours.timezone,
          hours_days:      form.hours.days,
          hours_start:     form.hours.start,
          hours_end:       form.hours.end,
          onboarding_done: true,
          updated_at:      new Date().toISOString(),
        }, { onConflict: 'user_id' });
      if (ctxErr) throw ctxErr;

      // 2. Sync Gmail — fetch inbox + sent emails, score candidates
      savingStep = 'Connecting to Gmail…';
      const syncRes = await fetch('/api/gmail/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_sync: true }),
      });
      const syncData = await syncRes.json();

      // 3. Compress identity — pass real style signals from sent emails
      savingStep = 'Learning your voice…';
      await fetch('/api/identity/compress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style_signals: syncData.style_signals ?? null }),
      });

      // 4. Generate first draft — only if we have a strong candidate
      if (syncData.best_email_id) {
        savingStep = 'Preparing your first draft…';
        await fetch('/api/drafts/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email_id: syncData.best_email_id }),
        });
        window.location.href = `/inbox/${syncData.best_email_id}?first=1`;
      } else {
        // No strong candidate — go to inbox with a friendly welcome state
        window.location.href = '/inbox?welcome=1';
      }

    } catch (err) {
      saveError = err.message || 'Something went wrong. Please try again.';
      saving = false;
      savingStep = '';
    }
  }

  function back() {
    if (step > 1) step--;
  }

  function skip() {
    step++;
  }
</script>

<svelte:head>
  <title>Set up your account — Freely</title>
</svelte:head>

<div class="root">
  <div class="noise" />

  <div class="shell">
    <a href="/login" class="wordmark">freely.</a>

    <!-- Progress track -->
    <div class="progress" aria-label="Step {step} of {TOTAL}">
      {#each Array(TOTAL) as _, i}
        <div class="track" class:done={i + 1 <= step} />
      {/each}
    </div>

    <!-- Steps -->
    <div class="step-wrap">

      {#key step}
        <div class="step" style="animation-delay: 0s">

          {#if step === 1}
            <div class="step-head">
              <span class="step-num">Step 1 of {TOTAL}</span>
              <h2>Tell us about your business</h2>
              <p>This is the context Freely uses when writing reply drafts.</p>
            </div>

            <div class="field">
              <label for="name">Company name</label>
              <input
                id="name"
                type="text"
                placeholder="e.g. Bloom Ceramics Co."
                bind:value={form.companyName}
                autofocus
              />
            </div>

            <div class="field">
              <label for="desc">What does your business do?</label>
              <textarea
                id="desc"
                rows="5"
                placeholder="We're a small ceramics studio selling handmade pottery online and at local markets. We specialize in functional pieces — bowls, mugs, plates — made in Portland, OR."
                bind:value={form.description}
              />
              <span class="hint">Be specific. The more context you give, the better the drafts.</span>
            </div>

          {:else if step === 2}
            <div class="step-head">
              <span class="step-num">Step 2 of {TOTAL}</span>
              <h2>How do you communicate?</h2>
              <p>Pick the tone that feels most like you when you write to customers.</p>
            </div>

            <div class="tone-grid">
              {#each tones as t}
                <button
                  class="tone-card"
                  class:selected={form.tone === t.value}
                  on:click={() => (form.tone = t.value)}
                >
                  {#if form.tone === t.value}
                    <span class="tone-check" aria-hidden="true">✓</span>
                  {/if}
                  <span class="tone-name">{t.label}</span>
                  <span class="tone-desc">{t.desc}</span>
                </button>
              {/each}
            </div>

          {:else if step === 3}
            <div class="step-head">
              <span class="step-num">Step 3 of {TOTAL}</span>
              <h2>Common questions & policies</h2>
              <p>Add FAQs, return policies, shipping info — anything that helps answer customer questions.</p>
            </div>

            <div class="field">
              <label for="faq">FAQ & policies</label>
              <textarea
                id="faq"
                rows="9"
                placeholder={"Returns: We accept returns within 30 days for unused items in original condition.\nShipping: Orders ship within 3–5 business days via USPS Priority Mail.\nCustom orders: Available with a 4–6 week lead time, 50% deposit required.\nPackaging: Every piece is bubble-wrapped and double-boxed for safe arrival."}
                bind:value={form.faq}
              />
              <span class="hint">Write naturally — no special formatting needed.</span>
            </div>

            <div class="skip-row">
              <button class="skip-link" on:click={skip}>Skip for now</button>
              — you can add this later in Settings.
            </div>

          {:else if step === 4}
            <div class="step-head">
              <span class="step-num">Step 4 of {TOTAL}</span>
              <h2>Business hours</h2>
              <p>Freely will mention your hours when relevant — for example, response time expectations.</p>
            </div>

            <div class="field">
              <label>Days open</label>
              <div class="days-row">
                {#each days as d}
                  <button
                    class="day-btn"
                    class:on={form.hours.days[d]}
                    aria-label="{dayFull[d]} {form.hours.days[d] ? 'on' : 'off'}"
                    on:click={() => (form.hours.days[d] = !form.hours.days[d])}
                  >
                    {dayLabel[d]}
                  </button>
                {/each}
              </div>
            </div>

            <div class="hours-row">
              <div class="field">
                <label for="open">Opens</label>
                <input id="open" type="time" bind:value={form.hours.start} />
              </div>
              <span class="sep">to</span>
              <div class="field">
                <label for="close">Closes</label>
                <input id="close" type="time" bind:value={form.hours.end} />
              </div>
            </div>

            <div class="field">
              <label for="tz">Timezone</label>
              <select id="tz" bind:value={form.hours.timezone}>
                <option value="America/New_York">Eastern Time (ET)</option>
                <option value="America/Chicago">Central Time (CT)</option>
                <option value="America/Denver">Mountain Time (MT)</option>
                <option value="America/Los_Angeles">Pacific Time (PT)</option>
                <option value="Europe/London">London (GMT/BST)</option>
                <option value="Europe/Paris">Central Europe (CET)</option>
                <option value="Australia/Sydney">Sydney (AEDT)</option>
              </select>
            </div>
          {/if}

        </div>
      {/key}

    </div>

    <!-- Nav -->
    <div class="nav">
      {#if step > 1}
        <button class="btn-back" on:click={back}>Back</button>
      {:else}
        <div />
      {/if}
      <div class="next-wrap">
        {#if saveError}
          <p class="save-error">{saveError}</p>
        {/if}
        <button class="btn-next" on:click={next} disabled={!canContinue || saving}>
          {#if saving}
            <span class="spinner" aria-hidden="true" />
            {savingStep || 'One moment…'}
          {:else}
            {step === TOTAL ? 'Finish setup' : 'Continue'}
          {/if}
        </button>
      </div>
    </div>

  </div>
</div>

<style>
  .root {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg);
    padding: 32px 24px;
    position: relative;
    overflow: hidden;
  }

  .noise {
    position: fixed;
    inset: 0;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E");
    pointer-events: none;
  }

  .shell {
    width: 100%;
    max-width: 520px;
    display: flex;
    flex-direction: column;
    gap: 28px;
    position: relative;
    z-index: 1;
    animation: rise 0.5s var(--ease) both;
  }

  @keyframes rise {
    from { opacity: 0; transform: translateY(14px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .wordmark {
    font-family: var(--font-display);
    font-size: 26px;
    color: var(--text);
    letter-spacing: -0.3px;
    display: block;
  }

  /* Progress */
  .progress {
    display: flex;
    gap: 6px;
  }

  .track {
    height: 3px;
    flex: 1;
    background: var(--border);
    border-radius: 99px;
    transition: background 0.4s var(--ease);
  }

  .track.done { background: var(--sage); }

  /* Step */
  .step-wrap { min-height: 360px; }

  .step {
    animation: slideIn 0.35s var(--ease) both;
  }

  @keyframes slideIn {
    from { opacity: 0; transform: translateX(10px); }
    to   { opacity: 1; transform: translateX(0); }
  }

  .step-head {
    margin-bottom: 28px;
  }

  .step-num {
    display: block;
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--sage);
    margin-bottom: 10px;
  }

  h2 {
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: 400;
    color: var(--text);
    letter-spacing: -0.3px;
    line-height: 1.2;
    margin-bottom: 8px;
  }

  .step-head p {
    font-size: 14.5px;
    color: var(--text-2);
    line-height: 1.6;
  }

  /* Fields */
  .field {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-bottom: 18px;
  }

  label {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--text);
    letter-spacing: 0.01em;
  }

  input[type="text"],
  input[type="time"],
  select,
  textarea {
    padding: 11px 14px;
    background: white;
    border: 1.5px solid var(--border-light);
    border-radius: var(--radius);
    font-size: 15px;
    color: var(--text);
    outline: none;
    width: 100%;
    transition: border-color 0.2s, box-shadow 0.2s;
    resize: vertical;
  }

  input:focus, select:focus, textarea:focus {
    border-color: var(--sage);
    box-shadow: 0 0 0 3px rgba(92, 122, 110, 0.12);
  }

  textarea::placeholder, input::placeholder {
    color: var(--text-3);
    font-style: italic;
  }

  .hint {
    font-size: 12.5px;
    color: var(--text-3);
    line-height: 1.5;
  }

  /* Tone grid */
  .tone-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .tone-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 14px 16px;
    background: white;
    border: 1.5px solid var(--border-light);
    border-radius: var(--radius);
    text-align: left;
    transition: all 0.18s var(--ease);
  }

  .tone-card:hover {
    border-color: var(--sage-border);
    background: var(--sage-bg);
  }

  .tone-card.selected {
    border-color: var(--sage);
    background: var(--sage-bg);
    box-shadow: 0 0 0 3px rgba(92, 122, 110, 0.10);
  }

  .tone-check {
    position: absolute;
    top: 10px;
    right: 12px;
    font-size: 12px;
    color: var(--sage);
    font-weight: 700;
  }

  .tone-name {
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
  }

  .tone-desc {
    font-size: 12.5px;
    color: var(--text-2);
    line-height: 1.4;
  }

  /* Days */
  .days-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .day-btn {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 1.5px solid var(--border-light);
    background: white;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
    transition: all 0.15s var(--ease);
  }

  .day-btn:hover { border-color: var(--sage-border); color: var(--sage); }

  .day-btn.on {
    background: var(--sage);
    border-color: var(--sage);
    color: white;
  }

  .hours-row {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 18px;
  }

  .hours-row .field { flex: 1; margin-bottom: 0; }

  .sep {
    font-size: 14px;
    color: var(--text-3);
    padding-bottom: 13px;
    flex-shrink: 0;
  }

  /* Skip */
  .skip-row {
    font-size: 13px;
    color: var(--text-3);
    margin-top: -6px;
    margin-bottom: 10px;
  }

  .skip-link {
    font-size: 13px;
    color: var(--text-2);
    text-decoration: underline;
    text-underline-offset: 2px;
    transition: color 0.15s;
  }

  .skip-link:hover { color: var(--text); }

  /* Navigation */
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 4px;
  }

  .btn-back {
    padding: 10px 16px;
    font-size: 14.5px;
    color: var(--text-2);
    border-radius: var(--radius);
    transition: all 0.15s;
  }

  .btn-back:hover {
    color: var(--text);
    background: var(--surface);
  }

  .btn-next {
    padding: 11px 26px;
    background: var(--sage);
    color: white;
    border-radius: var(--radius);
    font-size: 15px;
    font-weight: 500;
    transition: all 0.2s var(--ease);
    box-shadow: 0 2px 8px rgba(92, 122, 110, 0.28);
  }

  .btn-next:hover:not(:disabled) {
    background: var(--sage-hover);
    box-shadow: 0 4px 14px rgba(92, 122, 110, 0.34);
    transform: translateY(-1px);
  }

  .btn-next:active:not(:disabled) { transform: translateY(0); }

  .btn-next:disabled {
    opacity: 0.45;
    cursor: not-allowed;
    box-shadow: none;
  }

  .next-wrap {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .save-error {
    font-size: 13px;
    color: var(--terra);
    text-align: right;
  }

  .spinner {
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255,255,255,0.4);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .btn-next {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
</style>
