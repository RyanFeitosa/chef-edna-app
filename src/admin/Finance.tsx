import { useEffect, useMemo, useState } from 'react'
import { useSort } from '@/lib/sort'
import { ArrowDownRight, ArrowUpRight, HandCoins, Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { Badge, Empty, Field, Input, Modal, PageHead, Select, Stat, Tabs } from '@/components/ui'
import { eventName, useDB, type Cash, type Doc } from '@/lib/store'
import { agendaEntries } from '@/lib/agendaData'
import { dues } from './Bills'
import { eventResult } from '@/lib/eventCost'
import { blankInvoice } from './Docs'
import FinanceCharts from './FinanceCharts'
import Bills from './Bills'
import { useAdminNav } from './nav'
import { addDays, brl, fmtDate, monthKey, monthLabel, TODAY, uid } from '@/lib/utils'

export const CATS_IN = ['Eventos', 'Pratos congelados', 'Outras receitas']
export const CATS_OUT = ['Ingredientes', 'Equipe', 'Contas de consumo', 'Aluguel', 'Transporte', 'Marketing', 'Impostos', 'Outras despesas']
export const bankName = (b: { label: string; bank: string }) => b.label || b.bank || 'Conta'
const bankLabel = (db: { settings: { banks: { id: string; label: string; bank: string }[] } }, id?: string) => { const b = db.settings.banks.find((x) => x.id === id); return b ? bankName(b) : '' }
const METHODS = ['PIX', 'Transferência', 'Dinheiro', 'Cartão', 'Boleto']

export default function Finance() {
  const { db, set } = useDB()
  const [tab, setTab] = useState<'graf' | 'contas' | 'pag' | 'proj' | 'bancos' | 'caixa' | 'evento' | 'resumo'>('graf')
  const [delArmed, setDelArmed] = useState<string | null>(null)
  const [period, setPeriod] = useState('mes')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [type, setType] = useState<'todos' | 'in' | 'out'>('todos')
  const [form, setForm] = useState<'in' | 'out' | null>(null)
  const [editing, setEditing] = useState<Cash | null>(null)
  const [payFor, setPayFor] = useState<string | null>(null)
  const { go, intent, clear } = useAdminNav()
  const [costFor, setCostFor] = useState<string | null>(null)
  useEffect(() => {
    if (intent.tab) { setTab(intent.tab as 'pag'); clear() }
  }, [intent, clear])
  const bill = (eventId: string) => {
    const ev = db.events.find((e) => e.id === eventId)!
    const doc: Doc = {
      id: uid('d'), kind: 'recibo', title: '', client: ev.client, eventId: ev.id, eventType: ev.type, date: ev.date, time: ev.time, place: ev.place, guests: ev.guests,
      menu: [], equip: '', lines: [], obs: '', validity: 15, receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY,
      ...blankInvoice(db, ev),
    }
    set((s) => ({ ...s, docs: [doc, ...s.docs] }))
    go('docs', { docId: doc.id })
  }

  const range = useMemo((): [string, string] => {
    const cur = monthKey(TODAY)
    if (period === 'mes') return [`${cur}-01`, `${cur}-31`]
    const prev = monthKey(addDays(`${cur}-01`, -1))
    if (period === 'ant') return [`${prev}-01`, `${prev}-31`]
    if (period === '3m') return [`${monthKey(addDays(`${prev}-01`, -1))}-01`, `${cur}-31`]
    if (period.startsWith('m:')) return [`${period.slice(2)}-01`, `${period.slice(2)}-31`]
    if (period === 'custom') return [from || '0000-00-00', to || '9999-99-99']
    return ['0000-00-00', '9999-99-99']
  }, [period, from, to])
  const filtered = db.cash.filter((c) => c.date >= range[0] && c.date <= range[1] && (type === 'todos' || c.type === type)).sort((a, b) => b.date.localeCompare(a.date))
  const inc = filtered.filter((c) => c.type === 'in').reduce((a, c) => a + c.value, 0)
  const out = filtered.filter((c) => c.type === 'out').reduce((a, c) => a + c.value, 0)
  const balance = db.cash.reduce((a, c) => a + (c.type === 'in' ? c.value : -c.value), 0)

  const monthly = useMemo(() => {
    const m: Record<string, { i: number; o: number }> = {}
    db.cash.forEach((c) => {
      const k = monthKey(c.date)
      m[k] ??= { i: 0, o: 0 }
      if (c.type === 'in') m[k].i += c.value
      else m[k].o += c.value
    })
    return Object.entries(m).sort((a, b) => b[0].localeCompare(a[0]))
  }, [db.cash])

  // Ordenação por clique nos cabeçalhos (v23)
  // v28: entram também propostas fechadas que ainda não viraram evento e eventos sem linha de pagamento; ao receber, o app cria o que faltar
  const payRows = agendaEntries(db).flatMap((en) => {
    if (en.docId) return en.phase === 'fechado' ? [{ p: { id: `v-${en.key}`, eventId: en.key, total: en.total, paid: 0 }, e: en.e, bal: en.total }] : []
    const real = db.payments.find((p) => p.eventId === en.e.id)
    if (real) return [{ p: real, e: en.e, bal: real.total - real.paid }]
    if (en.phase === 'aguardando') return []
    return [{ p: { id: `v-${en.key}`, eventId: en.e.id, total: en.e.value, paid: 0 }, e: en.e, bal: en.e.value }]
  })
  const payStatus = (x: { p: { total: number; paid: number }; e: { status: string }; bal: number }): [string, string] => (x.e.status === 'cancelado' ? ['bad', 'Cancelado'] : x.p.total === 0 ? ['neutral', 'Sem valor'] : x.bal <= 0 ? ['ok', 'Quitado'] : x.p.paid > 0 ? ['warn', 'Parcial'] : ['bad', 'Pendente'])
  const paySort = useSort(payRows, [(x) => x.e.client, (x) => x.e.date, (x) => x.p.total, (x) => x.p.paid, (x) => Math.max(0, x.bal), (x) => payStatus(x)[1], null])
  const cashSort = useSort(filtered, [(c) => c.date, (c) => c.desc, (c) => c.category, (c) => c.method, (c) => (c.type === 'in' ? c.value : -c.value), null])
  const monthSort = useSort(monthly, [([k]) => k, ([, v]) => v.i, ([, v]) => v.o, ([, v]) => v.i - v.o, null])
  const addCash = (c: Cash) => { set((s) => ({ ...s, cash: s.cash.some((x) => x.id === c.id) ? s.cash.map((x) => (x.id === c.id ? c : x)) : [...s.cash, c] })); setForm(null); setEditing(null) }
  const registerPay = (key: string, value: number, method: string, bankId?: string) => {
    const row = payRows.find((x) => x.p.eventId === key)
    if (!row) return
    const fromQuote = key.startsWith('q:')
    const eventId = fromQuote ? uid('e') : key
    set((s) => {
      // proposta fechada sem evento: cria o evento na agenda e liga a proposta a ele
      const events = fromQuote ? [...s.events, { ...row.e, id: eventId, status: 'confirmado' as const }] : s.events
      const docs = fromQuote ? s.docs.map((d) => (d.id === key.slice(2) ? { ...d, eventId } : d)) : s.docs
      const has = s.payments.some((p) => p.eventId === eventId)
      const payments = has ? s.payments.map((p) => (p.eventId === eventId ? { ...p, paid: p.paid + value } : p)) : [...s.payments, { id: uid('p'), eventId, total: row.p.total, paid: value }]
      return {
        ...s, events, docs, payments,
        cash: [...s.cash, { id: uid('c'), type: 'in', desc: `Pagamento — ${row.e.type} ${row.e.client}`, category: 'Eventos', date: TODAY, method, value, bankId: bankId || undefined, eventId }],
      }
    })
    setPayFor(null)
  }

  return (
    <>
      <PageHead title="Financeiro" sub="Pagamentos de clientes e fluxo de caixa." actions={<><button className="btn btn-outline" onClick={() => setForm('out')}><ArrowDownRight size={18} /> Nova saída</button><button className="btn btn-primary" onClick={() => setForm('in')}><ArrowUpRight size={18} /> Nova entrada</button></>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <Stat label="Saldo atual do caixa" value={brl(balance)} tone={balance < 0 ? 'down' : undefined} />
        <Stat label="Entradas no período" value={brl(inc)} />
        <Stat label="Saídas no período" value={brl(out)} />
        <Stat label="A receber de clientes" value={brl(payRows.filter((x) => x.e.status !== 'cancelado').reduce((a, x) => a + Math.max(0, x.bal), 0))} />
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'graf', label: 'Gráficos' }, { id: 'contas', label: 'Contas a pagar' }, { id: 'pag', label: 'Pagamentos de clientes' }, { id: 'proj', label: 'Projeção futura' }, { id: 'bancos', label: 'Por conta bancária' }, { id: 'caixa', label: 'Fluxo de caixa' }, { id: 'evento', label: 'Lucro por evento' }, { id: 'resumo', label: 'Resumo mensal' }]} />

      {tab === 'graf' && <FinanceCharts db={db} />}
      {tab === 'contas' && <Bills />}

      {tab === 'pag' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="rtable w-full md:min-w-[720px]">
            <thead><tr>{paySort.th(0, 'Evento')}{paySort.th(1, 'Data')}{paySort.th(2, 'Total', 'th text-right')}{paySort.th(3, 'Entrada paga', 'th text-right')}{paySort.th(4, 'Saldo', 'th text-right')}{paySort.th(5, 'Status')}<th className="th" /></tr></thead>
            <tbody>
              {paySort.sorted.map((x) => {
                const { p, e, bal } = x
                const st = payStatus(x)
                return (
                  <tr key={p.id}>
                    <td className="td"><b>{e.client}</b><span className="block text-xs text-ink-soft">{e.type}</span></td>
                    <td className="td">{fmtDate(e.date)}</td>
                    <td className="td text-right tabular-nums">{brl(p.total)}</td>
                    <td className="td text-right tabular-nums">{brl(p.paid)}</td>
                    <td className="td text-right tabular-nums font-medium">{brl(Math.max(0, bal))}</td>
                    <td className="td"><Badge tone={st[0] as 'ok'}>{st[1]}</Badge></td>
                    <td className="td text-right whitespace-nowrap">{bal > 0 && e.status !== 'cancelado' && <span className="inline-flex gap-1.5">{!e.id.startsWith('q:') && <button className="btn btn-ghost btn-sm" onClick={() => bill(e.id)}><Receipt size={15} /> Cobrar</button>}<button className="btn btn-outline btn-sm" onClick={() => setPayFor(e.id)}><HandCoins size={15} /> Receber</button></span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'caixa' && (
        <>
          <div className="flex flex-wrap gap-3 mt-4 items-end">
            <div className="w-48"><Field label="Período"><Select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="mes">Este mês</option><option value="ant">Mês anterior</option><option value="3m">Últimos 3 meses</option><option value="tudo">Tudo</option>{monthly.map(([k]) => <option key={k} value={`m:${k}`}>{monthLabel(k)}</option>)}<option value="custom">Personalizado</option></Select></Field></div>
            {period === 'custom' && <><div className="w-40"><Field label="De"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field></div><div className="w-40"><Field label="Até"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div></>}
            <div className="w-40"><Field label="Tipo"><Select value={type} onChange={(e) => setType(e.target.value as 'todos')}><option value="todos">Todos</option><option value="in">Entradas</option><option value="out">Saídas</option></Select></Field></div>
          </div>
          <div className="card mt-4 overflow-x-auto">
            {filtered.length === 0 ? <Empty title="Sem lançamentos" text="Nenhum lançamento neste período e filtro." /> : (
              <table className="rtable w-full md:min-w-[640px]">
                <thead><tr>{cashSort.th(0, 'Data')}{cashSort.th(1, 'Descrição')}{cashSort.th(2, 'Categoria')}{cashSort.th(3, 'Pagamento')}{cashSort.th(4, 'Valor', 'th text-right')}<th className="th" /></tr></thead>
                <tbody>
                  {cashSort.sorted.map((c) => (
                    <tr key={c.id}>
                      <td className="td whitespace-nowrap">{fmtDate(c.date)}</td><td className="td">{c.desc}{c.eventId && <span className="block text-xs text-ink-soft">{eventName(db, c.eventId)}</span>}</td><td className="td"><Badge>{c.category}</Badge></td><td className="td">{c.method}{c.bankId && <span className="block text-xs text-ink-soft">{bankLabel(db, c.bankId)}</span>}</td>
                      <td className={`td text-right tabular-nums font-medium whitespace-nowrap ${c.type === 'in' ? 'text-ok' : 'text-wine'}`}>{c.type === 'in' ? '+' : '−'} {brl(c.value)}</td>
                      <td className="td whitespace-nowrap"><button className="btn btn-ghost btn-icon" aria-label="Editar lançamento" onClick={() => setEditing(c)}><Pencil size={15} /></button>{delArmed === c.id
                        ? <span className="inline-flex gap-1"><button className="btn btn-primary btn-sm" onClick={() => { set((s) => ({ ...s, cash: s.cash.filter((x) => x.id !== c.id) })); setDelArmed(null) }}>Excluir</button><button className="btn btn-ghost btn-sm" onClick={() => setDelArmed(null)}>Não</button></span>
                        : <button className="btn btn-ghost btn-icon" aria-label="Excluir lançamento" onClick={() => setDelArmed(c.id)}><Trash2 size={15} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {tab === 'proj' && <Projection />}
      {tab === 'bancos' && <ByBank range={range} periodSel={<div className="w-48"><Field label="Período"><Select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="mes">Este mês</option><option value="ant">Mês anterior</option><option value="3m">Últimos 3 meses</option><option value="tudo">Tudo</option>{monthly.map(([k]) => <option key={k} value={`m:${k}`}>{monthLabel(k)}</option>)}</Select></Field></div>} />}
      {tab === 'evento' && <EventProfit onOpen={setCostFor} />}

      {tab === 'resumo' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="rtable w-full md:min-w-[520px]">
            <thead><tr>{monthSort.th(0, 'Mês')}{monthSort.th(1, 'Entradas', 'th text-right')}{monthSort.th(2, 'Saídas', 'th text-right')}{monthSort.th(3, 'Resultado', 'th text-right')}<th className="th" /></tr></thead>
            <tbody>{monthSort.sorted.map(([k, v]) => <tr key={k}><td className="td">{monthLabel(k)}</td><td className="td text-right tabular-nums">{brl(v.i)}</td><td className="td text-right tabular-nums">{brl(v.o)}</td><td className={`td text-right tabular-nums font-medium ${v.i - v.o < 0 ? 'text-wine' : 'text-ok'}`}>{brl(v.i - v.o)}</td><td className="td text-right"><button className="btn btn-outline btn-sm" onClick={() => { setPeriod(`m:${k}`); setType('todos'); setTab('caixa') }}><Pencil size={14} /> Abrir e editar</button></td></tr>)}</tbody>
          </table>
        </div>
      )}

      {form && <CashForm type={form} onClose={() => setForm(null)} onSave={addCash} />}
      {editing && <CashForm key={editing.id} type={editing.type} edit={editing} onClose={() => setEditing(null)} onSave={addCash} />}
      {costFor && <EventCosts eventId={costFor} onClose={() => setCostFor(null)} />}
      {payFor && payRows.find((x) => x.p.eventId === payFor) && <PayForm row={payRows.find((x) => x.p.eventId === payFor)!} onClose={() => setPayFor(null)} onSave={registerPay} />}
    </>
  )
}

export function CashForm({ type, onClose, onSave, eventId = '', edit }: { type: 'in' | 'out'; onClose: () => void; onSave: (c: Cash) => void; eventId?: string; edit?: Cash }) {
  const { db } = useDB()
  const cats = [...new Set([...(type === 'in' ? CATS_IN : CATS_OUT), ...(type === 'in' ? db.settings.catsIn : db.settings.catsOut), ...(edit ? [edit.category] : [])])]
  const [f, setF] = useState(edit ? { desc: edit.desc, category: edit.category, date: edit.date, method: edit.method, value: String(edit.value), eventId: edit.eventId ?? '', bankId: edit.bankId ?? '' } : { desc: '', category: cats[0], date: TODAY, method: db.settings.defaultMethod || 'PIX', value: '', eventId, bankId: type === 'in' ? db.settings.defaultBank || '' : '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.desc.trim()) e.desc = 'Descreva o lançamento.'
    if (!(+f.value > 0)) e.value = 'Informe um valor maior que zero.'
    if (!f.date) e.date = 'Informe a data.'
    setErrs(e)
    if (!Object.keys(e).length) onSave({ id: edit?.id ?? uid('c'), type, desc: f.desc.trim(), category: f.category, date: f.date, method: f.method, value: +f.value, eventId: f.eventId || undefined, bankId: f.bankId || undefined })
  }
  return (
    <Modal title={edit ? (type === 'in' ? 'Editar entrada' : 'Editar saída') : type === 'in' ? 'Nova entrada' : 'Nova saída'} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>{edit ? 'Salvar' : 'Lançar'}</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Descrição *" error={errs.desc} className="sm:col-span-2"><Input value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} invalid={!!errs.desc} /></Field>
        <Field label="Categoria"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Forma de pagamento"><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{METHODS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        {db.settings.banks.length > 0 && <Field label={type === 'in' ? 'Entrou em qual conta?' : 'Saiu de qual conta?'} className="sm:col-span-2"><Select value={f.bankId} onChange={(e) => setF({ ...f, bankId: e.target.value })}><option value="">Não informar</option>{db.settings.banks.map((b) => <option key={b.id} value={b.id}>{bankName(b)}</option>)}</Select></Field>}
        <Field label="Data *" error={errs.date}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} invalid={!!errs.date} /></Field>
        <Field label="Valor (R$) *" error={errs.value}><Input type="number" min={0} step="0.01" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} invalid={!!errs.value} /></Field>
        <Field label="Evento (para o custo e lucro do evento)" className="sm:col-span-2"><Select value={f.eventId} onChange={(e) => setF({ ...f, eventId: e.target.value })}><option value="">Nenhum</option>{[...db.events].sort((a, b) => b.date.localeCompare(a.date)).map((e) => <option key={e.id} value={e.id}>{fmtDate(e.date)} · {e.type} — {e.client}</option>)}</Select></Field>
      </div>
    </Modal>
  )
}

function PayForm({ row, onClose, onSave }: { row: { p: { eventId: string; total: number; paid: number }; e: { type: string; client: string } }; onClose: () => void; onSave: (id: string, v: number, m: string, bankId?: string) => void }) {
  const { db } = useDB()
  const { e, p } = row
  const eventId = p.eventId
  const bal = p.total - p.paid
  const [v, setV] = useState(String(bal))
  const [m, setM] = useState('PIX')
  const [bank, setBank] = useState(db.settings.defaultBank || db.settings.banks[0]?.id || '')
  const [err, setErr] = useState('')
  const submit = () => {
    if (!(+v > 0) || +v > bal + 0.001) return setErr(`Informe um valor entre R$ 0,01 e ${brl(bal)}.`)
    onSave(eventId, +v, m, bank)
  }
  return (
    <Modal title="Registrar pagamento" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Confirmar recebimento</button></>}>
      <p className="mb-4 text-ink-soft">{e.type} — <b className="text-ink">{e.client}</b> · saldo em aberto <b className="text-wine">{brl(bal)}</b></p>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Valor recebido (R$)" error={err}><Input type="number" step="0.01" value={v} onChange={(x) => setV(x.target.value)} invalid={!!err} /></Field>
        <Field label="Forma de pagamento"><Select value={m} onChange={(x) => setM(x.target.value)}>{METHODS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        {db.settings.banks.length > 0 && <Field label="Entrou em qual conta?" className="sm:col-span-2"><Select value={bank} onChange={(x) => setBank(x.target.value)}><option value="">Não informar</option>{db.settings.banks.map((b) => <option key={b.id} value={b.id}>{bankName(b)}</option>)}</Select></Field>}
      </div>
      <p className="text-sm text-ink-soft mt-4">O valor entra automaticamente no fluxo de caixa.</p>
    </Modal>
  )
}

const pct = (n: number) => `${Math.round(n * 100)}%`

function EventProfit({ onOpen }: { onOpen: (id: string) => void }) {
  const { db } = useDB()
  const rows = db.events.filter((e) => e.status !== 'cancelado').sort((a, b) => b.date.localeCompare(a.date)).map((e) => ({ e, r: eventResult(db, e.id) }))
  const done = rows.filter((x) => x.e.date <= TODAY)
  const sum = (k: 'revenue' | 'cost' | 'profit') => done.reduce((a, x) => a + x.r[k], 0)
  const evSort = useSort(rows, [(x) => x.e.client, (x) => x.e.date, (x) => x.r.revenue, (x) => (x.r.lines.length ? x.r.cost : null), (x) => x.r.profit, (x) => (x.r.revenue ? x.r.margin : null)])
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
        <Stat label="Receita dos eventos realizados" value={brl(sum('revenue'))} />
        <Stat label="Custos lançados" value={brl(sum('cost'))} />
        <Stat label="Lucro" value={brl(sum('profit'))} tone={sum('profit') < 0 ? 'down' : undefined} />
        <Stat label="Margem média" value={sum('revenue') ? pct(sum('profit') / sum('revenue')) : '—'} />
      </div>
      <p className="text-sm text-ink-soft mt-4">A equipe vem do ponto dos eventos (Gestão RH). Os outros custos são as saídas do caixa ligadas ao evento: toque no evento para lançar.</p>
      <div className="card mt-3 overflow-x-auto">
        {rows.length === 0 ? <Empty title="Sem eventos" /> : (
          <table className="rtable w-full md:min-w-[720px]">
            <thead><tr>{evSort.th(0, 'Evento')}{evSort.th(1, 'Data')}{evSort.th(2, 'Receita', 'th text-right')}{evSort.th(3, 'Custos', 'th text-right')}{evSort.th(4, 'Lucro', 'th text-right')}{evSort.th(5, 'Margem', 'th text-right')}</tr></thead>
            <tbody>
              {evSort.sorted.map(({ e, r }) => (
                <tr key={e.id} className="cursor-pointer hover:bg-cream" onClick={() => onOpen(e.id)}>
                  <td className="td"><button className="text-left" onClick={() => onOpen(e.id)}><b>{e.client}</b><span className="block text-xs text-ink-soft">{e.type} · {e.guests} convidados</span></button></td>
                  <td className="td whitespace-nowrap">{fmtDate(e.date)}</td>
                  <td className="td text-right tabular-nums">{brl(r.revenue)}</td>
                  <td className="td text-right tabular-nums">{r.lines.length ? brl(r.cost) : <span className="text-ink-soft">sem custos</span>}</td>
                  <td className={`td text-right tabular-nums font-medium ${r.profit < 0 ? 'text-wine' : 'text-ok'}`}>{brl(r.profit)}</td>
                  <td className="td text-right tabular-nums">{r.revenue ? pct(r.margin) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

/** Custos e lucro de um evento, com atalho para lançar um custo */
export function EventCosts({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { db, set } = useDB()
  const [add, setAdd] = useState(false)
  const ev = db.events.find((e) => e.id === eventId)
  if (!ev) return null
  const r = eventResult(db, eventId)
  return (
    <Modal title={`Custo e lucro — ${ev.client}`} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Lançar custo</button></>}>
      <p className="text-sm text-ink-soft mb-4">{ev.type} · {fmtDate(ev.date)} · {ev.guests} convidados</p>
      <div className="grid grid-cols-3 gap-2 text-center mb-5">
        <div className="rounded-2xl bg-cream-2 p-3"><span className="text-xs text-ink-soft block">Receita</span><b className="tabular-nums">{brl(r.revenue)}</b></div>
        <div className="rounded-2xl bg-cream-2 p-3"><span className="text-xs text-ink-soft block">Custos</span><b className="tabular-nums">{brl(r.cost)}</b></div>
        <div className={`rounded-2xl p-3 ${r.profit < 0 ? 'bg-wine-50 text-wine' : 'bg-[var(--ok-bg)] text-ok'}`}><span className="text-xs block opacity-80">Lucro {r.revenue ? `(${pct(r.margin)})` : ''}</span><b className="tabular-nums">{brl(r.profit)}</b></div>
      </div>
      {r.lines.length === 0 ? <Empty title="Nenhum custo lançado" text="Lance compras de insumos, frete, aluguel e o que mais foi gasto neste evento." /> : (
        <ul className="divide-y divide-line text-sm">
          {r.lines.map((l, i) => (
            <li key={i} className="flex items-center gap-2 py-2">
              <span className="flex-1 min-w-0">{l.desc}<span className="block text-xs text-ink-soft">{l.from === 'equipe' ? 'Ponto da equipe' : 'Caixa'}</span></span>
              <b className="tabular-nums whitespace-nowrap">{brl(l.value)}</b>
            </li>
          ))}
        </ul>
      )}
      {r.perGuest > 0 && <p className="text-sm text-ink-soft mt-3">Custo por convidado: <b className="text-ink">{brl(r.perGuest)}</b>{ev.guests && ev.value ? ` · preço por convidado ${brl(ev.value / ev.guests)}` : ''}</p>}
      {add && <CashForm type="out" eventId={eventId} onClose={() => setAdd(false)} onSave={(c) => { set((s) => ({ ...s, cash: [...s.cash, c] })); setAdd(false) }} />}
    </Modal>
  )
}

/** Entradas (e saídas) de cada conta bancária, separadas; o que não tem conta fica à parte e dá para atribuir na hora */
function ByBank({ range, periodSel }: { range: [string, string]; periodSel: React.ReactNode }) {
  const { db, set } = useDB()
  const [open, setOpen] = useState<string | null>(null)
  const rows = db.cash.filter((c) => c.date >= range[0] && c.date <= range[1])
  const banks = db.settings.banks
  const group = (id: string) => rows.filter((c) => (c.bankId && banks.some((b) => b.id === c.bankId) ? c.bankId : '') === id)
  const sum = (l: Cash[], t: 'in' | 'out') => l.filter((c) => c.type === t).reduce((a, c) => a + c.value, 0)
  const ids = [...banks.map((b) => b.id), '']
  const total = sum(rows, 'in')
  const assign = (cid: string, bankId: string) => set((s) => ({ ...s, cash: s.cash.map((c) => (c.id === cid ? { ...c, bankId: bankId || undefined } : c)) }))
  const bankSort = useSort(open !== null ? group(open).sort((a, b) => b.date.localeCompare(a.date)) : [], [(c) => c.date, (c) => c.desc, (c) => (c.type === 'in' ? c.value : -c.value), (c) => bankLabel(db, c.bankId)])
  if (!banks.length) return <div className="card mt-4"><Empty title="Nenhuma conta bancária cadastrada" text="Cadastre suas contas em Configurações > Empresa > Contas bancárias para ver quanto entrou em cada uma." /></div>
  return (
    <>
      <div className="flex flex-wrap gap-3 mt-4 items-end">{periodSel}<p className="text-sm text-ink-soft flex-1 min-w-60">Quando lançar uma entrada ou receber um pagamento, escolha em qual conta entrou. Lançamentos antigos ficam em “Sem conta informada”: escolha a conta ali mesmo para organizar.</p></div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
        {ids.map((id) => {
          const l = group(id)
          if (!id && !l.length) return null
          const b = banks.find((x) => x.id === id)
          const inn = sum(l, 'in'), out = sum(l, 'out')
          return (
            <button key={id || 'none'} type="button" onClick={() => setOpen(open === id ? null : id)} className={`card p-4 text-left ${open === id ? 'border-wine' : ''}`} aria-expanded={open === id}>
              <span className="eyebrow">{b ? [b.bank, b.accType].filter(Boolean).join(' · ') || 'Conta' : 'Sem conta informada'}</span>
              <b className="font-display text-lg block">{b ? bankName(b) : 'Lançamentos sem conta'}</b>
              <span className="block mt-2 text-2xl font-display text-ok tabular-nums">{brl(inn)}</span>
              <span className="text-xs text-ink-soft">entrou no período{total ? ` · ${Math.round((inn / total) * 100)}% do total` : ''}</span>
              {out > 0 && <span className="block text-xs text-ink-soft mt-1">Saídas ligadas a esta conta: {brl(out)}</span>}
            </button>
          )
        })}
      </div>
      <div className="card mt-3 p-4 flex justify-between text-sm"><span>Total que entrou no período</span><b className="tabular-nums">{brl(total)}</b></div>
      {open !== null && (
        <div className="card mt-3 overflow-x-auto">
          {group(open).length === 0 ? <Empty title="Sem lançamentos" text="Nada neste período para esta conta." /> : (
            <table className="rtable w-full md:min-w-[560px]">
              <thead><tr>{bankSort.th(0, 'Data')}{bankSort.th(1, 'Descrição')}{bankSort.th(2, 'Valor', 'th text-right')}{bankSort.th(3, 'Conta')}</tr></thead>
              <tbody>{bankSort.sorted.map((c) => (
                <tr key={c.id}><td className="td whitespace-nowrap">{fmtDate(c.date)}</td><td className="td">{c.desc}<span className="block text-xs text-ink-soft">{c.method}</span></td>
                  <td className={`td text-right tabular-nums font-medium whitespace-nowrap ${c.type === 'in' ? 'text-ok' : 'text-wine'}`}>{c.type === 'in' ? '+' : '−'} {brl(c.value)}</td>
                  <td className="td"><Select aria-label="Conta do lançamento" value={c.bankId && banks.some((b) => b.id === c.bankId) ? c.bankId : ''} onChange={(e) => assign(c.id, e.target.value)}><option value="">Sem conta</option>{banks.map((b) => <option key={b.id} value={b.id}>{bankName(b)}</option>)}</Select></td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </>
  )
}

/** Projeção futura: contas já agendadas a pagar e valores a receber de eventos fechados que ainda não foram pagos */
function Projection() {
  const { db } = useDB()
  const balance = db.cash.reduce((a, c) => a + (c.type === 'in' ? c.value : -c.value), 0)
  // a receber: eventos fechados (e orçamentos fechados ainda sem evento) com saldo em aberto
  const recv = agendaEntries(db).filter((x) => x.phase === 'fechado' || (x.phase === 'realizado' && !x.docId)).map((x) => {
    const pay = db.payments.find((p) => p.eventId === x.e.id)
    const total = pay && pay.total > 0 ? pay.total : x.total
    const paid = pay?.paid ?? 0
    return { x, total, paid, bal: Math.max(0, total - paid) }
  }).filter((r) => r.bal > 0.004).sort((a, b) => a.x.e.date.localeCompare(b.x.e.date))
  // a pagar: contas ainda não pagas (as recorrentes, até 3 meses à frente)
  const pays = [
    ...dues(db).filter((d) => !d.paid).map((d) => ({ id: `${d.bill.id}-${d.key}`, date: d.date, desc: d.bill.desc, cat: d.bill.category, value: d.bill.value })),
    ...futureBills(db),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const totalIn = recv.reduce((a, r) => a + r.bal, 0)
  const totalOut = pays.reduce((a, p) => a + p.value, 0)
  type M = { in: number; out: number }
  const byMonth: Record<string, M> = {}
  const bump = (iso: string, k: 'in' | 'out', v: number) => { const m = iso < TODAY ? monthKey(TODAY) : monthKey(iso); byMonth[m] ??= { in: 0, out: 0 }; byMonth[m][k] += v }
  recv.forEach((r) => bump(r.x.e.date, 'in', r.bal))
  pays.forEach((p) => bump(p.date, 'out', p.value))
  let run = balance
  const months = Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => { run += v.in - v.out; return { k, ...v, run } })
  const monSort = useSort(months, [(m) => m.k, (m) => m.in, (m) => m.out, (m) => m.in - m.out, (m) => m.run])
  const recvSort = useSort(recv, [(r) => r.x.e.client, (r) => r.x.e.date, (r) => r.total, (r) => r.paid, (r) => r.bal])
  const paysSort = useSort(pays, [(p) => p.date, (p) => p.desc, (p) => p.cat, (p) => p.value])
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
        <Stat label="Saldo atual do caixa" value={brl(balance)} tone={balance < 0 ? 'down' : undefined} />
        <Stat label="A receber (eventos fechados)" value={brl(totalIn)} />
        <Stat label="A pagar (contas agendadas)" value={brl(totalOut)} />
        <Stat label="Saldo projetado" value={brl(balance + totalIn - totalOut)} tone={balance + totalIn - totalOut < 0 ? 'down' : undefined} />
      </div>
      <p className="text-sm text-ink-soft mt-3">Só entram aqui eventos com orçamento fechado (ou cliente que já pagou). Orçamentos aguardando resposta não contam. Valores de eventos que já passaram e ainda não foram pagos aparecem no mês atual.</p>

      <h3 className="text-lg mt-6 mb-2">Mês a mês</h3>
      <div className="card overflow-x-auto">
        {months.length === 0 ? <Empty title="Nada previsto" text="Sem contas agendadas nem valores a receber de eventos fechados." /> : (
          <table className="rtable w-full md:min-w-[560px]">
            <thead><tr>{monSort.th(0, 'Mês')}{monSort.th(1, 'A receber', 'th text-right')}{monSort.th(2, 'A pagar', 'th text-right')}{monSort.th(3, 'Saldo do mês', 'th text-right')}{monSort.th(4, 'Caixa projetado', 'th text-right')}</tr></thead>
            <tbody>{monSort.sorted.map((m) => <tr key={m.k}><td className="td">{monthLabel(m.k)}</td><td className="td text-right tabular-nums text-ok">{brl(m.in)}</td><td className="td text-right tabular-nums text-wine">{brl(m.out)}</td><td className={`td text-right tabular-nums ${m.in - m.out < 0 ? 'text-wine' : ''}`}>{brl(m.in - m.out)}</td><td className={`td text-right tabular-nums font-medium ${m.run < 0 ? 'text-wine' : ''}`}>{brl(m.run)}</td></tr>)}</tbody>
          </table>
        )}
      </div>

      <h3 className="text-lg mt-6 mb-2">A receber de eventos fechados</h3>
      <div className="card overflow-x-auto">
        {recv.length === 0 ? <Empty title="Nada a receber" text="Nenhum evento fechado com valor em aberto." /> : (
          <table className="rtable w-full md:min-w-[640px]">
            <thead><tr>{recvSort.th(0, 'Evento')}{recvSort.th(1, 'Data')}{recvSort.th(2, 'Total', 'th text-right')}{recvSort.th(3, 'Já recebido', 'th text-right')}{recvSort.th(4, 'Falta receber', 'th text-right')}</tr></thead>
            <tbody>{recvSort.sorted.map((r) => <tr key={r.x.key}><td className="td"><b>{r.x.e.client}</b><span className="block text-xs text-ink-soft">{r.x.e.type}{r.x.docId ? ' · só orçamento (ainda sem evento na agenda)' : ''}</span></td><td className="td whitespace-nowrap">{fmtDate(r.x.e.date)}{r.x.e.date < TODAY && <span className="block text-xs text-wine">já passou</span>}</td><td className="td text-right tabular-nums">{brl(r.total)}</td><td className="td text-right tabular-nums">{brl(r.paid)}</td><td className="td text-right tabular-nums font-medium">{brl(r.bal)}</td></tr>)}</tbody>
          </table>
        )}
      </div>

      <h3 className="text-lg mt-6 mb-2">Gastos já agendados</h3>
      <div className="card overflow-x-auto">
        {pays.length === 0 ? <Empty title="Sem contas agendadas" text="Cadastre contas em Contas a pagar para ver a projeção." /> : (
          <table className="rtable w-full md:min-w-[520px]">
            <thead><tr>{paysSort.th(0, 'Vencimento')}{paysSort.th(1, 'Conta')}{paysSort.th(2, 'Categoria')}{paysSort.th(3, 'Valor', 'th text-right')}</tr></thead>
            <tbody>{paysSort.sorted.map((p) => <tr key={p.id}><td className="td whitespace-nowrap">{fmtDate(p.date)}{p.date < TODAY && <span className="block text-xs text-wine">vencida</span>}</td><td className="td">{p.desc}</td><td className="td"><Badge>{p.cat}</Badge></td><td className="td text-right tabular-nums">{brl(p.value)}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </>
  )
}

/** Contas mensais dos próximos meses além do que Contas a pagar já mostra (que vai só até o mês que vem) */
function futureBills(db: { bills: import('@/lib/store').Bill[] }) {
  const out: { id: string; date: string; desc: string; cat: string; value: number }[] = []
  const first = monthKey(addDays(`${monthKey(TODAY)}-28`, 7))
  for (let i = 1; i <= 3; i++) {
    const base = new Date(+first.slice(0, 4), +first.slice(5, 7) - 1 + i, 1)
    const m = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`
    const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
    for (const b of db.bills) if (b.recurrence === 'mensal') out.push({ id: `${b.id}-${m}`, date: `${m}-${String(Math.min(b.day, last)).padStart(2, '0')}`, desc: b.desc, cat: b.category, value: b.value })
  }
  return out
}
