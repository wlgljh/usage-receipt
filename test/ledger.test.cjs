'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { audit, quote, compare, retention, Validation, maxSize, keys } = require('../src/ledger.js');
const sample = (file) => readFileSync(path.join(__dirname, '../examples', file), 'utf8');
const prices = JSON.parse(sample('ttl-rates.json'));
const load = (data, options) => audit(JSON.stringify(data), options);
const usage = { input_tokens: 17, output_tokens: 3 };
const eq = (fn, code, row) =>
  assert.throws(fn, (e) => e instanceof Validation && e.code === code && (row == null || row === e.row));

test('losing 10% of cached reads changes the winner without changing the quote', () => {
  const r = audit(sample('usage.jsonl'));
  const old = compare(r, prices.A, prices.B, 1000);
  const s = retention(r, prices.A, prices.B, 1000, 90);
  assert.equal(s.originalReadTokens, '30000000');
  assert.equal(s.retainedReadTokens, '27000000');
  assert.equal(s.shiftedToInput, '3000000');
  assert.equal(s.aUsd, '62.4');
  assert.equal(s.bUsd, '64.75');
  assert.equal(s.differenceBminusA, '2.35');
  assert.deepEqual(s.bNoMoreThanA, {
    minTokens: '28093024',
    maxTokens: '30000000',
    minPercentStep: 94,
    maxPercentStep: 100,
  });
  assert.deepEqual(old, compare(r, prices.A, prices.B, 1000));
  assert.equal(retention(r, prices.A, prices.B, 1000, 100).bUsd, old.B.usd);
  assert.equal(retention(r, prices.A, prices.B, 1000, 0).bUsd, '122.8');
});

test('integer break-even counts match an independent exhaustive search in both directions', () => {
  for (const n of [1, 2, 3, 7, 31, 101, 219]) {
    const r = load({ input_tokens: n, output_tokens: 0, input_tokens_details: { cached_tokens: n } });
    for (let a = 0; a < 5; a++)
      for (let read = 0; read < 5; read++)
        for (let input = 0; input < 5; input++) {
          const s = retention(r, { read: a }, { input, read }, 1, 81);
          const fits = (m) => m * read + (n - m) * input <= n * a;
          const hits = Array.from({ length: n + 1 }, (_, j) => j).filter(fits);
          const steps = Array.from({ length: 101 }, (_, p) => p).filter((p) =>
            fits(Math.floor((n * p) / 100)),
          );
          assert.deepEqual(
            s.bNoMoreThanA,
            hits.length
              ? {
                  minTokens: String(hits[0]),
                  maxTokens: String(hits.at(-1)),
                  minPercentStep: steps[0],
                  maxPercentStep: steps.at(-1),
                }
              : null,
          );
        }
  }
});

test('cache retention handles zero reads, explicit free rates and missing input rates', () => {
  assert.equal(retention(load(usage), prices.A, prices.B, 1, 50), null);
  const r = load({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 13 });
  const free = { read: 0 };
  eq(() => retention(r, free, free, 1, 90), 'unpriced');
  assert.equal(retention(r, free, { ...free, input: 0 }, 1, 90).bUsd, '0');
  for (const p of [NaN, '0', 0.1, 101, -5, null]) eq(() => retention(r, free, free, 1, p), 'retain');
});

test('retention preserves separate writes and output and supports counts above safe integers', () => {
  const r = load({
    input_tokens: 2,
    output_tokens: 1,
    cache_read_input_tokens: 9007199254740991,
    cache_creation_input_tokens: 3,
  });
  const rate = { input: '0.000000001', read: '0', writeOther: '5', output: '1' };
  const p = retention(r, rate, rate, 1000000, 0);
  assert.equal(p.shiftedToInput, '9007199254740991000000');
  assert.equal(p.aUsd, '16.000000002');
  assert.equal(p.bUsd, '9007215.254740993');
  assert.equal(p.bNoMoreThanA.minTokens, p.originalReadTokens);
});

test('CLI retains the original output shape unless a cache scenario is requested', () => {
  const run = (...flags) =>
    spawnSync(
      process.execPath,
      ['receipt.cjs', 'examples/usage.jsonl', 'examples/rates.json', '1000', ...flags],
      { cwd: path.join(__dirname, '..'), encoding: 'utf8' },
    );
  const baseline = JSON.parse(run().stdout);
  assert.equal(Object.hasOwn(baseline, 'cacheScenario'), false);
  const { cacheScenario, ...rest } = JSON.parse(run('--retain=90').stdout);
  assert.deepEqual(rest, baseline);
  assert.equal(cacheScenario.bUsd, '64.75');
  for (const flags of [
    ['--retain=25', '--retain=90'],
    ['--retain'],
    ['--retain=0.01'],
    ['--retain=101'],
  ]) {
    const bad = run(...flags);
    assert.equal(bad.status, 2);
    assert.equal(JSON.parse(bad.stderr).error, 'retain');
  }
});

