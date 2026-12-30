# StreamGuard | Industrial telemetry replay lab
An original, browser-first IoT observability simulation. **No physical devices, real operations, API keys, or private data.** Inspect the incoming temperature streams of four fictional plant devices; the online detector maintains a rolling robust baseline, flags suspicious points, escalates persistent incidents and tracks impaired transport.

**[Live interactive demo](https://bsse23-060.github.io/streamguard/)** · [GitHub repository](https://github.com/bsse23-060/streamguard/)

![StreamGuard console showing the scripted transport outage](docs/console.png)

## Why this project?
Operational monitoring must distinguish unusual sensor values from missing or reordered samples. A threshold alone is not enough: noisy isolated measurements should not flood the event log, malformed data must not poison the baseline, and the detector should make decisions using only historical samples. StreamGuard implements these constraints in one deterministic simulation.

- Four live strip charts with per-device robust baselines and suspect-point markers.
- Play, pause, step, seek by replay time, and toggle scripted incidents.
- Inject high/low temperature, a missing-packet episode or a reordered packet into any fictional device.
- A deduplicated journal records alarm/clear, missing/restored, and dropped late arrivals.
- Export the current **simulation replay** as JSON; no data is sent externally.
- Fixed-seed evaluation of the exact same engine used by the UI, plus a five-seed threshold sensitivity comparison distinguishing point scoring from new alarm onsets.

## Run locally
Requires Node.js 20+ and a modern browser; no runtime dependencies.

```sh
npm start
# Open http://127.0.0.1:4175
```

For development and verification:

```sh
npm ci --ignore-scripts
npm test
npm run evaluate
npx playwright install chromium --only-shell
npm run smoke
```

The static `index.html` entry point is suitable for GitHub Pages. Serve it over HTTP rather than opening with a file URL. To use a preinstalled Chromium, set `CHROMIUM_PATH` when running smoke tests. Set `CAPTURE=1` for new screenshots.

## Guided workflow

The console offers four landmark buttons: sustained anomaly (T48), isolated spike (T70), transport loss (T95), and low temperature (T105). Compare the suspicious point markers with device status and the journal. **Pending** means at least one currently consecutive suspect reading without an active alarm. An engineer should explain why flags do not necessarily become alarms.

Change the point threshold (3, 4, or 5) to replay the same synthetic sequence at a different sensitivity. The benchmark remains a fixed independent calculation; the live view uses the selected threshold. Threshold changes, seeking and resetting start a clean replay and discard manual injections. Download JSON first if needed: its scenario metadata records the generator seed, whether scripted faults were enabled, and manual injections including processed scheduled ticks, actually affected ticks, truncation, and replacement. For example an injected loss during an already-scripted outage processes the tick but does not remove any packet.

Prometheus [alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/) provide a useful real-world analogy for pending versus firing alerts; their elapsed-duration rule is not this lab's consecutive-sample heuristic.

## Detection pipeline

```mermaid
flowchart LR
    G[Seeded fictional devices] --> I[Arrival-order ingest]
    I --> V{Timestamp valid / fresh?}
    V -- No --> L[Discard and journal late]
    V -- Yes --> A[Median and MAD of prior window]
    A --> S[Point score]
    S --> H[Raise 2 / clear 3]
    H --> J[Transition journal]
    G --> T[Replay clock]
    T --> M[Missing / restored transitions]
    M --> J
    S --> U[Strip chart and audit export]
    J --> U
```

For each device, the center is the median of at most 36 prior retained readings. Scale = max(0.35°C, 1.4826 × MAD); the signed robust score is (reading − center) / scale. There are 12 warm-up readings. Absolute score ≥ 4 triggers a point flag, and two consecutive flagged samples open an alarm. Three consecutive samples with |score| ≤ 1.8 clear the alarm. Scores are computed before accepting the current point into the baseline. The monitor quarantines flagged data and does not learn while an alarm is open. A gap in packet timestamps breaks a consecutive-sample streak but does not clear an alarm already open. Separate timeout logic logs a missing episode after four ticks with no newly accepted arrival (or four since a device is newly registered mid-replay). Only known event fields are retained; supplied metadata cannot override the engine's acceptance status, score, or clock. Point chronology follows event timestamps, but alarm journal, clearing and timeout timing follow the replay arrival clock. Malformed, future-dated, backwards-arrival and nonfinite or outside the +/-1,000,000 numerical simulation envelope values are rejected. Replayed time is simulated **ticks**, not real-world seconds.

## Reproducible experiment

Fixed scenario, seed 42, 150 ticks. Generator labels are **synthetic**, not independently collected observations. 590 accepted readings, 48 warm-up exclusions and 542 scored readings; two late packets discarded and one missing episode. Point-level confusion matrix:

| | Predicted normal | Predicted suspicious |
|---|---:|---:|
| Normal | 516 | 4 |
| Injected anomaly | 0 | 22 |

Precision 84.6%, recall 100.0%, F1 91.7% **on this single synthetic fixture**. Point scoring is not episode alarm evaluation. Two alarm episodes occur: a nuisance event opens at tick 30, too early to be the labeled P-01 episode, and the P-01 alarm remains open through the intended incident. HX-03 opens at tick 105. An isolated F-04 spike is flagged, but does not trigger an alarm because of persistence. These observations are evidence of limitations, not a reason to extrapolate deployment performance. See `data/evaluation.json` for full reproducible outputs.

### Threshold sensitivity: point scores vs. incident onset detection

The console default remains 4. A separate deterministic experiment compares thresholds 3, 4 and 5 on seeds 42, 137, 218, 701 and 9001 (2,710 scored samples, 110 anomalous points, 15 labeled incidents). Other detector parameters stay fixed.

| Threshold | Point F1 | Matched incidents | Misses | Nuisance alarm onsets |
|---:|---:|---:|---:|---:|
| 3 | 83.0% | 9/15 | 6 | 3 |
| 4 | 97.3% | 9/15 | 6 | 1 |
| 5 | 100.0% | 10/15 | 5 | 0 |

An incident matches only a new alarm onset for the same device within its labeled inclusive interval, once per incident. Any extra or early alarm is nuisance; a preexisting alarm that extends through an incident does not count as new detection. Every matched onset occurred one tick after its label began; this mean delay excludes misses. One isolated labeled spike per seed is purposely harder to alarm on because persistence is required.

Even threshold 5's perfect point F1 coexists with 5 missed incidents. This experiment is illustrative, not a calibration study: every seed uses the same fault schedule and generator shape, so no evidence that 5 is optimal in practice. See `data/sensitivity.json` and `src/benchmark.mjs` for reproducible counts and matching rules.

## Limitations
- Constant thresholds and heuristic settings are not calibrated on a separate validation set.
- Small synthetic examples share one simple deterministic generator. Real sensors may show drift, seasonal cycles, changing scales, correlated noise, or non-Gaussian distributions.
- A frozen baseline may make a persistent legitimate regime change look suspicious indefinitely; there is no autonomous baseline reset.
- Late/duplicate packets are discarded by the per-device latest timestamp. Production systems often use event-time watermarks and bounded reordering instead.
- Cooldown and hysteresis suppress duplicate alarms but may miss transient faults or merge distinct incidents.
- The tool is an educational observability lab, never a safety-critical monitor or a control system.

## Layout
- `src/engine.mjs` — deterministic simulator, robust statistics, monitor state and evaluation
- `app.mjs`, `index.html`, `styles.css` — responsive industrial-console UI
- `tests/` — Node tests for scoring, chronology and state transitions
- `scripts/` — local server, evaluator, browser smoke test
- `data/evaluation.json` — committed reproducible evaluation
- `docs/` — screenshots

Visual direction: original control-room strip charts and physical-instrument readouts, inspired by general industrial observability interfaces. No copied brand assets. AI-assisted initial implementation and synthetic scenario; the author should be prepared to explain, validate and extend it. No real sensor integrations or production performance claims.

## Analyze your own temperature trace

Use the shared monitor engine on local, unlabelled observations rather than the built-in simulated benchmark:

```json
[
  {"device":"ROOM_A","t":0,"arrival":0,"value":21.4},
  {"device":"ROOM_A","t":1,"arrival":1,"value":21.6}
]
```

In the live console, open **Local Trace Audit**, paste JSON (or load the synthetic example), select Analyze Trace and download the local report. Input edits or validation errors invalidate the previous export. Alternatively save as `telemetry.json`, then run `node scripts/analyze.mjs telemetry.json > report.json`. Every input record must have a device identifier (letters, digits, hyphen or underscore), nonnegative integer event/arrival ticks and a finite temperature; arrival ticks must be in order and cannot precede event timestamps. Gaps are treated as real empty replay ticks; a late/duplicate event is still counted by the monitor. Up to 2 MB, 20,000 records, 100 devices and 10,000 arrival ticks are supported. Each device registers at its own first accepted arrival, so a device appearing later in the trace is not incorrectly reported missing before it exists. The report contains retained points, alarm/clear and transport transitions, and actual acceptance counts; it deliberately does not claim fault-detection precision/recall without ground truth. Convert observations to consistent, regularly spaced ticks first; controls are not suitable for safety-critical monitoring.

### Hand off an incident without reconstructing the journal

Select **Load Seattle Weather → Analyze Trace** to try 110 real daily maximum temperatures. The incident ledger pairs temperature alarms with recovery and missing-packet alerts with restoration separately for each device. Filter by device, incident type or state. Review 12 rows at once, then export **all** matching rows as a compact JSON handoff with the detector settings and observation window. The unfiltered CLI and browser trace reports now include the same `incidents` array.

- Time uses arrival ticks. A resolved row's elapsed time is closing tick minus opening tick. Open rows have `closedAt: null` and report only time observed through the end of the trace, not an eventual outage duration.
- Episodes use the whole transition journal, not just the 180 retained points per device. Late packets remain journal events; they do not start or resolve incidents. A missing device may have a temperature alarm open simultaneously.
- The example is the first 110 `temp_max` values from [Vega Seattle weather CSV](https://github.com/vega/vega-datasets/blob/main/data/seattle-weather.csv) (2012-01-01 through 2012-04-19; original CSV SHA-256: `0845078a290b48e3149ab8639966824110a251db4e06fc144c06ebb534af23be`). One replay tick per day, with synthetic same-day arrival. At the default settings a temperature alarm opens at tick 99 and clears at 108. This is a detector transition on real observations, **not** a labelled weather incident or evidence of accuracy. The fixture is bundled locally; loading it sends nothing to the source.
