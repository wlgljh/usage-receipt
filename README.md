# Usage Receipt

Replay a text API workload against two price sheets and see which line items explain the difference. One HTML file, zero runtime dependencies, no telemetry. English and 简体中文.

[Try it in English](https://wlgljh.github.io/usage-receipt/#en) · [Check another format](https://wlgljh.github.io/usage-receipt/#en/brief) · [中文版](https://wlgljh.github.io/usage-receipt/#zh) · [Download the offline file](https://github.com/wlgljh/usage-receipt/releases/latest/download/usage-receipt.html) · [中文说明](README.zh.md)

**Why check the receipt?** Take the included [three records](examples/usage.jsonl). One is a duplicate. The two distinct requests report 44,000 input tokens in all. Of those, 30,000 were cached. Pricing 44,000 at the fresh rate and then adding cache charges again would overstate card A by $60 after 1,000 batches.

| Charge at 1,000 batches | Tokens | A per million | B per million | A cost | B cost |
|---|---:|---:|---:|---:|---:|
| Fresh input | 14,000,000 | $2.00 | $2.25 | $28.00 | $31.50 |
| Cache reads | 30,000,000 | $0.40 | $0.10 | $12.00 | $3.00 |
| Output | 2,800,000 | $8.00 | $8.50 | $22.40 | $23.80 |
| **Total** | **46,800,000** | | | **$62.40** | **$58.30** |

B charges more for fresh input and output, yet costs $4.10 less for this workload. Prices in this example are fictional.

## What if a receipt omits cache reads?

[Open this example](https://wlgljh.github.io/usage-receipt/#en/missing) · [Three synthetic requests](examples/missing.jsonl)

The first request reports 6,000 cached tokens. The second explicitly reports zero. The third omits the reading and has 4,000 input tokens. The batch could have between 6,000 and 10,000 reads. Assuming zero for the last request could reverse the decision.

| Reads in one batch | A at 1,000 batches | B at 1,000 batches | Lower cost |
| ---: | ---: | ---: | --- |
| 6,000 | $37.60 | $39.25 | A |
| 8,999 | $32.80160 | $32.80215 | A |
| 9,000 | $32.80 | $32.80 | Equal |
| 9,001 | $32.79840 | $32.79785 | B |
| 10,000 | $31.20 | $30.65 | B |

Select a range to test a value beside the boundary. If you know the batch total, enter it **including reported reads, after deduplication and before repeats**. The export records this assumption. Clear the value to review the range again.

**Upgrading from 1.x** · Missing reads no longer silently count as zero. Check the CLI report's `format` field before reading any totals. A bounded gap produces `usage-cache-window/1`. A fixed reading produces `usage-receipt/1`. Bare `input_tokens` needs a basis check. Use `--inclusive` only if the field includes cached tokens. Supply separately billed reads in the original rows. [Input rules and error codes](FORMAT.md#missing-cache-reads)

## What if cache hits drop after a switch?

Suppose B keeps 90% of the original cache reads. It now charges the fresh-input price for 3 million extra tokens. At $2.25 instead of $0.10 per million, that adds $6.45. **B goes from saving $4.10 to costing $2.35 more.** Change the slider in the first demo to see where the choice flips.

| Original cache reads kept on B | A | B | B minus A |
| ---: | ---: | ---: | ---: |
| 100% | $62.40 | $58.30 | −$4.10 |
| 94% | $62.40 | $62.17 | −$0.23 |
| 93% | $62.40 | $62.815 | +$0.415 |
| 90% | $62.40 | $64.75 | +$2.35 |

In this example B needs at least 28,093,024 of the 30,000,000 cached tokens to match or beat A. The [calculation](FORMAT.md#cache-retention) holds writes and output fixed. Actual cache behavior depends on the workload and provider.

## Start with a spreadsheet

Open the [CSV example](https://wlgljh.github.io/usage-receipt/#en/csv) or [download the table](examples/usage.csv). Choose **Paste a table or get a CSV template** to compare the two formats. If your 1,000 input tokens include 400 cached reads and no writes, use `total_input=1000`. If your export lists the 600 fresh tokens separately, use `fresh_input=600`. Both yield the same bill. Include every billed write and use the optional `total_tokens` column to check the arithmetic. See [headers and limits](FORMAT.md#csv-and-tsv).

## Use a real workload

1. Open the offline HTML. Use redacted final receipts from **one text model and one billing policy**. Paste JSON, JSONL, CSV or tab-separated cells with headers, up to 4 MiB and 20,000 entries.
2. Fill in both sets of rates per million tokens. Supply explicit zeros for free items. When you replace a demo with your data the example prices are cleared.
3. Inspect the repeat count. It multiplies the entire batch including its cache pattern. Export the aggregate JSON to keep every amount at full precision.

Keep the original request ID or replace it with a stable pseudonym before importing. No keys, authorizations, customer identifiers, prompts or generated text are required. For maximum isolation download the file first and open it offline. Exported totals and rates may still be commercially sensitive.

## CLI

Node.js 20 or later. The commands below require no package installation.

```sh
node receipt.cjs examples/usage.jsonl examples/rates.json 1000
node receipt.cjs examples/usage.csv examples/rates.json 1000
node receipt.cjs examples/usage.jsonl examples/rates.json 1000 --retain=90
node receipt.cjs examples/missing.jsonl examples/ttl-rates.json 1000
node receipt.cjs examples/missing.jsonl examples/ttl-rates.json 1000 --read-total=9000 --retain=90
node receipt.cjs examples/mixed-ttl.json examples/ttl-rates.json
node receipt.cjs examples/writes.json examples/ttl-rates.json
node receipt.cjs examples/compatible.json examples/price-snapshot.json
```

The CLI also reads from stdin when the first argument is `-`. Add `--distinct` only if records with missing IDs are guaranteed distinct. Set `model` in the rate file for an exact model check. Exit code 2 indicates failure. Diagnostics are on stderr with no raw inputs or file paths. No partial report is produced.

## Counting conventions

- [OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) · For Responses and Chat Completions, fresh input equals the total input less cached reads and separately reported writes. The 30-minute and 12-hour write buckets do not overlap. Reasoning tokens are already included in output.
- [Claude prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) · Messages reports fresh input separately from cache reads and creation. The 5-minute and 1-hour creation buckets must reconcile with the aggregate when both are present.
- A positive write total without a breakdown requires a separate `writeOther` rate. You must determine the effective rate yourself. Split different retention policies into separate files if the price is unclear.
- An ID with the same normalized vector counts once. A conflicting ID, a mixture of model names, a missing price on a used bucket, or an inconsistent total stops the batch. Array indices and line numbers start at one.
- Each rate permits up to nine decimal places. Integer arithmetic preserves 15 decimal places in the resulting USD estimate. Use decimal strings for rates. Counts must be nonnegative safe integers in JSON.
- The compact schema and a list of boundaries are in [FORMAT.md](FORMAT.md).

Only the fourth demo uses published rates. It pairs synthetic usage with [two published prices](examples/price-snapshot.json) taken from the [TokenLynk feed](https://tokenlynk.online/api/pricing) on 26 December 2026. The project is affiliated with that service. There, the USD label refers to account credits. Capabilities may vary. Its [supported regions](https://tokenlynk.online/legal/supported-regions) exclude mainland China. Usage Receipt itself runs offline and needs no service account.

## Build and checks

```sh
node build.cjs
node --test test/ledger.test.cjs test/window.test.cjs test/fixture.test.cjs
npm ci --ignore-scripts
npm run test:ui
```

Only the optional DOM checks use development dependencies. The ledger tests include 3,276 small cache splits and 7,225 workloads compared across JSON and both table conventions. An independent small-case oracle checks all 39,366 read counts in 6,561 batch and price combinations. Further tests cover exact totals, duplicate handling, input limits and CLI error redaction. The UI suite checks both languages, CSV template downloads, sample flows, error recovery, CSS parsing and the script hash in the content policy. DOM tests do not measure device layout.

## Request an adapter

[Try the same three fictional rows](https://wlgljh.github.io/usage-receipt/#en/brief) under different billing rules. With cache reads included in the input, you should see 1,650 tokens if the first two rows represent one request and 2,750 if each row is billed. With separate cache reads, those totals become 2,150 and 3,650.

1. Select CSV or JSONL, the input basis and the duplicate policy. Compare the original rows with the fresh, cached and output counts.
2. Check the converted rows in a new tab, with fictional rates and one batch. Your open calculation stays intact. You can also download the standard CSV. Manual imports with multiple rows and missing IDs still require confirmation.
3. Preview, copy or save a short brief with both files and the expected result. It uses only the fixed examples and your choices. Your own records and prices stay out of the draft. The tool never submits it.

[Format feedback](https://github.com/wlgljh/usage-receipt/issues/new?template=adapter.yml) and bug reports are free. For a custom local parser and regression test, paste the draft into the [public estimate form](https://github.com/wlgljh/usage-receipt/issues/new?template=brief.yml) and edit the invented fields. Small single-format adaptations start at CNY 39, with AI assistance. An inquiry carries no obligation. Agree on scope, tests, cost and timing before ordering. Do not post real logs, keys, contact details or payment information.

MIT · Built with Codex. See [LICENSE](LICENSE).
