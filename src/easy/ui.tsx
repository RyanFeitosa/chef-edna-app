// Peças grandes do App fácil: letras grandes, botões altos e poucas opções por tela
import type { ReactNode } from 'react'

export const inputCls = 'w-full h-14 rounded-2xl border-2 border-line bg-white px-4 text-xl text-ink placeholder:text-ink-soft/60 focus:outline-none focus:border-wine'
export function Q({ label, hint, children, error, group }: { label: string; hint?: ReactNode; children: ReactNode; error?: string; group?: boolean }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className="block" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="block text-xl font-semibold mb-2">{label.replace(/\s*\*$/, '')}{/\*\s*$/.test(label) && <b className="text-[var(--danger)]" title="Obrigatório"> *</b>}</span>
      {children}
      {hint && <span className="block text-lg text-ink-soft mt-2">{hint}</span>}
      {error && <span role="alert" className="block text-lg font-medium text-[var(--danger)] mt-2">{error}</span>}
    </Tag>
  )
}
export function Big({ children, onClick, kind = 'primary', disabled, icon }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'outline' | 'ghost'; disabled?: boolean; icon?: ReactNode }) {
  const k = kind === 'primary' ? 'bg-wine text-white' : kind === 'outline' ? 'border-2 border-wine text-wine bg-white' : 'border-2 border-line text-ink bg-white'
  return <button type="button" disabled={disabled} onClick={onClick} className={`w-full min-h-16 rounded-2xl px-6 text-xl font-semibold flex items-center justify-center gap-3 active:scale-[.99] transition disabled:opacity-50 ${k}`}>{icon}{children}</button>
}
export function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`min-h-14 rounded-2xl px-4 text-xl font-medium border-2 text-left ${on ? 'border-wine bg-wine text-white' : 'border-line bg-white text-ink'}`}>{children}</button>
}
export function Box({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white border border-line p-5 shadow-[0_8px_24px_-16px_rgba(0,0,0,.25)] ${className}`}>{children}</div>
}
/** Aceita 1.250,50 e também 25.5 */
export const num = (s: string) => { const t = String(s).trim(); const n = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) ? n : 0 }
/** Passa um orçamento fechado da tela de Orçamento para a de Fatura ("Fazer fatura") */
export const handoff = { quoteId: '' }
export const cap =(s: string) => s.charAt(0).toUpperCase() + s.slice(1)
