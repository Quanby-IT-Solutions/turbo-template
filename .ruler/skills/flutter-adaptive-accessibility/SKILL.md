---
name: flutter-adaptive-accessibility
description: Adaptive layout and accessibility for Flutter in apps/mobile. Use for tablets, foldables, landscape, split screen, safe areas, keyboard insets, large text, RTL, touch targets, contrast, focus order, TalkBack and VoiceOver, Semantics labels, or when reviewing a mobile screen for accessibility.
---

# Flutter adaptive layout and accessibility

Both are part of a screen working, not a later pass. The checks are in [references/checks.md](references/checks.md).

## Adapt to space, not to devices

- Decide from the space you have: `LayoutBuilder` for a component, `MediaQuery.sizeOf(context)` for the window. Never from a device name, `Platform` or orientation: split screen can give a tablet app a phone's width.
- Read one aspect (`sizeOf`, `viewInsetsOf`, `paddingOf`, `textScalerOf`), so the widget rebuilds only for that.
- Material's window classes are a shared vocabulary, not a law: compact under 600 logical pixels, medium under 840, expanded from 840. Break where the content needs it.
- Restructure on wide windows; don't stretch. Limit the width of text and forms, show list and detail side by side, and move the bottom bar to a rail. The app's tab package has no rail, so propose that change before building it.
- When a window changes size, keep the selection, scroll position and typed text.
- Fold and hinge: `MediaQuery.displayFeaturesOf(context)`. Don't put a control or text across it.
- Don't lock orientation to avoid a layout bug.

## Insets and system behavior

- Use `SafeArea`, or handle the padding yourself where content should run edge to edge. Never both.
- With the keyboard open, the focused field and the submit action stay reachable. Forms scroll.
- System back, the iOS edge swipe and Android's predictive back keep working. The manifest doesn't opt in to predictive back today; check the current Android rules before relying on it.
- Use platform-adaptive controls where a wrong one would feel foreign, such as `Switch.adaptive` and date pickers.

## Text

- Respect the reader's text size. Never set `TextScaler.noScaling`, clamp it, or shrink text with `FittedBox` to hide an overflow.
- Let text wrap and containers grow. A fixed height around text breaks at large sizes: use a minimum height.
- Keep the full text available when a line is cut.
- Direction-aware layout costs nothing now: `EdgeInsetsDirectional`, `AlignmentDirectional`, `start` and `end`. Localization is not set up here, so don't claim RTL support.

## Semantics

- Material buttons, fields and list tiles describe themselves. Don't wrap them in a second `Semantics` with the same role.
- Anything built on `GestureDetector` needs a role, a label, a state and an enabled flag. Better: use a real control.
- Icon-only buttons get a `tooltip` or label. Decorative icons and images get `ExcludeSemantics`.
- Group a row that reads as one item with `MergeSemantics`. Order by meaning, and mark titles with `header: true`.
- A swipe or long press needs another way, such as a button or a custom semantic action.
- Tell the reader about an error or result that appears away from their focus: `liveRegion: true` on the message, or `SemanticsService.sendAnnouncement`. `announce` is deprecated, and Android support varies.

## Touch, color and focus

- Touch targets: 48 logical pixels for Android, 44 for iOS. Use 48 for both, with space between.
- Contrast: 4.5:1 for text, 3:1 for large text and for the parts of a control you must see. Check every state in light and dark. Text made pale with alpha often fails.
- Color is never the only signal. Add text, an icon or a shape.
- A hardware keyboard can reach everything, in reading order, with a visible focus.
- Reduced motion is in `flutter-motion`.

## What you may claim

Automated guidelines cover size, labels and contrast on one screen in one state. They don't show that a screen reader user can finish the task, and they don't prove WCAG conformance. Say which checks ran, and on what.

References: [adaptive design](https://docs.flutter.dev/ui/adaptive-responsive), [accessibility](https://docs.flutter.dev/ui/accessibility), [predictive back](https://docs.flutter.dev/platform-integration/android/predictive-back), [Material 3](https://m3.material.io/), [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/).
