---
name: mobile-design-quality
description: Repository workflow for Flutter app UI in apps/mobile. Use when planning, designing, building, redesigning or reviewing a mobile screen, flow, onboarding, navigation or widget. Sets the brief and design direction, routes to the right Flutter skill, and defines what counts as done. Not for web pages, backend work or store submission.
---

# Mobile design quality

Start here for any visible work in `apps/mobile`. This skill decides the order of work and which other skill to load. It does not repeat them.

When instructions conflict, follow this order: security, privacy, accessibility and correct behavior; approved requirements; the approved brand; enforced repository rules; platform conventions and the design direction for this task; specialized skills; inspiration.

**Asked only for a plan or review?** Do steps 1 to 3, name the checks step 5 would need, and answer in the conversation. Edit nothing, install nothing, and don't claim anything was rendered or measured.

## 1. Read first

- `.ruler/mobile-rules.md` and `docs/mobile-design-standards.md`: real paths, tokens, navigation and known gaps.
- The screen you will change, its providers, and the widgets in `apps/mobile/lib/shared/widgets`.
- `docs/PRODUCT.md` and `docs/DESIGN.md` when the project has them. The template has no brand: don't invent one, and don't create these files unless a person confirms the facts.

## 2. Load only what the task needs

| Task | Skill |
| --- | --- |
| Building or changing a screen, provider, route or theme | `flutter-ui-architecture` |
| Any new screen; tablets, rotation, large text, screen readers | `flutter-adaptive-accessibility` |
| Animation, scroll effects, gestures, transitions | `flutter-motion` |
| Jank, slow lists, startup, memory | `flutter-performance` |
| Tests, screenshots, emulator or device evidence | `flutter-device-review` |
| A layout exception: overflow, unbounded height or width | `flutter-fix-layout-issues` |
| Visual direction, critique or polish | `impeccable`, native references only |
| A specific question: palette, type, UX pattern | `ui-ux-pro-max` with `--stack flutter`, or `--domain` |
| Store submission, privacy answers | `mobile-store-release` |

One skill leads the visual direction at a time. The rules for using `impeccable` and `ui-ux-pro-max` on Flutter are in `.ruler/OVERRIDES.md`.

Don't load web skills here: `frontend-design-quality`, `creative-motion`, `gsap-*`, `animate` and the other web motion skills, `tailwind-shadcn`, `playwright-cli`. A logic-only Dart fix needs none of these design skills.

## 3. Set the direction before writing widgets

Fill in [references/mobile-brief.md](references/mobile-brief.md) for a new screen or redesign. A small fix needs one or two lines.

- **Brand moment or daily task?** Onboarding and first runs may be expressive, and must be skippable. Screens used every day are quiet, fast and familiar.
- **One primary action** per screen, within reach of a thumb, with the information order that task needs.
- **Platform**: follow system navigation, back behavior and controls on each platform. The approved brand and accessibility win over imitating the platform.

These choices make an app look generated or like a website in a phone. Use one only with a reason: a stack of identical cards, gradients or blur for decoration, icons that carry no meaning, a web navbar or hover states, centered everything, motion on every item, invented users or numbers.

## 4. Build within the system

- Substantial UI or motion work goes to the `flutter-expert` agent with the brief. If you are that agent, do it yourself.
- Use `ColorScheme`, `TextTheme` and the tokens in `app_styles.dart`. Add no second theme system and no package without approval.
- Design every state that can happen: loading, empty, error, offline, permission denied, disabled, success. Say which don't apply.
- Get layout, large text and semantics right before adding motion.

## 5. Check it

A visible change needs rendered evidence: load `flutter-device-review`. A passing `flutter analyze` or reading the code doesn't show that a screen looks right.

## 6. Report

State the skills you loaded, the direction, files touched, states covered, sizes and settings checked, evidence paths, commands with results, and what you did not test. Never list a check you did not run.
