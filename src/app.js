'use strict';
const by = (id) => document.getElementById(id);
const labels = {
  skip: ['进入计算区', 'Skip to calculator'],
  how: ['算法说明', 'How it works'],
  title: ['同一份用量，两份报价', 'One workload, two rate cards'],
  intro: [
    '导入单一模型的文本用量，核对缓存读写和重复回执。',
    'Count cache reads, writes and duplicate receipts for one text model.',
  ],
  local: ['本地计算 · 不上传内容', 'Local calculations · No uploads'],
  source: ['用量记录', 'Usage records'],
  clear: ['清空', 'Clear'],
  file: ['打开文件', 'Open file'],
  demos: ['载入示例', 'Load example'],
  s0: ['示例 · 重复回执', 'Example · Duplicate IDs'],
  s1: ['示例 · Claude 混合写入', 'Example · Claude cache writes'],
  s2: ['示例 · OpenAI 缓存写入', 'Example · OpenAI cache writes'],
  s3: ['示例 · 分组价格快照', 'Example · Two published rates'],
  s4: ['示例 · CSV 表格', 'Example · CSV table'],
  s5: ['示例 · 未报告缓存读取', 'Example · Missing cache reads'],
  basisConsent: [
    '我确认未说明口径的 input_tokens 已包含缓存读取',
    'I confirm that input_tokens includes cache reads where the basis is unspecified',
  ],
  readTotal: ['整批缓存读取量（去重后，重复前）', 'Total cached tokens per batch, after deduplication'],
  backToRange: ['撤销试填', 'Undo test value'],
  resetReading: ['清除试填', 'Clear total'],
  windowTableHint: [
    '箭头左边按缓存读取最少计算，右边按读取最多计算。核对总价时请始终看同一侧。',
    'Left of each arrow uses the fewest reads, right uses the most. Compare costs on the same side.',
  ],
  qMissing: ['没有缓存读数，和明确写了零有什么区别？', 'How do missing reads differ from zero?'],
  aMissing: [
    '零表示这次没有读取。缺少读数时，如果输入量已包含缓存，就把扣除已知写入后的未拆分输入分别按全未命中、全命中计价。两份报价始终使用同一个读数。已知整批读取量时，填入包括已报告部分的合计。若读取在普通输入之外另计，请回到原始记录补齐。未报告的写入仍按没有写入处理，实际有写入时请补齐后再比较。',
    'Zero means no reads. For missing counts within total input, we price the unsplit tokens after known writes first as all fresh and then as all cached. Both cards use the same reading. A batch total includes the reported reads. If reads are separate, supply them in the original records. Omitted writes are still assumed absent. Include every billed write before comparing.',
  ],
  data: ['JSON、JSONL 或表格 · 仅需脱敏后的用量', 'JSON, JSONL or table · Redacted usage only'],
  sheetHelp: ['从表格粘贴 · 下载 CSV 模板', 'Paste a table or get a CSV template'],
  sheetHow: [
    '复制表头和数据行一起粘贴，或打开 UTF-8 CSV、TSV 文件。先看输入数字是否已包含缓存读写，再选对应模板。',
    'Paste cells with their headers or open a UTF-8 CSV or TSV. Pick the template that matches how the input tokens are counted.',
  ],
  inclusive: ['输入总量含缓存读写', 'Input includes cache reads and writes'],
  separate: ['普通输入不含缓存读写', 'Fresh input excludes all cache tokens'],
  headerAll: ['请求编号,输入总量,缓存读取,输出,总用量', 'id,total_input,cache_read,output,total_tokens'],
  headerFresh: ['请求编号,普通输入,缓存读取,输出,总用量', 'id,fresh_input,cache_read,output,total_tokens'],
  saveAll: ['下载输入总量模板 ↓', 'Get total-input CSV ↓'],
  saveFresh: ['下载普通输入模板 ↓', 'Get fresh-input CSV ↓'],
  sheetTip: [
    '两行示例都是 600 普通输入、400 缓存读取、100 输出。请替换示例行。编号按文本保存，保留前导零。总用量列可省略，保留它能交叉核对。',
    'Both examples mean 600 fresh, 400 cached and 100 output. Replace the sample row. Preserve IDs as text, including leading zeros. Keep the optional total to cross-check the counts.',
  ],
  sheetLimits: [
    '每行一次已完成的文本请求，整批限一个模型。没有读取时填 0。如有缓存写入，务必按下方字段说明增加对应列。未知列会报错。',
    'Use one completed text request per row and a single model. Enter 0 for no reads. Include every billed write using the extra columns below. Unrecognized columns stop the calculation.',
  ],
  sheetSpec: ['全部表头和写入时长 ↗', 'Columns and write durations ↗'],
  adapterInfo: [
    '报告问题、建议格式免费。单一格式的小型解析器定制参考价 39 元起，含回归用例，采用 AI 辅助开发。提交需求不产生订单。',
    'Bug reports and format suggestions are free. Small custom parsers for one format start at CNY 39 with tests and AI assistance. A request is not an order.',
  ],
  formatTitle: ['对照输入格式或说明适配需求', 'Compare formats or request an adapter'],
  formatCompare: [
    '下面两个虚构例子任选一个单独试算。每条都是 600 个普通输入、400 个缓存读取和 100 个输出 Token。',
    'Try either example on its own. Each has 600 fresh input tokens, 400 cache reads and 100 output tokens.',
  ],
  formatAdvice: [
    '第一条的输入总量含缓存读取，第二条分开计数。请先核对原始字段的含义，保留实际计费项。',
    'The first input count includes cache reads. The second excludes them. Check field definitions and keep all billed items.',
  ],
  formatRequest: ['在 GitHub 说明适配需求', 'Request a format on GitHub'],
  formatPrivacy: [
    '表单在新标签页打开，不带入输入内容。讨论公开，请只写虚构样例。',
    'The public form opens in a new tab without your input. Use invented examples only.',
  ],
  limits: [
    '最多 4 MiB、2 万条。请勿粘贴密钥或对话。',
    'Up to 4 MiB or 20,000 rows. Omit keys and conversations.',
  ],
  distinct: ['确认每条无编号记录均为独立请求', 'Count each row without an ID as a separate request'],
  repeat: ['按整批用量重复', 'Repeat this batch'],
  times: ['次', 'times'],
  result: ['费用对比', 'Cost comparison'],
  download: ['导出汇总', 'Export JSON'],
  cacheLink: ['试算缓存命中变化的影响', 'What if B gets fewer cache hits?'],
  scenario: ['缓存变化试算', 'Cache sensitivity'],
  fullCache: ['恢复全部命中', 'Restore all hits'],
  scenarioNote: [
    '保持 A 不变。B 丢失的缓存读取改按普通输入计费，写入和输出不变。保留量向下取整到整个 Token。试算单独列出，原始对比保持不变。',
    'Keep A fixed. On B, lost reads become fresh input. Writes and output stay fixed. Retained tokens round down to whole tokens. The comparison above stays unchanged.',
  ],
  keep: ['B 保留原缓存读取量的比例', 'Share of existing cache reads kept on B'],
  rates: ['单价与明细', 'Rates and totals'],
  flip: ['互换 A 与 B', 'Swap A and B'],
  units: [
    '填写每百万 Token 的美元单价。明细显示整批重复后的用量。',
    'Enter USD per million tokens. Quantities include repeats.',
  ],
  sum: ['合计', 'Total'],
  bucket: ['计费项', 'Charge'],
  rateA: ['A 单价', 'A rate'],
  rateB: ['B 单价', 'B rate'],
  costA: ['A 小计', 'A cost'],
  costB: ['B 小计', 'B cost'],
  caveat: [
    '仅估算文本 Token。未计入阶梯价、批处理折扣、工具费、税费、最低扣费或平台舍入。',
    'Text token estimate only. Tiers, batch discounts, tools, taxes, minimum charges and provider rounding are excluded.',
  ],
  q1: ['缓存命中会再算一次输入吗？', 'Are cache hits billed again as fresh input?'],
  a1: [
    'OpenAI 的输入总数已包含缓存读取和单独计费的写入，先扣除这两项再算普通输入。Claude Messages 的普通输入已经独立，另加缓存读取、5 分钟写入和 1 小时写入。输出中的推理 Token 不重复相加。',
    'For OpenAI, subtract cached reads and separately charged writes from total input before pricing fresh input. Claude Messages reports fresh input separately from cache reads, 5‑minute writes and 1‑hour writes. Reasoning tokens already included in output are counted once.',
  ],
  q2: ['哪些记录可以一起计算？', 'Which records can I combine?'],
  a2: [
    '可粘贴一条最终用量、JSON 数组、每行一个 JSON 对象或带表头的 CSV、TSV。每份文件只放一个模型，所有记录必须使用相同的计费规则。相同 ID 和用量仅计一次。重复 ID 用量冲突、总数不符或缺失单价时停止估算。不要导入流式增量、音视频、工具或优惠套餐账单。',
    'Use final usage objects, a JSON array, one JSON object per line or a CSV or TSV with headers. Keep one model and one billing policy in a batch. Matching IDs with equal usage count once. Conflicting IDs, inconsistent totals or missing rates block the estimate. Leave out partial streams, media, tools and special plans.',
  ],
  q3: ['导出会包含哪些数据？', 'What does the export contain?'],
  a3: [
    '汇总含记录数、请求数、去重数、重复倍数、用量、单价、费用和差额。缺数时导出两端账单与分界，试填时记录假设。缓存试算可用时另附当前模拟值和持平条件。不会写入请求编号、原始文本、模型名或文件路径。单价和汇总也可能敏感，分享前请检查。页面不保存输入，离开前可点清空。',
    'The report contains counts, repeats, charge categories, rates, costs and the difference. Missing reads produce endpoint bills and ranges or a labeled assumption. When available, it includes the cache scenario and break-even range. It omits request IDs, source text, model names and file paths. Totals and rates can still be sensitive. Review before sharing. The app does not store inputs. Clear them before leaving.',
  ],
  q4: ['示例单价从哪里来？', 'Where do the sample rates come from?'],
  a4: [
    '除第四组以外，示例价格均为虚构。第四组由维护者从关联服务飞梁 API 的公开价目中选取，记录时间为 2026 年 12 月 26 日。美元标记表示站内额度，使用合成用量展示算法。分组能力可能不同，价格会变化。飞梁不向中国大陆境内用户提供服务，其他地区以其服务地区说明为准。以下链接会在新标签页打开。',
    'All but the fourth example use fictional rates. The fourth uses synthetic usage and a 26 Dec 2026 snapshot from TokenLynk, a service affiliated with this project. USD there denotes account credits. Rates change and groups may differ in capability. TokenLynk does not serve users in mainland China. Check regional restrictions. These links open a new tab.',
  ],
  feed: ['公开报价 JSON', 'Public rates JSON'],
  region: ['服务地区说明', 'Supported regions'],
  offline: ['离线版', 'Offline release'],
  input: ['普通输入', 'Fresh input'],
  read: ['缓存读取', 'Cache read'],
  output: ['输出', 'Output'],
  write5m: ['写入 5 分钟', 'Write 5 min'],
  write1h: ['写入 1 小时', 'Write 1 hour'],
  write30m: ['写入 30 分钟', 'Write 30 min'],
  write12h: ['写入 12 小时', 'Write 12 hours'],
  writeOther: ['写入时长未知', 'Unknown write TTL'],
  error_empty: ['粘贴用量或选择示例。', 'Paste usage or choose an example.'],
  error_large: ['文件超过 4 MiB，请拆分后再试。', 'Split the file into parts of 4 MiB or less.'],
  error_rows: ['记录数超过 20,000，请拆分。', 'Split the file into batches of at most 20,000.'],
  error_secret: [
    '检测到可能的凭据，输入已清空。请先移除凭据。',
    'Possible credential detected. Input cleared. Remove credentials first.',
  ],
  error_json: [
    '请检查 JSON 语法，JSONL 每行放一个完整对象。',
    'Check JSON syntax. Use one complete object per JSONL line.',
  ],
  error_tableSyntax: [
    '请检查引号、分隔符和行长。每条记录限一行。',
    'Check delimiters, quotes and line length. Use one physical line per row.',
  ],
  error_tableColumns: [
    '存在未知、空白或重复的表头。请对照下方模板确认全部计费项。',
    'Unknown, blank or repeated header. Check every billed item against the templates below.',
  ],
  error_tableWidth: ['该行的列数与表头不一致。', 'Column count does not match the header.'],
  error_tableBasis: [
    '输入总量和普通输入只保留一列，按实际计数方式选择。',
    'Choose exactly one input column, total_input or fresh_input.',
  ],
  error_tableRequired: [
    '缺少必要列。没有缓存读取时仍须填写 0。',
    'Required column missing. Enter 0 if there are no cache reads.',
  ],
  error_tableEmpty: ['表头下至少需要一条用量记录。', 'Add at least one record below the header.'],
  error_record: ['格式无法识别。请使用最终回执或 usage 对象。', 'Use a final response or a usage object.'],
  error_partial: [
    '不支持增量或未完成的回执。',
    'Streaming chunks and incomplete responses are not supported.',
  ],
  error_unsupported: [
    '这条用量涉及不支持的计费项，请单独核对。',
    'This record includes unsupported charges. Review separately.',
  ],
  error_missing: ['缺少必要的用量字段。', 'A required token count is missing.'],
  error_count: ['用量必须是非负安全整数。', 'Use nonnegative safe integers for token counts.'],
  error_split: ['写入总数和各缓存时长的小计不符。', 'Write subtotals do not match the aggregate.'],
  error_overflow: ['缓存读写量超过了输入总数。', 'Cache reads and writes exceed total input.'],
  error_total: ['用量明细与总数不符。', 'Usage details disagree with the total.'],
  error_ambiguous: ['发现两种互相冲突的用量格式。', 'The record mixes incompatible usage formats.'],
  error_mixed: [
    '请按模型分别导入，并统一填写或省略模型名。',
    'Use one model per batch. Include model names on every row or on none.',
  ],
  error_noid: [
    '存在无编号记录，请补充 ID 或确认互不重复。',
    'Some IDs are missing. Add IDs or confirm that these are distinct requests.',
  ],
  error_conflict: [
    '同一编号出现不同用量。请核对原始回执。',
    'One ID has conflicting usage. Check the original receipts.',
  ],
  error_rate: [
    '单价为非负数，最多 7 位整数和 9 位小数。',
    'Enter a nonnegative rate with up to 7 integer and 9 fractional digits.',
  ],
  error_unpriced: ['缺少单价。免费项目请明确填写 0。', 'Missing rate. Enter 0 only for a free item.'],
  error_repeat: ['次数须为 1 至 1,000,000 的整数。', 'Enter a whole number from 1 to 1,000,000.'],
  error_file: ['文件读取失败。请使用 UTF-8 文本。', 'File read failed. Use UTF-8 text.'],
  error_default: ['无法完成计算，请检查输入。', 'Unable to calculate. Check the input.'],
};
const initial = /^#(zh|en)(\/csv|\/missing|\/brief)?$/.exec(location.hash);
const replay = /^#(zh|en)\/verify\/(csv|jsonl)\/(total|fresh)\/(id|rows)$/.exec(location.hash);
const locale = initial || replay;
let en = locale ? locale[1] === 'en' : !navigator.language?.toLowerCase().startsWith('zh');
let current = null,
  priced = null,
  windowReport = null,
  report = null,
  scenario = null,
  pageError = null,
  fileIssue = '',
  sample = null,
  custom = false,
  reversed = false,
  revision = 0;
