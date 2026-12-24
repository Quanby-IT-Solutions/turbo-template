---
name: flutter-motion
description: Native animation, scroll effects and gestures for Flutter in apps/mobile. Use for implicit and explicit animations, Hero and page transitions, parallax, collapsing headers, slivers, PageView effects, drag and swipe, haptics, reduced motion, or an animation that leaks, jumps or fights a gesture. Web animation uses creative-motion instead.
---

# Flutter motion

Native Flutter only. GSAP, CSS and the web motion skills don't apply. `flutter_animate`, Lottie and Rive need approval and a license check; don't add them.

**Asked only for a plan?** Give the storyboard and the checks. Edit nothing.

## 1. Decide

Name the purpose: feedback, where something came from, what changed, or how a story unfolds. No purpose, no animation. Things done many times a day get quick feedback or nothing. Onboarding and other brand moments may do more, and never make people wait to read or tap.

Timing and curves come from `AppMotion` in `app_styles.dart`. Add a named value when a new one is needed twice.

## 2. Use the lightest tool

| Need | Tool |
| --- | --- |
| A property changes with state | `AnimatedContainer`, `AnimatedOpacity`, `AnimatedAlign`, `TweenAnimationBuilder` |
| One widget replaces another | `AnimatedSwitcher`, with a key on the child |
| The same object on two screens | `Hero`, with one unique tag each |
| A route appears | The platform's own transition, unless the design says otherwise |
| A sequence, loop, or something a finger can interrupt | `AnimationController` with `CurvedAnimation`, `Interval`, or a spring |
| A header that collapses | `SliverAppBar`, `SliverPersistentHeader` |
| Movement tied to scrolling | `ScrollController` with `AnimatedBuilder`, or `Flow` for parallax |

Storyboard anything past the first three rows with [references/motion-storyboard.md](references/motion-storyboard.md). How to build scroll effects is in [references/scroll-and-gestures.md](references/scroll-and-gestures.md).

## 3. Respect reduced motion on both platforms

**`MediaQuery.disableAnimationsOf(context)` is not enough.** iOS reports Reduce Motion in a separate flag, `AccessibilityFeatures.reduceMotion`, which `MediaQuery` does not expose. Check both, in one shared helper under `lib/core/`:

```dart
bool prefersReducedMotion(BuildContext context) =>
    MediaQuery.disableAnimationsOf(context) ||
    View.of(context).platformDispatcher.accessibilityFeatures.reduceMotion;
```

Nothing rebuilds by itself when `reduceMotion` changes. Listen with `WidgetsBindingObserver.didChangeAccessibilityFeatures` where the app stays open on the screen.

An `AnimationController` already shortens itself when animations are disabled, but only for the first flag, and `AnimationBehavior.preserve` turns that off. Don't rely on it for parallax or loops.

With reduced motion: no parallax, zoom, slide or looping movement. Show the end state, or a short fade. State, text and controls stay the same.

## 4. Lifecycle

- Create controllers in `initState` and dispose them in `dispose`, with every listener, subscription and timer. Dispose the controller before calling `super.dispose()`.
- `TickerMode` pauses tickers in tabs and routes that are out of view. Timers, streams and sensors keep going, so stop those yourself.
- Stop loops when the app goes to the background, and resume in a sensible state.
- Every animation can be interrupted: reversed, retargeted from its current value, or left by going back.
- After an `await` on a controller, check `mounted`.
- Never keep state only in the animation. If it is skipped, the result is still right.

## 5. Keep it cheap

Animate transform and opacity. Pass the unchanging part through `child`. Don't call `setState` on every tick for a whole screen, and use `FadeTransition` rather than rebuilding `Opacity`. If it stutters, load `flutter-performance` and measure before changing it.

## 6. Check it

In widget tests, pump time explicitly: `pumpAndSettle` never returns while a loop runs. Test the end state, an interruption, reduced motion, and disposal mid-animation. Then record it with `flutter-device-review`, forward, reversed and interrupted. Debug mode is not evidence of smoothness.

References: [animations](https://docs.flutter.dev/ui/animations), [slivers](https://docs.flutter.dev/ui/layout/scrolling/slivers).
