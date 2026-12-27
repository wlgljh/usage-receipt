'use strict';
// The complete input to the brief is four switches. No calculator, DOM, file or URL data.
const AdapterFixture = (() => {
  const make = (json, included, dedup, en, audit) => {
    if (![json, included, dedup, en].every((v) => typeof v === 'boolean'))
      throw new TypeError('Fixed options only.');
    const tr = (zh, english) => (en ? english : zh);
    const rows = [
      ['A', 1000, 400, 100],
      ['A', 1000, 400, 100],
      ['B', 500, 100, 50],
    ];
    const csv = (head, data) =>
      [head, ...data].map((row) => row.slice(dedup ? 0 : 1).join(',')).join('\r\n') + '\r\n';
    const original = json
      ? rows.map(([ref, up, reuse, down]) =>
          JSON.stringify({ ...(dedup ? { ref } : {}), units: { up, reuse, down } })
        ).join('\n') + '\n'
      : csv(['ref', 'up', 'reuse', 'down'], rows);
    const standard = csv(
      ['id', included ? 'total_input' : 'fresh_input', 'cache_read', 'output', 'total_tokens'],
      rows.map(([ref, up, reuse, down]) => [ref, up, reuse, down, up + down + (included ? 0 : reuse)]),
    );
    // Run the same audit as the calculator, including the totals and duplicate checks.
    const { counts, requests, duplicates } = audit(standard, { distinct: !dedup });
    const { input, read, output } = counts;
    const total = input + read + output;
    const rawInput = input + (included ? read : 0n);
    const format = json ? 'JSONL' : 'CSV';
    const prefix = json ? 'units.' : '';
    const place = json
      ? tr('读 units 对象中的三个计数。', 'Read the three counters inside units.')
      : tr('按 UTF-8 读取带表头的逗号分隔文件。', 'Read a UTF-8 comma-separated file with a header.');
    const mapping = [
      included ? tr('up 已含 reuse，普通输入为 up − reuse。', 'up includes reuse. Fresh input is up minus reuse.')
        : tr('up 不含 reuse，普通输入就是 up。', 'up excludes reuse. Fresh input is up.'),
      tr('reuse 为缓存读取，down 为输出。本例没有缓存写入。', 'reuse counts cached input and down counts output. No cache writes in this example.'),
    ].join(en ? ' ' : '');
    const identity = dedup
      ? tr('相同 ref 和计数只算一次。同一 ref 的计数冲突时请停止并报告行号。',
          'Count identical repeats of ref once. If the counts disagree for a ref, stop and report the row number.')
      : tr('没有请求号。已确认每行独立计费，即使数字相同也保留。',
          'No request IDs. Each row is a distinct billed request, even if two rows have the same counts.');
    const expected = tr(
      '验收应得到 ' + requests + ' 次请求，去重 ' + duplicates + ' 行。普通输入 ' + input +
        '，缓存读取 ' + read + '，输出 ' + output + '，共 ' + total + ' 个 Token。',
      'Expect ' + requests + ' requests. ' + duplicates + (duplicates === 1 ? ' duplicate row removed. ' : ' duplicate rows removed. ') + input +
        ' fresh input + ' + read + ' cached input + ' + output + ' output = ' + total + ' tokens.',
    );
    const scope = tr('请评估一个将 ' + format + ' 转为标准 CSV 的本地解析器，附回归测试。请先确认报价和交付时间。',
      'Please quote a local ' + format + ' to CSV adapter with a regression test and an estimated delivery date.');
    const block = (name, txt) => '~~~' + name + '\n' + txt.replaceAll('\r\n','\n') + '~~~';
    const draft = [
      scope,
      tr('以下是单一文本模型的虚构样例，单位为 Token。', 'Synthetic usage for one text model, in tokens.'),
      block(json ? 'jsonl' : 'csv', original),
      place + (en ? ' ' : '') + mapping,
      identity,
      tr('转换后应保留三行。复算时按上述规则汇总。', 'Keep all three rows in the conversion. Apply the counting rule at audit time.'),
      block('csv', standard),
      expected,
    ].join('\n\n');
    return Object.freeze({ original, standard, draft, format, prefix, mapping, identity, expected,
      rawInput, included, dedup, input, read, output, total, requests, duplicates });
  };
  return Object.freeze({ make });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AdapterFixture;