let rates, lastManualModel;
const palette = {
  input: '#9cbaff',
  read: '#64e6cb',
  output: '#ffc57b',
  write5m: '#dbb3fe',
  write1h: '#fc9fab',
  write30m: '#b3e88c',
  write12h: '#ff9f6b',
  writeOther: '#f6faff',
};
const t = (str) => labels[str]?.[en ? 1 : 0] || str;
const say = (cn, english) => (en ? english : cn);
const node = (tag, text = '', cls = '') => {
  const v = document.createElement(tag);
  v.textContent = text;
  if (cls) v.className = cls;
  return v;
};
const group = (n) => BigInt(n).toLocaleString('en-US');
function show(el, text = '') {
  el.textContent = text;
  el.hidden = !text;
}
function flag(el, b) {
  if (b) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
}
function errorText(e) {
  const row = e.row ? say('第 ' + e.row + ' 行 · ', 'Row ' + e.row + ' · ') : '';
  return (
    row +
    t(labels['error_' + e.code] ? 'error_' + e.code : 'error_default') +
    (e.field ? ' (' + e.field + ')' : '')
  );
}
function usd(v) {
  const [whole, digits = ''] = v.replace('-', '').split('.');
  const sign = v.startsWith('-') ? '−' : '';
  const d = digits.padEnd(2, '0');
  return sign + '$' + group(whole) + '.' + d;
}
function percent(part, total) {
  const x = (Number(part) / Number(total)) * 100;
  if (!Number.isFinite(x)) return '';
  if (x > 0 && x < 0.01) return '<0.01%';
  return x.toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%';
}
function legend(keys) {
  by('legend').replaceChildren();
  for (const key of keys) {
    const span = node('span'),
      i = node('i');
    i.style.backgroundColor = palette[key];
    span.append(i, t(key));
    by('legend').append(span);
  }
}
function totals(data) {
  by('chart').replaceChildren();
  const max = Math.max(Number(data.A.usd), Number(data.B.usd));
  for (const key of ['A', 'B']) {
    const bill = node('div', '', 'bill');
    bill.append(node('b', say('报价 ' + key, 'Rate card ' + key)), node('span', usd(data[key].usd)));
    const bar = node('div', '', 'track');
    for (const item of data[key].items) {
      if (item.usd === '0') continue;
      const i = node('i');
      i.style.width = (max ? (100 * Number(item.usd)) / max : 0) + '%';
      i.style.backgroundColor = palette[item.kind];
      bar.append(i);
    }
    by('chart').append(bill, bar);
  }
  legend(data.A.items.map((it) => it.kind));
}
function explainRates() {
  let note;
  if (custom)
    note = say(
      '当前为手动报价。请按自己的合同或价目表核对两列单价。',
      'Custom rates. Verify both columns against the relevant price sheets.',
    );
  else if (sample === 3) {
    const a = demo.snapshot[reversed ? 'B' : 'A'].group,
      b = demo.snapshot[reversed ? 'A' : 'B'].group;
    note = say(
      '飞梁公开快照 · 2026-12-26 · A ' +
        a +
        ' / B ' +
        b +
        '。美元标记为站内额度，未作套餐等价假设。服务地区限制见下方说明。',
      'TokenLynk snapshot · 26 Dec 2026 · A ' +
        a +
        ' / B ' +
        b +
        '. USD denotes account credits. Groups can differ. Regional restrictions below.',
    );
  } else
    note = say(
      '演示单价为虚构数值，可直接修改。',
      'These are fictional example rates. Edit them to use your own prices.',
    );
  by('pricingNote').textContent = note;
  by('mode').textContent = sample !== null ? say('示例用量', 'Sample data') : say('已导入', 'Your data');
  if (!by('data').value) by('mode').textContent = say('待导入', 'No data');
}

