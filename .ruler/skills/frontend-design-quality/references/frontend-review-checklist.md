# Frontend review checklist

Mark each item pass, fail or not tested. The target is WCAG 2.2 AA.

## Layout

- Check 1440, 1280, 1024, 768, 430, 390, 360 and 320 CSS pixels. The information layout adapts; it does not only shrink.
- No horizontal page scroll, clipped text or hidden call to action at any width.
- Works at 200% zoom and reflows at 400%. Long names, long words and empty values do not break it.
- Menus, dialogs, dropdowns and forms fit and can be used on the smallest width.
- Touch targets are at least 24 by 24 CSS pixels, and 44 by 44 for primary actions.

## Accessibility

- One `h1`, headings in order, and landmarks that match the page.
- Every control has a visible label or an accessible name. Decorative icons are hidden.
- Everything works from the keyboard, in a sensible order, with a visible focus indicator that nothing covers.
- Dialogs move focus in, keep it, close on Escape and return it.
- Text contrast is at least 4.5:1, or 3:1 for large text, controls and focus indicators, in light and dark themes.
- Color is never the only signal.
- Errors say what is wrong and how to fix it, and are announced.
- Reduced motion is respected.

## Craft

- One clear first thing to look at, and it is the right one.
- Line length is comfortable, about 45 to 80 characters for running text.
- Type sizes, spacing, radii and shadows come from tokens and follow hierarchy.
- Icons, wording and states are consistent with the rest of the product. An action keeps its name through the flow.
- Loading, empty, error, disabled and success states exist and look intended.

## Code

- No raw color values where a token exists, and no second source of tokens.
- Server components by default; `"use client"` only where there is interaction.
- Existing behavior is intact: session handling, navigation, links and data.
