import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFallDetector } from '../src/lib/fall.ts'

function run(series: [number, number][]) {
  let fired = 0
  const d = createFallDetector(() => fired++)
  for (const [g, ms] of series) d(g, ms)
  return fired
}
const still = (from: number, to: number) => Array.from({ length: (to - from) / 50 }, (_, i) => [9.8 + (i % 2 ? 0.1 : -0.1), from + i * 50] as [number, number])

test('падение: невесомость, удар, неподвижность', () => {
  assert.equal(run([[9.8, 0], [1, 100], [30, 400], ...still(450, 3500)]), 1)
})
test('сильный удар без невесомости и неподвижность', () => {
  assert.equal(run([[40, 0], ...still(50, 3200)]), 1)
})
test('удар, но человек продолжает двигаться', () => {
  const moving = Array.from({ length: 80 }, (_, i) => [9.8 + (i % 2 ? 4 : -4), 450 + i * 50] as [number, number])
  assert.equal(run([[1, 100], [30, 400], ...moving]), 0)
})
test('обычная ходьба', () => {
  const walk = Array.from({ length: 200 }, (_, i) => [9.8 + Math.sin(i / 3) * 5, i * 50] as [number, number])
  assert.equal(run(walk), 0)
})
