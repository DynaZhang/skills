---
title: Annotate the computed Call, Not the Variable
impact: LOW
impactDescription: A computed value is a ComputedRef, so annotating the variable with the inner type fails to compile, and a writable computed's generic types the setter as well as the getter
type: best-practice
tags: [vue3, typescript, composition-api, computed, writable-computed, type-inference]
---

# Annotate the computed Call, Not the Variable

**Impact: LOW** - `computed()` returns a `ComputedRef<T>`, not a `T`. Annotating the variable with the inner type is the most common way to break it, and the fix is a generic on the call. For writable computed the same generic applies to *both* the getter's return and the setter's parameter, which is what to check when the setter needs to accept a wider value than the getter produces.

## Task Checklist

- [ ] Let `computed` infer from the getter, and read `.value` at the use site
- [ ] Put the type argument on `computed<T>(…)` when the inference is too wide
- [ ] Type writable computed with the *narrower* side — the setter and getter share one generic
- [ ] Use an explicit setter function when the setter must accept a wider type
- [ ] Never assign to a `ComputedRef` — it is readonly by type, not just by convention

## The Problem

The inner type is not the ref's type:

```ts
const items = ref<Item[]>([])

// Error: Type 'ComputedRef<number>' is not assignable to type 'number'
const total: number = computed(() => items.value.length)
```

The reflex fix — asserting or reading `.value` at declaration — either defeats the reactivity or moves the error somewhere less obvious:

```ts
const total = computed(() => items.value.length).value  // number, computed once, never updates
```

Two more cases lose type information without any error at all: a getter returning string literals widens to `string`, and a writable computed silently accepts whatever the setter's parameter is inferred from the getter.

## Solution 1: The Generic Goes on the Call

```ts
const items = ref<Item[]>([])

// Annotating the call keeps the ref and fixes the element type
const total = computed<number>(() => items.value.length)

total.value // number
```

```ts
// Inferred as ComputedRef<string> — the union is lost
const status = computed(() => (busy.value ? 'loading' : 'idle'))

// Keep the union
const status = computed<'idle' | 'loading'>(() => (busy.value ? 'loading' : 'idle'))
```

Inference from the getter is usually right, so the generic is a repair for the two cases above rather than a default habit.

## Solution 2: A Writable Computed Shares One Generic

`computed<T>({ get, set })` types the getter's return *and* the setter's parameter as `T`:

```ts
const raw = ref<string | null>(null)

const selected = computed<string>({
  get: () => raw.value ?? '',
  set: (value) => {
    raw.value = value.trim() === '' ? null : value.trim()
  },
})
```

`T = string` is the right choice here: the getter never returns `null`, and converting `null` to `''` belongs in the getter, not in the setter's accepted input.

## Solution 3: Asymmetric Setter Means You Do Not Want a Writable Computed

If the setter genuinely has to accept `string | null` while the getter returns `string`, the shared generic cannot express it. Write the setter as a function and stop pretending it is a ref:

```ts
function setSelected(value: string | null) {
  raw.value = value?.trim() || null
}
```

```vue
<template>
  <!-- Explicit accessor pair instead of v-model on a writable computed -->
  <Picker :model-value="selected" @update:model-value="setSelected" />
</template>
```

`v-model` on a writable computed requires the setter to accept exactly what the child emits, so an asymmetric pair is always a smell: either widen the getter (return `string | null`) or narrow the setter.

## Why This Works

`ComputedRef<T>` extends `Ref<T>` with `readonly value: T`, so a computed can be passed anywhere a `Ref<T>` or `MaybeRef<T>` is expected and the callee cannot write to it — the readonly direction is the safe one, which is why `create-adaptable-composable` recommends `MaybeRefOrGetter` for read-only inputs. The generic on `computed<T>` types the getter's return contract; for the object form it types the setter's parameter from the same `T`, which is why asymmetric accessors cannot be expressed.

Assignment to `.value` on a computed is rejected by the type checker; see `vue-debug-guides` › `computed-return-value-readonly` for the runtime side of the same rule.

## Reference

- [Vue.js Computed Properties](https://vuejs.org/guide/essentials/computed.html)
- [Vue.js TypeScript — Typing computed](https://vuejs.org/guide/typescript/composition-api.html#typing-computed)
