---
title: Know What the Runtime Declaration Cannot Express
impact: MEDIUM
impactDescription: Unions, interfaces, and generic parameters are emitted as null, so a type-declared prop has no runtime check exactly where the type is most complex
type: best-practice
tags: [vue3, typescript, composition-api, defineProps, runtime-declaration, type-inference]
---

# Know What the Runtime Declaration Cannot Express

**Impact: MEDIUM** - `defineProps<T>()` compiles `T` into a runtime props declaration, but the compiler only recognises a handful of type shapes. Everything else — unions, interfaces, generic parameters, mapped types — is emitted as `null`, which Vue reads as "no runtime type check". The TypeScript type stays exact; the runtime guard silently disappears at precisely the moment the shape becomes interesting.

Scope: this file covers what survives compilation. For adding a runtime check back, see [ts-runtime-prop-validators](ts-runtime-prop-validators.md). For the composable input side of the same problem, see `create-adaptable-composable`.

## Task Checklist

- [ ] Keep complex prop types in a `.ts` module and `import type` them
- [ ] Treat the generated runtime type as a coarse hint, not as validation
- [ ] Validate untrusted input where it enters the app, not in the component that happens to receive it
- [ ] Prefer `defineEmits` over a function-typed prop
- [ ] Re-read the compiler output when a prop type starts failing at runtime with no warning

## The Problem

The mapping is small, and the gaps are not reported:

| Declared type | Emitted runtime type | Checked at runtime |
|---|---|---|
| `string` / `number` / `boolean` | `String` / `Number` / `Boolean` | yes |
| `'sm' \| 'md'` | `String` | only the constructor, not the members |
| `Item[]` / `Array<Item>` | `Array` | only that it is an array |
| `{ id: string }` / `interface Item` | `Object` | only that it is an object |
| `(item: Item) => void` | `Function` | only that it is callable |
| `string \| number` | `null` | none |
| `T` (generic parameter) | `null` | none |
| `any` / `unknown` | `null` | none |

So this component warns about nothing at runtime:

```vue
<script setup lang="ts">
interface Props {
  status: 'idle' | 'loading' | 'error'  // emits String
  page: { index: number; size: number } // emits Object
  onSelect: (id: string) => void        // emits Function
}
defineProps<Props>()
</script>
```

A caller passing `:status="'loding'"` produces no warning, and `:page="[]"` only fails when `.index` is read. The compiler did not make a mistake — it emitted the best declaration the type allowed.

## Solution 1: Keep Complex Types in a Module

Put the interface in a plain module and import it as a type. This keeps the shape reusable by callers and avoids a runtime import cycle, since the import is erased:

```ts
// types.ts
export interface Page {
  index: number
  size: number
}

export type Status = 'idle' | 'loading' | 'error'
```

```vue
<script setup lang="ts">
import type { Page, Status } from './types'

defineProps<{
  status: Status
  page: Page
}>()
</script>
```

Types that are not statically resolvable — derived from a value with `typeof`, wrapped in a conditional type over an unresolved parameter, or declared inside a function body — are the ones that degrade to `null` with no diagnostic. Exported, imported, plain interfaces never do.

## Solution 2: Validate Where the Data Enters

The runtime declaration cannot check a union or an object shape, and adding a `validator` back only covers callers inside the app. Parse external data once, at the boundary:

```ts
// api/report.ts
import type { Report, Status } from '../types'

const STATUSES: readonly Status[] = ['idle', 'loading', 'error']

export function parseReport(raw: unknown): Report {
  const status = (raw as Report).status
  if (!STATUSES.includes(status)) {
    throw new Error(`unexpected status: ${String(status)}`)
  }
  return raw as Report
}
```

```vue
<script setup lang="ts">
import type { Report } from './types'

// Values arriving here are already parsed; the component does not re-validate
defineProps<{ report: Report }>()
</script>
```

This is the same placement rule as input validation in general: once at the trust boundary beats per-component checks that only run in development.

## Solution 3: Prefer Emits Over Function Props

A function prop collapses to `Function` at runtime and loses its signature. It also becomes indistinguishable from a getter for any helper that accepts `MaybeRefOrGetter`, which is a correctness problem rather than a typing nit:

```vue
<script setup lang="ts">
// Avoid: runtime type is just Function, and callers may read it as a getter
const props = defineProps<{ onSelect: (id: string) => void }>()
</script>
```

```vue
<script setup lang="ts">
const emit = defineEmits<{ select: [id: string] }>()

function select(id: string) {
  emit('select', id)
}
</script>
```

Emits also get `v-on` merging, once-per-listener deduplication, and a typed handler at the call site.

## Why This Works

The macro is a compile-time transform: the type annotation is erased and replaced by a runtime declaration built from a fixed lookup table. Anything outside that table has no runtime representation — there is no `instanceof` test for a union, an interface, or a type parameter — so `null` is the honest output. The type check still applies to your code; only the runtime guard is missing.

## Reference

- [Vue.js TypeScript — Type-based declaration syntax](https://vuejs.org/guide/typescript/composition-api.html#type-based-declaration-syntax)
- [Vue.js Props — Runtime type validation](https://vuejs.org/guide/components/props.html#prop-validation)
