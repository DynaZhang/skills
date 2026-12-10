import { expect, test } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

function component() {
  return readFileSync(join(process.cwd(), 'src/components/DataTable.vue'), 'utf-8')
}

test('declares two generic parameters on the script setup tag', () => {
  const generic = component().match(/generic\s*=\s*["']([^"']+)["']/)?.[1] ?? ''
  expect(generic.split(',').length).toBeGreaterThanOrEqual(2)
})

test('constrains the second parameter with keyof the first', () => {
  expect(component()).toMatch(/generic\s*=\s*["'][^"']*keyof\s+\w+/)
})

test('types the cell slot as an indexed access on the row parameter', () => {
  const content = component()
  expect(content).toMatch(/defineSlots\s*</)
  expect(content).toMatch(/\w+\s*\[\s*\w+\s*\]/)
})

test('does not type the slot value as the whole row or any', () => {
  const content = component()
  expect(content).not.toMatch(/value\s*:\s*any\b/)
  expect(content).not.toMatch(/cell[\s\S]{0,80}value\s*:\s*\w+\s*[;}]\s*\)/)
})
