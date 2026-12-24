import { test } from 'node:test'
import assert from 'node:assert/strict'

process.env.NODE_ENV = 'test'
const { splitLevel, cleanCommand, cleanTranscript } = await import('../server/server.mjs')

test('уровень опасности отделяется от текста', () => {
  assert.deepEqual(splitLevel('LEVEL:danger\nАлдыңызда шұңқыр.'), { danger: 'danger', text: 'Алдыңызда шұңқыр.' })
  assert.deepEqual(splitLevel('level: caution Баспалдақ бар.'), { danger: 'caution', text: 'Баспалдақ бар.' })
  assert.deepEqual(splitLevel('Ештеңе жоқ.'), { danger: 'none', text: 'Ештеңе жоқ.' })
})

test('команды модели — только из белого списка', () => {
  assert.deepEqual(cleanCommand({ type: 'find', category: 'pharmacy', route: 1 }, []), { type: 'find', category: 'pharmacy', route: true })
  assert.equal(cleanCommand({ type: 'find', category: 'casino' }, []), null)
  assert.equal(cleanCommand({ type: 'vision', mode: 'selfie' }, []), null)
  assert.deepEqual(cleanCommand({ type: 'vision', mode: 'money' }, []), { type: 'vision', mode: 'money' })
  assert.equal(cleanCommand({ type: 'goPlace', name: 'Секретное' }, ['Үй']), null)
  assert.deepEqual(cleanCommand({ type: 'goPlace', name: 'Үй' }, ['Үй']), { type: 'goPlace', name: 'Үй' })
  assert.equal(cleanCommand({ type: 'eval', code: 'x' }, []), null)
  assert.deepEqual(cleanCommand({ type: 'stop', extra: 1 }, []), { type: 'stop' })
})

test('пометки шума не считаются словами пользователя', () => {
  assert.equal(cleanTranscript('<noise>'), '')
  assert.equal(cleanTranscript('[музыка] ...'), '')
  assert.equal(cleanTranscript('<noise> Алдымда не бар?'), 'Алдымда не бар?')
})
