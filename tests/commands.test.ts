import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand } from '../src/lib/commands.ts'
import { distance, distanceToPath } from '../src/lib/geo.ts'

const cases: [string, object][] = [
  ['Менің алдымда не бар?', { type: 'vision', mode: 'front' }],
  ['Маған жақын дәріхананы тап', { type: 'find', category: 'pharmacy', route: false }],
  ['Оң жағымда не орналасқан?', { type: 'vision', mode: 'right' }],
  ['Сол жағымда не бар', { type: 'vision', mode: 'left' }],
  ['Мына жазуды оқып берші', { type: 'vision', mode: 'text' }],
  ['Маған аялдамаға жетуге көмектес', { type: 'find', category: 'stop', route: true }],
  ['Что впереди?', { type: 'vision', mode: 'front' }],
  ['Найди ближайшую аптеку', { type: 'find', category: 'pharmacy', route: false }],
  ['Проведи меня до остановки', { type: 'find', category: 'stop', route: true }],
  ['Прочитай надпись', { type: 'vision', mode: 'text' }],
  ['Описать обстановку', { type: 'vision', mode: 'describe' }],
  ['Айналаны сипаттау', { type: 'vision', mode: 'describe' }],
  ['Картаны аш', { type: 'go', page: 'map' }],
  ['Дауыс көмекшісі', { type: 'go', page: 'assistant' }],
  ['Көмек', { type: 'help' }],
  ['Тоқта', { type: 'stop' }],
  ['Орысша сөйле', { type: 'lang', lang: 'ru' }],
  ['Иә', { type: 'yes' }],
  ['Жоқ', { type: 'no' }],
  ['Керек емес', { type: 'no' }],
  ['Нет', { type: 'no' }],
  ['абракадабра', { type: 'unknown' }],
]

for (const [phrase, expected] of cases) {
  test(phrase, () => assert.deepEqual(parseCommand(phrase), expected))
}

test('расстояния', () => {
  const a = { lat: 51, lon: 71 }
  const b = { lat: 51.001, lon: 71 }
  assert.ok(Math.abs(distance(a, b) - 111) < 2)
  assert.ok(distanceToPath({ lat: 51.0005, lon: 71 }, [a, b]) < 1)
})
