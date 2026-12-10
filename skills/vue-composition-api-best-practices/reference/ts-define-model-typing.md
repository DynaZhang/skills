---
title: Give defineModel a Type or a Default, Never Neither
impact: MEDIUM
impactDescription: defineModel without required, a default, or an explicit type is either ModelRef<T | undefined> or ModelRef<any>, so the parent's value is silently optional
type: best-practice
tags: [vue3, typescript, composition-api, defineModel, v-model, type-safety]
---

# Give defineModel a Type or a Default, Never Neither

**Impact: MEDIUM** - `defineModel<T>()` returns `ModelRef<T | undefined>`: the prop is optional by default, so every read needs a guard even when the parent always binds it. Add `required: true` or a default value and the `undefined` disappears from the type; omit the type argument as well and the whole model becomes `any`, which is how a two-way contract quietly stops being checked.

Scope: this file covers the type contract. For a default that does not stay in sync with the parent, see `vue-debug-guides` › `define-model-default-value-sync`; for mutating an object model without emitting, see `vue-debug-guides` › `definemodel-object-mutation-no-emit`.

## Task Checklist

- [ ] Pass a type argument, a default value, or both — never call `defineModel()` bare
- [ ] Add `required: true` when the parent is expected to bind the model
- [ ] Name extra models (`defineModel<number>('count')`) so each gets its own contract
- [ ] Declare modifiers with the second type argument and read them from the tuple form
- [ ] Expect `undefined` in the type when neither `required` nor a default is given

## The Problem

The optional form looks identical at the call site but produces a different type:

```vue
<script setup lang="ts">
// ModelRef<string | undefined> — the parent may not bind at all
const title = defineModel<string>()
</script>

<template>
  {{ title.toUpperCase() }} <!-- Error: 'title' is possibly 'undefined' -->
</template>
```

```vue
<script setup lang="ts">
// ModelRef<any> — no contract at all
const value = defineModel()
</script>
```

The first case compiles a null-guard into every read; the second silently accepts any payload from the parent, including none.

## Solution 1: required, a Default, or Both

```vue
<script setup lang="ts">
// ModelRef<string> — the parent must bind v-model
const title = defineModel<string>({ required: true })

// ModelRef<number> — undefined is removed by the default
const count = defineModel<number>(0)
</script>
```

A default also decides what the model reads as before the parent ever writes it, and `required: true` produces a development warning when the model is not bound.

## Solution 2: One Name Per Model

Each `v-model:name` needs its own declaration; the type argument belongs to that name:

```vue
<script setup lang="ts">
const value = defineModel<string>({ required: true })          // v-model
const count = defineModel<number>('count', { default: 0 })     // v-model:count
const tags = defineModel<string[]>('tags', { default: () => [] }) // v-model:tags
</script>
```

An array or object default must be a factory so each instance gets its own value — the same rule as any non-primitive default.

## Solution 3: Modifiers Are a Second Type Argument

```vue
<script setup lang="ts">
const [title, modifiers] = defineModel<string, 'trim' | 'capitalize'>()

function update(next: string) {
  title.value = modifiers.trim ? next.trim() : next
}
</script>
```

The second type argument lists the modifiers the component understands. `modifiers.trim` is typed `true | undefined`, so an unsupported modifier name is a compile error at the call site rather than an unread option.

## Why This Works

`defineModel` generates a `modelValue` prop plus an `update:modelValue` emit, and the prop is optional unless told otherwise — that is the source of the `undefined` in `ModelRef<T | undefined>`. The returned ref writes through by assigning a new value and emitting; it does not deep-observe, so mutating `model.value.field` changes the object the parent already holds without emitting anything. That distinction is the whole reason the object-mutation entry exists as a separate gotcha.

## Reference

- [Vue.js Components — defineModel](https://vuejs.org/api/sfc-script-setup.html#definemodel)
- [Vue.js TypeScript — Typing Component Props](https://vuejs.org/guide/typescript/composition-api.html#typing-component-props)
