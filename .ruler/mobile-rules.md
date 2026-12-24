---
description: Flutter mobile app conventions for apps/mobile
globs: ["apps/mobile/**/*.dart"]
alwaysApply: false
---

# Flutter mobile rules

- **Enforced** — Dart naming, strict types, and language lints: `apps/mobile/analysis_options.yaml` with `flutter analyze --fatal-infos lib test` in CI.
- **Enforced** — Banned `http`, `provider`, `bloc`, and `get` imports and direct dependencies, and the `*_screen.dart` naming rule: `apps/mobile/test/architecture_rules_test.dart`.
- **Not enforceable** — Group feature-specific data, optional domain logic, and presentation under `lib/features/<name>/`; use `core/` for foundations, `services/` for integrations, and `shared/` for reusable widgets. The architecture tests cover screen names and dependencies; feature ownership requires judgment.
- **Not enforceable** — Use Riverpod for state, the shared Dio client for API calls, and secure storage for auth tokens. Provider placement and data sensitivity depend on the feature. Riverpod analyzer rules are not active.
- **Not enforceable** — Prefer widget composition and extract sections when the widget becomes hard to follow. Nesting and extraction depend on readability.
- **Not enforceable** — Take colors and text styles from the theme, and spacing, radii and durations from `lib/core/theme/app_styles.dart`. Whether a value deserves a token depends on reuse.
- **Not enforceable** — Never cap or shrink the reader's text size to hide an overflow, and honor reduced motion on both platforms as `flutter-motion` describes. Which checks a screen needs depends on its content.
- **Not enforceable** — Say "smooth" or give a frame rate only with a profile-mode measurement from a physical device. Which scenario to measure needs judgment.
- **Not enforceable** — Place widget tests under `test/` and integration tests under `integration_test/` using `flutter_test`. Choose the level based on what needs proving.
