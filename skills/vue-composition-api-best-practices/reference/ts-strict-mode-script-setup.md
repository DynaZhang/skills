---
title: Type Errors in Templates Need vue-tsc and strictTemplates
impact: HIGH
impactDescription: tsc skips .vue files entirely and template expressions are untyped unless strictTemplates is on, so strict mode alone leaves most of a component unchecked
type: gotcha
tags: [vue3, typescript, composition-api, vue-tsc, strict-templates, volar, tsconfig]
---

# Type Errors in Templates Need vue-tsc and strictTemplates

**Impact: HIGH** - `strict: true` in `tsconfig.json` types the `<script setup>` block and nothing else. `npx tsc --noEmit` does not read `.vue` files at all, and template expressions stay unchecked until `vueCompilerOptions.strictTemplates` is enabled. A project can have `strict: true`, a green `tsc`, and still ship `{{ props.user.nmae }}` to production.

## Task Checklist

- [ ] Run `vue-tsc --noEmit` instead of `tsc --noEmit` — `tsc` ignores SFCs
- [ ] Set `vueCompilerOptions.strictTemplates: true` to type template expressions
- [ ] Keep `vue-tsc` on the same major version as `vue`
- [ ] Under `verbatimModuleSyntax` / `isolatedModules`, use `import type` for anything only a macro needs
- [ ] Keep `skipLibCheck: true` — the compiler's own types are large and already published as checked

## The Problem

`strict: true` looks like it covers the component:

```json
{
  "compilerOptions": {
    "strict": true
  }
}
```

```vue
<script setup lang="ts">
const props = defineProps<{ user: { name: string } }>()
</script>

<template>
  <p>{{ props.user.nmae }}</p>
  <Child :count="'three'" />
</template>
```

Both lines are wrong. Neither one errors under a plain `tsc --noEmit`, because `tsc` only sees `.ts` files — and the template is not TypeScript until a tool compiles the SFC into virtual TS.

The second failure follows: with `strictTemplates` off, template expressions are checked loosely, so `:count="'three'"` against `count: number` passes as well.

## Solution 1: Check SFCs with vue-tsc

`vue-tsc` runs the TypeScript compiler over Volar's virtual files, which is what makes templates real TypeScript:

```json
{
  "scripts": {
    "typecheck": "vue-tsc --noEmit"
  }
}
```

Run it in CI and as a pre-commit step. Keep its major version aligned with `vue` — a mismatched pair produces phantom errors inside `node_modules` rather than in your code.

For watch-mode feedback during development, Volar's language server in the editor already uses the same pipeline, so the CLI is mostly a CI gate.

## Solution 2: Turn On strictTemplates

```json
{
  "vueCompilerOptions": {
    "strictTemplates": true
  }
}
```

With it enabled, the template is checked with the same strictness as code:

- a required prop that is missing
- a prop whose value does not match its type (including literal unions)
- an emit whose payload does not match `defineEmits`
- a slot whose props do not match `defineSlots`
- an unknown attribute on a component that does not declare it

That last one is the loudest: passing `:loading="true"` to a component that never declared `loading` becomes an error instead of landing in `$attrs` unnoticed. Expect a batch of existing errors the first time it is switched on — that backlog is the point.

## Solution 3: import type Under verbatimModuleSyntax

A macro is erased at compile time, so a value import in its position leaves a runtime import that nothing uses:

```vue
<script setup lang="ts">
import type { Item } from './types'   // ✓ erased
import { Item } from './types'        // ✗ error under verbatimModuleSyntax
</script>
```

This matters more here than in plain TS: `defineProps` and friends are removed entirely, so a value import that only they referenced would otherwise survive into the bundle.

## Why This Works

An SFC is not a TypeScript module — it is a component descriptor with three blocks. Volar generates a virtual `.ts` module per SFC and per template, and `vue-tsc` feeds those virtual modules to the compiler. `tsconfig.json` options apply to that virtual code, which is why `strict` reaches the script block, and why template strictness needs a separate switch that only the compiler plugin reads.

## Reference

- [Vue.js TypeScript — Configuration](https://vuejs.org/guide/typescript/overview.html#configuration-for-node)
- [vue-tsc](https://github.com/vuejs/language-tools/tree/master/packages/tsc)
