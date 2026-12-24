import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVad } from '../src/lib/vad.ts'

const feed = (levels: number[]) => {
  const vad = createVad()
  levels.forEach((x, i) => vad.push(x, (i + 1) * 85))
  return vad
}
const fill = (n: number, v: number) => Array<number>(n).fill(v)

test('речь сразу после сигнала не принимается за шум', () => {
  assert.equal(feed([0.05, 0.06, 0.05, 0.004, 0.05, 0.06]).spoke, true)
})
test('тихий микрофон (iPhone) слышен', () => {
  assert.equal(feed([...fill(6, 0.002), ...fill(6, 0.012)]).spoke, true)
})
test('тишина, ровный тихий шум и одиночный щелчок — не речь', () => {
  assert.equal(feed(fill(70, 0.001)).spoke, false)
  assert.equal(feed(fill(70, 0.015)).spoke, false)
  assert.equal(feed([...fill(10, 0.002), 0.2, ...fill(20, 0.002)]).spoke, false)
})
test('на шумной улице запись не ждёт конца шума бесконечно', () => {
  const vad = feed([...fill(6, 0.04), ...fill(10, 0.2), ...fill(80, 0.04)])
  assert.ok(vad.spoke)
  assert.ok(96 * 85 - vad.lastVoice > 1400)
})
