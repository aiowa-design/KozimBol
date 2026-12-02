import type { ReactNode } from 'react'
import { THEMES, useApp, type Settings, type Theme } from '../app-context.tsx'
import { Title, Toggle } from '../components/ui.tsx'

export function Profile() {
  const { t, settings, update, setLang, say } = useApp()
  const change = (patch: Partial<Settings>) => { update(patch); say(t.saved) }
  const phone = settings.phone.replace(/[^\d+]/g, '')

  const section = (title: string, children: ReactNode) => (
    <section aria-label={title}>
      <h2 className="mb-1 px-1 text-sm font-bold uppercase tracking-wide opacity-80">{title}</h2>
      <div className="group">{children}</div>
    </section>
  )
  // Выбор из вариантов: короткие «таблетки» в одну строку.
  const choice = <V,>(label: string, value: V, options: [V, string][], pick: (v: V) => void) => (
    <fieldset className="border-0 p-0">
      <legend className={label === t.language ? 'sr-only' : 'px-4 pt-3 font-semibold'}>{label}</legend>
      <div className="seg">
        {options.map(([v, name]) => (
          <button key={name} type="button" className="chip" aria-pressed={value === v} onClick={() => pick(v)}>{name}</button>
        ))}
      </div>
    </fieldset>
  )

  return (
    <>
      <Title>{t.settings}</Title>

      {section(t.language, choice(t.language, settings.lang, [['kk', 'Қазақша'], ['ru', 'Русский']], setLang))}

      {section(t.simpleMode, <>
        <Toggle label={t.simpleMode} value={settings.simple} onChange={(simple) => change({ simple })} />
        <p className="note px-4 pb-3">{t.simpleHint}</p>
      </>)}

      {section(t.voiceSection, <>
        <Toggle label={t.voiceGuide} value={settings.voice} onChange={(voice) => change({ voice })} />
        {choice<Settings['kkVoice']>(t.kkVoice, settings.kkVoice,
          [['Kore', t.voiceF1], ['Aoede', t.voiceF2], ['Charon', t.voiceM1], ['Puck', t.voiceM2], ['device', t.voiceDevice]],
          (kkVoice) => { update({ kkVoice }); say(t.voiceSample) })}
        {choice(t.rate, settings.rate, [[0.8, t.slower], [1, t.normal], [1.4, t.faster]], (rate) => change({ rate }))}
      </>)}

      {section(t.display, <>
        {choice<Settings['size']>(t.textSize, settings.size, [['normal', t.sizeNormal], ['large', t.sizeLarge], ['xlarge', t.sizeXL]], (size) => change({ size }))}
        <fieldset className="border-0 p-0">
          <legend className="px-4 pt-3 font-semibold">{t.theme}</legend>
          <p className="note px-4">{t.themeHint}</p>
          <div className="grid grid-cols-2 gap-2 p-3">
            {THEMES.map((th) => (
              <button key={th} type="button" data-preview={th} aria-pressed={settings.theme === th}
                className="swatch" onClick={() => { update({ theme: th }); say(t[`th_${th}` as `th_${Theme}`]) }}>
                <span aria-hidden="true" className="text-2xl font-black">Аа</span>
                <span className="text-sm font-bold leading-tight">{t[`th_${th}` as `th_${Theme}`]}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <Toggle label={t.vibration} value={settings.vibration} onChange={(vibration) => change({ vibration })} />
      </>)}

      {section(t.sos, <div className="grid gap-2 p-3">
        <label className="font-semibold">
          {t.emergency}
          <input type="tel" inputMode="tel" value={settings.phone} onChange={(e) => update({ phone: e.target.value })}
            className="mt-1 w-full field" />
        </label>
        <div className="flex flex-wrap gap-2">
          {phone && <a className="chip" href={`tel:${phone}`}>{t.call}</a>}
          <a className="chip !border-warn bg-warn text-on-warn" href="tel:112">{t.call112}</a>
        </div>
      </div>)}

      {section(t.about, <div className="grid gap-2 p-4">
        <button type="button" className="chip self-start" onClick={() => say(t.help)}>{t.howTo}: {t.listen}</button>
        <details>
          <summary className="cursor-pointer py-2 font-semibold">{t.howTo}</summary>
          <p className="note">{t.help}</p>
        </details>
        <p className="note">{t.privacy}</p>
        <p className="note font-semibold">{t.safety}</p>
      </div>)}
    </>
  )
}
