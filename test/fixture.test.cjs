'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { audit } = require('../src/ledger');
const { make } = require('../src/fixture');
const flags = [true, false];
for (const json of flags)
  for (const included of flags)
    for (const dedup of flags) {
      const name = [json ? 'nested JSONL' : 'CSV', included ? 'total' : 'fresh', dedup ? 'ID' : 'distinct'].join(' · ');
      test('fictional import · ' + name, () => {
        const zh = make(json, included, dedup, false, audit);
        const en = make(json, included, dedup, true, audit);
        // Independent expected totals. Never derive these from the calculator.
        const expected = included
          ? dedup ? [1000n, 500n, 150n, 1650n] : [1600n, 900n, 250n, 2750n]
          : dedup ? [1500n, 500n, 150n, 2150n] : [2500n, 900n, 250n, 3650n];
        assert.equal(en.original, zh.original);
        assert.equal(en.standard, zh.standard);
        assert.notEqual(en.draft, zh.draft);
        const lines = zh.original.trim().split(/\r?\n/);
        let head;
        if (!json) head = lines.shift().split(',');
        const converted = lines.map((row) => {
          const r = json ? JSON.parse(row) : Object.fromEntries(row.split(',').map((v, j) => [head[j], v]));
          const { up, reuse, down } = json ? r.units : r;
          assert.equal(Object.hasOwn(r, 'ref'), dedup);
          const amount = Number(up) + Number(down) + (included ? 0 : Number(reuse));
          return [...(dedup ? [r.ref] : []), up, reuse, down, amount].join(',');
        });
        assert.equal(lines.length, 3);
        assert.equal(lines[0], lines[1]);
        assert.equal(zh.standard.split('\r\n')[0],
          (dedup ? 'id,' : '') + (included ? 'total_input' : 'fresh_input') + ',cache_read,output,total_tokens');
        assert.deepEqual(zh.standard.trimEnd().split('\r\n').slice(1), converted);
        assert.equal(audit(zh.standard, { distinct: !dedup }).requests, dedup ? 2 : 3);
        // Source headers are deliberately not the calculator's own supported headers.
        assert.throws(() => audit(zh.original, { distinct: true }));
        if (!dedup) assert.throws(() => audit(zh.standard), { code: 'noid' });
        for (const s of [zh, en]) {
          assert.equal(s.requests, dedup ? 2 : 3);
          assert.equal(s.duplicates, dedup ? 1 : 0);
          assert.deepEqual([s.input, s.read, s.output, s.total], expected);
          assert.ok(s.draft.includes(s.expected));
          assert.ok(s.draft.includes(s.mapping));
          assert.ok(s.draft.includes(s.identity));
          assert.ok(s.draft.includes(s.original.replaceAll('\r\n','\n')));
          assert.ok(s.draft.includes(s.standard.replaceAll('\r\n','\n')));
          assert.ok(s.expected.includes(String(expected[3])));
          assert.doesNotMatch(s.draft, /http:|https:|@|<script|file:|[A-Z]:\\/);
        }
      });
    }
test('only boolean choices are accepted in a brief', () => {
  for (let index = 0; index < 4; index++) {
    const args = [false, false, true, true];
    args[index] = 'sensitive value';
    assert.throws(() => make(...args, audit), TypeError);
  }
});
