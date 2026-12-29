import { useState } from 'react'
import { CalendarPlus, Check, ChefHat, FileEdit, FilePlus2, Trash2, MessageCircle, MessageCirclePlus, ShoppingBag, PartyPopper } from 'lucide-react'
import { defaultOrcamento, nextDocNo, useDB, type DB, type Doc, type EventItem, type Order } from '@/lib/store'
import { Badge, Empty } from './ui'
import { toast } from '@/lib/toast'
import { useAdminNav } from '@/admin/nav'
import { FROZEN_NOTE, frozenLines, quoteTitle } from '@/lib/templates'
import { renderDoc } from '@/lib/docs'
import { useWebEditor } from '@/components/WebEditor'
import { addDays, brl, fmtDate, printHtml, TODAY, uid } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import { waTo } from '@/lib/phone'
import WhatsOrder from './WhatsOrder'

const dishName = (i: { name: string; qty: number }) => `${i.qty > 1 ? `${i.qty}× ` : ''}${i.name}`


type FrozenRole = 'orcamento' | 'recibo' | 'cozinha'
/** Pratos congelados têm três documentos separados: orçamento, fatura e ordem de cozinha */
const frozenDoc = (db: DB, o: Order, base: Doc, role: FrozenRole = 'recibo'): Doc => ({
  ...base, kind: role, title: `${role === 'orcamento' ? 'Orçamento' : role === 'cozinha' ? 'Ordem de cozinha' : 'Fatura'} — ${o.name}`, service: 'congelados', delivery: TODAY, paidBefore: 0,
  ...(role === 'recibo' ? { docNo: nextDocNo(db) } : {}), ...(role === 'orcamento' ? { status: 'aberta' as const } : {}),
  lines: role === 'cozinha' ? [] : frozenLines(o.plan, o.total), bankId: role === 'recibo' ? db.settings.defaultBank || db.settings.banks[0]?.id : undefined, plan: o.plan, dishes: o.items.map((i) => ({ name: i.name, qty: i.qty || 1 })),
  obs: role === 'cozinha' ? '' : `${FROZEN_NOTE}\n${role === 'orcamento' ? `Este orçamento vale por ${db.settings.validity || 3} dias.` : `O pagamento deve ser feito em até ${db.settings.payDays} dias após a entrega.`}`,
})
const blankDoc = (o: Order, validity = 3): Doc => ({
  id: uid('d'), kind: 'orcamento', title: '', client: o.name, eventType: o.event?.type ?? '', date: o.event?.date ?? '', time: '', place: o.event?.place ?? '', guests: o.event?.guests ?? 0,
  menu: [], equip: '', lines: [], obs: '', validity, receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY, phone: o.phone,
})
/** Pratos congelados têm preço fechado: viram direto uma fatura. Evento vira proposta. */
export function docFromOrder(db: DB, o: Order, role: FrozenRole = 'recibo'): Doc {
  const e = o.event
  const base = blankDoc(o, db.settings.validity)
  return o.kind === 'pratos'
    ? frozenDoc(db, o, base, role)
    : (() => {
      // Pratos que o cliente marcou no site (v14) já entram no menu do orçamento
      const sel: Record<string, string[]> = {}
      for (const i of o.items) if (i.cat) sel[i.cat] = [...(sel[i.cat] ?? []), i.name]
      const doc: Doc = { ...base, ...defaultOrcamento({ type: e?.type, guests: e?.guests }, db.settings), lines: (e?.extras ?? []).map((x) => ({ desc: x, qty: 1, unit: 0 })), status: 'aberta', sel: Object.keys(sel).length ? sel : {}, kobs: o.note ?? '' }
      return { ...doc, title: quoteTitle(doc) }
    })()
}
export const printKitchen = (db: DB, o: Order) => savePdf(renderDoc(frozenDoc(db, o, blankDoc(o), 'cozinha'), 'cliente', db.settings), 'Ordem-de-cozinha')

export function orderSummary(o: Order) {
  if (o.kind === 'pratos') return `${o.plan ? `${o.plan}: ` : ''}${o.items.map(dishName).join(', ')}`
  const e = o.event!
  return `${e.type}${e.guests ? ` · ${e.guests} convidados` : ''}${e.date ? ` · ${fmtDate(e.date)}` : ''}${e.menus.length ? ` · ${e.menus.join(', ')}` : ''}${o.items.length ? ` · ${o.items.length} pratos marcados` : ''}`
}

