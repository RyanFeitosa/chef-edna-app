// v18: o que aparece na agenda e na projeção financeira, juntando eventos e orçamentos
import type { DB, Doc, EventItem } from './store'
import { proposalTotal } from './templates'

export type Phase = 'fechado' | 'aguardando' | 'realizado' | 'cancelado'
export interface Entry { key: string; e: EventItem; phase: Phase; /** orçamento ainda sem evento criado na agenda */ docId?: string; total: number }

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const isEventQuote = (d: Doc) => d.kind === 'orcamento' && !d.promo && !d.legacy && d.service !== 'congelados'

/** Orçamentos que pertencem a um evento: ligados a ele ou, sem ligação, do mesmo cliente no mesmo dia */
export function quotesOf(db: DB, e: EventItem) {
  return db.docs.filter((d) => isEventQuote(d) && (d.eventId === e.id || (!d.eventId && norm(d.client) === norm(e.client) && !!d.date && d.date === e.date)))
}

/** Fase do evento: orçamento fechado (ou cliente pagou) = fechado; orçamento em aberto = aguardando o cliente */
export function phaseOf(db: DB, e: EventItem): Phase {
  if (e.status === 'cancelado') return 'cancelado'
  if (e.status === 'realizado') return 'realizado'
  const qs = quotesOf(db, e)
  const pay = db.payments.find((p) => p.eventId === e.id)
  if (qs.some((q) => q.status === 'fechada') || e.status === 'confirmado' || e.paid || (pay && pay.paid > 0)) return 'fechado'
  return 'aguardando'
}

/** Eventos da agenda mais os orçamentos de evento (com data) que ainda não viraram evento. Orçamentos recusados ficam de fora. */
export function agendaEntries(db: DB): Entry[] {
  const out: Entry[] = db.events.map((e) => ({ key: e.id, e, phase: phaseOf(db, e), total: e.value }))
  for (const d of db.docs) {
    if (!isEventQuote(d) || !d.date || d.status === 'recusada') continue
    const ev = d.eventId ? db.events.find((x) => x.id === d.eventId) : db.events.find((x) => norm(x.client) === norm(d.client) && x.date === d.date)
    if (ev) continue
    const total = proposalTotal(d)
    out.push({
      key: `q:${d.id}`, docId: d.id, phase: d.status === 'fechada' ? 'fechado' : 'aguardando', total,
      e: { id: `q:${d.id}`, client: d.client || 'Sem cliente', type: d.eventType || 'Evento', date: d.date, time: d.time || '', place: d.place, guests: d.guests, status: d.status === 'fechada' ? 'confirmado' : 'pendente', team: '', value: total, phone: d.phone },
    })
  }
  return out
}
