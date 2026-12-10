---
title: Declare Generic Components with the generic Attribute
impact: MEDIUM
impactDescription: Without a generic parameter a reusable list or tree component types its items as unknown, forcing every slot consumer to cast
type: best-practice
tags: [vue3, typescript, composition-api, generic-components, defineSlots, script-setup, type-inference]
---

# Declare Generic Components with the generic Attribute

**Impact: MEDIUM** - A reusable list, table, or tree has one type parameter by nature: the item. Without `generic`, that type is either `unknown` (and every consumer casts) or duplicated per item type (and the component is copied). The `generic` attribute on `<script setup lang="ts">` makes the parameter flow through props, emits, and slots at once.

## Task Checklist

- [ ] Put `generic="T …"` on the `<script setup lang="ts">` tag, not on a `defineOptions` call
- [ ] Use `T` in `defineProps`, `defineEmits`, `defineSlots`, and `defineModel`
- [ ] Make sure `T` appears in at least one prop, or it cannot be inferred
- [ ] Constrain `T` (`T extends { id: string }`) when the component needs a guaranteed member
- [ ] Turn on `strictTemplates` so consumers get the inferred slot types

## The Problem

The item type has nowhere to go, so it collapses:

```vue
<script setup lang="ts">
interface Props {
  items: unknown[]           // every consumer casts at the slot
  selected?: unknown
}
defineProps<Props>()

defineSlots<{ item(props: { item: unknown }): any }>()
</script>
```

```vue
<template>
  <ItemList :items="users">
    <template #item="{ item }">
      {{ item.name }} <!-- Error: Property 'name' does not exist on type 'unknown' -->
    </template>
  </ItemList>
</template>
```

The alternative — `any[]` — compiles and removes the check entirely, which is how these components end up with a cast in every consumer.

## Solution 1: One Generic Covers Props, Emits, and Slots

```vue
<!-- ItemList.vue -->
<script setup lang="ts" generic="T extends { id: string }">
defineProps<{
  items: T[]
  selected?: T
}>()

const emit = defineEmits<{
  select: [item: T]
}>()

defineSlots<{
  item(props: { item: T; index: number }): any
}>()
</script>

<template>
  <ul>
    <li
      v-for="(item, index) in items"
      :key="item.id"
      :class="{ active: item === selected }"
      @click="emit('select', item)"
    >
      <slot name="item" :item="item" :index="index">{{ item.id }}</slot>
    </li>
  </ul>
</template>
```

The consumer's `T` is inferred from `:items` — no annotation at the call site:

```vue
<script setup lang="ts">
import type { User } from './types'

const users = ref<User[]>([])

function onSelect(user: User) { /* user is User, not unknown */ }
</script>

<template>
  <ItemList :items="users" @select="onSelect">
    <template #item="{ item, index }">
      {{ index }} {{ item.name }} <!-- item: User -->
    </template>
  </ItemList>
</template>
```

## Solution 2: Multiple Parameters and Derived Keys

`generic` accepts a full type parameter list, so a component can derive one type from another:

```vue
<script setup lang="ts" generic="T, K extends keyof T">
defineProps<{
  rows: T[]
  column: K
}>()

defineSlots<{
  cell(props: { value: T[K] }): any
}>()
</script>
```

Here `column: 'name'` narrows the slot's `value` to `T['name']`, so the consumer's slot body is typed by the column it passed rather than by the whole row.

## Solution 3: Generic Models

`defineModel` accepts the parameter like any other macro:

```vue
<script setup lang="ts" generic="T">
const selected = defineModel<T>({ required: true })

defineProps<{ options: T[] }>()
</script>
```

`T` is inferred from `options`, and the model contributes the same `T` — useful for a wrapper that both lists options and holds a selection.

## Limits Worth Knowing

- **`T` must be inferable from a prop.** If the type parameter only appears in a slot signature, the compiler has nothing to infer from and `T` falls back to its constraint.
- **Generics are erased.** There is no runtime check on `T`, so a wrongly typed array is not caught at runtime — the same limitation as in [ts-complex-prop-types](ts-complex-prop-types.md).
- **Consumers cannot pass an explicit type argument** in a template; inference from props is the only channel.
- **`generic` requires `lang="ts"`** and Vue 3.3+.

## Why This Works

The `generic` attribute is parsed as a TypeScript type parameter list and attached to the generated component type, so props, emits, and slots are all instantiated from the same parameter at the call site. The parent's template is type-checked against that instantiation, which is why `strictTemplates` is what surfaces the inferred slot types — without it the parent's slot bodies stay loosely typed.

## Reference

- [Vue.js TypeScript — Generic Components](https://vuejs.org/guide/typescript/composition-api.html#generic-components)
- [Vue.js TypeScript — Typing Component Slots](https://vuejs.org/guide/typescript/composition-api.html#typing-component-slots)