function drawFields() {
  by('items').replaceChildren();
  for (const key of Receipt.keys) {
    if (!['input', 'read', 'output'].includes(key) && !current?.counts[key]) continue;
    const row = node('div', '', 'line');
    const name = node('div', '', 'rowName'),
      i = node('i');
    i.style.backgroundColor = palette[key];
    i.setAttribute('aria-hidden', 'true');
    name.append(i, t(key));
    const quantity = node('span', '—', 'quantity');
    quantity.id = 'n-' + key;
    row.append(name, quantity);
    for (const side of ['A', 'B']) {
      const label = node('label', '', 'price' + side),
        input = node('input');
      const caption = t('rate' + side);
      label.append(node('span', caption));
      input.id = side + '-' + key;
      input.autocomplete = 'off';
      input.inputMode = 'decimal';
      input.maxLength = 17;
      input.setAttribute('aria-label', t(key) + ' · ' + caption);
      input.setAttribute('aria-describedby', 'priceError units');
      input.value = rates[side][key] ?? '';
      input.placeholder = current?.counts[key] ? say('请输入', 'Rate') : '—';
      input.addEventListener('input', () => {
        custom = true;
        rates[side][key] = input.value;
        render();
      });
      // Native input controls can clip long prices on paper.
      const printRate = node('span', '—', 'printRate');
      printRate.id = 'p-' + side + '-' + key;
      printRate.setAttribute('aria-hidden', 'true');
      label.append(input, printRate);
      const cost = node('div', '', 'money');
      const part = node('span', '—');
      part.id = 'm-' + side + '-' + key;
      cost.append(node('span', t('cost' + side), 'cellLabel'), part);
      row.append(label, cost);
    }
    by('items').append(row);
  }
}
function retentionMessage(s) {
  const bounds = s.bNoMoreThanA;
  if (!bounds) return say('无论保留多少，B 都更贵。', 'B costs more at every retention level.');
  if (bounds.minTokens !== '0') {
    const n = group(bounds.minTokens),
      step = bounds.minPercentStep + '%';
    return say(
      'B 至少保留 ' + n + ' 个缓存 Token 才不比 A 贵。滑块从 ' + step + ' 起满足条件。',
      'B needs at least ' +
        n +
        ' cached tokens to match or beat A. The first qualifying step is ' +
        step +
        '.',
    );
  }
  if (bounds.maxTokens !== s.originalReadTokens) {
    const n = group(bounds.maxTokens),
      step = bounds.maxPercentStep + '%';
    return say(
      'B 的读取价高于普通输入价。最多保留 ' + n + ' 个缓存 Token 时，B 不比 A 贵。滑块上限为 ' + step + '。',
      'Reads cost more than fresh input on B. B matches or beats A up to ' +
        n +
        ' cached tokens. The last qualifying step is ' +
        step +
        '.',
    );
  }
  return say('无论保留多少，B 都不比 A 贵。', 'B matches or beats A at every retention level.');
}

