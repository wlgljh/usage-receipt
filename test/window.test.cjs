'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const {
  audit,
  readLimits,
  readWindow,
  setReadTotal,
  quote,
  compare,
  retention,
  Validation,
} = require('../src/ledger.js');
const dir = path.join(__dirname, '..');
const sample = (file) => readFileSync(path.join(dir, 'examples', file), 'utf8');
const { A, B } = JSON.parse(sample('ttl-rates.json'));
const parse = (x) => audit(JSON.stringify(x), { distinct: true });
const err = (callback, code, row) =>
  assert.throws(
    callback,
    (e) => e instanceof Validation && e.code === code && (row === undefined || e.row === row),
  );
const chat = { prompt_tokens: 8, completion_tokens: 2 };
const other = { input_tokens: 8, output_tokens: 2 };
const zero = { ...chat, prompt_tokens_details: { cached_tokens: 0 } };

test('a measured zero is billable, an omitted or null reading is not', () => {
  assert.equal(readLimits(parse(zero)), null);
  assert.equal(quote(parse(zero), A).usd, '0.000032');
  for (const detail of [undefined, null, {}, { cached_tokens: null }]) {
    const r = parse({ ...chat, prompt_tokens_details: detail });
    assert.deepEqual(readLimits(r), { minimum: 0n, maximum: 8n, basis: 'inclusive' });
    assert.equal(r.counts.input + r.counts.read, 0n);
    err(() => quote(r, A), 'missingReads', 1);
    err(() => compare(r, A, B), 'missingReads', 1);
    err(() => retention(r, A, B, 10, 50), 'missingReads', 1);
  }
  assert.equal(readLimits(parse({ ...chat, prompt_tokens: 0 })), null);
  assert.equal(readLimits(parse({ ...other, input_tokens_details: { cached_tokens: 0 } })), null);
  assert.equal(readLimits(parse({ ...other, cache_read_input_tokens: 0 })), null);
  err(() => parse({ ...chat, prompt_tokens_details: { cached_tokens: '' } }), 'count');
  err(() => parse({ ...other, cache_read_input_tokens: false }), 'count');
});

test('hit and miss counters can fill the gap only when all reported values agree', () => {
  for (const extra of [
    { prompt_cache_hit_tokens: 3 },
    { prompt_cache_miss_tokens: 5 },
    { prompt_cache_hit_tokens: null, prompt_cache_miss_tokens: 5 },
    { prompt_tokens_details: { cached_tokens: 3 }, prompt_cache_hit_tokens: 3, prompt_cache_miss_tokens: 5 },
  ]) {
    const r = parse({ ...chat, ...extra });
    assert.equal(readLimits(r), null);
    assert.equal(r.counts.read, 3n);
    assert.equal(r.counts.input, 5n);
  }
  for (const extra of [
    { prompt_cache_miss_tokens: 9 },
    { prompt_cache_hit_tokens: 1, prompt_cache_miss_tokens: 2 },
  ])
    err(() => parse({ ...chat, ...extra }), 'total');
  err(() => parse({ ...zero, prompt_cache_miss_tokens: 0 }), 'total');
  err(() => parse({ ...other, ...{ cache_read_input_tokens: 2, prompt_cache_hit_tokens: 2 } }), 'ambiguous');
});

test('Responses, completion events and writes fence the unsplit pool correctly', () => {
  for (const item of [
    { object: 'response', usage: other },
    { type: 'response', ...other },
    { type: 'response.completed', response: { usage: other } },
    { ...other, input_tokens_details: null },
    { ...other, input_tokens_details: {} },
  ])
    assert.equal(readLimits(parse(item)).maximum, 8n);
  const writes = (n) => parse({ ...other, input_tokens_details: { cache_write_tokens: n } });
  assert.equal(readLimits(writes(8)), null);
  const r = writes(6);
  assert.equal(readLimits(r).maximum, 2n);
  const priced = setReadTotal(r, '1');
  assert.equal(priced.counts.read, 1n);
  assert.equal(priced.counts.writeOther, 6n);
  assert.equal(priced.counts.input, 1n);
  err(() => setReadTotal(r, '3'), 'readTotal');
  err(() => readWindow(r, A, B), 'unpriced');
  err(() => parse({ object: 'response', usage: { ...other, cache_read_input_tokens: 0 } }), 'ambiguous');
});

test('repeated IDs cannot inflate the gap or substitute a zero for a gap', () => {
  const one = { id: 'p', ...chat };
  const r = parse([one, one, { id: 'q', ...zero }, { id: 'q', ...zero }]);
  assert.equal(r.requests, 2);
  assert.equal(r.duplicates, 2);
  assert.equal(r.missing.rows, 1);
  assert.deepEqual(r.missing.first, [1]);
  assert.equal(r.missing.capacity, 8n);
  assert.equal(r.counts.input, 8n);
  err(() => parse([one, { id: 'p', ...zero }]), 'conflict', 2);
  err(() => parse([one, { id: 'p', ...other }]), 'conflict', 2);
  const many = parse(Array(12).fill(chat));
  assert.equal(many.missing.rows, 12);
  assert.deepEqual(many.missing.first, [1, 2, 3]);
  assert.equal(many.missing.capacity, 96n);
});

