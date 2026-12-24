# Mobile design standards

How to design and check UI in `apps/mobile`. `mobile-design-quality` has the workflow for agents, and the `flutter-*` skills have the details. This page records what exists, what is missing, and what a new project decides.

## What exists

| Area | Where, from `apps/mobile/lib` | Notes |
| --- | --- | --- |
| Color | `core/theme/flex_theme_config.dart` | Six FlexColorScheme schemes, light and dark, Material 3. No success or warning role |
| Theme choice | `core/theme/theme_provider.dart` | Mode and scheme, saved on the device |
| Spacing | `AppSpacing` in `core/theme/app_styles.dart` | 4, 8, 12, 16, 24, 32, 48 |
| Shape | `AppRadii` | 8, 12, 24, 999 |
| Elevation | `AppShadows.subtle` | One shadow |
| Motion | `AppMotion` | 200ms and 300ms, an enter and a transition curve |
| Type | `Theme.of(context).textTheme` | Material defaults; no brand font |
| Routes | `core/navigation/app_router.dart` | One redirect function, five routes |
| Tabs | `features/home/presentation/screens/home_screen.dart` | `PersistentTabView` with four tabs. Tabs have no URL |
| Shared widgets | `shared/widgets/` | Buttons, fields, cards, tiles, switches |
| Tests | `apps/mobile/test/` | Unit and widget tests, including large text and semantics |

The values are in the code. If this page disagrees, the code is right.

## Known gaps

Facts about the template on 2026-12-25, not tasks to do on the side:

- No localization, so no RTL to test.
- No tablet layout. The bottom tab bar is used at every width.
- No golden or integration tests, and no performance budget.
- Nothing checks reduced motion yet.
- `android:enableOnBackInvokedCallback` is not set, so predictive back is not opted in to.
- `package:flutter/material.dart` is used. Flutter is moving Material to the separate [`material_ui`](https://docs.flutter.dev/release/breaking-changes/material-ui-and-cupertino-ui) package, which needs Flutter 3.47. That is a migration to plan, not to mix in.

## Standards

- **Layout**: decide from available space, never from the device. Restructure on wide windows.
- **Platform**: keep each system's back behavior, insets and controls. The brand lives in color, type, images and words.
- **Accessibility**: targets of 48 logical pixels, 4.5:1 text contrast, no overflow at 2x text, and a screen reader can finish the main task. These are design targets. Passing them is not a conformance claim.
- **Motion**: it has a purpose, can be interrupted, and stops for reduced motion. On iOS that setting is not in `MediaQuery.disableAnimations`; see `flutter-motion`.
- **States**: loading, empty, error, offline, permission denied, disabled and success, where they apply.
- **Performance**: measured in profile mode on a physical device, or not claimed.
- **Evidence**: say whether it came from a test, a simulator or a device. Keep it in `.artifacts/mobile/`.

## Starting a project

Ask a person, and write confirmed answers in `docs/PRODUCT.md` and `docs/DESIGN.md`. Leave a question open rather than inventing an answer.

| Decision | Question |
| --- | --- |
| People | Who uses the app, where, how often, and for what one task? |
| Character | Three words it should feel like, and what it must never feel like |
| Color | Which scheme or brand colors? Are success and warning needed? Do both themes pass contrast? |
| Type | System fonts, or a licensed family that is readable at every size? |
| Navigation | Which two to five places are tabs? Do any need a link from outside? |
| Devices | Oldest and smallest phone, tablets or not, minimum OS versions |
| Languages | Which, and is one of them right to left? |
| Motion and haptics | Where may the app be expressive? |

## Tools

| Tool | Needed for | Status |
| --- | --- | --- |
| Flutter, at the version in `.github/workflows/ci.yml` | Everything | Required. Another version can rewrite `pubspec.lock` |
| Android SDK and an emulator | Android screenshots | Optional |
| macOS with Xcode | iOS simulator | Optional |
| A physical phone | Performance, VoiceOver, real gestures | Needed for those claims |
| Python 3 | `ui-ux-pro-max` | Optional |
| `integration_test`, Maestro, the Dart and Flutter MCP server | Device journeys, runtime inspection | Not installed. Needs approval |
| `flutter_animate`, Lottie, Rive | Designed animation | Not installed. Needs approval and a license check |

## Try the routing

In a new session, this should load `mobile-design-quality` and the skills it names, and edit nothing:

> Plan a premium onboarding for our Flutter app. Don't edit files or install packages.

To update or remove a skill, follow [agent-skill-sources.md](agent-skill-sources.md).
