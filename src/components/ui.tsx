import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { X, Inbox, ChevronDown, AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { onToast, toast, type ToastMsg } from '@/lib/toast'
import LOGO from '@/assets/brand/logo-colorida.png'
import LOGO_DARK from '@/assets/brand/logo-branca.png'
import ICON_WHITE from '@/assets/brand/icone-branco.png'

export function HatIcon({ size = 32, className = '' }: { size?: number; className?: string }) {
  return <img src={ICON_WHITE} alt="" aria-hidden width={size} style={{ width: size, height: 'auto' }} className={`block ${className}`} />
}

export function Logo({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  // As duas versões ficam na página e o CSS mostra a certa para o tema; `dark` força a versão branca (fundo escuro ou colorido)
  const cls = `block self-start object-contain ${compact ? 'h-10' : 'h-14'}`
  return (
    <span className={`inline-flex ${dark ? 'logo-force-d' : ''}`}>
      <img src={LOGO} alt="Chef Edna Francysca" style={{ width: 'auto' }} className={`logo-l ${cls}`} />
      <img src={LOGO_DARK} alt="" aria-hidden style={{ width: 'auto' }} className={`logo-d ${cls}`} />
    </span>
  )
}

export function Field({ label, error, children, className = '' }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label.replace(/\s*\*$/, '')}{/\*\s*$/.test(label) && <b className={`ml-0.5 ${error ? 'text-[var(--danger)]' : 'text-ink-soft'}`} aria-hidden title="Obrigatório"> *</b>}{/\*\s*$/.test(label) && <span className="sr-only"> (obrigatório)</span>}</span>
      {children}
      {error && <span role="alert" className="block text-[.78rem] text-[var(--danger)] mt-1">{error}</span>}
    </label>
  )
}
// A classe "input" sempre fica; className só soma (antes ele a substituía e a caixa ficava menor que a área visível)
const cx = (c?: string) => (c ? `input ${c}` : 'input')
export const Input = ({ invalid, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) => <input aria-invalid={invalid || undefined} {...p} className={cx(className)} />
export const Select = ({ invalid, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) => <select aria-invalid={invalid || undefined} {...p} className={cx(className)} />
export const Textarea = ({ invalid, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) => <textarea rows={3} aria-invalid={invalid || undefined} {...p} className={cx(className)} />

export function Modal({ title, onClose, children, wide = false, footer, top = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode; /** Acima de tudo, inclusive do editor de documentos em tela cheia */ top?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    document.documentElement.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', h)
      document.documentElement.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className={`fixed inset-0 ${top ? 'z-[500]' : 'z-[70]'} flex items-end sm:items-center justify-center`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-rail/50" onClick={onClose} />
      <div className={`pop relative bg-cream w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'} max-h-[92dvh] flex flex-col rounded-t-[1.75rem] sm:rounded-[1.75rem] shadow-2xl`}>
        <header className="flex items-center justify-between px-5 sm:px-7 pt-5 pb-3">
          <h3 className="text-xl">{title}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </header>
        <div className={`overflow-y-auto px-5 sm:px-7 flex-1 ${footer ? 'pb-5' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'}`}>{children}</div>
        {footer && <footer className="px-5 sm:px-7 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-line flex flex-wrap gap-2 justify-end bg-cream rounded-b-[1.75rem]">{footer}</footer>}
      </div>
    </div>
  )
}

const TONES: Record<string, string> = { ok: 'tone-ok', warn: 'tone-warn', bad: 'tone-bad', neutral: 'tone-neutral', info: 'tone-info' }
export const Badge = ({ tone = 'neutral', children }: { tone?: keyof typeof TONES; children: ReactNode }) => <span className={`chip ${TONES[tone]}`}>{children}</span>

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6 text-ink-soft">
      <span className="w-14 h-14 rounded-full bg-wine-50 text-wine grid place-items-center mb-4"><Inbox size={24} strokeWidth={1.5} /></span>
      <p className="font-display text-lg text-ink">{title}</p>
      {text && <p className="text-sm mt-1 max-w-xs">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-[1.7rem] sm:text-3xl">{title}</h1>
        {sub && <p className="text-ink-soft text-sm mt-1">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-y-1 p-1 rounded-[1.4rem] bg-cream-2 border border-line max-w-full" role="tablist">
      {items.map((i) => (
        <button key={i.id} role="tab" aria-selected={value === i.id} onClick={() => onChange(i.id)} className={`px-4 py-2 sm:py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${value === i.id ? 'bg-wine text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}>
          {i.label}
        </button>
      ))}
    </div>
  )
}

/** Compatível com o uso antigo: devolve a função de aviso (o aviso aparece no <Toaster /> da raiz do app) */
export function useToast() {
  return [toast, null] as const
}

/** Mostra os avisos rápidos empilhados no canto da tela */
export function Toaster() {
  const [list, setList] = useState<ToastMsg[]>([])
  useEffect(() => onToast((t) => {
    setList((l) => [...l.filter((x) => x.text !== t.text), t].slice(-3))
    window.setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.tone === 'erro' ? 5200 : 2800)
  }), [])
  if (!list.length) return null
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-8 z-[200] flex flex-col items-center gap-2 px-3 pointer-events-none w-full max-w-md" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`pop pointer-events-auto flex items-center gap-2.5 rounded-full pl-3 pr-4 py-2.5 text-sm shadow-xl text-white max-w-full ${t.tone === 'erro' ? 'bg-[#9b1c1c]' : 'bg-rail'}`}>
          {t.tone === 'erro' ? <AlertCircle size={17} className="shrink-0" /> : t.tone === 'info' ? <Info size={17} className="shrink-0" /> : <CheckCircle2 size={17} className="shrink-0 text-[#8fd5a6]" />}
          <span className="min-w-0">{t.text}</span>
        </div>
      ))}
    </div>
  )
}

export const Stat = ({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'up' | 'down' }) => (
  <div className="card cq p-4 sm:p-5 min-w-0 break-words">
    <p className="text-[.8rem] sm:text-[.85rem] text-ink-soft">{label}</p>
    <p className={`kpi-value !text-[clamp(1rem,10cqi,1.75rem)] mt-1.5 ${tone === 'down' ? 'text-wine' : ''}`} title={value}>{value}</p>
    {sub && <p className="text-xs text-ink-soft mt-1">{sub}</p>}
  </div>
)

/** Gaveta: seção do formulário que abre e fecha. `alert` abre sozinha quando há erro dentro dela */
export function Section({ title, sub, open = false, alert = false, children, plain = false }: { title: string; sub?: ReactNode; open?: boolean; alert?: boolean; children: ReactNode; plain?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => { if (alert && ref.current) ref.current.open = true }, [alert])
  return (
    <details ref={ref} open={open || undefined} className={`group rounded-2xl border bg-white ${alert ? 'border-[var(--danger-line)]' : 'border-line'}`}>
      <summary className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[.95rem] font-semibold text-wine">{title}{alert && <span className="ml-2  text-[var(--danger)] font-normal">· confira</span>}</span>
          {sub && <span className="block text-xs text-ink-soft truncate mt-0.5 group-open:hidden">{sub}</span>}
        </span>
        <ChevronDown size={18} className="shrink-0 text-ink-soft transition-transform group-open:rotate-180" />
      </summary>
      <div className={plain ? 'px-4 sm:px-5 pb-4' : 'px-4 sm:px-5 pb-5 pt-1 space-y-4'}>{children}</div>
    </details>
  )
}

/** Chave liga/desliga */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />
}

/** Linha de configuração: título e explicação à esquerda, controle à direita */
export function Row({ title, desc, children, stack = false }: { title: string; desc?: ReactNode; children: ReactNode; stack?: boolean }) {
  return (
    <div className={`py-4 border-t border-line first:border-t-0 first:pt-0 last:pb-0 flex gap-x-6 gap-y-3 ${stack ? 'flex-col' : 'flex-col sm:flex-row sm:items-center sm:justify-between'}`}>
      <div className="min-w-0 sm:max-w-md"><p className="font-medium leading-snug">{title}</p>{desc && <p className="text-sm text-ink-soft mt-0.5">{desc}</p>}</div>
      <div className={stack ? '' : 'shrink-0 sm:min-w-[11rem] sm:flex sm:justify-end'}>{children}</div>
    </div>
  )
}

/** Escolha entre poucas opções, em botões lado a lado */
export function Seg<T extends string | number>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-cream-2 border border-line max-w-full" role="radiogroup" aria-label={label}>
      {items.map((i) => (
        <button key={String(i.id)} type="button" role="radio" aria-checked={value === i.id} onClick={() => onChange(i.id)} className={`px-3.5 py-1.5 rounded-full text-sm whitespace-nowrap transition-colors ${value === i.id ? 'bg-wine text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}>{i.label}</button>
      ))}
    </div>
  )
}

/** Número que dá para apagar e digitar de novo; só grava quando é válido */
export function NumberField({ value, onCommit, min = 0, max, step = 1, suffix, label, prefix }: { value: number; onCommit: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string; prefix?: string; label: string }) {
  const [t, setT] = useState(String(value))
  useEffect(() => { setT(String(value)) }, [value])
  return (
    <span className="inline-flex items-center gap-2">
      {prefix && <span className="text-sm text-ink-soft">{prefix}</span>}
      <input type="number" inputMode="decimal" aria-label={label} className="input !w-28 text-right" min={min} max={max} step={step} value={t}
        onChange={(e) => { setT(e.target.value); const n = parseFloat(e.target.value); if (!isNaN(n) && n >= min && (max === undefined || n <= max)) onCommit(n) }}
        onBlur={() => setT(String(value))} />
      {suffix && <span className="text-sm text-ink-soft">{suffix}</span>}
    </span>
  )
}

/** Lista de nomes que a Chef cria e apaga (ex.: categorias) */
export function TagList({ values, onChange, placeholder, fixed = [] }: { values: string[]; onChange: (v: string[]) => void; placeholder: string; fixed?: string[] }) {
  const [t, setT] = useState('')
  const add = () => { const v = t.trim(); if (v && ![...fixed, ...values].includes(v)) onChange([...values, v]); setT('') }
  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-1.5 mb-2">
        {fixed.map((f) => <span key={f} className="chip tone-neutral">{f}</span>)}
        {values.map((v) => <span key={v} className="chip bg-wine-50 text-wine inline-flex items-center gap-1">{v}<button type="button" aria-label={`Remover ${v}`} className="hover:text-ink" onClick={() => onChange(values.filter((x) => x !== v))}><X size={12} /></button></span>)}
      </div>
      <div className="flex gap-2">
        <input className="input" aria-label={placeholder} placeholder={placeholder} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button type="button" className="btn btn-outline btn-sm shrink-0" onClick={add} disabled={!t.trim()}>Adicionar</button>
      </div>
    </div>
  )
}

/** Escolha de cor dos documentos (v13): cores prontas, qualquer cor e "padrão" (vazio) */
export const DOC_COLORS: [string, string][] = [['#8A1A24', 'Vinho'], ['#231A1D', 'Grafite'], ['#1F4E8C', 'Azul'], ['#1F5C3D', 'Verde'], ['#4B2A63', 'Roxo'], ['#5A3A22', 'Marrom']]
export function ColorPick({ label, value, onChange, fallback, auto = 'Padrão' }: { label: string; value: string; onChange: (v: string) => void; fallback: string; auto?: string }) {
  const cur = value || fallback
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={!value} onClick={() => onChange('')} className={`px-3 py-1.5 rounded-full border text-sm ${!value ? 'bg-wine text-white border-wine' : 'bg-white border-line'}`}>{auto}</button>
      {DOC_COLORS.map(([c, n]) => (
        <button key={c} type="button" aria-label={`${label}: ${n}`} aria-pressed={value.toLowerCase() === c.toLowerCase()} title={n} onClick={() => onChange(c)} className={`w-8 h-8 rounded-full border-2 ${value.toLowerCase() === c.toLowerCase() ? 'border-ink ring-2 ring-offset-1 ring-[var(--color-wine)]' : 'border-line'}`} style={{ background: c }} />
      ))}
      <label className="inline-flex items-center gap-2 text-sm text-ink-soft cursor-pointer">
        <input type="color" aria-label={`${label}: outra cor`} value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : fallback} onChange={(e) => onChange(e.target.value.toUpperCase())} className="w-8 h-8 p-0 border border-line rounded-full bg-transparent cursor-pointer" />
        Outra cor
      </label>
    </div>
  )
}
