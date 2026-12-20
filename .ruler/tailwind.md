---
description: Tailwind CSS size utility preference (web frontend only)
globs: ["apps/web/**/*.tsx", "apps/web/**/*.jsx"]
alwaysApply: false
---

# Tailwind `size-*` for Square Dimensions

When width and height are equal, use one `size-*` utility instead of a `w-*` and `h-*` pair: `size-4`, `md:size-6`, `size-[24px]`, `size-full`. Keep separate `w-*` and `h-*` only when the values differ (`w-64 h-48`; `w-screen h-screen` too, since those are 100vw and 100vh). Viewport units have `size-*` forms in v4 (`size-dvh`), and the replacement keeps your variants and `!` position.

**Enforced** in `apps/web`: `conventions/size-shorthand` in `tooling/eslint/conventions.mjs` checks class strings in `className`, `cn()`, `clsx()`, `cva()` and `twMerge()`, and its message gives the `size-*` replacement. Vendored shadcn in `core/components/ui/**` is excluded (stated in that config), not reformatted.
