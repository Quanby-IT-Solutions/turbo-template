# Scene rules

`docs/motion-standards.md` has the values, the file layout and the steps for adding GSAP.

## Ownership

- Only `apps/web/core/motion/` may import `gsap`. It registers plugins once, in the browser, and offers a scene hook built on `useGSAP` and `gsap.matchMedia`. Create it with the first scene; reuse it after that.
- Feature code still may not use effects or raw timers. The scene hook is the way to run motion, not a reason for a lint suppression.
- Keep a scene in a small client component. The route stays thin, and the content around the scene stays on the server.
- The hook scopes selectors to a ref and reverts everything it made on unmount, or when a dependency or a media condition changes.
- Wrap handlers that start animations later in `contextSafe`. Remove your own listeners, observers and frame callbacks in the cleanup.
- Stop only what the scene created. Never kill every ScrollTrigger or clear the global timeline: other features own triggers too.
- Give each ScrollTrigger an `id`. Create them from the top of the page down, or set `refreshPriority`.

## Page first, motion second

- The server renders the finished state, in semantic HTML. Never hide content in CSS and wait for JavaScript to show it: scripts can be slow, blocked or never arrive.
- No `window` or `document` while rendering, and no markup that differs between server and browser.
- A hidden start state is set before paint, only by the running scene and only on its own elements. Never set one on the largest text.
- Hold a scene with `position: sticky` inside a taller track, and let ScrollTrigger only scrub it. Use `pin` when sticky cannot do it, and first check that no ancestor has a transform, filter or containment, and that React doesn't reorder the pinned element.
- Reserve the scene's height in CSS, so nothing shifts when the script arrives. One CSS rule decides whether a scene is held, and the script reads that rule.

## What may move

- `transform` and `opacity`. A stroke dash on a few SVG paths is fine. No width, height, top, margin or animated blur.
- No React state on every frame. Write to elements, or change one attribute when a step changes.
- No custom property on a parent that many children read.
- `will-change` only while an element moves. Pause loops and canvas work off screen.

## Conditions

- Hold a scene only from 64rem wide and 42rem high, and only when everything readable in it fits the lowest window that passes.
- With reduced motion: no spatial movement, parallax, holding or scrubbing. State changes stay, instantly. React to the setting changing while the page is open.
- Below the held size: the static layout, or a short scrub.
- Motion that starts by itself and lasts over five seconds needs a pause control. Nothing flashes more than three times a second.

## Scroll

- Native scrolling only. No wheel handlers, no snapping between sections.
- `scrub: true` where position is the meaning. A numeric scrub only where lag helps, such as depth layers.
- Controls inside a held scene work at any point of it. Tabbing never traps focus or moves the page unexpectedly.
- An anchor lands on a finished state. An answer to a control never waits for scrolling.
- Refresh when the measured layout changes: fonts loaded, a section above opened. Never on scroll.

## Security

- No inline script or remote asset that needs a looser Content Security Policy. Motion never touches session or auth code.
