# Supported input

A batch may contain JSON, JSONL or a [table](#csv-and-tsv) in UTF-8. Use a single final object, an array or one JSONL object per nonempty physical line. Do not use duplicate property names or noncanonical numbers. Use exact JSON integers for counts. The normal JSON parser is used before JSON validation.

Fields can be put directly on a usage object or in a final response's `usage`. A completed Responses event can wrap the response inside `response`. Put a string `id` (or `request_id`) and optional `model` at the same level as `usage`. IDs are compared byte-for-byte as strings. Use one ID per billed request, never per conversation. All rows must have exactly the same model field or all omit it.

| Input | Required counts | Cache and other details |
|---|---|---|
| Chat Completions | `prompt_tokens`, `completion_tokens` | `prompt_tokens_details.cached_tokens`. Compatible hit/miss counters are checked for consistency. |
| Responses | `input_tokens`, `output_tokens` | `input_tokens_details.cached_tokens`, `cache_write_tokens` and `cache_write_tokens_details` inside input details |
| Messages | `input_tokens`, `output_tokens` | Independent `cache_read_input_tokens` and `cache_creation_input_tokens`, split inside `cache_creation` |

In both OpenAI formats, `total_tokens`, when present, must equal input plus output. See [missing cache reads](#missing-cache-reads) for incomplete records.

| Price field | Definition |
|---|---|
| `input` | Fresh input |
| `read` | Cache reads |
| `output` | Output, including any embedded reasoning tokens |
| `write5m` / `write1h` | Messages writes from `ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens` |
| `write30m` / `write12h` | Responses writes from `ttl_30m_tokens` / `ttl_12h_tokens` |
| `writeOther` | Writes with no lifetime breakdown. Set the effective rate manually or separate policies first. |

Each price is an absolute USD rate per million tokens, not a multiplier. Price files have two objects named `A` and `B`, optionally with an exact top-level `model` filter. See [rates.json](examples/rates.json). Integers must have at most seven digits to the left of the decimal point. Use up to nine fractional digits with a leading zero for fractions.

## Missing cache reads

Since version 2.0, a missing or null read counter differs from an explicit zero. A zero counts as measured. Absent write counters still mean zero writes. Include all billed writes. Use one model, a common rate per bucket and comparable units across the whole batch. Check the provider's own conventions before relying on the result.

| JSON record without a read count | Behavior |
| --- | --- |
| Chat input, an identified Responses object or completed event, or a record with `input_tokens_details` | Input includes reads. Each unsplit token after known writes may be fresh or cached. Zero remaining tokens give no uncertainty. |
| Bare `input_tokens` with no format marker | Confirm inclusive accounting with the checkbox or `--inclusive` if appropriate. Otherwise supply the actual read counts with the original records. |
| Messages or records with separate creation or read fields | Reads are additional. Fresh input cannot give an upper bound. Fill in `cache_read_input_tokens` on each record. The inclusive option has no effect. |

A compatible hit counter (`prompt_cache_hit_tokens`) supplies the reading directly. A compatible miss count (`prompt_cache_miss_tokens`) supplies the reading by subtracting misses from total input. Use those counters only with this convention. Conflicting counters fail validation. A repeated request ID with a gap on one record and a measured zero on another fails as a conflict. Omitted and null readings with the same basis and counts are equivalent. Tables still require the `cache_read` column and a value in every row.

### Reports

- A complete batch keeps the usual `usage-receipt/1` result. For a bounded gap the default is `usage-cache-window/1`. The latter includes the two complete endpoint reports `low` and `high` ordered by reads, the repeat count, the min and max of B minus A and a list of inclusive integer `bands`. Each band has a `from`, a `through` and a `cheaper` value of `A`, `B` or `equal`. The endpoint totals include repeats. The band limits are decimal strings for one batch.
- The minimum read count is the sum already reported. The maximum adds all unsplit input. For each extra read, one fresh token becomes a cache token on **both** cards. That changes the difference by a constant amount, so at most three contiguous bands suffice. All comparisons use integer arithmetic. Costs on different sides of a range can refer to incompatible allocations.
- `--read-total=N` sets the total cached tokens for **one deduplicated batch** including all reported reads. Use a plain integer with no separator, leading zeros or sign. The conditional report and both range endpoints include `cacheAssumption` with the missing-row count, reported and assumed totals, basis and any inclusive confirmation. When the basis is unknown or separate, the only supported assumption is zero *additional* reads. Never infer that value solely from omission.
- In the [example](examples/missing.jsonl), `--read-total=9000` means the third request contributes 3,000. At 1,000 repeats that makes 9,000,000 reads on each card. The optional `--retain=90` then gives B 8,100,000 retained reads. An unresolved range cannot be used for a retention scenario.
- CLI exit code 2 with `readBasis` means the program cannot infer a finite inclusive range. `readTotal` means the override is invalid, outside the bounds or supplied for already complete data. `missingReads` means a fixed count is required. Fix the batch and rerun. No raw rows are included in diagnostics.

### Library callers

`audit()` withholds unsplit input from both the fresh and cached buckets. If `result.missing` exists, use `readLimits(result, inclusive)` and `readWindow(result, a, b, repeat, inclusive)` or create a new conditional result with `setReadTotal(result, decimalString, inclusive)`. The optional inclusive argument must be the boolean `true` to confirm the basis. Do not derive a total directly from incomplete `counts`. The fixed-only methods reject unresolved batches.

## CSV and TSV

Paste cells with the header row, or use an [example CSV](examples/usage.csv). Use one row per completed, billable text request. Each file must cover one model and one billing policy. The page and CLI accept the same schema. Commas and tabs are supported. Put one record on each physical line, with at most 8,192 UTF-16 code units per line. For a literal comma in a CSV cell, quote the cell. Double a quote inside a quoted field. Multiline values are unsupported.

Choose **one** input column. A row with 1,000 total input, 400 reads, 50 new writes and 100 output has 550 fresh input and a grand total of 1,100. Both rows below express that same request. Import one file at a time.

```csv
id,total_input,cache_read,write5m,output,total_tokens
example-01,1000,400,50,100,1100
```

```csv
请求编号,普通输入,缓存读取,写入5分钟,输出,总用量
example-01,550,400,50,100,1100
```

| Header | 中文表头 | Meaning |
|---|---|---|
| `id` | 请求编号 | Optional text, one ID per request. Preserve leading zeros in spreadsheets. |
| `model` | 模型 | Optional exact model name, same on all rows. |
| `total_input` | 输入总量 | Includes fresh input, reads and all writes. |
| `fresh_input` | 普通输入 | Excludes reads and all writes. |
| `cache_read` | 缓存读取 | Required. Enter 0 for no reads. |
| `output` | 输出 | Required. Include any reasoning tokens once. |
| `write5m` | 写入5分钟 | Optional 5-minute write count. |
| `write1h` | 写入1小时 | Optional 1-hour write count. |
| `write30m` | 写入30分钟 | Optional 30-minute write count. |
| `write12h` | 写入12小时 | Optional 12-hour write count. |
| `write_other` | 其他写入 | Extra writes outside the four durations, priced with `writeOther`. |
| `total_tokens` | 总用量 | Optional cross-check of fresh input + reads + all writes + output. |

The order and language of the headers can vary. Unrecognized or repeated headers stop calculation. Remove unrelated fields before importing. Retain every billed category. A missing write column means zero writes of that kind. The write columns must be disjoint. A total over all lifetimes must never be entered again in `write_other` alongside its component counts. If the export does not distinguish billable categories, reconcile it with your provider first.

Use integers from 0 through 9,007,199,254,740,991 with no grouping, fractions, signs, exponents or extra leading zeros. Blank counts are invalid. Empty IDs use the same distinct-record check as JSON. IDs and model names must have no leading or trailing spaces. Names and IDs are excluded from the report. Spreadsheet formulas are never evaluated. Templates use fixed fictional records only.

## Cache retention

The optional CLI flag `--retain=N` accepts a whole percentage from 0 through 100. It adds a `cacheScenario` object to the normal result. Omitting the flag keeps the existing CLI output. The page exports its displayed scenario when available. For batches with no reads, the CLI returns `cacheScenario: null` if requested. A simulation needs B's fresh-input rate even for a fully cached batch.

Let C be total cached read tokens after deduplication and repeats. At slider step N, B retains `floor(C × N / 100)` reads. Only the lost reads change category. Each becomes one fresh input token on B. A, cache writes, and output stay fixed.

For retained count R, B's total is `B_original + (C − R) × (B_input_rate − B_read_rate) / 1,000,000` USD. The calculation uses integer prices and token counts. Fractional cents remain in the output.

`bNoMoreThanA` gives the inclusive interval of retained counts where B costs at most A. It also gives the first and last qualifying whole-percentage settings after flooring. If B's read rate exceeds its fresh-input rate, the bound can be an upper limit. The value is null when B always costs more. A slider step is a share of previously cached tokens, independent of the overall prompt hit rate.

This is a sensitivity check. It makes no prediction about routing, context lengths or a provider's ability to reuse a prompt. For a different cache write policy, enter measured usage for that scenario separately.

## Boundaries

Text token estimates only. The calculator has no information about provider tiers, minimum fees, image or audio pricing, batch discounts, storage, exchange rates, taxes, rounding or separately billed server tools. Some detectable partial records and non-text charges are rejected. Unsupported vendor fields outside the schema may be ignored. Prepare the data before calculating and compare against an invoice before acting.

If multiple rows lack IDs, the explicit distinct option treats each such row as its own request. Rows with IDs are always checked. The CLI and page fail the entire batch on a detected conflict. There are no partial totals. `differenceBminusA` is signed. Cost fields in the JSON report are decimal strings. The CLI emits the common report. Browser exports add `exampleUsage` and `rateSource` to help distinguish demonstrations from manual estimates.