test('replay the three-line example, omit all identifying data', () => {
  const result = audit(sample('usage.jsonl'));
  assert.deepEqual([result.requests, result.rows, result.duplicates, result.missingIds], [2, 3, 1, 0]);
  const out = compare(result, prices.A, prices.B, 1000);
  assert.deepEqual([out.A.usd, out.B.usd, out.differenceBminusA], ['62.4', '58.3', '-4.1']);
  assert.deepEqual(
    out.A.items.map((i) => i.tokens),
    ['14000000', '30000000', '2800000'],
  );
  assert.doesNotMatch(JSON.stringify(out), /test-one|example-text|test-two/);
});
test('separate cache write and read counts already included in the input', () => {
  const result = audit(sample('writes.json'));
  assert.deepEqual(
    keys.map((k) => result.counts[k]),
    [1000n, 4000n, 1200n, 0n, 0n, 6000n, 1000n, 0n],
  );
  assert.equal(quote(result, prices.A).usd, '0.0332');
});
test('Messages adds cache reads and writes outside ordinary input', () => {
  const result = audit(sample('mixed-ttl.json'));
  assert.deepEqual(
    keys.map((k) => result.counts[k]),
    [1000n, 55000n, 900n, 3000n, 1000n, 0n, 0n, 0n],
  );
  assert.equal(quote(result, prices.A).usd, '0.0427');
  assert.equal(compare(result, prices.A, prices.B).differenceBminusA, '-0.015');
});
test('Chat Completions and compatible counters agree', () => {
  const base = {
    prompt_tokens: 17,
    completion_tokens: 3,
    prompt_cache_hit_tokens: 12,
    prompt_cache_miss_tokens: 5,
    completion_tokens_details: { reasoning_tokens: 1 },
  };
  const a = load(base);
  const b = load({
    prompt_tokens: 17,
    completion_tokens: 3,
    prompt_tokens_details: { cached_tokens: 12 },
  });
  assert.deepEqual(a, b);
  assert.equal(a.counts.input, 5n);
  assert.equal(a.counts.output, 3n);
  eq(() => load({ ...base, prompt_tokens_details: { cached_tokens: 4 } }), 'total', 1);
  eq(() => load({ ...base, prompt_cache_miss_tokens: 10 }), 'total', 1);
});
test('never assume a cache lifetime, require a price even for one token', () => {
  const result = load({ ...usage, cache_creation_input_tokens: 333 });
  assert.equal(result.counts.writeOther, 333n);
  eq(() => quote(result, prices.A), 'unpriced', 0);
  assert.equal(quote(result, { ...prices.A, writeOther: 0 }).usd, '0.000058');
});
test('duplicate normalized receipts can differ in incidental metadata', () => {
  assert.equal(
    load([
      { id: 'a', usage, ignored: 'a' },
      { id: 'a', usage, ignored: 'b' },
    ]).duplicates,
    1,
  );
  const rec = { id: 'r', usage };
  eq(() => load([rec, { ...rec, usage: { ...usage, output_tokens: 4 } }]), 'conflict', 2);
  eq(() => load([{ ...rec, model: 'a' }, rec]), 'mixed', 2);
  eq(() => load([rec, { ...rec, model: 'x' }]), 'mixed', 2);
});
test('multiple anonymous rows require explicit confirmation', () => {
  eq(() => load([usage, usage]), 'noid', 1);
  assert.equal(load([usage, usage], { distinct: true }).missingIds, 2);
  assert.equal(load([usage, usage], { distinct: true }).requests, 2);
});
test('read JSON lines, BOM, and blank lines with physical row numbers', () => {
  const line = JSON.stringify(usage);
  assert.equal(audit('\uFEFF' + line + '\r\n').requests, 1);
  eq(() => audit(line + '\n\n x'), 'json', 3);
  eq(
    () => audit('\n' + line + '\n\n {"input_tokens":-1,"output_tokens":4}', { distinct: true }),
    'count',
    4,
  );
  eq(() => audit(line + '\n\n' + JSON.stringify({ usage: [] }), { distinct: true }), 'record', 3);
});
const bad = [
  ['missing output', { input_tokens: 0 }, 'missing'],
  ['missing input', { output_tokens: 3 }, 'missing'],
  ['missing usage', { usage: null }, 'record'],
  ['null instead of a count', { ...usage, output_tokens: null }, 'count'],
  ['negative', { ...usage, input_tokens: -1 }, 'count'],
  ['fractional', { ...usage, input_tokens: 1.1 }, 'count'],
  ['string', { ...usage, output_tokens: '1' }, 'count'],
  ['non-safe', { ...usage, input_tokens: 2 ** 53 }, 'count'],
  ['boolean', { ...usage, input_tokens: true }, 'count'],
  ['array as details', { ...usage, input_tokens_details: [] }, 'record'],
  ['mixed provider fields', { ...usage, completion_tokens: 3 }, 'ambiguous'],
  [
    'ambiguous read fields',
    { ...usage, input_tokens_details: { cached_tokens: 2 }, cache_read_input_tokens: 3 },
    'ambiguous',
  ],
  ['excessive cache hits', { ...usage, input_tokens_details: { cached_tokens: 18 } }, 'overflow'],
  [
    'excessive combined writes',
    { ...usage, input_tokens_details: { cached_tokens: 12, cache_write_tokens: 6 } },
    'overflow',
  ],
  [
    'bad TTL total',
    { ...usage, cache_creation_input_tokens: 1, cache_creation: { ephemeral_1h_input_tokens: 2 } },
    'split',
  ],
  ['unknown TTL', { ...usage, cache_creation: { ephemeral_10h_input_tokens: 2 } }, 'unsupported'],
  [
    'bad Responses splits',
    {
      ...usage,
      input_tokens_details: { cache_write_tokens: 4, cache_write_tokens_details: { ttl_30m_tokens: 2 } },
    },
    'split',
  ],
  ['inconsistent total', { ...usage, total_tokens: 21 }, 'total'],
  ['reasoning already in output', { ...usage, output_tokens_details: { reasoning_tokens: 4 } }, 'total'],
  ['partial event', { type: 'message_delta', usage }, 'partial'],
  ['incomplete reply', { status: 'incomplete', usage }, 'partial'],
  ['stream chunk', { object: 'chat.completion.chunk', usage }, 'partial'],
  ['server fees', { ...usage, server_tool_use: { web_search_requests: 1 } }, 'unsupported'],
  ['non-text rates', { ...usage, input_tokens_details: { audio_tokens: 5 } }, 'unsupported'],
  ['custom priority', { usage, service_tier: 'priority' }, 'unsupported'],
  ['credentials in source', { usage, api_key: 'never-upload' }, 'secret'],
];
for (const [label, input, code] of bad) test('reject ' + label, () => eq(() => load(input), code));
test('handle zero and exact fractional amounts', () => {
  assert.equal(
    quote(load({ input_tokens: 1, output_tokens: 0 }), { input: '0.000000001' }).usd,
    '0.000000000000001',
  );
  assert.equal(quote(load({ input_tokens: 0, output_tokens: 0 }), {}).usd, '0');
  assert.equal(quote(load(usage), { input: '0', output: '0' }).usd, '0');
  assert.equal(
    quote(load({ input_tokens: Number.MAX_SAFE_INTEGER, output_tokens: 0 }), { input: 2 }, 1000000).usd,
    '18014398509481982',
  );
  const r = load(usage);
  for (const rate of ['1e6', '-1', '1,200', '0.0000000001', {}, 'NaN', '1a', '14.', '10000000'])
    eq(() => quote(r, { input: rate }), 'rate');
  for (const repeat of [0, 2.5, -4, 1000001, '2', NaN]) eq(() => quote(r, prices.A, repeat), 'repeat');
});
test('bounded input and redacted error text', () => {
  eq(() => audit(' '), 'empty');
  eq(() => audit('[]'), 'empty');
  eq(() => audit('!'), 'json');
  eq(() => audit('a'.repeat(maxSize + 1)), 'large');
  eq(() => audit('用'.repeat(1400000)), 'large');
  eq(() => load(new Array(20001).fill({})), 'rows');
  assert.throws(
    () => audit('{"sensitive_input":private}'),
    (e) => !e.message.includes('private'),
  );
});
test('exhaustive split conservation for small counts', () => {
  let pairs = 0;
  for (let input = 0; input <= 25; input++) {
    for (let read = 0; read <= input; read++) {
      for (let total = 0; total <= input - read; total++) {
        const w1 = total >> 1,
          w2 = total - w1;
        const o = load({
          input_tokens: input,
          output_tokens: 5,
          input_tokens_details: {
            cached_tokens: read,
            cache_write_tokens: total,
            cache_write_tokens_details: { ttl_30m_tokens: w1, ttl_12h_tokens: w2 },
          },
        });
        const c = load({
          input_tokens: input - read - total,
          output_tokens: 5,
          cache_read_input_tokens: read,
          cache_creation_input_tokens: total,
          cache_creation: { ephemeral_5m_input_tokens: w1, ephemeral_1h_input_tokens: w2 },
        });
        const uniform = Object.fromEntries(keys.map((k) => [k, 1]));
        assert.equal(quote(o, uniform).usd, quote(c, uniform).usd);
        assert.equal(
          o.counts.input + o.counts.read + o.counts.write30m + o.counts.write12h,
          BigInt(input),
        );
        pairs++;
      }
    }
  }
  assert.equal(pairs, 3276);
});
test('CLI accepts stdin and emits no input on a failed validation', () => {
  const run = (input) =>
    spawnSync(process.execPath, ['receipt.cjs', '-', 'examples/rates.json', '1000'], {
      cwd: path.join(__dirname, '..'),
      input,
      encoding: 'utf8',
    });
  const ok = run(sample('usage.jsonl'));
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).A.usd, '62.4');
  const bad = run('{"private":"SECRET_NOTE","usage":{"input_tokens":1}}');
  assert.equal(bad.status, 2);
  assert.equal(bad.stdout, '');
  assert.doesNotMatch(bad.stderr, /SECRET_NOTE/);
  assert.equal(JSON.parse(bad.stderr).error, 'missing');
});
