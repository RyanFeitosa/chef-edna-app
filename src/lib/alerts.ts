// Avisos do dia: o que precisa ser feito hoje e nos próximos dias
import { dues } from '@/admin/Bills'
import { lowStock } from '@/admin/Dashboard'
import type { DB } from './store'
import { phoneOf, sameName } from './phone'
import { addDays, brl, fmtDate, TODAY } from './utils'
import { docTotal } from './docs'

export type AlertKind = 'proposta' | 'recibo' | 'orcamento' | 'cobranca' | 'conta' | 'estoque' | 'evento' | 'congelado' | 'aniversario' | 'confirmar' | 'avaliacao'
export interface Alert {
  /** v14: aviso já marcado como feito (só vem quando se pede os feitos junto) */
  done?: boolean
  id: string; kind: AlertKind; date: string; title: string; text: string
  /** telefone e mensagem pronta para o WhatsApp do cliente */
  phone?: string; wa?: string
  ref: string
}
export type When = 'atrasado' | 'hoje' | 'proximos'
export const whenOf = (a: Alert): When => (a.date < TODAY ? 'atrasado' : a.date === TODAY ? 'hoje' : 'proximos')

const first = (name: string) => name.split(/\s|,/)[0]
const days = (iso: string) => Math.round((new Date(iso + 'T12:00').getTime() - new Date(TODAY + 'T12:00').getTime()) / 86400000)
const inDays = (iso: string) => { const n = days(iso); return n < 0 ? `há ${-n} dia${n === -1 ? '' : 's'}` : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias` }

export function computeAlerts(db: DB, withDone = false): Alert[] {
  const out: Alert[] = []
  const A = db.settings.alerts
  const weekEv = addDays(TODAY, A.eventDays)
  const weekBill = addDays(TODAY, A.billDays)
  const weekPay = addDays(TODAY, A.receiveDays)
  const weekBirth = addDays(TODAY, 7)
  const evName = (id?: string) => db.events.find((e) => e.id === id)
  const sign = db.settings.signer ? `Aqui é a ${db.settings.signer.split(' ')[0]}, da ${db.settings.company}.` : `Aqui é da ${db.settings.company}.`

  // Propostas em aberto: validade vencendo ou vencida há pouco
  for (const d of db.docs.filter((x) => x.kind === 'orcamento' && !x.promo && !x.legacy && (x.status ?? 'aberta') === 'aberta' && x.client)) {
    const until = addDays(d.updated, d.validity || 0)
    if (until > addDays(TODAY, A.proposalDays) || until < addDays(TODAY, -7)) continue
    const ev = d.eventType ? d.eventType.toLowerCase() : 'evento'
    out.push({
      id: `proposta-${d.id}-${until}`, kind: 'proposta', date: until, ref: d.id,
      title: `Validade da proposta de ${d.client} ${until < TODAY ? 'venceu' : 'vence'} ${inDays(until)}`,
      text: `${d.title}${d.date ? ` · evento em ${fmtDate(d.date)}` : ''} · ${brl(docTotal(d))}`,
      phone: phoneOf(db, d.client, d.phone),
      wa: `Olá, ${first(d.client)}! Tudo bem? ${sign}\nA proposta do seu ${ev}${d.date ? ` (${fmtDate(d.date)})` : ''} ${until < TODAY ? `venceu em ${fmtDate(until)}` : `vale até ${fmtDate(until)}`}. Ficou alguma dúvida? Se quiser, já reservamos a data para você. 😊`,
    })
  }
  // Proposta fechada sem recibo de cobrança
  for (const d of db.docs.filter((x) => x.kind === 'orcamento' && !x.legacy && x.status === 'fechada')) {
    const has = db.docs.some((r) => r.kind === 'recibo' && ((d.eventId && r.eventId === d.eventId) || sameName(r.client, d.client)))
    if (has) continue
    out.push({ id: `recibo-${d.id}`, kind: 'recibo', date: TODAY, ref: d.id, title: `Proposta fechada com ${d.client}: fazer a fatura`, text: `${d.title} · ${brl(docTotal(d))}` })
  }
  // Pedidos de evento sem orçamento
  for (const o of db.orders.filter((x) => x.kind === 'evento' && x.status === 'novo')) {
    out.push({
      id: `orc-${o.id}`, kind: 'orcamento', date: o.createdAt < TODAY ? o.createdAt : TODAY, ref: o.id,
      title: `Fazer orçamento para ${o.name}`,
      text: `Pedido ${o.source === 'whatsapp' ? 'do WhatsApp' : 'do site'} de ${fmtDate(o.createdAt)} · ${o.event?.type ?? 'evento'}${o.event?.guests ? ` · ${o.event.guests} convidados` : ''}${o.event?.date ? ` · ${fmtDate(o.event.date)}` : ''}`,
      phone: phoneOf(db, o.name, o.phone),
    })
  }
  // Eventos agendados sem proposta
  for (const e of db.events.filter((x) => x.status === 'pendente' && x.date >= TODAY)) {
    if (db.docs.some((d) => d.kind === 'orcamento' && (d.eventId === e.id || sameName(d.client, e.client)))) continue
    if (db.orders.some((o) => o.status === 'novo' && sameName(o.name, e.client))) continue
    out.push({ id: `orc-ev-${e.id}`, kind: 'orcamento', date: TODAY, ref: e.id, title: `Fazer orçamento para ${e.client}`, text: `${e.type} em ${fmtDate(e.date)} · ${e.guests} convidados · ainda sem proposta` })
  }
  // Pedidos de pratos congelados para preparar
  for (const o of db.orders.filter((x) => x.kind === 'pratos' && x.status === 'novo')) {
    out.push({ id: `cong-${o.id}`, kind: 'congelado', date: o.createdAt < TODAY ? o.createdAt : TODAY, ref: o.id, title: `Preparar pratos congelados de ${o.name}`, text: `${o.plan ?? 'Pedido'} · ${o.items.length} pratos · ${brl(o.total)}`, phone: phoneOf(db, o.name, o.phone) })
  }
  // Saldos a receber: evento nos próximos 7 dias ou já realizado
  for (const p of db.payments) {
    const e = evName(p.eventId)
    const bal = p.total - p.paid
    if (!e || e.status === 'cancelado' || bal <= 0 || e.date > weekPay) continue
    out.push({
      id: `cob-${p.id}-${p.paid}`, kind: 'cobranca', date: e.date, ref: e.id,
      title: `Receber ${brl(bal)} de ${e.client}`,
      text: `${e.type} ${e.date < TODAY ? 'realizado' : ''} em ${fmtDate(e.date)} · pago ${brl(p.paid)} de ${brl(p.total)}`.replace('  ', ' '),
      phone: phoneOf(db, e.client, e.phone),
      wa: `Olá, ${first(e.client)}! Tudo bem? ${sign}\nPassando para lembrar do saldo de *${brl(bal)}* referente ao ${e.type.toLowerCase()} ${e.date < TODAY ? 'do dia' : 'de'} ${fmtDate(e.date)}. Se precisar, envio os dados para pagamento. Obrigada!`,
    })
  }
  // Contas a pagar
  for (const d of dues(db).filter((x) => !x.paid && x.date <= weekBill)) {
    out.push({ id: `conta-${d.bill.id}-${d.key}`, kind: 'conta', date: d.date, ref: `${d.bill.id}|${d.key}`, title: `Pagar ${d.bill.desc}`, text: `${brl(d.bill.value)} · ${d.bill.method} · vence ${inDays(d.date)}` })
  }
  // Estoque abaixo do mínimo
  for (const s of lowStock(db)) {
    out.push({ id: `est-${s.id}-${s.total - s.inUse}`, kind: 'estoque', date: TODAY, ref: s.id, title: `Estoque baixo: ${s.name}`, text: `${s.total - s.inUse} disponíveis · mínimo ${s.min}` })
  }
  // Eventos chegando (7 dias) e pendentes perto da data (15 dias)
  for (const e of db.events.filter((x) => x.date >= TODAY && x.status !== 'cancelado' && x.status !== 'realizado')) {
    if (e.status === 'confirmado' && e.date <= weekEv) {
      out.push({ id: `ev-${e.id}-${e.date}`, kind: 'evento', date: e.date, ref: e.id, title: `Evento ${inDays(e.date)}: ${e.type} — ${e.client}`, text: `${e.time} · ${e.guests} convidados · ${e.place || 'local a definir'}${e.team ? '' : ' · equipe a definir'}` })
    }
    if (e.status === 'pendente' && e.date <= addDays(TODAY, A.confirmDays)) {
      out.push({
        id: `conf-${e.id}-${e.date}`, kind: 'confirmar', date: e.date <= weekEv ? TODAY : addDays(e.date, -7), ref: e.id,
        title: `Confirmar o evento de ${e.client}`, text: `${e.type} em ${fmtDate(e.date)} ainda está pendente`,
        phone: phoneOf(db, e.client, e.phone),
        wa: `Olá, ${first(e.client)}! Tudo bem? ${sign}\nO seu ${e.type.toLowerCase()} de ${fmtDate(e.date)} está chegando. Podemos confirmar a data e o número de convidados?`,
      })
    }
  }
  // Aniversário dos clientes (ficha)
  for (const c of db.clients.filter((x) => x.birthday)) {
    const md = c.birthday.slice(5)
    let date = `${TODAY.slice(0, 4)}-${md}`
    if (date < TODAY) date = `${+TODAY.slice(0, 4) + 1}-${md}`
    if (date > weekBirth) continue
    out.push({ id: `aniv-${c.id}-${date}`, kind: 'aniversario', date, ref: c.id, title: `Aniversário de ${c.name} ${inDays(date)}`, text: 'Uma mensagem de parabéns ajuda a lembrar da Chef no próximo evento.', phone: c.phone, wa: `Feliz aniversário, ${first(c.name)}! 🎉 Que o seu dia seja delicioso. Um abraço da ${db.settings.company}!` })
  }
  // Avaliações do site esperando aprovação
  for (const r of (db.reviews ?? []).filter((x) => x.status === 'pendente')) {
    out.push({ id: `avaliacao-${r.id}`, kind: 'avaliacao', date: r.date < TODAY ? r.date : TODAY, ref: r.id, title: `Avaliação de ${r.name} para aprovar`, text: `${r.stars} de 5 estrelas · ${r.kind === 'evento' ? 'evento' : 'pratos congelados'}${r.what ? ` (${r.what})` : ''}${r.text ? ` · “${r.text.slice(0, 80)}${r.text.length > 80 ? '…' : ''}”` : ''}` })
  }
  const hidden = new Set(db.dismissed ?? [])
  return out.filter((a) => !A.off.includes(a.kind) && (withDone || !hidden.has(a.id))).map((a) => (hidden.has(a.id) ? { ...a, done: true } : a)).sort((a, b) => a.date.localeCompare(b.date))
}

/** Avisos que pedem atenção hoje (atrasados e do dia) */
export const urgentCount = (db: DB) => computeAlerts(db).filter((a) => a.date <= TODAY).length
