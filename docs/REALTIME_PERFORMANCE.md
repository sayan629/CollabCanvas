# Real-time mutation performance

## Method

From `client`, set `$env:COLLABCANVAS_BENCHMARK='1'` in PowerShell and run
`npx playwright test --config playwright.benchmark.config.ts`. Remove the
environment variable afterward. The server reads its existing MongoDB
configuration. The test creates a uniquely named isolated database and removes
it on normal teardown. It needs permission to create and drop that database.

Two independent Edge browser contexts authenticate as owner and editor,
join the same board, and alternate updates to one shape. The first five of
105 operations are warmup. The remaining 100 use nearest-rank percentiles.
Thirty Socket.IO pings per browser estimate local round-trip time. The
lowest-RTT sample estimates each browser's clock offset against the server
using the ping midpoint. One-way measurements remain estimates because of
scheduling and asymmetric transit. Half of the minimum RTT is reported as
clock-offset uncertainty.

Acknowledgement latency starts before browser emission and ends when the
acknowledgement promise resumes. It includes transport, validation,
committed database work, broadcast dispatch and callback processing. It
excludes painting. Broadcast delivery is measured in the other browser.
Server stage marks use a monotonic clock. Benchmark endpoints and ping are
available only in the isolated test server. Timing is disabled by default
in the application.

The earlier 419 ms figure was a single Node Socket.IO acknowledgement
measurement. It included network and server transaction time, but did not
measure browser rendering or independently measure the second client.

The host reported Windows NT 10.0.26200, Node 24.13.0 and Edge 159.0.4402.72.
The application ran on loopback and Atlas was accessed over the configured
internet connection. Atlas region and network routing were not controlled.
These results do not represent remote browser latency or a multi-user load
test.

## Changes

The normal mutation path now atomically claims an authorized board revision,
inserts the unique receipt, updates the element and commits. The receipt
lookup is needed only when the revision claim fails. A reused ID on a fresh
revision fails the unique index and rolls back the claim. An identical retry
with its original revision is checked against the saved fingerprint and
current permissions.

Projections reduce receipt and board data. Independently validated common
element fields use a direct update. Type-specific changes still use full
validation and image-reference handling. Transactions, authorization,
revision checks and duplicate protection remain in place.

## Results

All times are milliseconds. Each row contains 60 measured mutations.

| Run | Min | p50 | p95 | p99 / max |
| --- | ---: | ---: | ---: | ---: |
| Before optimization | 293.9 | 356.6 | 423.3 | 584.3 |
| Direct updates and projections | 244.3 | 297.1 | 351.6 | 540.2 |
| Calibrated repeat before claim-first change | 258.0 | 261.8 | 276.1 | 297.9 |
| Claim-first | 185.5 | 189.6 | 201.5 | 213.1 |
| Claim-first repeat 1 | 196.1 | 202.3 | 228.5 | 467.2 |
| Claim-first repeat 2 | 207.6 | 211.7 | 221.1 | 248.4 |

The 200 ms target is not consistently met. One claim-first run met the p50
target and all three exceeded the p95 target. Atlas stage times varied
between runs. The remaining bottleneck is sequential database work and
majority commit.

## Claim-first distributions

The following table is the first claim-first run. Each row has 60 samples.
The nearest-rank p99 equals the maximum at this sample size. Stage
percentiles cannot be added to obtain transaction percentiles.

| Measurement | Min | p50 | p95 | p99 / max |
| --- | ---: | ---: | ---: | ---: |
| Local ping RTT | 0.40 | 1.00 | 1.60 | 2.00 |
| Estimated inbound transport | 0.30 | 0.50 | 0.98 | 5.92 |
| Handler validation and queue | 0.31 | 0.39 | 0.58 | 0.78 |
| Authorization and revision claim | 44.43 | 46.44 | 48.48 | 59.01 |
| Receipt write | 43.97 | 46.21 | 47.79 | 54.85 |
| Element write | 43.79 | 46.34 | 47.51 | 52.46 |
| Commit and cleanup | 46.03 | 48.56 | 58.69 | 62.98 |
| Transaction and service | 183.75 | 187.83 | 199.77 | 208.75 |
| Full server handler | 184.58 | 188.64 | 200.48 | 209.55 |
| Broadcast dispatch | 0.21 | 0.30 | 0.49 | 0.58 |
| Broadcast delivery | 0.50 | 0.74 | 1.50 | 1.92 |
| Post-commit to acknowledgement | 0.23 | 0.32 | 0.52 | 0.62 |
| Client callback to promise | 0.00 | 0.00 | 0.00 | 0.10 |
| Sender to other browser | 185.39 | 189.69 | 201.29 | 213.01 |

Clock-offset uncertainty was 0.20 to 0.45 ms in the first claim-first run.
Receipt and element explain probes used their compound indexes and each
examined one key and one document. The probes use the board ID prefix.
Earlier baseline receipt reads measured 58.07 ms p50 and 68.54 ms p95.
The benchmark does not establish a network-independent latency guarantee.

## Final verification with 100 measured mutations

The five runs below used the same browser workload and Atlas deployment. All
times are milliseconds. No run met the p95 requirement.

| Run | Minimum | p50 | p95 | p99 | Maximum |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 188.0 | 191.8 | 205.4 | 213.8 | 226.0 |
| 2 | 191.7 | 197.9 | 221.3 | 239.2 | 299.6 |
| 3 | 189.9 | 196.6 | 373.0 | 390.2 | 421.4 |
| 4 | 188.1 | 197.4 | 226.3 | 270.6 | 271.6 |
| 5 | 195.4 | 199.7 | 216.1 | 224.0 | 241.7 |

The following stage values show p50 and p95 for each run. Authorization
includes the conditional revision claim. The transaction column covers all
database work, service processing and commit.

| Run | Authorization | Receipt insert | Element update | Commit | Transaction |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 47.07 / 54.81 | 46.74 / 48.89 | 46.70 / 48.57 | 48.97 / 61.22 | 189.84 / 203.52 |
| 2 | 48.10 / 58.96 | 47.54 / 53.93 | 47.88 / 55.23 | 50.25 / 63.43 | 195.03 / 217.61 |
| 3 | 47.84 / 86.48 | 47.65 / 98.83 | 47.98 / 94.18 | 49.82 / 98.43 | 194.80 / 371.46 |
| 4 | 47.41 / 61.46 | 46.85 / 61.07 | 47.30 / 65.00 | 49.78 / 58.99 | 195.50 / 224.41 |
| 5 | 49.12 / 55.16 | 48.56 / 49.96 | 48.78 / 50.57 | 50.86 / 62.05 | 197.49 / 213.86 |

Loopback Socket.IO ping p50 was 0.7–1.0 ms. Broadcast delivery p50 was
0.76–1.04 ms. The receipt and element query plan probes again used compound
indexes and each examined one key and one document. A separate fresh Atlas
connection took 520.06 ms. Eight pings on that reused connection ranged from
47.42 to 49.23 ms. The Atlas deployment reported MongoDB 8.0.40 on a replica
set. Its geographic region and routing remain unverified.

Four sequential Atlas operations, including majority commit, dominate the
normal mutation path. Reusing the connection avoids cold setup during normal
mutations but leaves approximately one Atlas round trip per operation stage.
Combining writes across collections with MongoDB 8 multi namespace bulkWrite
could be investigated separately. It requires proof that transaction rollback,
matched element checks, unique receipts and compatibility remain correct.
Changing Atlas region or deployment could also reduce network time after
measuring user and server locations. Neither change is validated here.
