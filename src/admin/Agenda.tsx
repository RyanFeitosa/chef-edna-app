import { useEffect, useState } from 'react'
import { Copy, FileEdit, Printer, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Users, Ban, Trash2, ClipboardList, TrendingUp } from 'lucide-react'
import { eventResult } from '@/lib/eventCost'
import { phoneOf } from '@/lib/phone'
import { renderChecklist, type CheckItem } from '@/lib/checklistPrint'
import { EventCosts } from './Finance'
import { Badge, Empty, Field, Input, Modal, PageHead, Select, Tabs } from '@/components/ui'
import ClientInput from '@/components/ClientInput'
import OrdersPanel from '@/components/OrdersPanel'
import { EVENT_TYPES } from '@/lib/catalog'
import { useDB, type EventItem, type EventStatus } from '@/lib/store'
import { agendaEntries, type Entry, type Phase } from '@/lib/agendaData'
import { addDays, brl, fmtDate, monthKey, printHtml, fmtWeekday, monthLabel, parseDate, toIso, TODAY, uid } from '@/lib/utils'
import { useAdminNav } from './nav'
import { renderAgenda, renderCalendar } from '@/lib/agendaPrint'
import { useWebEditor } from '@/components/WebEditor'

const TONE: Record<Phase, 'ok' | 'warn' | 'neutral' | 'bad'> = { fechado: 'ok', aguardando: 'warn', realizado: 'neutral', cancelado: 'bad' }
const LABEL: Record<Phase, string> = { fechado: 'Fechado', aguardando: 'Aguardando cliente', realizado: 'Realizado', cancelado: 'Cancelado' }
/** Fechado: vinho cheio. Aguardando: tracejado, fundo claro. */
const DOT: Record<Phase, string> = { fechado: 'bg-wine text-white', aguardando: 'bg-white text-wine-dark border border-dashed border-wine', realizado: 'bg-cream-2 text-ink-soft', cancelado: 'bg-white text-ink-soft line-through border border-line' }
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export default function Agenda() {
  const { db, set } = useDB()
  const { intent, clear, go } = useAdminNav()
  const [view, setView] = useState<'mes' | 'semana' | 'dia'>('mes')
  const [cur, setCur] = useState(TODAY)
  const [edit, setEdit] = useState<EventItem | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)
  const [print, setPrint] = useState(false)
  const [check, setCheck] = useState<string | null>(null)
  const [costs, setCosts] = useState<string | null>(null)

  useEffect(() => {
    if (intent.newDate) { setCur(intent.newDate); setEdit({ ...blank, id: uid('e'), date: intent.newDate }); clear(); return }
    if (intent.eventId) {
      const e = db.events.find((x) => x.id === intent.eventId)
      if (e) { if (intent.checklist) setCheck(e.id); else setEdit(e) }
      clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent, db.events, clear])

  const entries = agendaEntries(db)
  const evs = entries.filter((x) => showCancelled || x.phase !== 'cancelado')
  const on = (iso: string) => evs.filter((x) => x.e.date === iso).sort((a, b) => a.e.time.localeCompare(b.e.time))
  /** Evento: abre a ficha; orçamento sem evento: abre o documento */
  const open = (x: Entry) => (x.docId ? go('docs', { docId: x.docId }) : setEdit(x.e))
  const d = parseDate(cur)

  const shift = (n: number) => {
    if (view === 'mes') { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); setCur(toIso(x)) }
    else setCur(addDays(cur, n * (view === 'semana' ? 7 : 1)))
  }
  const weekStart = addDays(cur, -d.getDay())
  const title = view === 'mes' ? monthLabel(cur.slice(0, 7)) : view === 'semana' ? `${fmtDate(weekStart).slice(0, 5)} – ${fmtDate(addDays(weekStart, 6)).slice(0, 5)}` : `${fmtWeekday(cur)}, ${fmtDate(cur)}`

  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const gridStart = toIso(new Date(d.getFullYear(), d.getMonth(), 1 - first.getDay()))
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))

  const save = (e: EventItem) => {
    set((s) => {
      const exists = s.events.some((x) => x.id === e.id)
      const events = exists ? s.events.map((x) => (x.id === e.id ? e : x)) : [...s.events, e]
      const hasPay = s.payments.some((p) => p.eventId === e.id)
      const payments = hasPay ? s.payments.map((p) => (p.eventId === e.id ? { ...p, total: e.value } : p)) : [...s.payments, { id: uid('p'), eventId: e.id, total: e.value, paid: 0 }]
      return { ...s, events, payments }
    })
    setEdit(null)
  }
  const cancel = (e: EventItem) => { set((s) => ({ ...s, events: s.events.map((x) => (x.id === e.id ? { ...x, status: 'cancelado' } : x)) })); setEdit(null) }
  const blank: EventItem = { id: uid('e'), client: '', type: EVENT_TYPES[0], date: cur, time: '19:00', place: '', guests: 50, status: 'pendente', team: '', value: 0 }

  const upcoming = entries.filter((x) => x.e.date >= TODAY && x.phase !== 'cancelado').sort((a, b) => a.e.date.localeCompare(b.e.date) || a.e.time.localeCompare(b.e.time))

  const Chip = ({ x }: { x: Entry }) => (
    <button onClick={(ev) => { ev.stopPropagation(); open(x) }} title={`${LABEL[x.phase]}${x.docId ? ' (orçamento)' : ''}`} className={`w-full text-left rounded-lg px-1.5 py-1 text-[.7rem] leading-tight truncate ${DOT[x.phase]}`}>{x.phase === 'aguardando' ? '⏳ ' : ''}{x.e.time} {x.e.client}</button>
  )

  return (
    <>
      <PageHead title="Agenda" sub="Eventos e serviços do buffet." actions={<><button className="btn btn-outline" onClick={() => setPrint(true)}><Printer size={18} /> Imprimir agenda</button><button className="btn btn-primary" onClick={() => setEdit({ ...blank, id: uid('e') })}><Plus size={18} /> Novo evento</button></>} />
      {print && <PrintAgenda month={cur.slice(0, 7)} onClose={() => setPrint(false)} />}

      <section className="card p-5 mb-6">
        <h2 className="text-lg mb-1">Pedidos de evento vindos do site</h2>
        <OrdersPanel kind="evento" />
      </section>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Tabs value={view} onChange={setView} items={[{ id: 'dia', label: 'Dia' }, { id: 'semana', label: 'Semana' }, { id: 'mes', label: 'Mês' }]} />
        <div className="flex items-center gap-1 ml-auto">
          <button className="btn btn-ghost btn-icon" onClick={() => shift(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => setCur(TODAY)}>Hoje</button>
          <button className="btn btn-ghost btn-icon" onClick={() => shift(1)} aria-label="Próximo"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 text-xs text-ink-soft" aria-label="Legenda">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-wine" /> Fechado (cliente aceitou)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded border border-dashed border-wine bg-white" /> ⏳ Aguardando o cliente (orçamento em aberto)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-cream-2 border border-line" /> Realizado</span>
      </div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xl">{title.charAt(0).toUpperCase() + title.slice(1)}</h2>
        <label className="text-sm text-ink-soft flex items-center gap-2"><input type="checkbox" className="accent-[var(--accent)]" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> Mostrar cancelados</label>
      </div>

      {view === 'mes' && (
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 text-center text-[.8rem] text-ink-soft border-b border-line bg-cream-2">{WD.map((w) => <div key={w} className="py-2">{w}</div>)}</div>
          <div className="grid grid-cols-7">
            {cells.map((iso) => {
              const inM = iso.slice(0, 7) === cur.slice(0, 7)
              const list = on(iso)
              return (
                <div key={iso} title={`Clique para agendar um evento em ${fmtDate(iso)}`} onClick={() => { setCur(iso); setEdit({ ...blank, id: uid('e'), date: iso }) }} className={`cursor-pointer hover:bg-wine-50/60 min-h-[74px] sm:min-h-[104px] border-b border-r border-line p-1 sm:p-1.5 flex flex-col gap-1 ${inM ? '' : 'bg-cream/70 text-ink-soft/50'}`}>
                  <button onClick={(ev) => { ev.stopPropagation(); setCur(iso); setView('dia') }} className={`self-start w-6 h-6 text-xs rounded-full grid place-items-center ${iso === TODAY ? 'bg-wine text-white' : 'hover:bg-wine-50'}`} aria-label={`Ver dia ${fmtDate(iso)}`}>{+iso.slice(8)}</button>
                  <div className="hidden sm:flex flex-col gap-1">{list.slice(0, 2).map((x) => <Chip key={x.key} x={x} />)}{list.length > 2 && <span className="text-[.68rem] text-ink-soft px-1">+{list.length - 2} mais</span>}</div>
                  <div className="sm:hidden flex gap-0.5 flex-wrap">{list.map((x) => <button key={x.key} aria-label={`${x.e.client} (${LABEL[x.phase]})`} onClick={(ev) => { ev.stopPropagation(); open(x) }} className={`w-2.5 h-2.5 rounded-full ${x.phase === 'fechado' ? 'bg-wine' : x.phase === 'aguardando' ? 'border border-dashed border-wine bg-white' : 'bg-wine-300'}`} />)}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {view === 'semana' && (
        <div className="grid md:grid-cols-7 gap-3">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((iso) => (
            <div key={iso} className={`card p-3 min-h-[8rem] ${iso === TODAY ? 'border-wine' : ''}`}>
              <button className="text-sm text-ink-soft mb-2 hover:text-wine" onClick={() => { setCur(iso); setView('dia') }}>{WD[parseDate(iso).getDay()]} <b className="text-ink text-sm">{+iso.slice(8)}</b></button>
              <div className="space-y-1.5">{on(iso).map((x) => <Chip key={x.key} x={x} />)}{!on(iso).length && <p className="text-xs text-ink-soft/60">Livre</p>}</div>
            </div>
          ))}
        </div>
      )}

      {view === 'dia' && (
        <div className="space-y-3">
          {on(cur).length === 0 ? <div className="card"><Empty title="Dia livre" text="Nenhum evento ou serviço neste dia." action={<button className="btn btn-primary btn-sm" onClick={() => setEdit({ ...blank, id: uid('e'), date: cur })}>Agendar evento</button>} /></div> : on(cur).map((x) => <EventCard key={x.key} x={x} onClick={() => open(x)} />)}
        </div>
      )}

      <h2 className="text-xl mt-10 mb-3">Próximos eventos e serviços</h2>
      {upcoming.length === 0 ? <div className="card"><Empty title="Nada agendado" /></div> : <div className="grid lg:grid-cols-2 gap-3">{upcoming.map((x) => <EventCard key={x.key} x={x} onClick={() => open(x)} />)}</div>}

      {edit && <EventForm key={edit.id} ev={edit} isNew={!db.events.some((x) => x.id === edit.id)} onClose={() => setEdit(null)} onSave={save} onCancel={cancel} onDuplicate={(e) => setEdit({ ...e, id: uid('e'), status: 'pendente' })} onChecklist={(id) => setCheck(id)} onCosts={(id) => setCosts(id)} onDelete={(id) => { set((s) => ({ ...s, events: s.events.filter((x) => x.id !== id), payments: s.payments.filter((p) => p.eventId !== id) })); setEdit(null) }} />}
      {check && <Checklist eventId={check} onClose={() => setCheck(null)} />}
      {costs && <EventCosts eventId={costs} onClose={() => setCosts(null)} />}
    </>
  )
}

function EventCard({ x, onClick }: { x: Entry; onClick: () => void }) {
  const e = x.e
  return (
    <button onClick={onClick} className={`card p-4 text-left w-full flex gap-4 hover:border-wine-200 transition-colors ${x.phase === 'aguardando' ? 'border-dashed border-wine/60' : x.phase === 'fechado' ? 'border-l-4 border-l-wine' : ''}`}>
      <span className="w-14 shrink-0 text-center rounded-xl bg-wine-50 text-wine py-2 h-fit"><b className="font-display text-xl block leading-none">{e.date.slice(8)}</b><span className="text-[.65rem] uppercase">{WD[parseDate(e.date).getDay()]}</span></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2"><b className="font-display text-lg leading-tight">{e.type} — {e.client}</b><Badge tone={TONE[x.phase]}>{LABEL[x.phase]}{x.docId ? ' · orçamento' : ''}</Badge></span>
        <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
          <span className="flex items-center gap-1.5"><Clock size={14} />{e.time}</span>
          <span className="flex items-center gap-1.5"><Users size={14} />{e.guests} convidados</span>
          <span className="flex items-center gap-1.5 min-w-0"><MapPin size={14} className="shrink-0" /><span className="truncate">{e.place || 'Local a definir'}</span></span>
        </span>
        {e.team && <span className="block text-xs text-ink-soft mt-2">Equipe: {e.team}</span>}
      </span>
    </button>
  )
}

function EventForm({ ev, isNew, onClose, onSave, onCancel, onDelete, onDuplicate, onChecklist, onCosts }: { ev: EventItem; isNew: boolean; onClose: () => void; onSave: (e: EventItem) => void; onCancel: (e: EventItem) => void; onDelete: (id: string) => void; onDuplicate: (e: EventItem) => void; onChecklist: (id: string) => void; onCosts: (id: string) => void }) {
  const { db } = useDB()
  const [f, setF] = useState(ev)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const up = (p: Partial<EventItem>) => setF((x) => ({ ...x, ...p }))
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.client.trim()) e.client = 'Informe o cliente.'
    if (!f.date) e.date = 'Informe a data.'
    if (!f.time) e.time = 'Informe o horário.'
    if (!(f.guests > 0)) e.guests = 'Informe os convidados.'
    if (f.value < 0) e.value = 'Valor inválido.'
    if (f.status === 'realizado' && ev.status !== 'realizado' && !isPaid) e.status = 'Para concluir o evento, marque antes que o cliente pagou.'
    setErrs(e)
    if (!Object.keys(e).length) onSave(f)
  }
  const pay = db.payments.find((p) => p.eventId === f.id)
  const isPaid = !!f.paid || (!!pay && pay.total > 0 && pay.paid >= pay.total)
  const staff = db.staff.filter((s) => s.active)
  const team = f.team.split(',').map((s) => s.trim()).filter(Boolean)
  const toggle = (n: string) => up({ team: (team.includes(n) ? team.filter((x) => x !== n) : [...team, n]).join(', ') })
  return (
    <Modal title={isNew ? 'Novo evento' : 'Editar evento'} onClose={onClose} footer={<>
      {!isNew && f.status !== 'cancelado' && <button className="btn btn-ghost mr-auto" onClick={() => confirm('Cancelar este evento?') && onCancel(f)}><Ban size={16} /> Cancelar evento</button>}
      {!isNew && f.status === 'cancelado' && <button className="btn btn-ghost mr-auto" onClick={() => confirm('Excluir definitivamente?') && onDelete(f.id)}><Trash2 size={16} /> Excluir</button>}
      {!isNew && <button className="btn btn-ghost" onClick={() => onDuplicate(f)}><Copy size={16} /> Duplicar</button>}
      <button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-primary" onClick={submit}>Salvar</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Cliente *" error={errs.client}><ClientInput value={f.client} onChange={(client) => up({ client })} onPick={(_n, phone) => { if (phone && !f.phone) up({ phone }) }} invalid={!!errs.client} /></Field>
        <Field label="WhatsApp do cliente"><Input type="tel" inputMode="tel" value={f.phone ?? ''} onChange={(e) => up({ phone: e.target.value })} placeholder={phoneOf(db, f.client) || '(11) 90000-0000'} /></Field>
        <Field label="Tipo"><Select value={f.type} onChange={(e) => up({ type: e.target.value })}>{[...new Set([...EVENT_TYPES, f.type])].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Status" error={errs.status}><Select value={f.status} invalid={!!errs.status} onChange={(e) => up({ status: e.target.value as EventStatus })}>{(['pendente', 'confirmado', 'realizado', 'cancelado'] as const).map((s) => <option key={s} value={s} disabled={s === 'realizado' && !isPaid && ev.status !== 'realizado'}>{({ pendente: 'Aguardando cliente', confirmado: 'Fechado', realizado: 'Realizado', cancelado: 'Cancelado' } as const)[s]}{s === 'realizado' && !isPaid && ev.status !== 'realizado' ? ' (marque que o cliente pagou)' : ''}</option>)}</Select></Field>
        <label className="flex items-center gap-2 text-sm self-end pb-3 cursor-pointer"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={isPaid} disabled={!f.paid && isPaid} onChange={(e) => up({ paid: e.target.checked, ...(!e.target.checked && f.status === 'realizado' && ev.status !== 'realizado' ? { status: 'confirmado' as EventStatus } : {}) })} /> Cliente pagou{!f.paid && isPaid ? ' (quitado no Financeiro)' : ''}</label>
        <Field label="Data *" error={errs.date}><Input type="date" value={f.date} onChange={(e) => up({ date: e.target.value })} invalid={!!errs.date} /></Field>
        <Field label="Horário *" error={errs.time}><Input type="time" value={f.time} onChange={(e) => up({ time: e.target.value })} invalid={!!errs.time} /></Field>
        <Field label="Local" className="sm:col-span-2"><Input value={f.place} onChange={(e) => up({ place: e.target.value })} /></Field>
        <Field label="Convidados *" error={errs.guests}><Input type="number" min={1} value={f.guests || ''} onChange={(e) => up({ guests: +e.target.value })} invalid={!!errs.guests} /></Field>
        <Field label="Valor contratado (R$)" error={errs.value}><Input type="number" min={0} step="0.01" value={f.value || ''} onChange={(e) => up({ value: +e.target.value })} invalid={!!errs.value} /></Field>
        <div className="sm:col-span-2">
          <p className="label">Equipe</p>
          <div className="flex flex-wrap gap-2">
            {staff.map((s) => <button key={s.id} type="button" aria-pressed={team.some((t) => s.name.startsWith(t))} onClick={() => toggle(s.name.split(' ')[0])} className={`px-3 py-1.5 rounded-full border text-sm ${team.includes(s.name.split(' ')[0]) ? 'bg-wine text-white border-wine' : 'bg-white border-line'}`}>{s.name.split(' ')[0]}</button>)}
          </div>
          <Input className="input mt-2" placeholder="Ou digite os nomes separados por vírgula" value={f.team} onChange={(e) => up({ team: e.target.value })} />
        </div>
        {!isNew && (
          <div className="sm:col-span-2 flex flex-wrap gap-2 rounded-2xl bg-cream-2 p-3">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onChecklist(f.id)}><ClipboardList size={15} /> Checklist de louças</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onCosts(f.id)}><TrendingUp size={15} /> Custo e lucro{(() => { const r = eventResult(db, f.id); return r.lines.length ? `: ${brl(r.profit)}` : '' })()}</button>
            {f.value > 0 && <span className="text-sm text-ink-soft self-center">Valor {brl(f.value)} · pagamentos em Financeiro.</span>}
          </div>
        )}
      </div>
    </Modal>
  )
}

export function PrintAgenda({ month, onClose, initial = 'mes' }: { month: string; onClose: () => void; initial?: string }) {
  const { db } = useDB()
  const [period, setPeriod] = useState(initial)
  const [format, setFormat] = useState<'lista' | 'grade'>('lista')
  const [calMonth, setCalMonth] = useState(month)
  const [menus, setMenus] = useState(true)
  const [frozen, setFrozen] = useState(true)
  const [busy, setBusy] = useState(false)
  const last = (m: string) => `${m}-${String(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()).padStart(2, '0')}`
  const range = (): [string, string, string] => {
    if (period === '7') return [TODAY, addDays(TODAY, 7), 'Próximos 7 dias']
    if (period === '30') return [TODAY, addDays(TODAY, 30), 'Próximos eventos e serviços']
    if (period === 'atual') return [`${monthKey(TODAY)}-01`, last(monthKey(TODAY)), `Agenda de ${monthLabel(monthKey(TODAY)).toLowerCase()}`]
    return [`${month}-01`, last(month), `Agenda de ${monthLabel(month).toLowerCase()}`]
  }
  const make = () => { const [from, to, label] = range(); return format === 'grade' ? renderCalendar(db, calMonth) : renderAgenda(db, { from, to, label, menus, frozen }) }
  const ed = useWebEditor()
  const go = async () => { setBusy(true); await printHtml(make()); setBusy(false) }
  const word = () => ed.open(make(), range()[2])
  return (
    <Modal title="Imprimir agenda" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-outline" disabled={busy} onClick={word}><FileEdit size={16} /> Editar documento</button><button className="btn btn-primary" disabled={busy} onClick={go}><Printer size={16} /> {busy ? 'Preparando…' : 'Gerar PDF'}</button></>}>
      {ed.node}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Formato">
          {([['lista', 'Lista detalhada', 'Eventos com cardápio, para a cozinha'], ['grade', 'Calendário do mês', 'Grade de segunda a domingo, folha deitada']] as const).map(([id, t, sub]) => (
            <button key={id} role="radio" aria-checked={format === id} onClick={() => setFormat(id)} className={`text-left rounded-2xl border p-3 ${format === id ? 'border-wine bg-wine-50' : 'border-line'}`}><b className="block text-sm">{t}</b><span className="text-xs text-ink-soft">{sub}</span></button>
          ))}
        </div>
        {format === 'grade' ? <Field label="Mês"><Input type="month" value={calMonth} onChange={(e) => e.target.value && setCalMonth(e.target.value)} /></Field> : <>
        <Field label="Período"><Select value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="mes">Mês exibido na agenda ({monthLabel(month)})</option><option value="atual">Este mês</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option>
        </Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={menus} onChange={(e) => setMenus(e.target.checked)} /> Incluir o cardápio de cada evento (com caixinhas para a cozinha)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={frozen} onChange={(e) => setFrozen(e.target.checked)} /> Incluir pedidos de pratos congelados em aberto</label>
        </>}
      </div>
    </Modal>
  )
}

const AUTO_CATS = ['Louças', 'Talheres', 'Taças e copos']

/** Checklist de louças do evento: quantidades do estoque reservado (ou pelos convidados) para conferir na saída e na volta */
function Checklist({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { db } = useDB()
  const e = db.events.find((x) => x.id === eventId)!
  const reserved = (id: string) => db.moves.filter((m) => m.eventId === eventId && m.itemId === id).reduce((a, m) => a + (m.kind === 'reserva' ? m.qty : m.kind === 'devolução' ? -m.qty : 0), 0)
  const anyReserved = db.stock.some((s) => reserved(s.id) > 0)
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(db.stock.map((s) => [s.id, anyReserved ? Math.max(0, reserved(s.id)) : AUTO_CATS.includes(s.cat) ? Math.ceil(e.guests * 1.1) : 0])))
  const [extra, setExtra] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const cats = [...new Set(db.stock.map((s) => s.cat))]
  const items: CheckItem[] = [
    ...db.stock.filter((s) => qty[s.id] > 0).map((s) => ({ name: s.name, cat: s.cat, qty: qty[s.id] })),
    ...extra.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(\d+)\s*x?\s+(.+)/i); return { name: m ? m[2] : l, cat: 'Outros', qty: m ? +m[1] : 1 } }),
  ]
  const ed = useWebEditor()
  const go = async () => { setBusy(true); await printHtml(renderChecklist(db.settings, e, items, note)); setBusy(false) }
  const word = () => ed.open(renderChecklist(db.settings, e, items, note), `Checklist - ${e.client}`)
  return (
    <Modal title={`Checklist de louças — ${e.client}`} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-outline" disabled={busy || !items.length} onClick={word}><FileEdit size={16} /> Editar documento</button><button className="btn btn-primary" disabled={busy || !items.length} onClick={go}><Printer size={16} /> {busy ? 'Preparando…' : 'Imprimir checklist'}</button></>}>
      {ed.node}
      <p className="text-sm text-ink-soft mb-4">{anyReserved ? 'Quantidades vindas das reservas do estoque para este evento.' : `Sugestão para ${e.guests} convidados (+10%) em louças, talheres e taças.`} Ajuste o que precisar; itens com zero não saem na folha.</p>
      <div className="space-y-4">
        {cats.map((c) => (
          <div key={c}>
            <p className="eyebrow mb-2">{c}</p>
            <ul className="space-y-1.5">
              {db.stock.filter((s) => s.cat === c).map((s) => (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <span className="flex-1 min-w-0">{s.name}<span className="block text-xs text-ink-soft">{s.total - s.inUse} disponíveis</span></span>
                  <input type="number" min={0} aria-label={`Quantidade de ${s.name}`} className={`input w-24 text-right ${qty[s.id] > s.total ? 'border-[var(--danger-line)]' : ''}`} value={qty[s.id] || ''} placeholder="0" onChange={(x) => setQty({ ...qty, [s.id]: Math.max(0, +x.target.value) })} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Field label="Outros itens (um por linha, ex.: 10 baldes de gelo)"><textarea className="input min-h-20" value={extra} onChange={(x) => setExtra(x.target.value)} /></Field>
        <Field label="Observações na folha"><Input value={note} onChange={(x) => setNote(x.target.value)} /></Field>
      </div>
    </Modal>
  )
}
