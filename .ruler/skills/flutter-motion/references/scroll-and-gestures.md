# Scroll effects and gestures

## Scroll-linked effects

- Build the screen as one `CustomScrollView` with slivers. Nested scroll views in the same direction fight each other; `shrinkWrap: true` on a long list builds every row.
- **Collapsing header**: `SliverAppBar` or a `SliverPersistentHeader`. Its content must fit at 2x text at both ends of the range.
- **Parallax**: move a background inside a clipped, fixed-size box with `Transform.translate`, driven by the scroll position in an `AnimatedBuilder`. `Flow` with a delegate that takes the scrollable's position as `repaint` moves children while painting, without rebuilding them.
- **Pages**: read `PageController.page`, which is only valid once the view is attached. Use the initial page until then.
- Compute from the current position, so scrolling back reverses exactly. Clamp for overscroll: iOS goes below zero.
- Don't call `setState` in a scroll listener. Don't change scroll position from inside one.
- Keep the platform's scroll physics. Don't take over the scroll to force a sequence. Status bar tap to top on iOS works only for the primary scroll view.
- Keep position across tabs and rebuilds with `PageStorageKey`.
- Things that slide out of view must not hold focus or be read out.

## Gestures

- Start with what exists: `Dismissible`, `ReorderableListView`, `DraggableScrollableSheet`, `InteractiveViewer`.
- Follow the finger one to one, then finish from its position and speed with a spring or `fling`. Don't restart from the beginning.
- A horizontal drag inside a vertical list competes in the gesture arena. Use the direction-specific callbacks, and leave the screen edges to the system back gesture.
- A destructive swipe asks first or offers undo, and has a button that does the same.
- Handle `onCancel` as well as `onEnd`.

## Haptics

One light tap for a selection or a completed action, fired when it takes effect. Never on every frame, and never as the only feedback.
