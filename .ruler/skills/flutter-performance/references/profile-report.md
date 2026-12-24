# Profile report

| Field | Value |
| --- | --- |
| Device, OS, refresh rate | |
| Physical device? | If no, stop: these numbers don't stand for real use |
| Flutter version and renderer | `flutter --version`; Impeller or Skia |
| Build | `--profile`, commit |
| Scenario | Exact steps, data size, start state |
| Runs | |
| Temperature and power | Cool, not in low power mode |

| Metric | Before | After |
| --- | --- | --- |
| UI thread: median, 90th percentile, worst (ms) | | |
| Raster thread: median, 90th percentile, worst (ms) | | |
| Frames over budget, of total | | |
| Memory after the scenario, and after leaving the screen | | |
| Startup to first frame | | |

Cause, and what in the trace shows it:

The one change made:

Verdict: better, no difference, or worse. Trace files, under `.artifacts/`:
