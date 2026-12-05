// Run: node test/ai.test.js  (mocked Gemini, no key needed)
const assert = require('node:assert/strict');
const { buildPrompt, cleanResult, callGemini } = require('../ai.js');

const NOW = new Date(2026, 11, 3, 16, 0);
const input = {
  text: '31/3/2027',
  ctx: { pageTitle: 'MSc AI | University of Edinburgh', site: 'ed.ac.uk', heading: 'Deadlines', around: 'Round 3 deadline: 31/3/2027' },
  guess: { title: 'Round 3 deadline – Deadlines', date: '2027-03-31', allDay: true },
};

const prompt = buildPrompt(input, NOW);
assert.match(prompt, /Today: 2026-12-03 \(Thursday\)/);
assert.match(prompt, /Highlighted text:\n"""31\/3\/2027"""/);
assert.match(prompt, /Round 3 deadline/);
console.log('✓ buildPrompt');

assert.deepEqual(cleanResult({ title: 'Deadline', date: '2027-03-31', allDay: false, start: '23:59', end: null, location: '', description: 'x' }),
  { title: 'Deadline', date: '2027-03-31', start: '23:59', end: null, allDay: false, location: '', description: 'x' });
assert.equal(cleanResult({ title: 'A', date: 'bad', allDay: false, start: '25:00' }, { date: '2027-01-01' }).date, '2027-01-01');
assert.equal(cleanResult({ title: 'A', date: '2027-01-01', allDay: false, start: '25:00' }).allDay, true);
assert.throws(() => cleanResult(null));
console.log('✓ cleanResult');

(async () => {
  let sent;
  global.fetch = async (url, opts) => {
    sent = { url, opts, body: JSON.parse(opts.body) };
    const out = { title: 'MSc AI application deadline – University of Edinburgh', date: '2027-03-31', allDay: true, start: null, end: null, location: '', description: 'Round 3.' };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) };
  };
  const ev = await callGemini({ apiKey: 'k', model: 'gemini-test' }, input, { now: NOW });
  assert.equal(ev.title, 'MSc AI application deadline – University of Edinburgh');
  assert.equal(ev.allDay, true);
  assert.match(sent.url, /models\/gemini-test:generateContent$/);
  assert.equal(sent.opts.headers['x-goog-api-key'], 'k');
  assert.equal(sent.body.generationConfig.responseMimeType, 'application/json');
  console.log('✓ callGemini (mocked)');

  global.fetch = async () => ({ ok: false, status: 404, json: async () => ({ error: { message: 'models/x is not found' } }) });
  await assert.rejects(callGemini({ apiKey: 'k', model: 'x' }, input), /Model not found/);
  await assert.rejects(callGemini({ apiKey: '', model: 'x' }, input), /No Gemini API key/);
  console.log('✓ friendly error messages');
  console.log('\nAll tests passed');
})().catch((e) => {
  console.error('✗', e);
  process.exit(1);
});