export default function OrdersPanel({ kind, onlyNew = false, limit }: { kind?: Order['kind']; onlyNew?: boolean; limit?: number }) {
  const { db, set } = useDB()
  const { go } = useAdminNav()
  const ed = useWebEditor()
  const [filter, setFilter] = useState<'novo' | 'todos'>(onlyNew ? 'novo' : 'novo')
  const [whats, setWhats] = useState(false)
  let list = db.orders.filter((o) => (!kind || o.kind === kind) && (filter === 'todos' || o.status === 'novo'))
  if (limit) list = list.slice(0, limit)

  const mark = (id: string, status: Order['status']) => set((d) => ({ ...d, orders: d.orders.map((o) => (o.id === id ? { ...o, status } : o)) }))

  const togglePaid = (o: Order) => set((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, paid: !x.paid } : x)) }))
  const toEvent = (o: Order) => {
    const e = o.event!
    const ev: EventItem = { id: uid('e'), client: o.name, type: e.type, date: e.date || TODAY, time: '19:00', place: e.place, guests: e.guests, status: 'pendente', team: '', value: 0, phone: o.phone }
    set((d) => ({ ...d, events: [...d.events, ev], payments: [...d.payments, { id: uid('p'), eventId: ev.id, total: 0, paid: 0 }], orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: 'convertido' } : x)) }))
    go('agenda', { eventId: ev.id })
  }
  // Ordem de produção para a cozinha, direto do pedido
  const kitchen = (o: Order) => printKitchen(db, o)
  const toDoc = (o: Order, role: FrozenRole = 'recibo') => {
    const doc = docFromOrder(db, o, role)
    set((d) => ({ ...d, docs: [doc, ...d.docs], orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: 'convertido' } : x)) }))
    go('docs', { docId: doc.id })
  }
  const deliver = (o: Order) => {
    if (!o.paid) return toast('Marque primeiro que o cliente pagou.', 'erro')
    set((d) => ({
      ...d,
      orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: 'convertido' } : x)),
      cash: [...d.cash, { id: uid('c'), type: 'in', desc: `Pratos congelados — ${o.name}`, category: 'Pratos congelados', date: TODAY, method: 'PIX', value: o.total, bankId: d.settings.defaultBank || undefined }],
    }))
  }

  return (
    <div>
      {ed.node}
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
        {(['novo', 'todos'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-full border ${filter === f ? 'bg-wine text-white border-wine' : 'border-line text-ink-soft'}`}>{f === 'novo' ? 'Novos' : 'Todos'}</button>
        ))}
        <button className="btn btn-primary btn-sm ml-auto" onClick={() => setWhats(true)}><MessageCirclePlus size={15} /> Pedido do WhatsApp</button>
      </div>
      {whats && <WhatsOrder kind={kind} onClose={() => setWhats(false)} />}
      {list.length === 0 ? (
        <Empty title="Nenhum pedido por aqui" text="Pedidos do site entram sozinhos. Os que chegam pelo WhatsApp você registra no botão acima." />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((o) => (
            <li key={o.id} className="py-4 flex flex-col lg:flex-row lg:items-center gap-3">
              <span className="w-10 h-10 shrink-0 rounded-full bg-wine-50 text-wine grid place-items-center">{o.kind === 'pratos' ? <ShoppingBag size={18} /> : <PartyPopper size={18} />}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium flex flex-wrap items-center gap-2">{o.name} <Badge tone={o.status === 'novo' ? 'warn' : o.status === 'convertido' ? 'ok' : 'neutral'}>{o.status === 'novo' ? 'Novo' : o.status === 'convertido' ? 'Convertido' : 'Descartado'}</Badge><span className="text-xs text-ink-soft font-normal">{fmtDate(o.createdAt)} · {o.kind === 'pratos' ? 'Pratos congelados' : 'Evento'} · {o.source === 'whatsapp' ? 'WhatsApp' : 'site'}</span></p>
                <p className="text-sm text-ink-soft truncate">{orderSummary(o)}</p>
                {o.note && <p className="text-xs text-ink-soft line-clamp-2 whitespace-pre-line">{o.note}</p>}
                {o.kind === 'pratos' && <p className="text-sm font-medium text-wine">{brl(o.total)}</p>}
              </div>
              {o.status === 'novo' && (
                <div className="flex flex-wrap gap-1.5">
                  {o.kind === 'evento' && <button className="btn btn-primary btn-sm" onClick={() => toEvent(o)}><CalendarPlus size={15} /> Evento</button>}
                  {o.kind === 'pratos' && <button type="button" aria-pressed={!!o.paid} className={`btn btn-sm ${o.paid ? 'btn-dark' : 'btn-outline'}`} onClick={() => togglePaid(o)}><Check size={15} /> {o.paid ? 'Cliente pagou' : 'Marcar: cliente pagou'}</button>}
                  {o.kind === 'pratos' && <button className="btn btn-primary btn-sm disabled:opacity-40" disabled={!o.paid} title={o.paid ? 'Concluir o pedido' : 'Só dá para concluir depois de marcar que o cliente pagou'} onClick={() => deliver(o)}><Check size={15} /> Concluir</button>}
                  {o.kind === 'pratos' && <button className="btn btn-dark btn-sm" onClick={() => kitchen(o)}><ChefHat size={15} /> Cozinha</button>}
                  {o.kind === 'pratos' && <button className="btn btn-outline btn-sm" onClick={() => ed.open(renderDoc(frozenDoc(db, o, blankDoc(o), 'cozinha'), 'cliente', db.settings), `Cozinha - ${o.name}`)}><FileEdit size={15} /> Editar cozinha</button>}
                  <button className="btn btn-outline btn-sm" onClick={() => toDoc(o)}><FilePlus2 size={15} /> {o.kind === 'pratos' ? 'Fatura' : 'Orçamento'}</button>
                  {o.phone && <a className="btn btn-ghost btn-icon" aria-label="Responder no WhatsApp" href={waTo(o.phone, `Olá, ${o.name.split(' ')[0]}! Aqui é da ${db.settings.company}, recebemos o seu pedido.`)} target="_blank" rel="noopener"><MessageCircle size={16} /></a>}
                  <button className="btn btn-ghost btn-icon" aria-label="Descartar pedido" onClick={() => mark(o.id, 'descartado')}><Trash2 size={16} /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
