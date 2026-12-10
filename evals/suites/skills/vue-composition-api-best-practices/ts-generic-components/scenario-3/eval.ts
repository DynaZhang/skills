import { expect, test } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

function component() {
  return readFileSync(join(process.cwd(), 'src/components/OptionPicker.vue'), 'utf-8')
}

function genericName() {
  return component().match(/generic\s*=\s*["']\s*(\w+)/)?.[1]
}

test('declares a generic type parameter', () => {
  expect(component()).toMatch(/<script[^>]*\bgeneric\s*=\s*["'][^"']+["']/)
})

test('types the options prop as an array of the parameter', () => {
  const name = genericName()
  expect(name).toBeTruthy()
  expect(component()).toMatch(new RegExp(`options\\s*:\\s*${name}\\[\\]`))
})

test('declares the model with the same parameter', () => {
  const name = genericName()
  expect(name).toBeTruthy()
  expect(component()).toMatch(new RegExp(`defineModel\\s*<\\s*${name}\\b`))
})

test('does not fall back to any or unknown for options', () => {
  expect(component()).not.toMatch(/options\s*:\s*(any|unknown)\[\]/)
})
