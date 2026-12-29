// Barra de avisos do aplicativo: sem internet, versão nova, janela desatualizada, armazenamento com problema.
import { useState } from 'react'
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'
import { applyUpdate, useAppStatus } from '@/lib/pwa'

export function StatusBar() {
  const s = useAppStatus()
  const [hideNote, setHideNote] = useState(false)
  const items: { key: string; tone: 'info' | 'warn' | 'bad'; icon: 'wifi' | 'alert' | 'refresh'; text: string; action?: { label: string; run: () => void }; alert?: boolean }[] = []
  if (s.degraded) items.push({ key: 'deg', tone: 'bad', alert: true, icon: 'alert', text: 'Não consegui abrir o armazenamento deste aparelho. Os dados salvos podem não aparecer e nada será enviado ao banco online. Feche as outras janelas do app e recarregue.', action: { label: 'Recarregar', run: () => location.reload() } })
  if (s.stale) items.push({ key: 'stale', tone: 'bad', alert: true, icon: 'alert', text: 'O app foi alterado em outra janela. Esta janela parou de salvar, para não apagar o trabalho da outra. Recarregue para continuar.', action: { label: 'Recarregar', run: () => location.reload() } })
  if (s.update) items.push({ key: 'upd', tone: 'info', icon: 'refresh', text: 'Há uma versão nova do app.', action: { label: 'Atualizar', run: applyUpdate } })
  if (!s.online) items.push({ key: 'off', tone: 'warn', icon: 'wifi', text: 'Sem internet. Pode continuar: tudo fica salvo neste aparelho e sobe quando a conexão voltar.' })
  if (s.note && !hideNote) items.push({ key: 'note', tone: 'warn', icon: 'alert', text: s.note, action: { label: 'Entendi', run: () => setHideNote(true) } })
  if (!items.length) return null
  const cls = { info: 'bg-[var(--surface)] text-ink border-line', warn: 'notice-warn', bad: 'bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-line)]' }
  return (
    <div className="fixed z-[150] inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-4 lg:right-auto lg:left-4 lg:inset-x-auto px-3 flex flex-col gap-2 items-center lg:items-start pointer-events-none">
      {items.map((i) => (
        <div key={i.key} role={i.alert ? 'alert' : 'status'} className={`pointer-events-auto w-full max-w-md rounded-2xl border px-3.5 py-2.5 text-sm shadow-lg flex items-center gap-2.5 ${cls[i.tone]}`}>
          {i.icon === 'wifi' ? <WifiOff size={17} className="shrink-0" /> : i.icon === 'refresh' ? <RefreshCw size={17} className="shrink-0" /> : <AlertTriangle size={17} className="shrink-0" />}
          <span className="min-w-0 flex-1">{i.text}</span>
          {i.action && <button className="btn btn-primary btn-sm shrink-0" onClick={i.action.run}>{i.action.label}</button>}
        </div>
      ))}
    </div>
  )
}
