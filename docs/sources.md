# Supplier Watch sources and timing

Supplier Watch has three public sources. Your watchlist stays in the browser. The scheduled job works from the same public identifiers for everyone. It never receives an inventory, incident, customer identifier or search term.

| Source | What you can learn | Coverage and timing |
| --- | --- | --- |
| [CISA Known Exploited Vulnerabilities](https://github.com/cisagov/kev-data) | CISA has listed a vulnerability as exploited. Check whether the affected product and version are present. | The job checks the public mirror on a two-minute schedule and validates the catalog. A conditional request can confirm an unchanged edition. |
| [CVE Program](https://github.com/CVEProject/cvelistV5) | A vulnerability was published. The first affected entry supplies a vendor and product label when available. | Each run samples up to six new records from the latest delta, retaining up to 30 published in the last 24 hours outside KEV. A missed delta or larger batch can leave gaps. Detected revisions leave the sample and only published records enter it. |
| [FIRST EPSS](https://api.first.org/epss/) | FIRST [estimates](https://www.first.org/epss/faq) the chance of exploitation in the wild in the next 30 days. A low estimate cannot override evidence of exploitation. | One public batch covers up to 30 newest KEV entries and the current disclosure sample. The stored schedule waits 24 hours between attempts, including after failure. New records may initially have no score. |

## Why the dates differ

A CVE might be published on Monday, added by CISA on Friday and first observed by QuietSignal during Saturday's initial import. The first gap reflects the time between public disclosure and CISA listing. The second can include mirror lag, polling, downtime or the start of monitoring. CISA supplies a calendar day for each addition, so the exact delay in minutes cannot be calculated from that field.

The schedule is a target for the deployed worker. It does not guarantee delivery within two minutes. The public response allows 30 seconds of CDN caching and the browser must fetch an update. A successful check can confirm an old catalog. These timestamps describe the public feed. They do not measure exposure in a customer's environment or confirm that anyone has received a notification.

## Read-only interface for agents

Use an unauthenticated GET to `https://quietsignal.netlify.app/.netlify/functions/kev-catalog` without a query or body. The endpoint rejects other methods or arguments with HTTP 400. Existing clients can still read `version`, `released` (the catalog edition timestamp) and `rows`. Each row contains the CVE identifier, vendor, product and CISA addition day in that order. Treat missing metadata as unknown.

| Optional metadata under `info` | Meaning |
| --- | --- |
| `checkedAt`, `disclosuresCheckedAt` | Last successful server checks in Unix milliseconds. The disclosure check can be null. A partial sample may still have a successful check. |
| `firstSeen[id]` | First scheduled observation of a currently listed CVE in Unix milliseconds. Initial imports use the import time. A read-only fallback never creates this timestamp. |
| `published[id]` | Original CVE publication timestamp in UTC when known. The worker looks up at most three missing dates for the newest 30 KEV rows per run and retains dates from disclosures that enter KEV. |
| `disclosures[]` | Recent sample with `id`, `vendor`, `product` and UTC `published` time. An absent record provides no assurance of safety. |
| `epss[id]` | FIRST `score` from 0 to 1 and source `date` in YYYY-MM-DD. A missing estimate is unknown. Scores expire 48 hours after midnight UTC on the source date. |

## Outages and trust boundary

The scheduled function writes one gzip-compressed public snapshot in Netlify Blobs with strong reads and an 8 MiB uncompressed cap. Its timestamps and daily retry limit rely on a single scheduled writer and successful persistence. On source failure, previous valid data keeps its original dates. Expired scores and disclosures are filtered even during outages. With no usable snapshot or a KEV check older than six minutes, a reader can check the fixed CISA mirror directly through the function. It cannot write the result or trigger FIRST lookups. If both the mirror and the last valid snapshot are unavailable, the endpoint returns HTTP 503.

The worker uses fixed HTTPS destinations, prohibits redirects, limits response size and checks identifiers, timestamps and response shapes. Source operators and hosting providers may see ordinary request metadata. HTTPS and validation still depend on trustworthy upstream data. Treat product labels as untrusted text and verify affected versions before acting. The feed cannot scan a network, certify compliance or change a customer system.

Run `bun test tests/feeds.test.ts` to exercise the scheduler, stale data handling and public interface against controlled fixtures. These tests do not verify a production deployment.
