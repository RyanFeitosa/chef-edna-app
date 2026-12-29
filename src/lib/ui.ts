// Preferências de aparência deste aparelho (tema, cor, tamanho do texto...). Ficam no localStorage e valem também para o site.
import { useEffect, useState } from 'react'

export interface UiPrefs {
  theme: 'claro' | 'escuro' | 'vidro' | 'auto'
  accent: 'vinho' | 'militar' | 'marinho' | 'pastel' | 'vermelho' | 'azul' | 'verde' | 'grafite' | 'dourado'
  font: 15 | 16 | 18 | 20
  density: 'confortavel' | 'compacta'
  sidebar: 'rotulos' | 'icones' | 'larga'
  reduceMotion: boolean
  home: string
  idle: number
  notify: boolean
  v?: number
}
export const DEFAULT_UI: UiPrefs = { theme: 'claro', accent: 'vinho', font: 16, density: 'confortavel', sidebar: 'larga', reduceMotion: false, home: 'painel', idle: 0, notify: false }
export const EASY_MODE = 'chef-edna-easy-device'
const KEY = 'chef-edna-ui'
const EVT = 'chef-ui-change'

export function loadUi(): UiPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {}
    // O padrão agora é o tema claro: quem só tinha o "automático" de antes volta para o claro
    if (!saved.v && saved.theme === 'auto') saved.theme = 'claro'
    // v12: menu lateral largo, com nomes, passa a ser o padrão (como na referência)
    if ((saved.v ?? 0) < 3 && saved.sidebar === 'rotulos') saved.sidebar = 'larga'
    // v14: a cor 'oliva' virou 'verde'
    if (saved.accent === 'oliva') saved.accent = 'verde'
    return { ...DEFAULT_UI, ...saved, v: 3 }
  } catch { return DEFAULT_UI }
}
const dark = (p: UiPrefs) => p.theme === 'escuro' || p.theme === 'vidro' || (p.theme === 'auto' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches)

/** Aplica as preferências no <html>. A cor de destaque só vale na área administrativa (`admin`). */
export function applyUi(p: UiPrefs, admin = false) {
  const h = document.documentElement
  const isDark = dark(p)
  h.dataset.theme = isDark ? 'dark' : 'light'
  // Vidro é o tema escuro com camadas translúcidas por cima (data-skin), então todas as regras do escuro continuam valendo
  if (p.theme === 'vidro') h.dataset.skin = 'glass'; else delete h.dataset.skin
  if (admin) h.dataset.area = 'admin'
  else delete h.dataset.area
  if (admin && p.accent !== 'vinho') h.dataset.accent = p.accent
  else delete h.dataset.accent
  h.dataset.density = p.density === 'compacta' ? 'compact' : 'comfortable'
  h.dataset.motion = p.reduceMotion ? 'off' : 'on'
  h.style.setProperty('--fs', `${p.font}px`)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDark ? '#09090b' : '#fafafa')
}

export function useUi(admin = false): [UiPrefs, (patch: Partial<UiPrefs>) => void] {
  const [p, setP] = useState(loadUi)
  useEffect(() => {
    const h = () => setP(loadUi())
    window.addEventListener(EVT, h)
    window.addEventListener('storage', h)
    return () => { window.removeEventListener(EVT, h); window.removeEventListener('storage', h) }
  }, [])
  useEffect(() => {
    applyUi(p, admin)
    if (p.theme !== 'auto') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const f = () => applyUi(p, admin)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [p, admin])
  const update = (patch: Partial<UiPrefs>) => {
    const next = { ...loadUi(), ...patch }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* sem armazenamento */ }
    window.dispatchEvent(new Event(EVT))
  }
  return [p, update]
}
export const isDark = () => document.documentElement.dataset.theme === 'dark'
/** Ordem do botão de tema: claro, escuro, vidro. Do automático, vai para o oposto do que está na tela. */
export const nextTheme = (cur: UiPrefs['theme']): UiPrefs['theme'] => (cur === 'claro' ? 'escuro' : cur === 'escuro' ? 'vidro' : cur === 'vidro' ? 'claro' : isDark() ? 'vidro' : 'escuro')
export const THEME_NAME: Record<UiPrefs['theme'], string> = { claro: 'claro', escuro: 'escuro', vidro: 'vidro', auto: 'automático' }

/** Sai da área administrativa depois de `minutes` sem mexer no aparelho (0 desliga) */
export function useIdle(minutes: number, onIdle: () => void) {
  useEffect(() => {
    if (!minutes) return
    let t = window.setTimeout(onIdle, minutes * 60000)
    const reset = () => { window.clearTimeout(t); t = window.setTimeout(onIdle, minutes * 60000) }
    const ev = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => { window.clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes])
}
