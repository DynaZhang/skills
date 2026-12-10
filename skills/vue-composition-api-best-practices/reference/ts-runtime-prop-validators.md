---
title: Derive Validator Types From the Runtime Constant
impact: MEDIUM
impactDescription: The type-based props form has no validator slot, and re-typing a runtime constant by hand lets the validator and the type drift apart
type: best-practice
tags: [vue3, typescript, composition-api, defineProps, prop-validator, proptype, type-safety]
---

# Derive Validator Types From the Runtime Constant

**Impact: MEDIUM** - `defineProps<T>()` has nowhere to put a `validator`, so adding runtime validation means switching to the object form and re-typing each prop with `PropType<T>`. That cast is unchecked: declare `PropType<'sm' | 'md'>` while the validator accepts `'lg'` and both compile. The fix is to derive the type from the same constant the validator uses, so the two cannot disagree.

## Task Checklist

- [ ] Put the allowed values in an exported `as const` array, and derive the union from it
- [ ] Bind `PropType<T>` to that derived type, never to a hand-written union
- [ ] Keep validation for a single prop's shape only — cross-prop rules belong outside the macro
- [ ] Never rely on a validator for security; it is stripped from production builds
- [ ] Prefer the type-based form when no runtime check is needed, so there is only one declaration

## The Problem

Validation and typing become two independent statements:

```vue
<script setup lang="ts">
import type { PropType } from 'vue'

defineProps({
  size: {
    type: String as PropType<'sm' | 'md'>,      // claims two values
    validator: (v: string) => ['sm', 'md', 'lg'].includes(v), // accepts three
  },
})
</script>
```

Nothing connects the cast to the array. Adding `'xl'` to the validator still compiles; narrowing the union still compiles; a caller passing `'lg'` type-checks against `'sm' | 'md'` and then passes validation at runtime.

## Solution 1: One Constant, Both Sides

Derive the type from the runtime list so there is a single place to change:

```ts
// size.ts
export const SIZES = ['sm', 'md', 'lg'] as const
export type Size = (typeof SIZES)[number]   // 'sm' | 'md' | 'lg'
```

```vue
<script setup lang="ts">
import type { PropType } from 'vue'
import { SIZES, type Size } from './size'

defineProps({
  size: {
    type: String as PropType<Size>,
    required: true,
    validator: (value: string) => (SIZES as readonly string[]).includes(value),
  },
})
</script>
```

Adding `'xl'` to `SIZES` widens the type and the validator together. The cast can no longer disagree with the check, because both read the same array.

## Solution 2: Keep Cross-Prop Rules Out of the Macro

A validator sees one prop, runs only in development, and cannot reach the rest of `script setup`. Anything that involves two props or the component's own state belongs in a `computed` guard:

```vue
<script setup lang="ts">
const props = defineProps<{
  min: number
  max: number
  value: number
}>()

// Not expressible as a validator: it needs three props at once
const isConsistent = computed(
  () => props.min <= props.value && props.value <= props.max,
)
</script>
```

The same restriction rules out validating against a runtime config store, an i18n locale, or a `ref`: the macro is hoisted out of setup, and a validator cannot see `min` / `max` or any other setup variable either. See `vue-debug-guides` › `prop-defineprops-scope-limitation`.

## Solution 3: Share One Typed Predicate Across Props

When several props need the same shape check, export a predicate next to the constant so each declaration stays a one-liner and the type comes with it:

```ts
// size.ts
export const SIZES = ['sm', 'md', 'lg'] as const
export type Size = (typeof SIZES)[number]

export function isSize(value: unknown): value is Size {
  return typeof value === 'string' && (SIZES as readonly string[]).includes(value)
}
```

```vue
<script setup lang="ts">
import type { PropType } from 'vue'
import { isSize, type Size } from './size'

defineProps({
  size: { type: String as PropType<Size>, validator: isSize },
  align: { type: String as PropType<Size>, validator: isSize },
  title: { type: String, required: true },
})
</script>
```

A single `defineProps` call is either runtime or type — there is no per-prop choice inside one call, so mixing runtime and type arguments is a compile error (see `vue-debug-guides` › `defineEmits-no-runtime-and-type-mixed` for the emit equivalent). Deciding to validate one prop therefore decides the form for the whole component: keep the rest of the declarations flat, and push anything a validator cannot see into a `computed` guard.

## Why This Works

`PropType<T>` is a branded constructor annotation: it tells the compiler which TypeScript type the runtime `type` corresponds to, and nothing verifies the claim. Deriving `T` from an `as const` array moves the single source of truth to the value that also drives the runtime check, which is the only arrangement where a drift is impossible rather than merely discouraged.

One consequence worth stating plainly: validators are development-only. They are stripped in production builds and they run per prop, not per interaction — treat them as authoring feedback, not as input sanitisation.

## Reference

- [Vue.js Props — Prop Validation](https://vuejs.org/guide/components/props.html#prop-validation)
- [Vue.js TypeScript — Complex prop types](https://vuejs.org/guide/typescript/composition-api.html#type-based-declaration-syntax)