test('unspecified input requires a choice and cannot be confused with separate reads', () => {
  const r = parse(other);
  assert.deepEqual(readLimits(r), { minimum: 0n, maximum: null, basis: 'unspecified' });
  assert.equal(readLimits(r, 'true').maximum, null);
  err(() => readWindow(r, A, B), 'readBasis', 1);
  err(() => setReadTotal(r, '2'), 'readBasis', 1);
  assert.equal(setReadTotal(r, '0').counts.input, 8n);
  assert.equal(setReadTotal(r, '2', true).counts.input, 6n);
  assert.equal(readWindow(r, A, B, 2, true).high.cacheAssumption.assumedInclusive, true);
  for (const row of [
    { type: 'message', usage: other },
    { ...other, cache_read_input_tokens: null },
    { ...other, cache_creation_input_tokens: 1 },
    { ...other, cache_creation: {} },
  ]) {
    const mixed = parse([row, chat, other, { ...other, cache_read_input_tokens: 12 }]);
    for (const yes of [true, false]) {
      assert.deepEqual(readLimits(mixed, yes), { minimum: 12n, maximum: null, basis: 'separate' });
      err(() => readWindow(mixed, A, B, 1, yes), 'readBasis');
      err(() => setReadTotal(mixed, '13', yes), 'readBasis');
      assert.equal(setReadTotal(mixed, '12', yes).counts.input, 32n);
    }
  }
});

test('missing fixture has paired endpoint bills and a single-token equality', () => {
  const r = audit(sample('missing.jsonl'));
  assert.equal(r.counts.input, 6000n);
  assert.deepEqual(r.missing.first, [3]);
  const original = structuredClone(r);
  const w = readWindow(r, A, B, 1000);
  assert.equal(w.format, 'usage-cache-window/1');
  assert.deepEqual(
    [w.low.A.usd, w.low.B.usd, w.high.A.usd, w.high.B.usd],
    ['37.6', '39.25', '31.2', '30.65'],
  );
  assert.deepEqual(w.bands, [
    { from: '6000', through: '8999', cheaper: 'A' },
    { from: '9000', through: '9000', cheaper: 'equal' },
    { from: '9001', through: '10000', cheaper: 'B' },
  ]);
  assert.deepEqual(w.differenceBminusA, { minimum: '-0.55', maximum: '1.65' });
  assert.deepEqual(
    readWindow(r, B, A).bands.map((b) => b.cheaper),
    ['B', 'equal', 'A'],
  );
  for (const [value, diff] of [
    ['8999', '0.00055'],
    ['9000', '0'],
    ['9001', '-0.00055'],
  ]) {
    const priced = setReadTotal(r, value);
    const bill = compare(priced, A, B, 1000);
    assert.equal(bill.differenceBminusA, diff);
    assert.equal(bill.cacheAssumption.totalPerBatch, value);
    assert.equal(bill.cacheAssumption.reportedPerBatch, '6000');
    assert.equal(priced.counts.input + priced.counts.read, 16000n);
  }
  assert.deepEqual(original, r);
});

test('enforce both rate cards at either endpoint and block invalid or stale overrides', () => {
  const r = parse(chat);
  for (const a of [
    { ...A, input: undefined },
    { ...A, read: '' },
  ]) {
    err(() => readWindow(r, a, B), 'unpriced');
    err(() => readWindow(r, B, a), 'unpriced');
  }
  for (const raw of ['', 0, 9n, '1.1', '-1', '+1', '1e0', '9', '07', ' ', '0 '.repeat(60)])
    err(() => setReadTotal(r, raw), 'readTotal');
  err(() => setReadTotal(audit(sample('missing.jsonl')), '5999'), 'readTotal');
  const exact = setReadTotal(r, '0');
  err(() => setReadTotal(exact, '1'), 'readTotal');
  err(() => readWindow(exact, A, B), 'readBasis');
  err(() => readWindow(r, A, B, 0), 'repeat');
  assert.equal(quote(exact, { input: '1', output: '1' }).usd, '0.00001');
});

