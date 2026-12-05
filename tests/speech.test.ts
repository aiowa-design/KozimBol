import { test } from 'node:test'
import assert from 'node:assert/strict'

// speech.ts тянет браузерные модули только при вызове, поэтому функцию очистки можно проверить в Node.
const { forSpeech } = await import('../src/lib/speech.ts')

test('кавычки, скобки и слэши не читаются вслух', () => {
  assert.equal(forSpeech('Мысалы, «Алдымда не бар?» деп айтыңыз.'), 'Мысалы, Алдымда не бар? деп айтыңыз.')
  assert.equal(forSpeech('Жұмыс / оқу'), 'Жұмыс, оқу')
  assert.equal(forSpeech('Сөзді сервер арқылы тану (дәлірек)'), 'Сөзді сервер арқылы тану дәлірек')
  assert.equal(forSpeech('„Сәлем“ деп айтыңыз'), 'Сәлем деп айтыңыз')
  assert.equal(forSpeech('a \\ b ⚠️ c…'), 'a b c.')
})