function simulate() {
  scenario = null;
  const visible = !!report && priced.counts.read > 0n;
  by('cacheLink').hidden = by('cacheScenario').hidden = !visible;
  show(by('scenarioWarning'));
  if (visible) {
    try {
      scenario = Receipt.retention(priced, rates.A, rates.B, report.A.repeat, Number(by('keep').value));
    } catch (error) {
      // A fully cached batch can be quoted without a fresh input price.
      if (!(error instanceof Receipt.Validation) || error.field !== 'input') throw error;
      show(
        by('scenarioWarning'),
        say(
          '本批没有普通输入。请在上方填写 B 的有效普通输入单价，再试算缓存减少的费用。',
          'Enter a valid fresh input rate for B above to price lost reads in this batch.',
        ),
      );
    }
  }
  by('simulation').hidden = by('fullCache').hidden = !scenario;
  if (!scenario) {
    for (const id of ['cacheThreshold', 'cacheAmounts', 'cacheTransfer', 'cacheDifference'])
      by(id).textContent = '';
    return;
  }
  const s = scenario;
  by('keepValue').textContent = s.percent + '%';
  by('keep').setAttribute('aria-valuetext', s.percent + '%');
  by('cacheThreshold').textContent = retentionMessage(s);
  by('cacheAmounts').textContent = 'A  ' + usd(s.aUsd) + '   ·   B  ' + usd(s.bUsd);
  const diff = s.differenceBminusA;
  const less = diff.startsWith('-');
  const cost = usd(less ? diff.slice(1) : diff);
  by('cacheDifference').textContent =
    diff === '0'
      ? say('两份报价持平', 'Both cost the same')
      : say(less ? 'B 少花 ' : 'B 多花 ', less ? 'B costs less by ' : 'B costs more by ') + cost;
  by('cacheDifference').classList.toggle('more', diff !== '0' && !less);
  const kept = group(s.retainedReadTokens),
    shifted = group(s.shiftedToInput);
  by('cacheTransfer').textContent = say(
    '保留 ' + kept + ' 个缓存 Token，另有 ' + shifted + ' 个转为普通输入。',
    'Tokens still cached · ' + kept + '   /   Moved to fresh input · ' + shifted,
  );
}