test('input sums beyond 2^53 and billionth-dollar unit rates have exact boundaries', () => {
  const n = Number.MAX_SAFE_INTEGER;
  const r = parse([
    { prompt_tokens: n, completion_tokens: 0 },
    { prompt_tokens: n, completion_tokens: 0 },
  ]);
  const first = { input: '0.000000001', read: '0' };
  const second = { input: '0', read: '0.000000001' };
  const w = readWindow(r, first, second, 1000000);
  assert.deepEqual(
    w.bands.map((v) => [v.from, v.through, v.cheaper]),
    [
      ['0', '9007199254740990', 'B'],
      ['9007199254740991', '9007199254740991', 'equal'],
      ['9007199254740992', '18014398509481982', 'A'],
    ],
  );
  assert.equal(w.low.A.usd, '18014398.509481982');
  assert.equal(w.high.B.usd, w.low.A.usd);
  const tiny = readWindow(parse({ prompt_tokens: 1, completion_tokens: 0 }), first, second);
  assert.deepEqual(tiny.differenceBminusA, { minimum: '-0.000000000000001', maximum: '0.000000000000001' });
});

test('exhaustive paired-price oracle covers both slopes, endpoint ties, gaps and flat rates', () => {
  // Choose just the six integer rates, then enumerate every admissible cache
  // allocation. The oracle never divides by a slope or uses the ledger.
  const cards = [];
  for (let input = 0; input <= 2; input++)
    for (let read = 0; read <= 2; read++)
      for (let output = 0; output <= 2; output++) cards.push({ input, read, output });
  let cases = 0,
    checks = 0;
  for (let extra = 1; extra <= 9; extra++) {
    const records = parse([
      { ...chat, prompt_tokens: 3, prompt_cache_hit_tokens: 2, completion_tokens: 1 },
      { ...chat, prompt_tokens: extra, completion_tokens: 1 },
    ]);
    for (const a of cards)
      for (const b of cards) {
        const w = readWindow(records, a, b, 1000000);
        const expected = [];
        const price = (v, n) => v.input * (3 + extra - n) + v.read * n + v.output * 2;
        let min = Infinity,
          max = -Infinity;
        for (let n = 2; n <= 2 + extra; n++) {
          const delta = price(b, n) - price(a, n);
          min = Math.min(min, delta);
          max = Math.max(max, delta);
          const cheaper = delta > 0 ? 'A' : delta < 0 ? 'B' : 'equal';
          if (expected.at(-1)?.cheaper === cheaper) expected.at(-1).through = String(n);
          else expected.push({ from: String(n), through: String(n), cheaper });
          checks++;
        }
        assert.deepEqual(w.bands, expected);
        assert.deepEqual(w.differenceBminusA, { minimum: String(min), maximum: String(max) });
        cases++;
      }
  }
  assert.equal(cases, 6561);
  assert.equal(checks, 39366);
});

test('CLI returns ranges, labels manual totals and refuses unsupported combinations without leaking a row', () => {
  const run = (usage, ...args) =>
    spawnSync(process.execPath, ['receipt.cjs', '-', 'examples/ttl-rates.json', ...args], {
      input: usage,
      cwd: dir,
      encoding: 'utf8',
    });
  const gap = sample('missing.jsonl').replace('green', 'private-customer');
  const bare = JSON.stringify({ ...other, id: 'private-customer' });
  const exact = JSON.stringify({ ...zero, id: 'private-customer' });
  const regular = run(gap, '1000');
  assert.equal(regular.status, 0);
  assert.doesNotMatch(regular.stdout, /private-customer|"first"|prompt_tokens/);
  assert.deepEqual(JSON.parse(regular.stdout), readWindow(audit(gap), A, B, 1000));
  const conditional = JSON.parse(run(gap, '1000', '--read-total=9000', '--retain=90').stdout);
  assert.equal(conditional.differenceBminusA, '0');
  assert.equal(conditional.cacheAssumption.totalPerBatch, '9000');
  assert.equal(conditional.cacheScenario.retainedReadTokens, '8100000');
  assert.equal(JSON.parse(run(bare, '--inclusive').stdout).high.cacheAssumption.assumedInclusive, true);
  assert.equal(JSON.parse(run(bare, '--read-total=0').stdout).cacheAssumption.assumedInclusive, false);
  for (const [usage, code, ...args] of [
    [bare, 'readBasis'],
    [bare, 'readBasis', '--read-total=1'],
    [gap, 'missingReads', '--retain=60'],
    [gap, 'readTotal', '--read-total=5999'],
    [gap, 'readTotal', '--read-total=9000000'],
    [gap, 'readTotal', '--read-total'],
    [gap, 'readTotal', '--read-total=1e3'],
    [gap, 'readTotal', '--read-total=8000', '--read-total=9000'],
    [exact, 'readTotal', '--read-total=0'],
  ]) {
    const failed = run(usage, ...args);
    assert.equal(failed.status, 2);
    assert.equal(failed.stdout, '');
    assert.equal(JSON.parse(failed.stderr).error, code);
    assert.doesNotMatch(failed.stderr, /private-customer|input_tokens|prompt_tokens/);
  }
});
