import { useState, type ReactNode } from 'react'
import { THEMES, useApp, type Settings, type Theme } from '../app-context.tsx'
import { Title, Toggle } from '../components/ui.tsx'
import { sendAlert, telegramInfo, telegramLink } from '../lib/api.ts'
import { requestMotionPermission } from '../lib/fall.ts'

export function Profile() {
  const { t, settings, update, setLang, say, server, cloudUser, login, logout, eraseCloud } = useApp()
  const [confirmErase, setConfirmErase] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tg, setTg] = useState<{ bot: string; code: string } | null>(null)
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
      <legend className={label === t.language || label === t.modeLabel ? 'sr-only' : 'px-4 pt-3 font-semibold'}>{label}</legend>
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

      {section(t.account, <div className="grid gap-2 p-3">
        {cloudUser ? (
          <>
            <p className="font-semibold">{t.signedIn}: {cloudUser.name || cloudUser.email}</p>
            {cloudUser.email && <p className="note">{cloudUser.email}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" onClick={async () => { await logout().catch(() => {}); say(t.signedOut) }}>{t.signOut}</button>
              {!confirmErase
                ? <button type="button" className="chip" onClick={() => setConfirmErase(true)}>{t.deleteData}</button>
                : <button type="button" className="chip !border-warn bg-warn text-on-warn" onClick={async () => {
                    setConfirmErase(false)
                    try { await eraseCloud(); say(t.cloudDeleted) } catch { say(t.loginError) }
                  }}>{t.deleteConfirm}</button>}
            </div>
          </>
        ) : (
          <>
            <p className="note">{t.signInHint}</p>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
              setBusy(true)
              try { await login(); say(t.synced) } catch { say(t.loginError) } finally { setBusy(false) }
            }}>{t.signIn}</button>
          </>
        )}
      </div>)}

      {section(t.language, choice(t.language, settings.lang, [['kk', 'Қазақша'], ['ru', 'Русский']], setLang))}

      {section(t.modeLabel, <>
        {choice(t.modeLabel, settings.simple, [[true, t.modeVoice], [false, t.modeScreen]], (simple) => { update({ simple }); say(simple ? t.modeVoiceOn : t.modeScreenOn) })}
        <p className="note px-4 pb-3">{settings.simple ? t.modeVoiceHint : t.modeScreenHint}</p>
      </>)}

      {section(t.voiceSection, <>
        <Toggle label={t.voiceGuide} value={settings.voice} onChange={(voice) => change({ voice })} />
        {choice<Settings['kkVoice']>(t.kkVoice, settings.kkVoice,
          [['Kore', t.voiceF1], ['Aoede', t.voiceF2], ['Charon', t.voiceM1], ['Puck', t.voiceM2], ['device', t.voiceDevice]],
          (kkVoice) => { update({ kkVoice }); say(t.voiceSample) })}
        {choice(t.rate, settings.rate, [[0.8, t.slower], [1, t.normal], [1.4, t.faster]], (rate) => change({ rate }))}
        <div className="px-4 pb-3"><button type="button" className="chip" onClick={() => say(t.voiceSample)}>{t.voiceTest}</button></div>
        {server?.stt && <>
          <Toggle label={t.smartVoice} value={settings.smartVoice} onChange={(smartVoice) => change({ smartVoice })} />
          <p className="note px-4 pb-3">{t.smartVoiceHint}</p>
        </>}
        <Toggle label={t.dialog} value={settings.dialog} onChange={(dialog) => change({ dialog })} />
        <p className="note px-4 pb-3">{t.dialogHint}</p>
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
        <label className="font-semibold">
          {t.userName}
          <input value={settings.userName} maxLength={40} onChange={(e) => update({ userName: e.target.value })} className="field mt-1 w-full" />
        </label>
      </div>)}

      {section(t.fallDetect, <>
        <Toggle label={t.fallDetect} value={settings.fall} onChange={async (fall) => {
          // iPhone спрашивает разрешение на датчик движения только по нажатию.
          if (fall && !(await requestMotionPermission())) return say(t.motionDenied)
          change({ fall })
        }} />
        <p className="note px-4 pb-3">{t.fallHint}</p>
      </>)}

      {server?.telegram && section(t.tgTitle, <div className="grid gap-2 p-3">
        {settings.tgChatId ? (
          <>
            <p className="font-semibold">{t.tgLinked}: {settings.tgName || 'Telegram'}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" onClick={async () => {
                try { await sendAlert({ chatId: settings.tgChatId, sig: settings.tgSig, kind: 'test' }); say(t.tgTestSent) } catch { say(t.tgError) }
              }}>{t.tgTest}</button>
              <button type="button" className="chip" onClick={() => { update({ tgChatId: '', tgSig: '', tgName: '' }); say(t.saved) }}>{t.tgUnlink}</button>
            </div>
          </>
        ) : tg ? (
          <>
            <p className="note">{t.tgHint}</p>
            <a className="break-all font-semibold underline" href={`https://t.me/${tg.bot}?start=${tg.code}`} target="_blank" rel="noreferrer">t.me/{tg.bot}?start={tg.code}</a>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" onClick={async () => {
                const url = `https://t.me/${tg.bot}?start=${tg.code}`
                try {
                  if (navigator.share) await navigator.share({ title: 'KozimBol', url })
                  else { await navigator.clipboard.writeText(url); say(t.copied) }
                } catch { /* человек закрыл окно «Поделиться» */ }
              }}>{t.tgShare}</button>
              <button type="button" className="chip" onClick={async () => {
                try {
                  const r = await telegramLink(tg.code)
                  update({ tgChatId: r.chatId, tgSig: r.sig, tgName: r.name })
                  setTg(null)
                  say(`${t.tgLinked}: ${r.name}`)
                } catch { say(t.tgNotYet) }
              }}>{t.tgCheck}</button>
            </div>
          </>
        ) : (
          <button type="button" className="chip self-start" onClick={async () => {
            try {
              const { bot } = await telegramInfo()
              const code = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')
              setTg({ bot, code })
              say(t.tgHint)
            } catch { say(t.tgOff) }
          }}>{t.tgConnect}</button>
        )}
      </div>)}

      {section(t.about, <div className="grid gap-2 p-4">
        <button type="button" className="chip self-start" onClick={() => say(t.help)}>{t.howTo}: {t.listen}</button>
        <button type="button" className="chip self-start" onClick={() => update({ onboarded: false })}>{t.tutorialBtn}</button>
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
