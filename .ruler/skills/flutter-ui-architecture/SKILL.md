---
name: flutter-ui-architecture
description: How Flutter code is organized in apps/mobile - features, widgets, Riverpod 3 providers and AsyncValue, GoRouter redirects, tabs, Dio repositories, Freezed models, FlexColorScheme theming. Use when adding or changing a mobile screen, widget, provider, repository, model, route or theme.
---

# Flutter UI architecture

Follow the structure that exists. Don't introduce another state manager, router, HTTP client or folder layout. The real paths, versions and traps are in [references/repository-map.md](references/repository-map.md); read it before editing.

## Where code goes

- `lib/features/<name>/`: `data/` for repositories and models, `presentation/` for `screens/`, `widgets/` and `providers/`. Add `domain/` only when logic is shared or complex enough to need it.
- `lib/core/`: theme, navigation, constants. `lib/services/`: Dio, storage, notifications, analytics. `lib/shared/widgets/`: reused by two or more features.
- Widgets render state and send intent. Requests, parsing and rules live in repositories and notifiers.

## State: Riverpod 3 with code generation

- Declare providers with `@riverpod`, and run `dart run build_runner build` after changing one. Commit the generated file, and never edit it.
- `ref.watch` in `build`, `ref.read` in callbacks, `ref.listen` for side effects such as navigation or a toast.
- Providers dispose themselves by default. Use `keepAlive: true` only for app-wide state, and release what you open with `ref.onDispose`.
- After an `await` in a notifier, check `ref.mounted` before touching `state`. In a widget, check `context.mounted`.
- **Failed providers retry on their own**, up to ten times with growing delays, except for an `Error`. Decide whether that suits the request. In a test of an error state, turn it off with `retry` on the `ProviderScope`.
- Handle all of `AsyncValue`. On refresh, keep the old content on screen: `isLoading` with a value is not the first load. Setting `state = const AsyncLoading()` throws that content away.
- Watch the smallest thing: `provider.select((s) => s.field)`, or a small `Consumer`.
- Optimistic updates keep the previous state and roll back, as `todos_provider.dart` does. Show the failure too.
- Text controllers, focus nodes, animations and a selected tab are local widget state, disposed in `dispose()`.

## Navigation

- Routes are in `lib/core/navigation/app_router.dart`. Access rules belong in the pure function `appRedirect`, with a case in `test/app_redirect_test.dart`. Don't scatter guards through screens.
- The router is one instance refreshed by a listenable. Never rebuild it to react to state.
- The tabs are a `PersistentTabView` inside the home screen, not a GoRouter shell. A tab has no URL, so it can't be deep linked. Moving to `StatefulShellRoute` is a separate, approved change.
- A new route also needs a name in `lib/services/analytics/analytics_screens.dart`.
- Intercept back with `PopScope` and `onPopInvokedWithResult`, and only to protect unsaved work.

## Widgets

- Compose small widget classes. Prefer a class over a `_buildX()` method when it has its own state or can be `const`.
- Give a `ValueKey` to items that move, reorder or can be dismissed.
- Reuse `lib/shared/widgets` first. Use `CustomPainter` only for something widgets can't draw, and give it semantics.
- No request, sort, parse or allocation-heavy work in `build`.

## Theme

- Colors come from `Theme.of(context).colorScheme`, text from `textTheme`. The theme is built in `flex_theme_config.dart` and must keep working for every scheme there, light and dark.
- Spacing, radii, shadows and durations come from `app_styles.dart`. Add a token when a value repeats.
- Use a `ThemeExtension` only for a role `ColorScheme` lacks, such as success or warning, with both brightnesses and `lerp`.
- No raw `Color(0x…)` or `Colors.x` for anything that must follow the theme.

## Models and the API

- **Flutter does not share the TypeScript contracts.** Models are written by hand with Freezed. When an endpoint changes in `packages/contracts`, update the Dart model and repository yourself, and test `fromJson` with a real response.
- Requests go through `dioProvider`. Tokens stay in secure storage, and never in logs.

## Finish

`dart format`, `flutter analyze --fatal-infos lib test` and `flutter test`, from `apps/mobile`. For a visible change, also `flutter-device-review`.
