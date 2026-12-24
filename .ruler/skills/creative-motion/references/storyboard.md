# Storyboard

One per scene, in page order, before any code.

| Field | Answer |
| --- | --- |
| Scene | A short name. It becomes the ScrollTrigger `id` |
| Purpose | What the reader understands because it moves |
| Moves | The elements, and which one leads. Everything else stays still |
| Direction | Where each element comes from and goes to, and why that way |
| Driver | Load, scroll position (scrub), or an action |
| Range | Trigger element, `start`, `end`, and the scroll distance in viewport heights |
| Hold | None, or what is held and for how long. At most two viewport heights without a reason |
| Timeline | Steps in order, the share of the range each one gets, and its easing |
| Backwards | What scrolling up does. Scrubbed scenes reverse; entrances don't replay |
| Narrow or low screens | A simpler version, or none. Nothing is held below 64rem wide |
| Reduced motion | The end state, complete and readable, with no movement or holding |
| Without JavaScript | The same end state |
| Keyboard and anchors | Where focus and `#links` land inside the scene |
| Test | The assertion that would fail if the scene broke |

Check the page as a whole:

- Does reading or acting ever wait for motion? It must not.
- Is there a fade-up on every section? Remove it.
- Does any scene only decorate? Remove it.
- Do two scenes use the same idea? Keep the better one.
- Does anything take over the wheel, the cursor or the scroll position? Remove it.
- A horizontal scene needs content that is itself a sequence. Otherwise stack it.
