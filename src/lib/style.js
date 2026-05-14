/**
 * Heuristic-only style extraction from sent email bodies.
 * No LLM — pure signal extraction for speed and cost.
 */

const SIGNOFF_PATTERN = /^(best|thanks|thank you|thank you so much|many thanks|warm regards|warmly|regards|sincerely|cheers|take care|talk soon|looking forward|speak soon|all the best|kind regards|yours|with thanks)/i;

const WARMTH_WORDS = [
  'thank you', 'thanks', 'appreciate', 'happy to', 'glad', 'great to hear',
  'wonderful', 'pleasure', 'love', 'enjoy', 'hope you', 'lovely',
];

const CONTRACTION_RE = /\b(i'm|i've|i'll|i'd|we're|we've|we'll|don't|can't|won't|isn't|aren't|that's|it's|you're|they're|couldn't|wouldn't|shouldn't)\b/i;

const THREAD_MARKER_RE = /on .{10,40} wrote:|from:.{5,60}@|-----original message/i;


// ─── Greeting ────────────────────────────────────────────
export function detectGreeting(body) {
  const firstLine = body.split('\n').find(l => l.trim().length > 3) ?? '';
  const m = firstLine.match(/^(hi|hey|hello|dear|good morning|good afternoon|greetings)[,\s]/i);
  return m ? m[1].toLowerCase() : null;
}

// ─── Signoff ─────────────────────────────────────────────
export function detectSignoff(body) {
  const lines = body.split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of lines.slice(-8).reverse()) {
    if (SIGNOFF_PATTERN.test(line)) return line;
  }
  return null;
}

// ─── Signature block ─────────────────────────────────────
// Lines that repeat verbatim (or near-verbatim) in the tails of 3+ emails
export function extractSignatureBlock(bodies) {
  if (bodies.length < 2) return null;

  const tails = bodies.map(b =>
    b.split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .slice(-8)
  );

  const freq = {};
  tails.flat().forEach(line => {
    if (line.length < 3 || SIGNOFF_PATTERN.test(line)) return;
    freq[line] = (freq[line] || 0) + 1;
  });

  const threshold = Math.max(2, Math.ceil(bodies.length * 0.35));
  const repeated = new Set(
    Object.entries(freq)
      .filter(([, n]) => n >= threshold)
      .map(([l]) => l)
  );

  if (!repeated.size) return null;

  // Preserve order from the most recent email's tail
  const lastTail = tails[0];
  const block = lastTail.filter(l => repeated.has(l));
  return block.length ? block.join('\n') : null;
}

// ─── Verbosity ───────────────────────────────────────────
function avgWordCount(bodies) {
  const counts = bodies.map(b => b.split(/\s+/).filter(Boolean).length);
  return Math.round(counts.reduce((a, b) => a + b, 0) / counts.length);
}

// ─── Warmth ──────────────────────────────────────────────
function warmthScore(bodies) {
  const total = bodies.reduce((acc, b) => {
    const lower = b.toLowerCase();
    return acc + WARMTH_WORDS.filter(w => lower.includes(w)).length;
  }, 0);
  return parseFloat((total / bodies.length).toFixed(2));
}

// ─── Formality signals ───────────────────────────────────
function contractionRate(bodies) {
  return parseFloat(
    (bodies.filter(b => CONTRACTION_RE.test(b)).length / bodies.length).toFixed(2)
  );
}

function exclamationRate(bodies) {
  return parseFloat(
    (bodies.filter(b => b.includes('!')).length / bodies.length).toFixed(2)
  );
}

// ─── Thread detection ────────────────────────────────────
// Returns true if the body looks like a forwarded/replied thread
export function isThreadBody(body) {
  return THREAD_MARKER_RE.test(body);
}

// ─── Top frequency item ──────────────────────────────────
function topFreq(items) {
  if (!items.length) return null;
  const freq = {};
  items.forEach(i => { freq[i] = (freq[i] || 0) + 1; });
  return Object.entries(freq).sort(([, a], [, b]) => b - a)[0][0];
}

// ─── Main export ─────────────────────────────────────────
/**
 * Extract style signals from an array of sent email body strings.
 * Returns a compact signals object or null if insufficient data.
 */
export function extractStyleSignals(bodies) {
  const clean = bodies
    .map(b => (b ?? '').trim())
    .filter(b => b.length > 20 && !isThreadBody(b));

  if (clean.length < 2) return null;

  const greetings = clean.map(detectGreeting).filter(Boolean);
  const signoffs  = clean.map(detectSignoff).filter(Boolean);
  const signature = extractSignatureBlock(clean);
  const avg       = avgWordCount(clean);

  return {
    greeting:          topFreq(greetings),
    signoff:           topFreq(signoffs),
    signature_block:   signature,
    avg_words:         avg,
    verbosity:         avg < 70 ? 'concise' : avg < 180 ? 'moderate' : 'detailed',
    warmth:            warmthScore(clean),
    exclamation_rate:  exclamationRate(clean),
    contraction_rate:  contractionRate(clean),
    sample_count:      clean.length,
  };
}

/**
 * Render style signals into a compact plain-text description
 * suitable for injection into an LLM prompt.
 */
export function renderStyleSummary(signals) {
  if (!signals) return null;
  const parts = [];

  if (signals.greeting) parts.push(`Typically opens with "${signals.greeting}"`);
  if (signals.signoff)  parts.push(`Signs off with "${signals.signoff}"`);
  if (signals.signature_block) parts.push(`Consistent signature: "${signals.signature_block}"`);

  const verbMap = { concise: 'writes short replies', moderate: 'writes moderate-length replies', detailed: 'writes detailed replies' };
  if (verbMap[signals.verbosity]) parts.push(verbMap[signals.verbosity]);

  if (signals.warmth > 1.5)          parts.push('warm and expressive tone');
  else if (signals.warmth < 0.4)     parts.push('reserved, businesslike tone');

  if (signals.exclamation_rate > 0.5) parts.push('frequent use of exclamation marks');
  if (signals.contraction_rate > 0.7) parts.push('uses contractions freely (informal)');
  else if (signals.contraction_rate < 0.2) parts.push('avoids contractions (more formal)');

  return parts.length ? parts.join('. ') + '.' : null;
}
