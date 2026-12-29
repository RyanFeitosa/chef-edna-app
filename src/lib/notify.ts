// Notificações no computador (navegador ou app instalado). Valem para este aparelho e só aparecem com o app aberto.
import { useEffect } from 'react'
import type { Alert } from './alerts'
import { TODAY } from './utils'

const KEY = 'chef-edna-notified'
export const notifySupported = () => typeof Notification !== 'undefined'
export const notifyPermission = (): NotificationPermission | 'unsupported' => (notifySupported() ? Notification.permission : 'unsupported')
export const askNotify = () => (notifySupported() ? Notification.requestPermission() : Promise.resolve('denied' as NotificationPermission))

function seen(): { day: string; ids: string[] } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (v?.day === TODAY) return v } catch { /* sem armazenamento */ }
  return { day: TODAY, ids: [] }
}

export async function show(title: string, body: string, tag = 'chef-edna') {
  if (!notifySupported() || Notification.permission !== 'granted') return false
  const opts: NotificationOptions = { body, tag, icon: './icon-192.png', badge: './icon-192.png' }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, opts)
    else { const n = new Notification(title, opts); n.onclick = () => { window.focus(); window.location.hash = '#/admin/avisos'; n.close() } }
    return true
  } catch { return false }
}

/** Avisa do que está atrasado ou é para hoje, uma vez por aviso por dia. Confere a cada minuto. */
export function useDesktopNotify(alerts: Alert[], enabled: boolean) {
  useEffect(() => {
    if (!enabled || notifyPermission() !== 'granted') return
    const run = async () => {
      const s = seen()
      const fresh = alerts.filter((a) => a.date <= TODAY && !s.ids.includes(a.id))
      if (!fresh.length) return
      const ok = fresh.length <= 3
        ? (await Promise.all(fresh.map((a) => show(a.title, a.text, a.id)))).some(Boolean)
        : await show(`${fresh.length} avisos para hoje`, fresh.slice(0, 3).map((a) => a.title).join(' · ') + ' e mais…', 'chef-resumo')
      // só marca como avisado se a notificação saiu mesmo
      if (ok) try { localStorage.setItem(KEY, JSON.stringify({ day: TODAY, ids: [...s.ids, ...fresh.map((a) => a.id)] })) } catch { /* ok */ }
    }
    run()
    const t = setInterval(run, 60000)
    return () => clearInterval(t)
  }, [alerts, enabled])
}
