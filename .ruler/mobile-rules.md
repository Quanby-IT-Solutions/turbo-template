---
description: Flutter mobile app conventions for apps/mobile
globs: ["apps/mobile/**/*.dart"]
alwaysApply: false
---

# Flutter mobile rules

- **Enforced** — Dart naming, strict types, and language lints: `apps/mobile/analysis_options.yaml` with `flutter analyze --fatal-infos lib test` in CI.
- **Enforced** — Use Dio and Riverpod and name screen files `*_screen.dart`: `apps/mobile/test/architecture_rules_test.dart` checks banned imports and dependencies and screen names.
- **Not enforceable** — Group feature-specific data, optional domain logic, and presentation under `lib/features/<name>/`; use `core/` for foundations, `services/` for integrations, and `shared/` for reusable widgets. The architecture tests cover screen names and dependencies; feature ownership requires judgment.
- **Not enforceable** — Use Riverpod for state, the shared Dio client for API calls, and secure storage for auth tokens. Provider placement and data sensitivity depend on the feature. Riverpod analyzer rules are not active.
- **Not enforceable** — Prefer widget composition and extract sections when the widget becomes hard to follow. Nesting and extraction depend on readability.
- **Not enforceable** — Place widget tests under `test/` and integration tests under `integration_test/` using `flutter_test`. Choose the level based on what needs proving.
