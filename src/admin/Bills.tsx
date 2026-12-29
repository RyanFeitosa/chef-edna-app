import { useMemo, useState } from 'react'
import { CalendarClock, Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, Empty, Field, Input, Modal, Select, Stat } from '@/components/ui'
import { useDB, type Bill, type DB } from '@/lib/store'
import { addDays, brl, fmtDate, fmtWeekday, lastMonths, monthKey, monthLabel, TODAY, uid } from '@/lib/utils'

const OUT_CATS = ['Contas de consumo', 'Impostos', 'Aluguel', 'Equipe', 'Ingredientes', 'Transporte', 'Marketing', 'Outras despesas']
const METHODS = ['Boleto', 'PIX', 'Débito automático', 'Cartão', 'Transferência', 'Dinheiro']

export interface Due { bill: Bill; key: string; date: string; paid: boolean }

const lastDay = (m: string) => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()
const daysTo = (iso: string) => Math.round((new Date(iso + 'T12:00').getTime() - new Date(TODAY + 'T12:00').getTime()) / 86400000)

/** Vencimentos do mês passado até o mês que vem */
export function dues(db: DB): Due[] {
  const [prev, cur] = lastMonths(2)
  const next = monthKey(addDays(`${cur}-28`, 7))
  const out: Due[] = []
  for (const b of db.bills) {
    if (b.recurrence === 'unica') out.push({ bill: b, key: 'unica', date: b.date, paid: b.paid.includes('unica') })
    else for (const m of [prev, cur, next]) {
      const date = `${m}-${String(Math.min(b.day, lastDay(m))).padStart(2, '0')}`
      // mês anterior só aparece se ficou sem pagar
      if (m === prev && b.paid.includes(m)) continue
      out.push({ bill: b, key: m, date, paid: b.paid.includes(m) })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export const dueTone = (d: Due): ['ok' | 'bad' | 'warn' | 'neutral', string] => {
  if (d.paid) return ['ok', 'Paga']
  const n = daysTo(d.date)
  if (n < 0) return ['bad', `Vencida há ${-n} dia${n === -1 ? '' : 's'}`]
  if (n === 0) return ['bad', 'Vence hoje']
  if (n <= 7) return ['warn', `Vence em ${n} dia${n === 1 ? '' : 's'}`]
  return ['neutral', `Em ${n} dias`]
}

export default function Bills() {
  const { db, set } = useDB()
  const [form, setForm] = useState<Bill | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const list = useMemo(() => dues(db), [db])
  const open = list.filter((d) => !d.paid)
  const late = open.filter((d) => daysTo(d.date) < 0)
  const week = open.filter((d) => daysTo(d.date) >= 0 && daysTo(d.date) <= 7)
  const cur = monthKey(TODAY)
  const monthTotal = list.filter((d) => monthKey(d.date) === cur || (d.key === 'unica' && monthKey(d.date) === cur)).reduce((a, d) => a + d.bill.value, 0)
  const groups = [...new Set(list.map((d) => monthKey(d.date)))].sort()

  const pay = (d: Due) => {
    set((s) => ({
      ...s,
      bills: s.bills.map((b) => (b.id === d.bill.id ? { ...b, paid: [...b.paid, d.key] } : b)),
      cash: [...s.cash, { id: uid('c'), type: 'out', desc: `${d.bill.desc}${d.key !== 'unica' ? ` (${monthLabel(d.key)})` : ''}`, category: d.bill.category, date: TODAY, method: d.bill.method, value: d.bill.value }],
    }))
    setArmed(null)
  }

  return (
    <div className="mt-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <Stat label="Vencidas" value={String(late.length)} sub={late.length ? brl(late.reduce((a, d) => a + d.bill.value, 0)) : 'Nada atrasado'} tone={late.length ? 'down' : undefined} />
        <Stat label="Vencem em 7 dias" value={String(week.length)} sub={brl(week.reduce((a, d) => a + d.bill.value, 0))} />
        <Stat label={`Contas de ${monthLabel(cur).toLowerCase()}`} value={brl(monthTotal)} sub={`${db.bills.length} contas cadastradas`} />
      </div>
      <div className="flex justify-end mt-4"><button className="btn btn-primary" onClick={() => setForm({ id: uid('b'), desc: '', category: 'Contas de consumo', value: 0, recurrence: 'mensal', day: 10, date: TODAY, paid: [], method: 'Boleto' })}><Plus size={17} /> Nova conta</button></div>
      {list.length === 0 ? <div className="card mt-4"><Empty title="Nenhuma conta cadastrada" text="Cadastre luz, água, SIMPLES e outras contas para ver quando pagar." /></div> : groups.map((m) => (
        <section key={m} className="card mt-4 overflow-hidden">
          <h3 className="px-5 py-3 bg-cream-2 font-display text-lg flex items-center gap-2"><CalendarClock size={17} className="text-wine" /> {monthLabel(m)}</h3>
          <ul className="divide-y divide-line">
            {list.filter((d) => monthKey(d.date) === m).map((d) => {
              const [tone, label] = dueTone(d)
              const id = `${d.bill.id}:${d.key}`
              return (
                <li key={id} className={`px-5 py-3 flex flex-wrap items-center gap-3 ${d.paid ? 'opacity-60' : ''}`}>
                  <span className="w-12 shrink-0 text-center rounded-xl bg-wine-50 text-wine py-1.5"><b className="font-display text-lg block leading-none">{d.date.slice(8)}</b><span className="text-[.65rem] uppercase">{fmtWeekday(d.date).slice(0, 3)}</span></span>
                  <div className="min-w-0 flex-1"><b className="block">{d.bill.desc}</b><span className="text-sm text-ink-soft">{d.bill.category} · {d.bill.method} · {d.bill.recurrence === 'mensal' ? 'todo mês' : `vence ${fmtDate(d.date)}`}</span></div>
                  <Badge tone={tone}>{label}</Badge>
                  <b className="tabular-nums w-28 text-right">{brl(d.bill.value)}</b>
                  <span className="flex gap-1">
                    {!d.paid && (armed === id
                      ? <><button className="btn btn-primary btn-sm" onClick={() => pay(d)}>Confirmar</button><button className="btn btn-ghost btn-sm" onClick={() => setArmed(null)}>Não</button></>
                      : <button className="btn btn-outline btn-sm" onClick={() => setArmed(id)}><Check size={15} /> Pagar</button>)}
                    <button className="btn btn-ghost btn-icon" aria-label="Editar conta" onClick={() => setForm(d.bill)}><Pencil size={15} /></button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      <p className="text-sm text-ink-soft mt-3">Ao marcar como paga, a conta vira uma saída no fluxo de caixa. Valores de luz e água mudam todo mês: ajuste o valor antes de pagar.</p>
      {form && <BillForm key={form.id} b={form} onClose={() => setForm(null)} onDuplicate={setForm} onDelete={(id) => { set((s) => ({ ...s, bills: s.bills.filter((x) => x.id !== id) })); setForm(null) }} onSave={(b) => { set((s) => ({ ...s, bills: s.bills.some((x) => x.id === b.id) ? s.bills.map((x) => (x.id === b.id ? b : x)) : [...s.bills, b] })); setForm(null) }} />}
    </div>
  )
}

function BillForm({ b, onClose, onSave, onDelete, onDuplicate }: { b: Bill; onClose: () => void; onSave: (b: Bill) => void; onDelete: (id: string) => void; onDuplicate: (b: Bill) => void }) {
  const { db } = useDB()
  const [f, setF] = useState(b)
  const [err, setErr] = useState<Record<string, string>>({})
  const [arm, setArm] = useState(false)
  const isNew = !db.bills.some((x) => x.id === b.id)
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.desc.trim()) e.desc = 'Descreva a conta.'
    if (!(f.value > 0)) e.value = 'Informe o valor.'
    if (f.recurrence === 'mensal' && !(f.day >= 1 && f.day <= 31)) e.day = 'Dia entre 1 e 31.'
    if (f.recurrence === 'unica' && !f.date) e.day = 'Informe o vencimento.'
    setErr(e)
    if (!Object.keys(e).length) onSave({ ...f, desc: f.desc.trim() })
  }
  return (
    <Modal title={isNew ? 'Nova conta a pagar' : 'Editar conta'} onClose={onClose} footer={<>
      {!isNew && (arm ? <button className="btn bg-wine text-white mr-auto" onClick={() => onDelete(b.id)}>Confirmar exclusão</button> : <button className="btn btn-ghost mr-auto" onClick={() => setArm(true)}><Trash2 size={16} /> Excluir</button>)}
      {!isNew && <button className="btn btn-ghost" onClick={() => onDuplicate({ ...f, id: uid('b'), desc: `${f.desc} (cópia)`, paid: [] })}><Copy size={16} /> Duplicar</button>}
      <button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Salvar</button>
    </>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Conta *" error={err.desc} className="sm:col-span-2"><Input placeholder="Ex.: Conta de luz, SIMPLES (DAS), água" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} invalid={!!err.desc} /></Field>
        <Field label="Categoria"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{[...new Set([...OUT_CATS, ...db.settings.catsOut, f.category])].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Valor (R$) *" error={err.value}><Input type="number" min={0} step="0.01" value={f.value || ''} onChange={(e) => setF({ ...f, value: +e.target.value })} invalid={!!err.value} /></Field>
        <Field label="Repetição"><Select value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value as Bill['recurrence'] })}><option value="mensal">Todo mês</option><option value="unica">Só uma vez</option></Select></Field>
        {f.recurrence === 'mensal'
          ? <Field label="Dia do vencimento *" error={err.day}><Input type="number" min={1} max={31} value={f.day || ''} onChange={(e) => setF({ ...f, day: +e.target.value })} invalid={!!err.day} /></Field>
          : <Field label="Vencimento *" error={err.day}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} invalid={!!err.day} /></Field>}
        <Field label="Forma de pagamento"><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
      </div>
    </Modal>
  )
}
