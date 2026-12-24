# Frontend design system

What the template ships, and the decisions a project makes when it adopts a brand. The code is the source of truth: `apps/web/core/styles/globals.css` holds the tokens and `apps/web/core/components/ui` holds the primitives. This page does not repeat their values.

## What exists today

| Area | Where it is | Notes |
| --- | --- | --- |
| Color | Semantic roles in `globals.css`: background, foreground, card, popover, primary, secondary, muted, accent, destructive, border, input, ring, chart 1–5, sidebar | Light and dark. No success, warning or info role |
| Shape | `--radius`, with `radius-sm` to `radius-4xl` derived from it | Change the one value |
| Type | `--font-sans` and `--font-mono` | Sizes come from the Tailwind scale; no named type roles |
| Spacing, elevation | Tailwind scale | No project tokens |
| Motion | `tw-animate-css` in the primitives | No motion tokens. [motion-standards.md](motion-standards.md) proposes some |
| Components | shadcn `base-nova` on `@base-ui/react` | Icons are Hugeicons |

The template has no brand. Its colors are a starting point, not an identity to protect.

## Decisions for a new project

Fill these in a project built from the template, once a person has approved them. Put the answers in `docs/DESIGN.md`, and the values in `globals.css`. Leave a decision open rather than inventing one.

| Decision | Question to answer |
| --- | --- |
| Character | What three words should the product feel like, and what should it never feel like? |
| Color roles | Which brand color is `primary`? Which extra states does the product need? Does each pair pass contrast in both themes? |
| Type | Which families, for which roles, and are their licenses cleared? What are the scale and line lengths? |
| Spacing and density | Is it roomy or compact? Which screens differ? |
| Shape and elevation | Which radius, and what do shadows mean? |
| Icons and images | Which set, which sizes, and what counts as a real image? |
| States | How do hover, focus, active, disabled, loading and error look everywhere? |
| Motion | What moves, why, and what happens with reduced motion? |
| Voice | How do buttons, errors and empty states speak? |

Product facts, such as users, tasks and constraints, go in `docs/PRODUCT.md`. The `impeccable` skill reads both files from `docs/` and can interview you for them with `/impeccable init`.

## Rules for tokens

1. Name a token for its role, not its look: `--warning`, not `--orange`.
2. Add a token when a value has a meaning and will be reused. Otherwise use the scale.
3. Define light and dark together and check the contrast of both.
4. A marketing page may scope its own tokens to its root element. It must not change the global ones.
5. There is one token file. Do not add a Tailwind config or a generated design system beside it.
