// Parte "aplicativo" do site: registro do service worker, aviso de versão nova e estado da conexão.
import { useEffect, useState } from 'react'
import { flushDB, missingPhotoCount, onStorageStatus, storageDegraded, storageRecoveredNote, storageStale } from './storage'
import { toast } from './toast'

let waiting: ServiceWorker | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let started = false

/** Registra o service worker. Uma versão nova fica esperando até a pessoa tocar em "Atualizar" (o app não troca de arquivos no meio do uso). */
export function startPwa() {
  if (started || !('serviceWorker' in navigator) || !import.meta.env.PROD) return
  started = true
  const hadController = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return // primeira instalação: nada para recarregar
    reloading = true
    void flushDB().finally(() => location.reload())
  })
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const watch = (w: ServiceWorker | null) => {
      if (!w) return
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting = w; emit() } })
    }
    if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; emit() }
    watch(reg.installing)
    reg.addEventListener('updatefound', () => watch(reg.installing))
    const check = () => { reg.update().catch(() => null) }
    check() // ao abrir, já pergunta se há versão nova
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
    window.setInterval(check, 60 * 60 * 1000)
  }).catch((e) => console.warn('Service worker não registrou', e))
}

export function applyUpdate() {
  void flushDB().finally(() => waiting?.postMessage('SKIP_WAITING'))
}

export interface AppStatus { online: boolean; update: boolean; stale: boolean; degraded: boolean; note: string }

const read = (): AppStatus => ({ online: navigator.onLine, update: !!waiting, stale: storageStale(), degraded: storageDegraded(), note: storageRecoveredNote() })

/** Estado que a barra de avisos mostra: conexão, versão nova, janela desatualizada e armazenamento com problema */
export function useAppStatus(): AppStatus {
  const [s, setS] = useState<AppStatus>(read)
  useEffect(() => {
    const f = () => setS(read())
    subs.add(f)
    const offStore = onStorageStatus(f)
    const on = () => { f(); toast('A internet voltou.', 'ok') }
    window.addEventListener('online', on)
    window.addEventListener('offline', f)
    f()
    return () => { subs.delete(f); offStore(); window.removeEventListener('online', on); window.removeEventListener('offline', f) }
  }, [])
  return s
}

/** Avisos de uma vez só, depois que o app abre */
export function announceBootNotes() {
  window.setTimeout(() => {
    const n = missingPhotoCount()
    if (n) toast(`${n} foto${n > 1 ? 's' : ''} não ${n > 1 ? 'foram encontradas' : 'foi encontrada'} no armazenamento deste aparelho.`, 'info')
  }, 1200)
}
