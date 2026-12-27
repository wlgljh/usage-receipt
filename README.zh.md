# Usage Receipt · API 用量复算

同样两次请求，A 的普通输入和输出都便宜，整批却贵了 4.10 美元。差额出在缓存命中。

[在线试用](https://wlgljh.github.io/usage-receipt/#zh) · [试算其他格式](https://wlgljh.github.io/usage-receipt/#zh/brief) · [下载单文件离线版](https://github.com/wlgljh/usage-receipt/releases/latest/download/usage-receipt.html) · [English](README.md)

## 先看一笔账

[三条示例](examples/usage.jsonl)中，两条是同一编号、同一用量的回执。去掉重复项后，两次请求总输入是 44,000，其中 30,000 命中缓存。下面采用虚构报价，把这批用量重复 1,000 次。

| 计费项 | 重复后用量 | A 单价 / 百万 | B 单价 / 百万 | A 小计 | B 小计 |
|---|---:|---:|---:|---:|---:|
| 普通输入 | 14,000,000 | $2.00 | $2.25 | $28.00 | $31.50 |
| 缓存读取 | 30,000,000 | $0.40 | $0.10 | $12.00 | $3.00 |
| 输出 | 2,800,000 | $8.00 | $8.50 | $22.40 | $23.80 |
| **合计** | **46,800,000** | | | **$62.40** | **$58.30** |

B 在普通输入和输出上多算 4.90 美元，在缓存读取上省了 9 美元。把缓存命中当作普通输入再加收一次，A 会额外多出 60 美元。

## 有一条没报缓存，哪家便宜？

打开[读数缺失示例](https://wlgljh.github.io/usage-receipt/#zh/missing)。[三条虚构回执](examples/missing.jsonl)中，第一条报告缓存读取 6,000 个，第二条明确为零，第三条只给出输入 4,000 个。整批读取可能在 6,000 到 10,000 之间。直接把第三条当作零，可能会选错。

| 每批缓存读取量 | 重复 1,000 次的 A 总价 | 重复 1,000 次的 B 总价 | 哪家便宜 |
| ---: | ---: | ---: | --- |
| 6,000 | $37.60 | $39.25 | A |
| 8,999 | $32.80160 | $32.80215 | A |
| 9,000 | $32.80 | $32.80 | 同价 |
| 9,001 | $32.79840 | $32.79785 | B |
| 10,000 | $31.20 | $30.65 | B |

点一行即可试算分界附近的数。也可以填入**去重后、重复前的整批缓存读取量**。例如第三条读了 3,000 个，就填 9,000。导出会注明假设，点“撤销试填”可回到区间。

**从 1.x 升级**时，旧脚本要先检查输出的 `format`。缺失读取量且能确定上限时输出 `usage-cache-window/1`，固定读数仍输出 `usage-receipt/1`。仅有 `input_tokens` 时，请先确认是否含缓存，含缓存才能加 `--inclusive`。另计时需回原始记录补齐 `cache_read_input_tokens`。未上报的写入仍按没有写入处理，实际有写入请补齐。详见[计数规则](FORMAT.md#missing-cache-reads)。

## 换服务后，缓存少命中一成会怎样？

把第一个示例的滑块调到 90%。原有的 3,000 万个缓存 Token 中，300 万个改按普通输入收费。每百万从 0.10 美元变为 2.25 美元，B 多收 6.45 美元。**原来能省 4.10 美元，现在要多花 2.35 美元。**

| B 保留原缓存读取量的比例 | A | B | B 减 A |
| ---: | ---: | ---: | ---: |
| 100% | $62.40 | $58.30 | −$4.10 |
| 94% | $62.40 | $62.17 | −$0.23 |
| 93% | $62.40 | $62.815 | +$0.415 |
| 90% | $62.40 | $64.75 | +$2.35 |

这组示例里，B 要保留至少 28,093,024 个缓存 Token 才不比 A 贵。滑块按整个百分点调整，最接近这个门槛且满足条件的一档是 94%。[算法](FORMAT.md#cache-retention)固定 A 的用量，假设 B 的写入和输出不变。实际命中情况还要看工作负载和服务商的规则。

## 从表格开始

打开 [CSV 示例](https://wlgljh.github.io/usage-receipt/#zh/csv)，或下载[与第一组回执相同的表格](examples/usage.csv)。点“从表格粘贴”可以下载两个模板。把示例行换成自己的脱敏数据，保留表头。也可以直接从表格应用复制多行单元格粘贴到页面。

比如一次请求有 400 个缓存读取、50 个 5 分钟写入和 100 个输出。以下两种填法任选其一，输入时不要带千位分隔符。

| 采用的列名 | 这一列填多少 | 算出的普通输入 |
| --- | ---: | ---: |
| 输入总量 | 1,000 | 1,000 − 400 − 50 = 550 |
| 普通输入 | 550 | 550 |

两种写法都要填“缓存读取”“写入5分钟”和“输出”。建议保留“总用量”列，示例中应填 1100。各项必须互不重复，数量用无分隔符的整数。请求编号按文本保存，避免把 007 和 7 合并。支持中英文[表头和写入时长](FORMAT.md#csv-and-tsv)。

## 换成自己的数据

1. 下载后用浏览器打开 HTML。每批只用一个文本模型和一种计费条件。粘贴脱敏后的 JSON、JSONL、CSV 或制表符分隔的表格，支持 4 MiB 以内、最多 20,000 条。
2. 由示例切换到真实数据时，示例价格会清空。填写每百万 Token 的价格，免费项请填 0。按同一缓存命中情况重复整批用量，默认一次。
3. 查看差额和逐项明细。导出的 JSON 包含计数、用量、单价、费用和差额，省略请求编号、模型名、原文和路径。分享前自行检查商业敏感信息。

只需用量。请求编号可换成稳定的假名以便去重。请先删除密钥、客户身份、提示词和回复内容。网页本身没有联网计算、埋点或本地存储。对外链接仅在点击后打开。

[OpenAI 的输入统计](https://developers.openai.com/api/docs/guides/prompt-caching)包含缓存命中和单列的写入。普通输入先扣这两项。[Claude Messages](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)另外报告缓存读取、创建和普通输入。未拆分时长的写入要单独填价。若不能确定有效价格，先按计费条件拆分。遇到重号冲突、用量不平或缺价会停止计算。具体字段和不适用情况见 [FORMAT.md](FORMAT.md)。

第 1、2、3、5、6 组示例使用虚构价格。第四组使用合成用量与项目关联服务[飞梁 API 的公开报价](https://tokenlynk.online/api/pricing)，取自 2026 年 12 月 26 日的两个分组。美元标记代表站内调用额度，分组能力可能不同。飞梁不向中国大陆境内用户提供服务，其他地区请查看[服务地区说明](https://tokenlynk.online/legal/supported-regions)。本工具离线可用，无需任何服务账号。

## 自行复验

使用 Node.js 20 或更新版本，命令行和单文件构建均无需安装依赖。

```sh
node receipt.cjs examples/usage.jsonl examples/rates.json 1000
node receipt.cjs examples/usage.csv examples/rates.json 1000
node receipt.cjs examples/usage.jsonl examples/rates.json 1000 --retain=90
node receipt.cjs examples/missing.jsonl examples/ttl-rates.json 1000
node receipt.cjs examples/missing.jsonl examples/ttl-rates.json 1000 --read-total=9000 --retain=90
node receipt.cjs examples/mixed-ttl.json examples/ttl-rates.json
node receipt.cjs examples/writes.json examples/ttl-rates.json
node --test test/ledger.test.cjs test/window.test.cjs test/fixture.test.cjs
node build.cjs
```

第一条应得到 62.4、58.3 和差额 -4.1。可选的本地 DOM 单元测试见[构建与检查](README.md#build-and-checks)。

## 适配其他格式

[试算三行虚构用量](https://wlgljh.github.io/usage-receipt/#zh/brief)。第一行和第二行的数字相同。输入含缓存时，若它们是同一请求的重复回执，总量是 1,650 个 Token。若是没有编号的两次独立请求，总量就变成 2,750。输入和缓存分开统计时，这两个结果分别是 2,150 和 3,650。

1. 选 CSV 或 JSONL，再选输入口径和重复规则。样例会显示三行原文和各项合计。
2. 点「新标签页复算这三行」。新页按一批虚构数据和演示价格复算，保留原页的账单。也可下载标准 CSV 自行导入。手动导入多行无编号用量时，需自行确认各行互相独立。
3. 展开草稿，核对转换前后的示例和期望数值。生成器只用固定样例和上述选择，不读取复算区的记录或价格。复制或保存后请先检查，工具不会自动提交。

[格式反馈](https://github.com/wlgljh/usage-receipt/issues/new?template=adapter.yml)和报错免费。需要定制本地解析器及回归测试时，可把草稿粘贴到[公开询价表](https://github.com/wlgljh/usage-receipt/issues/new?template=brief.yml)，按需修改虚构字段。单一格式的小改动参考价 39 元起，使用 AI 辅助开发。询价不构成订单，范围、验收条件、费用和交期另行确认。请勿发布真实账单、密钥、联系方式或支付信息。

MIT 开源，使用 Codex 开发。
