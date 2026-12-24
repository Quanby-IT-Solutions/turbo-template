---
name: flutter-device-review
description: Tests and visual evidence for Flutter in apps/mobile. Use for widget, golden or integration tests, for screenshots and recordings from an Android emulator, iOS simulator or device, for mobile QA, and before calling a visible mobile change finished.
---

# Flutter device review

Show that it works, and say what kind of evidence it is. A widget test, a simulator and a phone prove different things, and a browser proves none of them.

## 1. See what is available

From `apps/mobile`: `flutter --version`, `flutter devices`, `flutter emulators`, and `flutter doctor -v` if something is missing. The iOS simulator needs macOS and Xcode. Note when the local Flutter version differs from the one CI pins.

No device or emulator? Run the tests, and report the device checks as blocked. Don't use a person's own phone, signing keys or account without being asked.

## 2. Choose the level

| Prove | With |
| --- | --- |
| Logic, redirects, parsing | A unit test in `test/` |
| States, interaction, semantics, layout at a size | A widget test |
| A stable, approved look | A golden test |
| Plugins, permissions, a whole journey | `integration_test`, on a device |
| How it looks and feels | Emulator, simulator or device, looked at |
| Smoothness | `flutter-performance`, on a real device |

- **Widget tests**: override providers in a `ProviderScope`, use the real theme from `FlexThemeConfig`, and cover loading, empty, error and success. Riverpod retries failed providers, so turn `retry` off to test an error.
- **Goldens**: the app has none. Add them only for a design a person approved. Fix the font, locale, size, pixel ratio and Flutter version, and create them on the system that will compare them, since rendering differs between systems. Never run `--update-goldens` to make a failure go away: look at the difference first.
- **`integration_test`** is not a dependency yet. Adding it, Maestro, or the Dart and Flutter MCP server needs approval.

## 3. Look at it running

Commands for both platforms are in [references/device-commands.md](references/device-commands.md). Use local test accounts and sample data only.

Go through [references/device-qa.md](references/device-qa.md), choosing the rows that apply. For motion, record it forward, reversed and interrupted.

Open every screenshot and look at it. A file that exists is not a check.

## 4. Finish

From `apps/mobile`, the same as CI:

```bash
dart format --output=none --set-exit-if-changed lib test
flutter analyze --fatal-infos lib test
flutter test
```

Running `flutter pub get` with another SDK version can rewrite `pubspec.lock`. Leave that out of the change.

## 5. Report

Fill in [references/evidence-report.md](references/evidence-report.md). Evidence goes in `.artifacts/mobile/`, which git ignores, with no credentials or personal data. Never report a check you did not run as passed.

References: [testing](https://docs.flutter.dev/testing/overview), [integration tests](https://docs.flutter.dev/testing/integration-tests).
