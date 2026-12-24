---
name: flutter-performance
description: Measure and fix Flutter performance in apps/mobile. Use for jank, dropped frames, stuttering or slow lists, slow startup, high memory, image decoding, too many rebuilds, RepaintBoundary, DevTools and profile mode, or any claim about FPS or smoothness.
---

# Flutter performance

Measure, find the cause, change one thing, measure again. Without a measurement, say "likely", never "fixed" or "60 FPS".

**Asked only for a diagnosis?** Read the code, rank the likely causes, and give the measurement that would confirm each. Say that nothing was measured.

## 1. Measure the right build

- Use **profile mode on a physical device**, the slowest one your users have: `flutter run --profile`. Debug mode, simulators and emulators don't predict release performance.
- With no device, the measurement is blocked. Say so.
- A frame has about 16.7ms at 60Hz and 8.3ms at 120Hz. The UI thread and the raster thread each have to fit.
- In DevTools, record the exact scenario several times. Note which thread is over budget, because the fixes are different.

Record everything in [references/profile-report.md](references/profile-report.md), so the "after" is comparable.

## 2. Find the cause

| What you see | Look at |
| --- | --- |
| UI thread over budget | Large rebuilds, work in `build`, parsing JSON, eager lists |
| Raster thread over budget | Blur, clipping, group opacity, shadows, big images |
| Jank only the first time | Loading and decoding on first use, one-time setup |
| Jank while scrolling | List not lazy, `shrinkWrap`, images decoded at full size, heavy rows |
| Memory that climbs | Undisposed controllers and subscriptions, kept-alive providers, image cache |
| Slow start | Work before `runApp`, plugins started early, the first request |

Turn on "Track widget builds" to count rebuilds, and check layers and images in the inspector.

## 3. Fix that cause

- **Rebuilds**: watch less with `select`, move the `Consumer` down, use `const`, and pass stable parts through `child`.
- **Lists**: `ListView.builder`, `separated` or slivers. Give rows a fixed extent or `prototypeItem` when they really are equal in height; at large text sizes a hard-coded extent cuts text off.
- **Images**: decode at display size with `cacheWidth` or `cacheHeight` times the device pixel ratio.
- **Raster**: remove or shrink blurs and clips. Prefer a color with alpha to `Opacity` around a group. Avoid `saveLayer` in a scrolling row.
- **`RepaintBoundary`**: only where the inspector shows a small part repainting a large one. Each has a memory cost, so measure both ways.
- **Heavy computation**: `Isolate.run`, after checking that copying the data doesn't cost more.
- **Off screen**: stop animations, streams and polling.

Don't trade away correctness, accessibility or error handling for frames.

## 4. Compare

Same device, build mode, data and scenario, before and after, at least five runs each. Report the median and the worst, for both threads. If the difference is within the noise, say so and revert the change.

There is no performance budget for the app yet. Don't invent one; propose it with measurements.

References: [performance](https://docs.flutter.dev/perf), [profiling](https://docs.flutter.dev/perf/ui-performance), [DevTools](https://docs.flutter.dev/tools/devtools).
