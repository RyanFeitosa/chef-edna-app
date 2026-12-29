// v18/v20: aviso ao sair com alterações não salvas (por editor aberto)
import { useEffect, useRef, useState } from 'react'

export interface Guard { dirty: boolean; save?: () => boolean | void }
const map = new Map<string, Guard>()
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let n = 0

/** Algum editor aberto com alterações não salvas (ou o da chave dada) */
export const activeGuard = (key?: string) => (key ? (map.get(key)?.dirty ? map.get(key) : undefined) : [...map.values()].find((g) => g.dirty))

/** Chaves dos editores com alterações não salvas (para marcar a aba) */
export function useDirtyKeys() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return new Set([...map].filter(([, g]) => g.dirty).map(([k]) => k))
}

/** Registra um editor: avisa ao fechar a aba do navegador/recarregar e deixa o app perguntar antes de fechar a aba do documento ou sair */
export function useUnsavedGuard(dirty: boolean, save?: () => boolean | void, key?: string) {
  const id = useRef(key ?? `_${++n}`)
  const s = useRef(save); s.current = save
  useEffect(() => {
    const k = id.current
    map.set(k, { dirty, save: () => s.current?.() })
    emit()
  }, [dirty])
  useEffect(() => {
    const k = id.current
    const h = (e: BeforeUnloadEvent) => { if (map.get(k)?.dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', h)
    return () => { window.removeEventListener('beforeunload', h); map.delete(k); emit() }
  }, [])
}
