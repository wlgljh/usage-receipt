# Supported input

A batch is a single final object, an array or JSONL in UTF-8. Use one nonempty JSONL object per physical line. Do not use duplicate property names or noncanonical numbers. Use exact JSON integers for counts. The normal JSON parser is used before validation.

Fields can be put directly on a usage object or in a final response's `usage`. A completed Responses event can wrap the response inside `response`. Put a string `id` (or `request_id`) and optional `model` at the same level as `usage`. IDs are compared byte-for-byte as strings. Use one ID per billed request, never per conversation. All rows must have exactly the same model field or all omit it.

| Input | Required counts | Cache and other details |
|---|---|---|
| Chat Completions | `prompt_tokens`, `completion_tokens` | `prompt_tokens_details.cached_tokens`. Compatible hit/miss counters are checked for consistency. |
| Responses | `input_tokens`, `output_tokens` | `input_tokens_details.cached_tokens`, `cache_write_tokens` and `cache_write_tokens_details` inside input details |
| Messages | `input_tokens`, `output_tokens` | Independent `cache_read_input_tokens` and `cache_creation_input_tokens`, split inside `cache_creation` |

In both OpenAI formats, `total_tokens`, when present, must equal input plus output. Omitted optional counters are assumed zero. A provider that hides cache information cannot be priced accurately. Check your endpoint's conventions first.

| Price field | Definition |
|---|---|
| `input` | Fresh input |
| `read` | Cache reads |
| `output` | Output, including any embedded reasoning tokens |
| `write5m` / `write1h` | Messages writes from `ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens` |
| `write30m` / `write12h` | Responses writes from `ttl_30m_tokens` / `ttl_12h_tokens` |
| `writeOther` | Writes with no lifetime breakdown. Set the effective rate manually or separate policies first. |

Each price is an absolute USD rate per million tokens, not a multiplier. Price files have two objects named `A` and `B`, optionally with an exact top-level `model` filter. See [rates.json](examples/rates.json). Integers must have at most seven digits to the left of the decimal point. Use up to nine fractional digits with a leading zero for fractions.

## Cache retention

The optional CLI flag `--retain=N` accepts a whole percentage from 0 through 100. It adds a `cacheScenario` object to the normal result. Omitting the flag keeps the existing CLI output. The page exports its displayed scenario when available. For batches with no reads, the CLI returns `cacheScenario: null` if requested. A simulation needs B's fresh-input rate even for a fully cached batch.

Let C be total cached read tokens after deduplication and repeats. At slider step N, B retains `floor(C × N / 100)` reads. Only the lost reads change category. Each becomes one fresh input token on B. A, cache writes, and output stay fixed.

For retained count R, B's total is `B_original + (C − R) × (B_input_rate − B_read_rate) / 1,000,000` USD. The calculation uses integer prices and token counts. Fractional cents remain in the output.

`bNoMoreThanA` gives the inclusive interval of retained counts where B costs at most A. It also gives the first and last qualifying whole-percentage settings after flooring. If B's read rate exceeds its fresh-input rate, the bound can be an upper limit. The value is null when B always costs more. A slider step is a share of previously cached tokens, independent of the overall prompt hit rate.

This is a sensitivity check. It makes no prediction about routing, context lengths or a provider's ability to reuse a prompt. For a different cache write policy, enter measured usage for that scenario separately.

## Boundaries

Text token estimates only. The calculator has no information about provider tiers, minimum fees, image or audio pricing, batch discounts, storage, exchange rates, taxes, rounding or separately billed server tools. Some detectable partial records and non-text charges are rejected. Unsupported vendor fields outside the schema may be ignored. Prepare the data before calculating and compare against an invoice before acting.

If multiple rows lack IDs, the explicit distinct option treats each such row as its own request. Rows with IDs are always checked. The CLI and page fail the entire batch on a detected conflict. There are no partial totals. `differenceBminusA` is signed. Cost fields in the JSON report are decimal strings. The CLI emits the common report. Browser exports add `exampleUsage` and `rateSource` to help distinguish demonstrations from manual estimates.
