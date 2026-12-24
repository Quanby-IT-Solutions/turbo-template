# Map of apps/mobile

Checked on 2026-12-25. Trust the code if it disagrees.

| Topic | Where |
| --- | --- |
| Root widget | `lib/app.dart`: `MaterialApp.router`, theme providers, toasts |
| Routes and redirect | `lib/core/navigation/app_router.dart`: `AppRoutes`, `appRedirect`, `appRouterProvider` |
| Tabs | `lib/features/home/presentation/screens/home_screen.dart`: `PersistentTabView`, plus `navigationControllerProvider` |
| Feature tour | `lib/core/widgets/tour_item.dart` (`showcaseview`) |
| Theme | `lib/core/theme/flex_theme_config.dart` (six schemes), `theme_provider.dart` (mode and scheme, saved) |
| Tokens | `lib/core/theme/app_styles.dart`: `AppSpacing`, `AppRadii`, `AppShadows`, `AppMotion` |
| Shared widgets | `lib/shared/widgets/`: `AppButton`, `AppTextButton`, `AppCard`, `AppTextField`, `TaskTile`, `SettingsGroup`, `SectionHeader`, switches |
| HTTP | `lib/services/api/api_client.dart`: `dioProvider` |
| Storage | `lib/services/storage/`: secure storage for tokens, preferences for the rest |
| Example feature | `lib/features/todos/`: model, repository, provider, screen |

Resolved versions: `flutter_riverpod` 3.0.3, `go_router` 16.3.0, `flex_color_scheme` 8.3.1, `freezed` 3.2.3. Versions in `pubspec.yaml` are ranges, so check `pubspec.lock`. CI pins the Flutter version in `.github/workflows/ci.yml`. A different local SDK can rewrite `pubspec.lock`; don't commit that by accident.

Rules a test enforces, in `test/architecture_rules_test.dart`: no `http`, `provider`, `bloc`, `flutter_bloc` or `get`; files under `screens/` end in `_screen.dart`.

Traps:

- **Material is imported from `package:flutter/material.dart`.** Newer Flutter guides import `package:material_ui/material_ui.dart`, which needs Flutter 3.47 and is not a dependency. Don't mix them; migrating is its own approved task.
- `riverpod_lint` and `custom_lint` are dependencies but are not active in `analysis_options.yaml`. Nothing warns about a misused `ref`.
- Changing a tab goes through both the `PersistentTabController` and `navigationControllerProvider`.
- No localization is set up. Text is English and in the widgets.
- `.env` is not bundled. Configuration arrives with `--dart-define`.

References: [app architecture](https://docs.flutter.dev/app-architecture), [Riverpod](https://riverpod.dev/), [go_router](https://pub.dev/packages/go_router), [flex_color_scheme](https://pub.dev/packages/flex_color_scheme), [Effective Dart](https://dart.dev/effective-dart).
