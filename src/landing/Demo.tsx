// Prévia interativa do sistema (v22): uma maquete só com dados de exemplo, sem tocar nos dados reais e sem login.
import { useId, useMemo, useState } from 'react'
import { CalendarDays, ChevronRight, FileText, LayoutDashboard, LogIn, MapPin, Users } from 'lucide-react'
import { SectionHead } from './Showcase'

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const TABS = [['painel', 'Painel', LayoutDashboard], ['agenda', 'Agenda', CalendarDays], ['orcamento', 'Orçamento', FileText]] as const
type Tab = (typeof TABS)[number][0]

const MONTHS = [['Jul', 18400], ['Ago', 24100], ['Set', 29800], ['Out', 38200], ['Nov', 27600], ['Dez', 36850]] as const
const EVENTS = [
  { id: 1, day: '12', mon: 'Dez', who: 'Júlia e Rafael', what: 'Casamento', guests: 120, where: 'Espaço Jardins, Pinheiros', st: 'Fechado' },
  { id: 2, day: '18', mon: 'Dez', who: 'Tech Bloom Studio', what: 'Confraternização', guests: 60, where: 'Escritório, Vila Olímpia', st: 'Aguardando' },
  { id: 3, day: '23', mon: 'Dez', who: 'Família Barbosa', what: 'Ceia de Natal', guests: 35, where: 'Residência, Moema', st: 'Fechado' },
] as const