function tableCheck() {
  const visible = Boolean(current?.tableBasis);
  by('tableCheck').hidden = !visible;
  by('basis').textContent = '';
  by('equation').textContent = '';
  if (!visible) return;
  const totalFirst = current.tableBasis === 'total_input';
  const v = current.counts;
  const writes = v.write5m + v.write1h + v.write30m + v.write12h + v.writeOther;
  const fresh = group(v.input),
    reads = group(v.read),
    write = group(writes);
  const total = group(v.input + v.read + writes);
  by('basis').textContent =
    t(totalFirst ? 'inclusive' : 'separate') +
    ' · ' +
    (current.checkedTotals
      ? say('各行合计一致', 'Row totals match')
      : say('未附合计列', 'No totals supplied'));
  const eq = totalFirst
    ? say('普通输入 = ', 'Fresh input = ') + total + ' − ' + reads + ' − ' + write + ' = ' + fresh
    : say('输入总量 = ', 'Total input = ') + fresh + ' + ' + reads + ' + ' + write + ' = ' + total;
  by('equation').textContent = eq + say('（去重后，未重复）', ' (deduplicated, before repeats)');
}

function clearReading() {
  by('inclusive').checked = false;
  by('readTotal').value = '';
}
function useReading(value, focus) {
  by('readTotal').value = String(value);
  by('keep').value = '100';
  render();
  if (focus) by(focus).focus();
}
function readingState() {
  const m = current?.missing;
  const field = by('readTotal');
  by('missingPanel').hidden = !m;
  flag(field, false);
  show(by('missingError'));
  if (!m) {
    for (const id of ['missingLabel', 'missingHint', 'lowReading', 'highReading']) by(id).textContent = '';
    field.placeholder = '';
    return '';
  }
  const inclusive = by('inclusive').checked;
  const { minimum, maximum, basis } = Receipt.readLimits(current, inclusive);
  const bounded = maximum !== null;
  const lo = group(minimum);
  const rows = m.first.map(group).join(say('、', ', '));
  by('missingLabel').textContent = say(
    '第 ' + rows + ' 行' + (m.rows > 3 ? '等 ' + group(m.rows) + ' 条记录' : '') + '缺少缓存读取量',
    'Missing reads in ' +
      (m.rows === 1 ? 'row ' : 'rows ') +
      rows +
      (m.rows > 3 ? ' and ' + group(m.rows - 3) + ' more' : ''),
  );
  by('basisConsent').hidden = basis !== 'unspecified';
  const bounds = bounded ? lo + '–' + group(maximum) : lo;
  const known = say('已报告 ' + lo + ' 个。', 'Reported reads · ' + lo + '. ');
  const explanation =
    basis === 'separate'
      ? say(
          '有记录把缓存另计，无法从普通输入推断上限。请补齐原始 cache_read_input_tokens，或仅试算缺项为零。',
          'Some reads are billed separately. Fill in cache_read_input_tokens in the source or try zero additional reads.',
        )
      : say(
          '请先核对 input_tokens 是否含缓存。若分开计数，请在原始记录补齐 cache_read_input_tokens。',
          'Check whether input_tokens includes reads. If separate, add cache_read_input_tokens to the source.',
        );
  by('missingHint').textContent =
    known +
    (bounded
      ? say(
          '另有 ' + group(m.capacity) + ' 个输入尚未拆分。留空看范围，或填入 ' + bounds + ' 之间的整数试算。',
          group(m.capacity) +
            ' input tokens remain unsplit. Leave blank for a range or enter a whole number from ' +
            lo +
            ' to ' +
            group(maximum) +
            '.',
        )
      : explanation);
  field.placeholder = bounded ? bounds : say('仅支持试填 ', 'Only ') + lo;
  by('lowReading').textContent = bounded
    ? say('最少 ', 'Min ') + lo
    : say('假设缺项为零 · ', 'Try no extra reads · ') + lo;
  by('highReading').hidden = !bounded || maximum === minimum;
  by('highReading').textContent = bounded
    ? say('最多 ', 'Max ') + group(maximum)
    : say('无已知上限', 'No known maximum');
  by('resetReading').hidden = field.value === '';
  if (field.value === '') return bounded ? '' : explanation;
  try {
    priced = Receipt.setReadTotal(current, field.value.trim(), inclusive);
    return '';
  } catch (error) {
    if (!(error instanceof Receipt.Validation)) throw error;
    const message = bounded
      ? say(
          '请填写 ' + bounds + ' 之间的整数，不含逗号或前导零。',
          'Enter a whole number in ' + bounds + ' without commas or leading zeros.',
        )
      : say('当前只能假设缺项为零，整批读取量为 ', 'Only zero additional reads can be assumed here. Use ') +
        lo +
        say('。', '.');
    flag(field, true);
    show(by('missingError'), message);
    return message;
  }
}

