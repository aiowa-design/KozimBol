import { useApp, type Settings } from '../app-context.tsx'
import { Title, Toggle } from '../components/ui.tsx'

export function Profile() {
  const { t, settings, update, setLang, say } = useApp()
  const group = <V,>(label: string, value: V, options: [V, string][], pick: (v: V) => void) => (
    <fieldset className="panel">
      <legend className="sr-only">{label}</legend>
      <p aria-hidden="true" className="mb-2 font-bold">{label}</p>
      <div className="grid gap-2">
        {options.map(([v, name]) => (
          <button key={name} type="button" className="btn" aria-pressed={value === v} onClick={() => pick(v)}>{name}</button>
        ))}
      </div>
    </fieldset>
  )
  const change = (patch: Partial<Settings>) => { update(patch); say(t.saved) }
  const phone = settings.phone.replace(/[^\d+]/g, '')

  return (
    <>
      <Title>{t.settings}</Title>
      {group(t.language, settings.lang, [['kk', 'Қазақша'], ['ru', 'Русский']], setLang)}
      <Toggle label={t.voiceGuide} value={settings.voice} onChange={(voice) => change({ voice })} />
      <p>{t.voiceHint}</p>
      {group<Settings['kkVoice']>(t.kkVoice, settings.kkVoice, [['Kore', t.voiceF1], ['Aoede', t.voiceF2], ['Charon', t.voiceM1], ['Puck', t.voiceM2], ['device', t.voiceDevice]],
        (kkVoice) => { update({ kkVoice }); say(t.voiceSample) })}
      {group(t.rate, settings.rate, [[0.8, t.slower], [1, t.normal], [1.4, t.faster]], (rate) => change({ rate }))}
      {group<Settings['size']>(t.textSize, settings.size, [['normal', t.sizeNormal], ['large', t.sizeLarge], ['xlarge', t.sizeXL]], (size) => change({ size }))}
      <Toggle label={t.contrast} value={settings.contrast} onChange={(contrast) => change({ contrast })} />
      <Toggle label={t.vibration} value={settings.vibration} onChange={(vibration) => change({ vibration })} />
      <label className="panel block font-bold">
        {t.emergency}
        <input type="tel" inputMode="tel" value={settings.phone} onChange={(e) => update({ phone: e.target.value })}
          className="mt-2 w-full rounded-2xl border-3 border-teal bg-white p-3 text-navy" />
      </label>
      {phone && <a className="btn btn-primary" href={`tel:${phone}`}>{t.call}</a>}
      <a className="btn btn-warn" href="tel:112">{t.call112}</a>
      <button type="button" className="btn" onClick={() => say(t.help)}>{t.howTo}: {t.listen}</button>
      <p className="panel">{t.help}</p>
      <p className="panel">{t.privacy}</p>
      <p className="warning">{t.safety}</p>
    </>
  )
}