function Painel() {
  const [sel, setSel] = useState(MONTHS.length - 1)
  const max = Math.max(...MONTHS.map((m) => m[1]))
  const kpis = [['Faturamento do mês', brl(MONTHS[sel][1]), sel > 0 ? `${Math.round((MONTHS[sel][1] / MONTHS[sel - 1][1] - 1) * 100)}%` : ''], ['A receber', brl(12400), ''], ['Eventos confirmados', String(4 + (sel % 3)), '']] as const
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {kpis.map(([l, v, d]) => (
          <div key={l} className="card p-4">
            <p className="text-xs text-ink-soft">{l}</p>
            <p className="font-display text-2xl mt-1 tabular-nums">{v}</p>
            {d && <span className={`delta mt-1 ${d.startsWith('-') ? 'delta-down' : 'delta-up'}`}>{d.startsWith('-') ? '' : '+'}{d} sobre o mês anterior</span>}
          </div>
        ))}
      </div>
      <div className="card p-4">
        <p className="text-sm font-medium">Faturamento dos últimos 6 meses <span className="text-ink-soft font-normal">· toque numa barra</span></p>
        <div className="mt-4 flex items-end gap-2 sm:gap-4 h-40" role="group" aria-label="Faturamento por mês">
          {MONTHS.map(([m, v], k) => (
            <button key={m} type="button" onClick={() => setSel(k)} aria-pressed={sel === k} aria-label={`${m}: ${brl(v)}`} className="group flex-1 h-full flex flex-col justify-end items-center gap-1 !min-h-0">
              <span className={`text-[.68rem] tabular-nums transition-opacity ${sel === k ? 'opacity-100 font-semibold' : 'opacity-0 group-hover:opacity-100'}`}>{brl(v)}</span>
              <span className={`w-full rounded-t-lg origin-bottom transition-[transform,background-color] duration-300 ${sel === k ? 'bg-wine' : 'bg-wine-200 group-hover:bg-wine-300'}`} style={{ height: `${(v / max) * 100}%` }} />
              <span className="text-xs text-ink-soft">{m}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Agenda() {
  const [open, setOpen] = useState<number | null>(1)
  return (
    <ul className="grid gap-2.5">
      {EVENTS.map((e) => {
        const on = open === e.id
        return (
          <li key={e.id} className="card overflow-hidden">
            <button type="button" onClick={() => setOpen(on ? null : e.id)} aria-expanded={on} className="w-full flex items-center gap-4 p-4 text-left">
              <span className="w-12 shrink-0 rounded-xl bg-wine-50 text-wine text-center py-1.5 leading-none"><b className="block font-display text-xl">{e.day}</b><small className="text-[.65rem] uppercase tracking-wider">{e.mon}</small></span>
              <span className="min-w-0 flex-1"><b className="block truncate">{e.who}</b><span className="text-sm text-ink-soft">{e.what} · {e.guests} convidados</span></span>
              <span className={`chip ${e.st === 'Fechado' ? 'tone-ok' : 'tone-warn'}`}>{e.st}</span>
              <ChevronRight size={18} className={`shrink-0 text-ink-soft transition-transform ${on ? 'rotate-90' : ''}`} />
            </button>
            {on && (
              <div className="px-4 pb-4 pt-0 text-sm text-ink-soft grid sm:grid-cols-2 gap-2 border-t border-line pt-3">
                <p className="flex items-center gap-2"><MapPin size={15} className="text-wine shrink-0" />{e.where}</p>
                <p className="flex items-center gap-2"><Users size={15} className="text-wine shrink-0" />{e.guests} pessoas · cardápio, louças e equipe</p>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Orcamento() {
  const [guests, setGuests] = useState(80)
  const [plan, setPlan] = useState<'essencial' | 'completo'>('completo')
  const pp = plan === 'completo' ? 185 : 140
  const total = guests * pp
  const id = useId()
  const lines = useMemo(() => [['Buffet · entradas, pratos e sobremesas', guests * (pp - 35)], ['Louças, bar e equipe', guests * 35]] as const, [guests, pp])
  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] gap-3">
      <div className="card p-4 grid gap-4 content-start">
        <label className="grid gap-1.5" htmlFor={`${id}-g`}>
          <span className="flex justify-between text-sm"><span className="label !mb-0">Convidados</span><b className="tabular-nums">{guests}</b></span>
          <input id={`${id}-g`} type="range" min={20} max={200} step={5} value={guests} onChange={(e) => setGuests(+e.target.value)} className="accent-[var(--accent)] w-full h-6" />
        </label>
        <div role="radiogroup" aria-label="Pacote" className="grid grid-cols-2 gap-2">
          {(['essencial', 'completo'] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={plan === p} onClick={() => setPlan(p)} className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${plan === p ? 'border-wine bg-wine-50' : 'border-line hover:border-wine-200'}`}>
              <b className="block capitalize">{p}</b><span className="text-ink-soft">{brl(p === 'completo' ? 185 : 140)} por pessoa</span>
            </button>
          ))}
        </div>
      </div>
      {/* A folha: sempre clara, igual ao documento real, em qualquer tema */}
      <div className="rounded-xl bg-white text-[#231a1d] shadow-[0_10px_30px_-12px_rgba(0,0,0,.35)] border border-black/5 overflow-hidden" style={{ colorScheme: 'light' }}>
        <div className="bg-[#8a1a24] text-white px-5 py-3 flex items-center justify-between"><b className="font-display text-lg">Proposta</b><small className="tracking-widest uppercase text-[.62rem] opacity-80">Exemplo</small></div>
        <div className="p-5 grid gap-2 text-sm">
          {lines.map(([l, v]) => <p key={l} className="flex justify-between gap-3 border-b border-black/10 pb-2"><span>{l}</span><b className="tabular-nums">{brl(v)}</b></p>)}
          <p className="flex justify-between items-end pt-2"><span className="text-xs uppercase tracking-widest text-[#6e5f64]">Total</span><b className="font-display text-2xl text-[#8a1a24] tabular-nums">{brl(total)}</b></p>
        </div>
      </div>
    </div>
  )
}

export function Demo() {
  const [tab, setTab] = useState<Tab>('painel')
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t[0] === tab)
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') setTab(TABS[(i + 1) % TABS.length][0])
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') setTab(TABS[(i + TABS.length - 1) % TABS.length][0])
  }
  return (
    <section id="sistema" className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-24 lg:pt-36 scroll-mt-20">
      <SectionHead eyebrow="Por dentro do app" title="Conheça o" italic="sistema da Chef" text="Agenda, orçamentos e financeiro num só lugar. Experimente a maquete abaixo: são dados de exemplo, nada é salvo." />
      <div data-reveal className="mx-auto max-w-5xl rounded-[1.6rem] border border-line bg-[var(--surface)] shadow-[0_30px_70px_-40px_rgba(24,10,14,.55)] overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line bg-cream-2">
          <span className="flex gap-1.5" aria-hidden><i className="w-3 h-3 rounded-full bg-[#ff5f57]" /><i className="w-3 h-3 rounded-full bg-[#febc2e]" /><i className="w-3 h-3 rounded-full bg-[#28c840]" /></span>
          <span className="mx-auto text-xs text-ink-soft">Chef Edna · área administrativa (exemplo)</span>
        </div>
        <div className="grid md:grid-cols-[11rem_1fr]">
          <div role="tablist" aria-label="Telas de exemplo" onKeyDown={onKey} className="flex md:flex-col gap-1 p-2.5 md:p-3 border-b md:border-b-0 md:border-r border-line overflow-x-auto no-scrollbar">
            {TABS.map(([id, label, Icon]) => (
              <button key={id} role="tab" id={`demo-t-${id}`} aria-selected={tab === id} aria-controls="demo-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
                className={`touch-44 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm whitespace-nowrap transition-colors ${tab === id ? 'bg-wine text-white font-medium' : 'text-ink-soft hover:bg-cream-2 hover:text-ink'}`}>
                <Icon size={17} /> {label}
              </button>
            ))}
          </div>
          <div id="demo-panel" role="tabpanel" aria-labelledby={`demo-t-${tab}`} className="p-3 sm:p-5 min-h-[22rem]">
            <div key={tab} className="rise" style={{ animationDuration: '.3s' }}>
              {tab === 'painel' ? <Painel /> : tab === 'agenda' ? <Agenda /> : <Orcamento />}
            </div>
          </div>
        </div>
      </div>
      <p data-reveal className="text-center mt-6"><a href="#/login" className="btn btn-ghost"><LogIn size={16} /> Entrar na área administrativa</a></p>
    </section>
  )
}
