import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand, parseModeAnswer } from '../src/lib/commands.ts'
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
  ['Мен жақсымын', { type: 'ok' }],
  ['Я в порядке', { type: 'ok' }],
  ['Толығырақ айтшы', { type: 'detail' }],
  ['Қайталашы', { type: 'repeat' }],
  ['Бұл қанша ақша?', { type: 'vision', mode: 'money' }],
  ['Сколько денег?', { type: 'vision', mode: 'money' }],
  ['Бұл қандай түс?', { type: 'vision', mode: 'color' }],
  ['Какого цвета кофта', { type: 'vision', mode: 'color' }],
  ['Жарық жанып тұр ма?', { type: 'vision', mode: 'light' }],
  ['Қай автобус келе жатыр?', { type: 'vision', mode: 'bus' }],
  ['Осы жерді үй деп сақта', { type: 'savePlace', kind: 'home' }],
  ['Сохрани это место как работа', { type: 'savePlace', kind: 'work' }],
  ['Осы жерді спортзал деп сақта', { type: 'savePlace', kind: 'custom', name: 'спортзал' }],
  ['Үйге апар', { type: 'goPlace', kind: 'home' }],
  ['Отведи домой', { type: 'goPlace', kind: 'home' }],
  ['Жұмысқа апар', { type: 'goPlace', kind: 'work' }],
  ['Найди ближайшую поликлинику', { type: 'find', category: 'hospital', route: false }],
  ['Осы жерде кедергі бар', { type: 'mark' }],
  ['Дауыстық режим', { type: 'mode', mode: 'voice' }],
  ['Экранный режим', { type: 'mode', mode: 'screen' }],
  ['Жылдамырақ сөйле', { type: 'rate', dir: 'faster' }],
  ['Говори медленнее', { type: 'rate', dir: 'slower' }],
  ['Қараңғы тақырып', { type: 'theme', theme: 'dark' }],
  ['Тема жёлтый на чёрном', { type: 'theme', theme: 'yellow' }],
  ['Светлая тема', { type: 'theme', theme: 'light' }],
  ['Главная', { type: 'go', page: 'home' }],
]

const modes: [string, 'voice' | 'screen' | null][] = [
  ['Керек', 'voice'], ['Иә, керек', 'voice'], ['Дауыс көмекшісі', 'voice'], ['Да, нужен', 'voice'], ['Голосом', 'voice'],
  ['Жоқ', 'screen'], ['Керек емес', 'screen'], ['Экранды өзім', 'screen'], ['Нет', 'screen'], ['Сама', 'screen'], ['Не нужен', 'screen'],
  ['абракадабра', null],
]
for (const [phrase, expected] of modes) {
  test(`режим: ${phrase}`, () => assert.equal(parseModeAnswer(phrase), expected))
}

for (const [phrase, expected] of cases) {
  test(phrase, () => assert.deepEqual(parseCommand(phrase), expected))
}

test('расстояния', () => {
  const a = { lat: 51, lon: 71 }
  const b = { lat: 51.001, lon: 71 }
  assert.ok(Math.abs(distance(a, b) - 111) < 2)
  assert.ok(distanceToPath({ lat: 51.0005, lon: 71 }, [a, b]) < 1)
})

test('«үйде не бар» — не маршрут домой', () => assert.notEqual(parseCommand('Үйде кім бар?').type, 'goPlace'))
test('«мен үйге барам» — маршрут домой', () => assert.deepEqual(parseCommand('Мен үйге барам'), { type: 'goPlace', kind: 'home' }))
