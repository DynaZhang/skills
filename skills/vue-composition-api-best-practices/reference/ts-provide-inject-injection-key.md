---
title: Declare Provide/Inject Types with a Shared InjectionKey
impact: MEDIUM
impactDescription: Provider and consumer each type the same dependency by hand, so a mismatch compiles cleanly and only surfaces at runtime
type: gotcha
tags: [vue3, typescript, composition-api, provide-inject, injection-key, type-safety]
---

# Declare Provide/Inject Types with a Shared InjectionKey

**Impact: MEDIUM** - `inject()` takes its type from the **key**, never from the `provide()` call. With a string key plus a hand-written generic, the two sides are unrelated: both compile, nothing verifies they agree, and two `InjectionKey<T>` constants created from separate `Symbol()` calls type-check against each other while failing to match at runtime.

Scope: this file covers the type contract only. For who should own a dependency and how consumers should be allowed to mutate it, see `vue-best-practices` › `component-data-flow`. For object/array defaults that would otherwise be shared across consumers, see `vue-debug-guides` › `provide-inject-default-value-factory`.

## Task Checklist

- [ ] Export one `InjectionKey<T>` per dependency from a module that both sides import
- [ ] Never restate the type at the consumer — `inject<'light' | 'dark'>('theme')` is unchecked
- [ ] Decide required vs optional at the type level, not with `!` or `as T`
- [ ] Reuse the same key for `provide()` in setup and `app.provide()` at app level
- [ ] Keep `undefined` out of the provided type, or a missing provider becomes indistinguishable from a provided `undefined`

## The Problem

The provider's type never leaves the `provide()` call, so the consumer invents its own:

```ts
// Provider: runtime only
provide('theme', 'dark')

// Consumer: T is written by hand, and nothing checks it against the provider
const theme = inject<'light' | 'dark'>('theme') // 'light' | 'dark' | undefined
```

Swap the provider to an object and this still compiles. The mismatch surfaces as `theme.name is undefined` in a component far away from the change.

Typing the key does not help on its own, because the symbol identity — not the type — is what `inject()` matches at runtime:

```ts
// theme-context.ts
import type { InjectionKey } from 'vue'
export const themeKey: InjectionKey<ThemeContext> = Symbol('theme')

// feature/panel.ts — forgot to import, redeclared locally
import type { InjectionKey } from 'vue'
const themeKey: InjectionKey<ThemeContext> = Symbol('theme')
```

Both declarations are type-identical, so the consumer compiles. At runtime the parent chain holds no provider for *this* symbol, `inject()` returns `undefined`, and the failure appears only in the running app.

## Solution 1: One Exported Key Is the Only Declaration

Declare the type once, next to the key, and let both sides import it:

```ts
// theme-context.ts
import type { InjectionKey, Ref } from 'vue'

export interface ThemeContext {
  name: Ref<'light' | 'dark'>
  toggle: () => void
}

export const themeKey: InjectionKey<ThemeContext> = Symbol('theme')
```

```vue
<!-- ThemeProvider.vue -->
<script setup lang="ts">
import { provide, ref } from 'vue'
import { themeKey } from './theme-context'

const name = ref<'light' | 'dark'>('dark')
provide(themeKey, {
  name,
  toggle: () => {
    name.value = name.value === 'dark' ? 'light' : 'dark'
  },
})
</script>

<template>
  <slot />
</template>
```

```vue
<!-- ThemeToggle.vue -->
<script setup lang="ts">
import { inject } from 'vue'
import { themeKey } from './theme-context'

// ThemeContext | undefined — no generic to keep in sync
const theme = inject(themeKey)
</script>
```

`T` now exists in exactly one place. Changing `ThemeContext` breaks the provider, not a distant consumer.

## Solution 2: Let the Accessor Decide Required vs Optional

`inject()` returns `T | undefined`, so required dependencies need a decision. Make it once, in a typed accessor, instead of scattering `!` and `as ThemeContext` through components:

```ts
// theme-context.ts
import { inject } from 'vue'

/** Throws when no ancestor called provide(themeKey, …). */
export function useTheme(): ThemeContext {
  const theme = inject(themeKey)
  if (theme === undefined) {
    throw new Error('[theme] provide(themeKey, …) is missing from an ancestor')
  }
  return theme
}

/** For dependencies that are genuinely optional. */
export function useOptionalTheme(): ThemeContext | undefined {
  return inject(themeKey)
}
```

Consumers call `useTheme()` and get `ThemeContext` with no assertion:

```ts
const theme = useTheme()
theme.name.value // safe, and the error message names the missing provider
```

The `undefined` check is also why `ThemeContext` should not itself contain `undefined`: `inject(themeKey)` cannot distinguish "no provider" from "provider sent `undefined`", and the guard above would stop protecting anything.

## Solution 3: The Same Key Types App-Level Injection

`app.provide()` accepts the identical key, so a plugin-installed dependency is type-checked by the same mechanism as a setup-scoped one:

```ts
// main.ts
import { createApp } from 'vue'
import { themeKey } from './theme-context'

const app = createApp(App)
app.provide(themeKey, { name: ref('dark'), toggle: () => {} })
```

Never fall back to a string key at this level — it is the one place where the type has no other source.

## Why This Works

`InjectionKey<T>` is a branded `Symbol` interface: the key carries `T`, so the compiler links provider and consumer through a shared import rather than through convention. One detail is easy to get wrong — **`inject()` does not unwrap refs**. Keying on `InjectionKey<Ref<number>>` gives the consumer a `Ref<number>`, unlike props and templates where `.value` is unwrapped automatically.

## Reference

- [Vue.js Provide / Inject](https://vuejs.org/guide/components/provide-inject.html)
- [Vue.js TypeScript — Typing provide / inject](https://vuejs.org/guide/typescript/composition-api.html#typing-provide-inject)