function paired(a, b) {
  return a === b ? a : a + ' → ' + b;
}
function tableCost(side, key) {
  const price = (r) => usd(key ? r[side].items.find((it) => it.kind === key)?.usd || '0' : r[side].usd);
  if (report) return price(report);
  if (windowReport) return paired(price(windowReport.low), price(windowReport.high));
  return '—';
}
function showWindow() {
  by('windowResult').hidden = !windowReport;
  by('windowBands').replaceChildren();
  by('windowBills').replaceChildren();
  by('windowTitle').textContent = by('windowHint').textContent = '';
  if (!windowReport) return;
  const { low, high, bands } = windowReport;
  const comparison = (winner) =>
    winner === 'equal' ? say('同价', 'Equal cost') : winner + say(' 更便宜', ' costs less');
  if (bands.length === 1) {
    const winner = bands[0].cheaper;
    by('windowTitle').textContent =
      winner === 'equal'
        ? say('所有读数下两家都同价', 'Equal cost at every reading')
        : say('所有读数下 ' + winner + ' 都更便宜', winner + ' costs less at every reading');
  } else {
    const tie = bands.find((b) => b.cheaper === 'equal');
    const bound = group((tie || bands[1]).from);
    const winner = bands[1].cheaper;
    by('windowTitle').textContent = tie
      ? say('每批读取 ' + bound + ' 个时同价', 'Equal at ' + bound + ' reads per batch')
      : say('从 ' + bound + ' 个起，' + winner + ' 更便宜', winner + ' costs less from ' + bound + ' reads');
  }
  by('windowHint').textContent = say(
    '每批缓存读取量 · 选择一行试算',
    'Cached tokens per batch · Select a value to test',
  );
  const verdicts = [];
  for (const [i, band] of bands.entries()) {
    const from = group(band.from),
      through = group(band.through);
    const step = i === 0 && bands.length > 1 ? band.through : band.from;
    const label = from === through ? from : from + '–' + through;
    const verdict = comparison(band.cheaper);
    verdicts.push(label + ' ' + verdict);
    const btn = node('button');
    btn.type = 'button';
    const line = node('span', '', 'bandInfo');
    line.append(node('b', label), node('span', verdict));
    const action = say('试算 ', 'Try ') + group(step);
    btn.append(line, node('span', action + ' ↗', 'bandTry'));
    btn.setAttribute('aria-label', label + ' · ' + verdict + ' · ' + action);
    btn.addEventListener('click', () => useReading(step, 'backToRange'));
    by('windowBands').append(btn);
  }
  const per = group(windowReport.repeat);
  by('windowBills').append(
    node('strong', say('两端的总费用 · 重复 ' + per + ' 次', 'Endpoint costs · ' + per + '× batch')),
  );
  for (const end of [low, high]) {
    const line = node('div', '', 'edgeBill');
    line.append(
      node(
        'span',
        group(end.cacheAssumption.totalPerBatch) +
          say(' 读取', end.cacheAssumption.totalPerBatch === '1' ? ' read' : ' reads'),
      ),
      node('b', 'A ' + usd(end.A.usd)),
      node('b', 'B ' + usd(end.B.usd)),
    );
    by('windowBills').append(line);
  }
  const qualifier = low.cacheAssumption.assumedInclusive
    ? say('已假设输入包含缓存。', 'Assuming input includes cache reads. ')
    : '';
  by('project').textContent =
    qualifier +
    say(
      '两列使用相同读数。导出含分界及两端费用。',
      'Both cards use the same count. Export includes ranges and endpoint totals.',
    );
  by('announce').textContent = by('windowTitle').textContent + ' · ' + verdicts.join(' · ');
}

