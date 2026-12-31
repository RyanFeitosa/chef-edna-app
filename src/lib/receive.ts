// v29: o que há para receber dos clientes (eventos, propostas fechadas e faturas) e como lançar um recebimento
import { agendaEntries } from './agendaData'
import { invoiceTotals } from './docs'
import type { Cash, DB, Doc, EventItem, Payment } from './store'
import { TODAY, uid } from './utils'

/** Uma linha da lista "Pagamentos de clientes". `key` é o id do evento, `q:<proposta>` (fechada, sem evento) ou `d:<fatura>` (fatura sem evento) */
export interface PayRow { key: string; kind: 'evento' | 'proposta' | 'fatura'; p: Payment; e: EventItem; bal: number; docId?: string }

const norm = (t: string) => t.trim().toLowerCase()
const cents = (n: number) => Math.round(n * 100) / 100

/** Quanto ainda falta receber de uma fatura */
export const invoiceOut = (d: Doc) => Math.max(0, cents(invoiceTotals(d).due - (d.received ?? 0)))
export const invoiceOpen = (d: Doc) => d.kind === 'recibo' && !d.receivedAt && invoiceOut(d) > 0.004
export const isReceived = (d: Doc) => d.kind === 'recibo' && (!!d.receivedAt || (d.received ?? 0) > 0) && invoiceOut(d) <= 0.004

export function payRowsOf(db: DB): PayRow[] {
  const rows: PayRow[] = agendaEntries(db).flatMap((en): PayRow[] => {
    if (en.docId) return en.phase === 'fechado' ? [{ key: en.key, kind: 'proposta', docId: en.docId, p: { id: `v-${en.key}`, eventId: en.key, total: en.total, paid: 0 }, e: en.e, bal: en.total }] : []
    const real = db.payments.find((p) => p.eventId === en.e.id)
    if (real) return [{ key: en.e.id, kind: 'evento', p: real, e: en.e, bal: real.total - real.paid }]
    if (en.phase === 'aguardando') return []
    return [{ key: en.e.id, kind: 'evento', p: { id: `v-${en.key}`, eventId: en.e.id, total: en.e.value, paid: 0 }, e: en.e, bal: en.e.value }]
  })
  // faturas que não pertencem a um evento da agenda (pratos congelados, cliente avulso...): também entram para cobrar
  const evIds = new Set(db.events.map((e) => e.id))
  const quoteClients = new Set(rows.filter((r) => r.kind === 'proposta').map((r) => norm(r.e.client)))
  for (const d of db.docs) {
    if (d.kind !== 'recibo') continue
    if (d.eventId && evIds.has(d.eventId) && d.service !== 'congelados') continue
    if (quoteClients.has(norm(d.client))) continue
    if (d.legacy && !invoiceOpen(d)) continue
    const due = invoiceTotals(d).due
    const key = `d:${d.id}`
    rows.push({
      key, kind: 'fatura', docId: d.id,
      p: { id: `v-${key}`, eventId: key, total: due, paid: Math.min(due, d.received ?? 0) },
      e: { id: key, client: d.client || 'Sem cliente', type: d.service === 'congelados' ? 'Pratos congelados' : 'Fatura', date: d.issued || d.updated, time: '', place: '', guests: 0, status: 'confirmado', team: '', value: due, phone: d.phone },
      bal: invoiceOut(d),
    })
  }
  return rows
}

/** A linha de pagamento de um documento (proposta fechada, evento ou fatura), se houver */
export function rowForDoc(db: DB, d: Doc): PayRow | undefined {
  const rows = payRowsOf(db)
  return rows.find((r) => r.docId === d.id) ?? (d.eventId ? rows.find((r) => r.key === d.eventId) : undefined) ?? rows.find((r) => r.key === `q:${d.id}`)
}

export interface ReceiveOpts { docId?: string; desc?: string; date?: string; category?: string }

/** Lança um recebimento: cria o evento se faltar, soma no pago, abate das faturas e entra no caixa */
export function receivePayment(s: DB, row: PayRow, value: number, method: string, bankId?: string, o: ReceiveOpts = {}): DB {
  let { events, docs, payments } = s
  let eventId: string | undefined
  if (row.kind === 'proposta') {
    eventId = uid('e')
    const nid = eventId
    events = [...events, { ...row.e, id: nid, status: 'confirmado' as const }]
    docs = docs.map((d) => (d.id === row.docId ? { ...d, eventId: nid } : d))
  } else if (row.kind === 'evento') eventId = row.key
  if (eventId) {
    const id = eventId
    payments = payments.some((p) => p.eventId === id) ? payments.map((p) => (p.eventId === id ? { ...p, paid: p.paid + value } : p)) : [...payments, { id: uid('p'), eventId: id, total: row.p.total, paid: value }]
  }
  const date = o.date ?? TODAY
  const targets = new Set(row.kind === 'fatura' ? [row.docId!] : o.docId ? [o.docId] : docs.filter((d) => d.kind === 'recibo' && !!eventId && d.eventId === eventId && !d.receivedAt).map((d) => d.id))
  let left = value
  docs = docs.map((d) => {
    if (!targets.has(d.id) || left <= 0.004) return d
    const take = Math.min(left, invoiceOut(d))
    if (take <= 0.004) return d
    left = cents(left - take)
    const received = cents((d.received ?? 0) + take)
    return { ...d, received, receivedAt: received >= invoiceTotals(d).due - 0.005 ? date : d.receivedAt }
  })
  const linked = row.kind === 'fatura' ? row.docId : o.docId
  const cash: Cash = {
    id: uid('c'), type: 'in', desc: o.desc ?? `Pagamento — ${row.e.type} ${row.e.client}`, date, method, value, bankId: bankId || undefined, eventId, docId: linked,
    category: o.category ?? (row.kind === 'fatura' && row.e.type === 'Pratos congelados' ? 'Pratos congelados' : 'Eventos'),
  }
  return { ...s, events, docs, payments, cash: [...s.cash, cash] }
}
