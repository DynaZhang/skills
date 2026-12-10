---
name: vue-composition-api-best-practices
description: "Vue 3 Composition API style (script setup, ref/reactive, defineProps/defineEmits/defineModel). Each reference shows Composition API solution only."
metadata:
  author: github.com/vuejs-ai
  version: "1.0.0"
license: MIT
---

Vue.js Composition API best practices, TypeScript integration, and common gotchas.

### TypeScript
- Props and emits need types, without wrapping the component in `defineComponent` → See [ts-props-emits-type-inference](reference/ts-props-emits-type-inference.md)
- Type errors in templates are not reported, or enabling `strict` changed nothing → See [ts-strict-mode-script-setup](reference/ts-strict-mode-script-setup.md)
- A prop needs runtime validation in addition to its type → See [ts-runtime-prop-validators](reference/ts-runtime-prop-validators.md)
- Event handler parameters lose their type when moved out of the template → See [ts-typed-event-handlers](reference/ts-typed-event-handlers.md)
- Object, array, or function props lose their precise type at runtime → See [ts-complex-prop-types](reference/ts-complex-prop-types.md)
- An injected value has no type, or provider and consumer disagree → See [ts-provide-inject-injection-key](reference/ts-provide-inject-injection-key.md)
- A computed value is assigned to a typed variable, or its setter takes a different type → See [ts-computed-return-types](reference/ts-computed-return-types.md)
- A component must infer props, emits, or slot types from what the caller passes → See [ts-generic-components](reference/ts-generic-components.md)
- `v-model` needs a typed two-way contract, or the value is unexpectedly `undefined` → See [ts-define-model-typing](reference/ts-define-model-typing.md)

### State & Lifecycle
- Stateful functions (debounce/throttle) are shared across component instances → See [stateful-functions-per-instance](reference/stateful-functions-per-instance.md)
