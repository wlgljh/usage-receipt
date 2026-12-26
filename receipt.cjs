#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const core = require('./src/ledger.js');

function main(argv) {
  const distinct = argv.includes('--distinct');
  const args = argv.filter((v) => v !== '--distinct');
  if (args.length === 1 && args[0] === '--help') {
    console.log(
      'node receipt.cjs usage.jsonl prices.json [repeat] [--distinct]\nUse - instead of a usage file for stdin. Only use --distinct if rows without IDs are separate requests.',
    );
    return;
  }
  if (args.length < 2 || args.length > 3) throw new core.Validation('arguments');
  const [source, pricing, times = '1'] = args;
  if (!/^[1-9][0-9]{0,6}$/.test(times)) throw new core.Validation('repeat');
  function read(file) {
    const stdin = file === '-' && file === source;
    if (!stdin && fs.statSync(file).size > core.maxSize) throw new core.Validation('large');
    const fd = stdin ? 0 : fs.openSync(file, 'r');
    try {
      const bytes = Buffer.alloc(core.maxSize + 1);
      let size = 0;
      while (size < bytes.length) {
        const n = fs.readSync(fd, bytes, size, bytes.length - size, null);
        if (!n) break;
        size += n;
      }
      if (size > core.maxSize) throw new core.Validation('large');
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size));
    } finally {
      if (!stdin) fs.closeSync(fd);
    }
  }
  if (pricing === '-') throw new core.Validation('arguments');
  const result = core.audit(read(source), { distinct });
  const prices = JSON.parse(read(pricing));
  if (!prices || typeof prices !== 'object') throw new core.Validation('rates');
  if (prices.model !== undefined && prices.model !== result.model)
    throw new core.Validation('mixed', 0, 'model');
  const report = core.compare(result, prices.A, prices.B, Number(times));
  console.log(JSON.stringify(report, null, 2));
}
try {
  main(process.argv.slice(2));
} catch (error) {
  const diagnostic =
    error instanceof core.Validation
      ? { error: error.code, row: error.row, field: error.field }
      : { error: error instanceof SyntaxError ? 'invalid_prices' : 'read_error' };
  process.stderr.write(JSON.stringify(diagnostic) + '\n');
  process.exitCode = 2;
}
