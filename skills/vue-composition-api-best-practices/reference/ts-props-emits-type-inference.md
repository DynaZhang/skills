---
title: Let the Type Declaration Generate the Runtime Props
impact: HIGH
impactDescription: Hand-written runtime props and hand-cast PropType declarations drift from the type, and every prop without a cast degrades to any
type: best-practice
tags: [vue3, typescript, composition-api, defineProps, defineEmits, script-setup, type-inference]
---

# Let the Type Declaration Generate the Runtime Props

**Impact: HIGH** - In `<script setup>` there is no `this`, so `defineComponent` is not what enables inference — the macro's type argument is. Declaring props with the runtime object form keeps the type and the runtime declaration as two separate hand-maintained facts: each `PropType` cast can drift from the real type, and each prop without a cast silently widens to `any`.

Scope: this file covers where the type comes from. For a validator that references a `script setup` variable, see `vue-debug-guides` › `prop-defineprops-scope-limitation`. For the compiler error caused by mixing runtime and type arguments, see `vue-debug-guides` › `defineEmits-no-runtime-and-type-mixed`.

## Task Checklist

- [ ] Declare props and emits with the type argument — `defineProps<Props>()`, `defineEmits<Emits>()`
- [ ] Drop `defineComponent` wrapping; it adds nothing under `<script setup>`
- [ ] Export the `Props` / `Emits` interfaces so callers and tests can import them
- [ ] Put the runtime declaration back only where a validator is genuinely required, and derive its type from the same source
- [ ] Never annotate the macro result as `any` to silence an error

## The Problem

The runtime form asks you to restate the type on every prop, and the compiler cannot check that restatement:

```vue
<script setup lang="ts">
import type { PropType } from 'vue'

interface Item {
  id: string
  label: string
}

const props = defineProps({
  items: { type: Array as PropType<Item[]>, required: true }, // cast is unchecked
  title: { type: String, required: true },                    // string
  count: { type: Number, default: 0 },                        // number
  meta: { type: Object },                                     // any — no cast written
  onSelect: { type: Function },                               // (...args: any[]) => any
})
</script>
```

`meta` and `onSelect` are the failure mode: nothing forces a cast, so the type decays to `any` exactly where the shape is most interesting. Meanwhile `PropType<Item[]>` is a claim with no verifier — change `Item` and this line still compiles.

## Solution 1: The Type Argument Is the Declaration

Under `<script setup>` the compiler reads the type and emits the runtime declaration for you:

```vue
<script setup lang="ts">
interface Item {
  id: string
  label: string
}

interface Props {
  items: Item[]
  title: string
  count?: number
}

const props = defineProps<Props>()
</script>
```

```js
// What the compiler emits (abridged)
props: {
  items: { type: Array, required: true },
  title: { type: String, required: true },
  count: { type: Number, required: false },
}
```

`required` follows the `?`. `Item` never appears at runtime, so the object type is emitted as `Array` — the type is precise, the runtime check is coarse, and that is the intended trade.

Emits work the same way, and the type argument is what types both sides:

```vue
<script setup lang="ts">
interface Emits {
  select: [item: Item]
  'update:page': [page: number]
}

const emit = defineEmits<Emits>()

emit('select', item)     // checked against [item: Item]
emit('update:page', '2') // Error: string is not assignable to number
</script>
```

## Solution 2: Defaults Belong to withDefaults, Not to the Type

A type cannot express a default. `withDefaults` is the only place a type-declared prop gets one before Vue 3.5, where reactive destructuring also works:

```vue
<script setup lang="ts">
interface Props {
  items: Item[]
  count?: number
  label?: string
}

// Before Vue 3.5
const props = withDefaults(defineProps<Props>(), {
  count: 0,
  label: 'untitled',
})
```

```vue
<script setup lang="ts">
// Vue 3.5+ — destructured defaults keep reactivity
const { count = 0, label = 'untitled' } = defineProps<Props>()
</script>
```

A default narrows the type as well as the runtime value: `withDefaults` removes `undefined` from every prop it supplies a default for, so `props.count` is `number`, not `number | undefined`. Reactive destructuring does the same for the destructured binding.

Keep the `?` on defaulted props anyway. Writing `count: number` in the interface makes the prop required from the caller's side, and `withDefaults` then has nothing left to fill in.

## Solution 3: Export the Interfaces

Callers, route definitions, and tests need the same types the component uses. Export them from a plain module rather than re-declaring them at each call site:

```ts
// types.ts
export interface Item {
  id: string
  label: string
}
```

```vue
<script setup lang="ts">
import type { Item } from './types'

const props = defineProps<{ items: Item[] }>()
</script>
```

## Why This Works

`defineProps` and `defineEmits` are compiler macros, not functions: they are hoisted out of setup and replaced with a runtime `props` / `emits` option. Because the macro is evaluated statically, it can only use types that are resolvable without running code — a local `interface`, or an `import type`. That restriction is the price for having exactly one declaration.

## Reference

- [Vue.js TypeScript — Typing Component Props](https://vuejs.org/guide/typescript/composition-api.html#typing-component-props)
- [Vue.js TypeScript — Typing Component Emits](https://vuejs.org/guide/typescript/composition-api.html#typing-component-emits)