function render() {
  report = windowReport = null;
  priced = current;
  explainRates();
  tableCheck();
  const rawRepeat = by('repeat').value.trim();
  const repeats = /^[1-9][0-9]{0,6}$/.test(rawRepeat) ? Number(rawRepeat) : 0;
  const validRepeat = repeats >= 1 && repeats <= 1000000;
  const count = BigInt(validRepeat ? repeats : 0);
  flag(by('repeat'), !validRepeat);
  show(by('repeatError'), validRepeat ? '' : t('error_repeat'));
  show(by('inputError'), pageError ? errorText(pageError) : '');
  const help = by('formatHelp');
  help.hidden = !['record', 'missing', 'ambiguous', 'unsupported'].includes(pageError?.code);
  if (help.hidden) help.open = false;
  flag(by('data'), !!pageError && pageError.code !== 'empty');
  const qty = (n, s) => group(n) + ' ' + s + (n === 1 ? '' : 's');
  by('summary').textContent = current
    ? say(
        group(current.requests) +
          ' 次请求 · 去重 ' +
          group(current.duplicates) +
          ' 条 · 无编号 ' +
          group(current.missingIds) +
          ' 条',
        qty(current.requests, 'request') +
          ' · ' +
          qty(current.duplicates, 'duplicate') +
          ' · ' +
          group(current.missingIds) +
          ' without IDs',
      )
    : '';
  const readingError = readingState();
  const valid = !!current && validRepeat && !readingError;
  const range = valid && !!priced.missing;
  const capacity = range ? priced.missing.capacity : 0n;
  by('windowTableHint').hidden = !range;
  if (range) by('mode').textContent += say(' · 范围', ' · Range');
  if (priced?.cacheAssumption) by('mode').textContent += say(' · 假设', ' · Assumed');
  const problems = [];
  for (const key of Receipt.keys) {
    const n = by('n-' + key);
    if (!n) continue;
    const known = valid ? priced.counts[key] : 0n;
    const low = key === 'input' ? known + capacity : known;
    const high = key === 'read' ? known + capacity : known;
    n.textContent = valid ? paired(group(count * low), group(count * high)) : '—';
    for (const side of ['A', 'B']) {
      const el = by(side + '-' + key);
      flag(el, false);
      el.placeholder = low || high ? say('请输入', 'Rate') : '—';
      if (low || high) {
        try {
          Receipt.parseRate(rates[side][key], key);
        } catch (e) {
          flag(el, true);
          problems.push(t('rate' + side) + ' · ' + t(key) + ' · ' + t('error_' + e.code));
        }
      }
    }
  }
  show(
    by('priceError'),
    problems.length
      ? problems[0] +
          (problems.length > 1
            ? say('（共 ' + problems.length + ' 处）', ' (' + problems.length + ' fields)')
            : '')
      : '',
  );
  if (valid && !problems.length) {
    if (range) windowReport = Receipt.readWindow(priced, rates.A, rates.B, repeats, by('inclusive').checked);
    else report = Receipt.compare(priced, rates.A, rates.B, repeats);
  }
  by('tokens').textContent = valid
    ? group(Object.values(priced.counts).reduce((s, n) => s + n, capacity) * count)
    : '—';
  show(by('verifyResult'), valid && sample === replaySample
    ? say('转换样例 · ', 'Converted example · ') +
      (repeats === 1 ? '' : group(replayChoice.total) + ' × ' + group(repeats) + ' = ') +
      by('tokens').textContent + ' Tokens'
    : '');
  for (const side of ['A', 'B']) {
    by('sum' + side).textContent = side + '  ' + tableCost(side);
    for (const key of Receipt.keys) {
      const cell = by('m-' + side + '-' + key);
      if (!cell) continue;
      cell.textContent = tableCost(side, key);
      const price = (r) => r?.[side].items.find((item) => item.kind === key)?.usdPerMillion;
      by('p-' + side + '-' + key).textContent =
        price(report) ?? price(windowReport?.low) ?? price(windowReport?.high) ?? '—';
    }
  }
  by('ready').hidden = !report;
  by('download').disabled = !report && !windowReport;
  by('backToRange').hidden = !report?.cacheAssumption;
  show(by('hold'));
  simulate();
  showWindow();
  if (!report) {
    for (const id of ['delta', 'savings', 'chart', 'legend']) by(id).replaceChildren();
    if (windowReport) return;
    const reason = pageError
      ? errorText(pageError)
      : !validRepeat
        ? t('error_repeat')
        : readingError || problems[0];
    show(by('hold'), reason);
    by('project').textContent = say(
      '补齐用量和单价后再出汇总。',
      'Check usage and rates to enable the report.',
    );
    by('announce').textContent = reason;
    return;
  }
  totals(report);
  const diff = report.differenceBminusA;
  const more = Number(diff) > 0;
  const amount = diff === '0' ? usd('0') : (more ? '+' : '') + usd(diff);
  by('delta').textContent = amount;
  by('delta').classList.toggle('long', amount.length > 11);
  by('delta').classList.toggle('more', more);
  const pct = report.A.usd === '0' ? '' : percent(Math.abs(Number(diff)), report.A.usd);
  const rel =
    diff === '0'
      ? say('两份报价相同', 'Both rates produce the same total')
      : more
        ? say('B 比 A 多支出', 'B costs more than A')
        : say('B 比 A 少支出', 'B costs less than A');
  by('savings').textContent = rel + (pct ? ' · ' + pct : '');
  const requests = group(BigInt(current.requests) * count);
  const condition = report.cacheAssumption
    ? (report.cacheAssumption.assumedInclusive
        ? say('假设输入已含缓存。', 'Input assumed inclusive. ')
        : '') +
      say(
        '假设每批读取 ' + group(report.cacheAssumption.totalPerBatch) + ' 个。',
        'Assuming ' + group(report.cacheAssumption.totalPerBatch) + ' reads per batch. ',
      )
    : '';
  by('project').textContent =
    condition +
    say(
      '合计 ' + requests + ' 次请求。金额为试算值。',
      requests + (requests === '1' ? ' request' : ' requests') + ' in total. Estimated USD.',
    );
  by('announce').textContent =
    condition +
    by('summary').textContent +
    ' · A ' +
    usd(report.A.usd) +
    ' · B ' +
    usd(report.B.usd) +
    ' · ' +
    by('savings').textContent;
}
function calc() {
  pageError = null;
  current = null;
  try {
    if (fileIssue) throw new Receipt.Validation(fileIssue);
    current = Receipt.audit(by('data').value, { distinct: by('distinct').checked });
  } catch (e) {
    pageError = e;
    if (e.code === 'secret') {
      by('data').value = '';
      fileIssue = 'secret';
    }
  }
  if (current && sample === null) {
    if (lastManualModel !== undefined && lastManualModel !== current.model) rates = { A: {}, B: {} };
    lastManualModel = current.model;
  }
  by('anon').hidden = !(pageError?.code === 'noid' || by('distinct').checked);
  drawFields();
  render();
}
function translate() {
  document.documentElement.lang = en ? 'en' : 'zh-Hans';
  document.title = 'Usage Receipt · ' + t('title');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  by('language').textContent = en ? '中文' : 'English';
  by('language').lang = en ? 'zh-Hans' : 'en';
  if (rates) calc();
  locateBrief();
}
function selectSample(n) {
  revision++;
  by('keep').value = '90';
  sample = n;
  custom = false;
  reversed = false;
  fileIssue = '';
  lastManualModel = undefined;
  rates = JSON.parse(JSON.stringify(n === 3 ? demo.snapshot : demo.rates));
  by('samples').value = String(n);
  by('data').value = demo.examples[n];
  // This exception applies only to the fixed, synthetic, explicitly distinct replay rows.
  by('distinct').checked = n === replaySample && replayChoice?.dedup === false;
  by('repeat').value = n === 0 || n === 4 || n === 5 ? '1000' : '1';
  clearReading();
  calc();
}
function externalInput() {
  revision++;
  clearReading();
  by('keep').value = '100';
  if (sample !== null) {
    rates = { A: {}, B: {} };
    by('repeat').value = '1';
  }
  by('samples').value = '';
  fileIssue = '';
  sample = null;
  custom = true;
  by('distinct').checked = false;
  calc();
}
by('samples').addEventListener('change', (ev) => {
  if (ev.target.value !== '') selectSample(Number(ev.target.value));
  else if (sample != null) ev.target.value = String(sample);
});
by('data').addEventListener('input', externalInput);
by('distinct').addEventListener('change', () => {
  clearReading();
  calc();
});
by('readTotal').addEventListener('input', () => {
  by('keep').value = '100';
  render();
});
by('resetReading').addEventListener('click', () => useReading('', 'readTotal'));
by('backToRange').addEventListener('click', () => {
  useReading('');
  by(windowReport ? 'windowTitle' : 'readTotal').focus();
});
by('inclusive').addEventListener('change', () => useReading(''));
for (const [id, key] of [
  ['lowReading', 'minimum'],
  ['highReading', 'maximum'],
]) {
  by(id).addEventListener('click', () => {
    const value = current && Receipt.readLimits(current, by('inclusive').checked)?.[key];
    if (value != null) useReading(value, 'readTotal');
  });
}
by('repeat').addEventListener('input', render);
by('keep').addEventListener('input', simulate);
by('cacheLink').addEventListener('click', () => by(scenario ? 'keep' : 'B-input').focus());
by('fullCache').addEventListener('click', () => {
  by('keep').value = '100';
  simulate();
});
by('language').addEventListener('click', () => {
  en = !en;
  translate();
});
by('clear').addEventListener('click', () => {
  by('data').value = '';
  rates = { A: {}, B: {} };
  by('repeat').value = '1';
  externalInput();
  by('data').focus();
});
by('flip').addEventListener('click', () => {
  [rates.A, rates.B] = [rates.B, rates.A];
  reversed = !reversed;
  drawFields();
  render();
});
by('open').addEventListener('click', () => by('file').click());
by('file').addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  ev.target.value = '';
  const mark = ++revision;
  let text = '',
    error = '';
  try {
    if (file.size > Receipt.maxSize) error = 'large';
    else text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    error = 'file';
  }
  if (revision !== mark) return;
  by('data').value = text;
  externalInput();
  if (error) {
    fileIssue = error;
    calc();
  }
});
function saveFile(data, type, filename) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = node('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
for (const [id, key, n] of [
  ['csvAll', 'headerAll', 1000],
  ['csvFresh', 'headerFresh', 600],
]) {
  by(id).addEventListener('click', () => {
    // Templates always use these constants. Never use labels or values from the input area.
    const csv = '\uFEFF' + t(key) + '\r\nsample-01,' + n + ',400,100,1100\r\n';
    saveFile(csv, 'text/csv;charset=utf-8', n === 600 ? 'fresh-input.csv' : 'total-input.csv');
  });
}
by('download').addEventListener('click', () => {
  if (!report && !windowReport) return;
  const entry = {
    ...(report || windowReport),
    ...(scenario ? { cacheScenario: scenario } : {}),
    exampleUsage: sample !== null,
    rateSource: custom ? 'manual' : sample === 3 ? 'published-credit-snapshot-2026-12-26' : 'example',
  };
  saveFile(JSON.stringify(entry, null, 2) + '\n', 'application/json', 'usage-receipt.json');
});
/* BRIEF */
translate();
selectSample(replayChoice ? replaySample : initial?.[2] === '/missing' ? 5 : initial?.[2] === '/csv' ? 4 : 0);
