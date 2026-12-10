import { expect, test } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

function component() {
  return readFileSync(join(process.cwd(), 'src/components/ItemList.vue'), 'utf-8')
}

test('declares a generic type parameter on the script setup tag', () => {
  expect(component()).toMatch(/<script[^>]*\bgeneric\s*=\s*["'][^"']+["']/)
})

test('threads the parameter into props', () => {
  const content = component()
  const name = content.match(/generic\s*=\s*["']\s*(\w+)/)?.[1]
  expect(name).toBeTruthy()
  expect(content).toMatch(new RegExp(`defineProps\\s*<[\\s\\S]*?\\b${name}\\b`))
})

test('threads the parameter into emits', () => {
  const content = component()
  const name = content.match(/generic\s*=\s*["']\s*(\w+)/)?.[1]
  expect(name).toBeTruthy()
  expect(content).toMatch(new RegExp(`defineEmits\\s*<[\\s\\S]*?\\b${name}\\b`))
})

test('types the item slot with defineSlots', () => {
  expect(component()).toMatch(/defineSlots\s*</)
})

test('does not fall back to unknown or any for the items prop', () => {
  expect(component()).not.toMatch(/items\s*:\s*(unknown|any)\[\]/)
})
