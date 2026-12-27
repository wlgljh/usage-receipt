#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const core = require('./src/ledger.js');

function main(argv) {
  const distinct = argv.includes('--distinct');
  const inclusive = argv.includes('--inclusive');
  const readings = argv.filter((v) => v.startsWith('--read-total='));
  if (
    readings.length > 1 ||
    argv.includes('--read-total') ||
    readings.some((v) => !/^--read-total=(?:0|[1-9][0-9]{0,20})$/.test(v))
  )
    throw new core.Validation('readTotal');
  const simulation = argv.filter((v) => v.startsWith('--retain='));
  if (
    simulation.length > 1 ||
    simulation.some((v) => !/^--retain=(?:0|[1-9]\d?|100)$/.test(v)) ||
    argv.includes('--retain')
  )
    throw new core.Validation('retain');
  const args = argv.filter(
    (v) =>
      v !== '--distinct' &&
      !v.startsWith('--retain=') &&
      v !== '--inclusive' &&
      !v.startsWith('--read-total='),
  );
  if (args.length === 1 && args[0] === '--help') {
    console.log(
      'node receipt.cjs usage.jsonl prices.json [repeat] [--distinct] [--retain=90] [--inclusive] [--read-total=9000]\nUse a JSON, JSONL, CSV or TSV file, or - for stdin.\nTabular: total_input or fresh_input with cache_read and output. See FORMAT.md. Only use --distinct if rows without IDs are separate requests.\nMissing reads give a range on inclusive inputs. --inclusive confirms that bare input_tokens already includes reads.\n--read-total=N supplies a conditional total, including reported reads, for ONE deduplicated batch.\n--retain=N simulates B retaining N% of a known or supplied count (whole number, 0 to 100).',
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
  const data = core.audit(read(source), { distinct });
  const result = readings.length ? core.setReadTotal(data, readings[0].split('=')[1], inclusive) : data;
  const prices = JSON.parse(read(pricing));
  if (!prices || typeof prices !== 'object') throw new core.Validation('rates');
  if (prices.model !== undefined && prices.model !== result.model)
    throw new core.Validation('mixed', 0, 'model');
  if (result.missing && simulation.length) throw new core.Validation('missingReads', result.missing.first[0]);
  const report = result.missing
    ? core.readWindow(result, prices.A, prices.B, Number(times), inclusive)
    : core.compare(result, prices.A, prices.B, Number(times));
  if (simulation.length) {
    report.cacheScenario = core.retention(
      result,
      prices.A,
      prices.B,
      Number(times),
      Number(simulation[0].split('=')[1]),
    );
  }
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
