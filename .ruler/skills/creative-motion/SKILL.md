---
name: creative-motion
description: Repository workflow for web motion. Use when planning, designing, building or fixing animation in apps/web, including scroll storytelling, pinned or scrubbed scenes, parallax, hero entrances, SVG drawing, GSAP or ScrollTrigger work, and cinematic landing pages. Decides whether to animate, picks the lightest tool, routes to the right motion skills, and sets what counts as done. Not for a plain hover or color change, backend work or Flutter.
---

# Creative motion

This skill decides the order of motion work and which skills to load. It does not repeat them. Load `frontend-design-quality` first when the screen itself is new.

When instructions conflict, follow this order: security, accessibility and correct behavior; what the user asked for; the approved design; repository rules and `.ruler/OVERRIDES.md`; the storyboard; upstream motion skills.

**Asked only for a plan or proposal?** Do steps 1 to 4 and answer in the conversation. Edit nothing, install nothing, and say what building it would need.

## 1. Decide how much motion the screen wants

| Mode | Motion |
| --- | --- |
| **Persuade**, **Experience** | May tell a story. Scroll scenes are allowed, each with a storyboard row |
| **Operate** | Quick feedback only, in CSS. No scroll scenes, no entrances on repeated visits |
| **Read** | Almost none. Nothing moves near text being read |

Name each animation's purpose: feedback, where something came from, what changed, or how something works. No purpose, no animation. Upstream duration limits are for interface feedback. A scrubbed scene has a distance, not a duration.

## 2. Pick the lightest tool

1. **CSS transition or keyframe**: hover, press, a state set by an attribute, one entrance.
2. **The existing component**: Base UI and `tw-animate-css` already animate dialogs, menus and toasts.
3. **CSS scroll timelines** (`animation-timeline`): one simple scroll-linked effect, such as a progress line or a parallax layer. Check current browser support, wrap it in `@supports`, and let other browsers show the finished state.
4. **GSAP**: a timeline of several parts, a story in steps, linked scroll scenes, or a sequence that code must control.

**The GSAP skills are installed; the GSAP library may not be.** Check `apps/web/package.json`. If `gsap` is missing, explain why the CSS options are not enough and get the user's approval, then follow "Adding the runtime" in `docs/motion-standards.md`. A request for an animated page is not approval to add a package. Lenis, ScrollSmoother, Motion and Three.js need their own reason and approval.

## 3. Load only what the task needs

| Task | Skill |
| --- | --- |
| One simple animation | `animate` |
| Several elements moving together | `choreograph` |
| A GSAP tween or timeline | `gsap-core`, `gsap-timeline` |
| Scroll-linked, pinned or parallax scene | `gsap-scrolltrigger`; to build it, also `gsap-react` and `gsap-performance` |
| SVG drawing, text splitting, FLIP | `gsap-plugins` |
| Mapping, clamping, snapping values | `gsap-utils` |
| Drag, swipe, momentum | `gestures` |
| It stutters | `animation-performance` |
| Where should motion go, or come out? | `find-animation-opportunities`, `remove-animations` |
| Audit a whole surface | `improve-animations`, report only |
| Naming an effect someone described | `animation-vocabulary` |
| Evidence that it works | `motion-browser-review` |

Don't load them all. Visual direction still comes from `impeccable` or `frontend-design`; these skills only make it move.

`review-animations` can only be started by a person. Suggest that they type `/review-animations`, and never open its files to stand in for it. `motion-browser-review` covers the review when they don't.

## 4. Storyboard before code

Fill in [references/storyboard.md](references/storyboard.md), one row per scene, with values from `docs/motion-standards.md`. If a row's purpose or fallback is empty, drop the scene. One held scene is usually enough for a page.

## 5. Build

Substantial motion work, meaning any scroll scene, a timeline of several parts, or motion across a page, goes to the `web-frontend-developer` agent with the storyboard in its brief. If you are that agent, do it yourself.

Follow [references/scene-rules.md](references/scene-rules.md): ownership, cleanup, responsive scenes, reduced motion, and how a page works before and without JavaScript. Get the static page right first. Then add scenes one at a time, top to bottom, and check each before the next.

## 6. Finish

Load `motion-browser-review`. A build, a type check or a screenshot doesn't show that motion works. Report the skills you loaded, the storyboard, what was cut and why, evidence paths, measured results apart from opinions, and what was not tested.
