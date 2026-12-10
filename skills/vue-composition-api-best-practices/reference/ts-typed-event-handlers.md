---
title: Keep DOM Event Types at the Template Boundary
impact: MEDIUM
impactDescription: Annotating a handler as Event, or moving it into a composable, drops the concrete event type, so currentTarget and event-specific properties lose their types
type: best-practice
tags: [vue3, typescript, composition-api, events, DOM, strict-templates, handlers]
---

# Keep DOM Event Types at the Template Boundary

**Impact: MEDIUM** - In `<script setup>` the template supplies the handler's parameter type: `@click="onClick"` passes a `MouseEvent`, `@submit` a `SubmitEvent`, `@keydown` a `KeyboardEvent`. That inference disappears the moment the handler is annotated as `Event` or moved into a composable — and `Event` carries neither `.key` nor a useful `currentTarget`, so the body degrades to casts that no longer check anything.

Scope: this file covers handler types. For the `strictTemplates` switch that makes these errors visible at all, see [ts-strict-mode-script-setup](ts-strict-mode-script-setup.md).

## Task Checklist

- [ ] Annotate handlers with the concrete DOM event (`MouseEvent`, `SubmitEvent`, `KeyboardEvent`)
- [ ] Read `event.currentTarget` and cast it once, inside the handler
- [ ] Convert DOM events to plain values at the component boundary; never pass an event into a composable
- [ ] Let a typed `defineEmits` supply component event handler types instead of re-declaring them
- [ ] Avoid `event.target` — it is the deepest child that fired, not the element the listener is on

## The Problem

`Event` is the widest event type, so annotating with it silently deletes the parts you need:

```vue
<script setup lang="ts">
function onSubmit(event: Event) {
  const form = event.target as HTMLFormElement // null on any other target
  form.submit()
}

function onKey(event: Event) {
  if (event.key === 'Escape') { /* Error: Property 'key' does not exist on 'Event' */ }
}
</script>

<template>
  <form @submit="onSubmit"><button>Save</button></form>
  <input @keydown="onKey" />
</template>
```

## Solution 1: Name the Concrete Event

The template already knows which event it is, so name it and the body types itself:

```vue
<script setup lang="ts">
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}
</script>
```

Inline handlers get the same treatment with no annotation at all:

```vue
<template>
  <button @click="(event) => log(event.clientX)">…</button>
</template>
```

## Solution 2: currentTarget, Cast Once

`target` is whatever element the event bubbled from — often a `<span>` inside the button. `currentTarget` is the element the listener is attached to, which is the one the template bound:

```vue
<script setup lang="ts">
function onSubmit(event: SubmitEvent) {
  event.preventDefault()
  const form = event.currentTarget as HTMLFormElement // the <form>, always
  const data = new FormData(form)
  form.reset()
}
</script>
```

The cast is unavoidable — the DOM types cannot connect `@submit` on this element to `HTMLFormElement` — but it stays one cast at the boundary instead of a chain of assertions inside the body.

## Solution 3: Convert at the Boundary

A composable takes plain values, not DOM events. Moving an event into a composable is what forces the `Event` annotation in the first place:

```ts
// useSearch.ts
export function useSearch(run: (query: string) => void) {
  const query = ref('')
  const submit = () => run(query.value)   // no event involved
  return { query, submit }
}
```

```vue
<script setup lang="ts">
const { query, submit } = useSearch(fetchResults)

function onSubmit(event: SubmitEvent) {
  event.preventDefault()
  submit()
}
</script>
```

The DOM stays in the component that owns it, and the composable stays testable without a DOM. The same boundary reasoning applies to props and emits — see `vue-best-practices` › `component-data-flow`.

## Solution 4: Component Events Come From defineEmits

For component events the handler type is whatever the child declared, so never re-annotate it:

```vue
<!-- SearchBox.vue -->
<script setup lang="ts">
const emit = defineEmits<{ change: [query: string] }>()
</script>
```

```vue
<!-- SearchResults.vue -->
<script setup lang="ts">
function onChange(query: string) { /* query is inferred from the parent template */ }
</script>

<template>
  <SearchBox @change="onChange" />
</template>
```

The inline form `@change="(query) => ..."` infers `string` too. This only surfaces when `strictTemplates` is enabled, which is covered in [ts-strict-mode-script-setup](ts-strict-mode-script-setup.md).

## Why This Works

The template compiler knows the element and the event name, so it generates a call site with the concrete event type — `onKey` is called as `onKey($event as KeyboardEvent)` by the generated render function. The handler's *declared* parameter type is only a check against that generated call. Annotating wider (`Event`) is allowed by contravariance and destroys the information; annotating narrower than the generated call is what produces the "not assignable" error.

## Reference

- [Vue.js Event Handling](https://vuejs.org/guide/essentials/event-handling.html)
- [Vue.js TypeScript — Typing Event Handlers](https://vuejs.org/guide/typescript/composition-api.html#typing-event-handlers)
