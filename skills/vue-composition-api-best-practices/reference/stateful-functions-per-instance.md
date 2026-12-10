---
title: Keep Stateful Functions Inside setup, Never at Module Scope
impact: MEDIUM
impactDescription: A debounce, throttle, or cache created at module scope is shared by every instance, so one component's pending call cancels another's
type: gotcha
tags: [vue3, composition-api, debounce, throttle, lifecycle, cleanup, scope]
---

# Keep Stateful Functions Inside setup, Never at Module Scope

**Impact: MEDIUM** - `<script setup>` runs once per instance, so a `debounce()` created in the body is already per-instance — the `methods` sharing bug from the Options API cannot happen there. It reappears when the function is hoisted out of setup: a module-scope constant is evaluated once for the whole app, so every instance shares one timer, one cache, and one pending call.

## Task Checklist

- [ ] Create debounced/throttled functions inside setup or inside a composable body
- [ ] Never place a stateful function at module scope, even behind `export const`
- [ ] Cancel pending work with `onScopeDispose` so it also cleans up inside an `effectScope`
- [ ] Prefer `onScopeDispose` over `onUnmounted` when the cleanup lives in a composable
- [ ] Do not recreate the function inside `computed` or a getter — each evaluation makes a new one

## The Problem

Module scope is evaluated once, so the timer is shared:

```ts
// useSearch.ts — the bug: one timer for every caller in the app
import { debounce } from 'lodash-es'

const runSearch = debounce((query: string) => { /* fetch */ }, 300)

export function useSearch() {
  const query = ref('')
  watch(query, (value) => runSearch(value))
  return { query }
}
```

Two `useSearch()` callers now cancel each other: typing in one panel clears the pending call from another. In a table with one row per `useSearch`, no row ever fires reliably.

The second form of the same bug is subtler — creating the function inside a getter:

```ts
// A new debounce on every evaluation, so the previous pending call is orphaned
const search = computed(() => debounce(fetchResults, 300))
```

## Solution 1: setup and Composable Bodies Are Per-Instance

```ts
// useDebouncedCallback.ts
export function useDebouncedCallback<T extends (...args: any[]) => void>(
  fn: T,
  wait = 300,
) {
  let timer: ReturnType<typeof setTimeout> | undefined

  const call = (...args: Parameters<T>) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), wait)
  }

  const cancel = () => clearTimeout(timer)
  onScopeDispose(cancel)      // one cleanup per instance, automatic

  return { call, cancel }
}
```

```ts
// useSearch.ts — timer lives inside the call, so it is per-instance
export function useSearch(run: (query: string) => void) {
  const query = ref('')
  const { call } = useDebouncedCallback(run, 300)

  watch(query, (value) => call(value))
  return { query }
}
```

Each component that calls `useSearch()` gets its own timer, because the composable body runs per call.

## Solution 2: onScopeDispose Beats onUnmounted

`onUnmounted` is only valid inside a component instance. A composable may be called from an `effectScope`, a plugin, or a test without a component, where the hook warns and silently does nothing:

```ts
export function useDebouncedCallback(fn: () => void, wait = 300) {
  let timer: ReturnType<typeof setTimeout> | undefined

  const call = () => {
    clearTimeout(timer)
    timer = setTimeout(fn, wait)
  }

  // Works in setup, in effectScope, and in a detached test scope
  onScopeDispose(() => clearTimeout(timer))

  return { call }
}
```

Use `onUnmounted` only for work that genuinely requires a mounted component (DOM listeners on `document` that must outlive the element, for example).

## Solution 3: Module Scope Only for Stateless Helpers

If a value really must live at module scope, it must not accumulate per-instance state — caches keyed by something, pure formatters, or constants:

```ts
// Fine: no per-instance state, nothing to cancel
export const formatDate = (value: Date) => value.toISOString().slice(0, 10)

// Not fine: per-instance data hoisted out of setup, shared by every caller
// const cache = new Map<string, Result>()

// Acceptable: the sharing is intentional and the cache is bounded
const cache = new Map<string, Result>()

export function getResult(id: string): Result {
  const hit = cache.get(id)
  if (hit) return hit
  const value = compute(id)
  if (cache.size > 100) cache.clear()
  return value
}
```

The distinction is not "module scope is wrong" — it is "state that belongs to an instance must be created where the instance is created".

## Why This Works

A `<script setup>` block compiles into a `setup()` function, so every statement in it runs once per component instance. A module-level statement runs once per module load, which in a bundled app means once, total. The Options API made this visible by putting `methods` on a shared prototype; the Composition API moves the hazard from `methods` to the top level of the file, where it is easier to miss because the code looks like a plain constant.

## Reference

- [Vue.js Reactivity Fundamentals — Stateful Methods](https://vuejs.org/guide/essentials/reactivity-fundamentals.html#stateful-methods)
- [Vue.js Composition API — onScopeDispose](https://vuejs.org/api/composition-api-lifecycle.html#onscopedispose)
