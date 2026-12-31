import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { BellRing, Boxes, CalendarCheck, CalendarClock, Check, ChefHat, Cake, FilePlus2, FileSignature, HandCoins, MessageCircle, MessageCirclePlus, Receipt, ShoppingBag, ThumbsDown, ThumbsUp, Wallet, ClipboardList, LayoutGrid, List, Star, Undo2, X } from 'lucide-react'
import { Badge, Empty, PageHead } from '@/components/ui'
import WhatsOrder from '@/components/WhatsOrder'
import { docFromOrder, printKitchen } from '@/components/OrdersPanel'
import { computeAlerts, whenOf, type Alert, type AlertKind, type When } from '@/lib/alerts'
import { waTo } from '@/lib/phone'
import { useDB, type Doc } from '@/lib/store'
import { monthLabel, TODAY, uid } from '@/lib/utils'
import { blank, invoiceFromProposal } from './Docs'
import { useAdminNav } from './nav'

const ICON: Record<AlertKind, ComponentType<{ size?: number }>> = {
  proposta: FileSignature, recibo: Receipt, orcamento: FilePlus2, cobranca: HandCoins, conta: Wallet, estoque: Boxes,
  evento: CalendarClock, congelado: ShoppingBag, aniversario: Cake, confirmar: CalendarCheck, avaliacao: Star,
}
const LABEL: Record<AlertKind, string> = {
  proposta: 'Propostas', recibo: 'Faturas a fazer', orcamento: 'Orçamentos a fazer', cobranca: 'A receber', conta: 'Contas a pagar', estoque: 'Estoque',
  evento: 'Eventos', congelado: 'Congelados', aniversario: 'Aniversários', confirmar: 'Confirmar evento', avaliacao: 'Avaliações a aprovar',
}
/** Ordem das tarefas na tela (v14): avisos separados por tipo de tarefa */
const DONE_KEEP_MS = 3 * 60 * 60 * 1000
const KIND_ORDER: AlertKind[] = ['orcamento', 'recibo', 'congelado', 'proposta', 'cobranca', 'confirmar', 'evento', 'conta', 'estoque', 'avaliacao', 'aniversario']
const GROUPS: { id: When; title: string; tone: string }[] = [
  { id: 'atrasado', title: 'Atrasados', tone: 'text-[var(--danger)]' },
  { id: 'hoje', title: 'Para hoje', tone: 'text-wine' },
  { id: 'proximos', title: 'Próximos dias', tone: 'text-ink' },
]

export default function Alerts() {
  const { db, set } = useDB()
  const { go, intent, clear } = useAdminNav()
  const [filter, setFilter] = useState<AlertKind | 'todos'>('todos')
  const [whats, setWhats] = useState(!!intent.whats)
  useEffect(() => { if (intent.whats) clear() }, [intent, clear])
  const [view, setViewState] = useState<'cartoes' | 'lista'>(() => (typeof localStorage !== 'undefined' && localStorage.getItem('chef-avisos-view') === 'lista' ? 'lista' : 'cartoes'))
  const setView = (v: 'cartoes' | 'lista') => { setViewState(v); try { localStorage.setItem('chef-avisos-view', v) } catch { /* sem armazenamento */ } }
  // v29: avisos feitos ficam 3 horas na tela e saem sozinhos; dá para tirar antes com "Remover"
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  const all = useMemo(() => computeAlerts(db, true).filter((a) => !a.done || (db.dismissedAt?.[a.id] ?? 0) > now - DONE_KEEP_MS), [db, now])
  const list = all.filter((a) => filter === 'todos' || a.kind === filter)
  const kinds = [...new Set(all.map((a) => a.kind))]

  const done = (a: Alert) => set((d) => ({ ...d, dismissed: [...(d.dismissed ?? []).filter((x) => x !== a.id).slice(-300), a.id], dismissedAt: { ...(d.dismissedAt ?? {}), [a.id]: Date.now() } }))
  const undone = (a: Alert) => set((d) => { const at = { ...(d.dismissedAt ?? {}) }; delete at[a.id]; return { ...d, dismissed: (d.dismissed ?? []).filter((x) => x !== a.id), dismissedAt: at } })
  /** tira o aviso feito da tela (ele continua marcado como feito e não volta) */
  const remove = (a: Alert) => set((d) => ({ ...d, dismissedAt: { ...(d.dismissedAt ?? {}), [a.id]: 0 } }), true)
  const removeDone = () => set((d) => ({ ...d, dismissedAt: { ...(d.dismissedAt ?? {}), ...Object.fromEntries(all.filter((a) => a.done).map((a) => [a.id, 0])) } }), true)
  const openDoc = (doc: Doc) => { set((d) => ({ ...d, docs: [doc, ...d.docs] })); go('docs', { docId: doc.id }) }
  const setStatus = (id: string, status: Doc['status']) => set((d) => ({ ...d, docs: d.docs.map((x) => (x.id === id ? { ...x, status } : x)) }))

  const receiptFromProposal = (id: string) => {
    const q = db.docs.find((x) => x.id === id)!
    openDoc(invoiceFromProposal(db, q))
  }
  const payBill = (ref: string) => {
    const [billId, key] = ref.split('|')
    set((s) => {
      const b = s.bills.find((x) => x.id === billId)!
      return { ...s, bills: s.bills.map((x) => (x.id === billId ? { ...x, paid: [...x.paid, key] } : x)), cash: [...s.cash, { id: uid('c'), type: 'out', desc: `${b.desc}${key !== 'unica' ? ` (${monthLabel(key)})` : ''}`, category: b.category, date: TODAY, method: b.method, value: b.value }] }
    })
  }
  const orderToDoc = (id: string) => {
    const o = db.orders.find((x) => x.id === id)!
    const doc = docFromOrder(db, o)
    set((d) => ({ ...d, docs: [doc, ...d.docs], orders: d.orders.map((x) => (x.id === id ? { ...x, status: 'convertido' } : x)) }))
    go('docs', { docId: doc.id })
  }

  const actions = (a: Alert) => {
    const b: ReactNode[] = []
    const btn = (label: string, Icon: ComponentType<{ size?: number }>, onClick: () => void, primary = false) => <button key={label} className={`btn btn-sm w-full justify-center whitespace-nowrap ${primary ? 'btn-primary' : 'btn-outline'}`} onClick={onClick}><Icon size={15} /> {label}</button>
    if (a.wa) {
      b.push(a.phone
        ? <a key="wa" className="btn btn-sm btn-primary w-full justify-center whitespace-nowrap" href={waTo(a.phone, a.wa)} target="_blank" rel="noopener"><MessageCircle size={15} /> Mandar mensagem</a>
        : <span key="wa" className="col-span-full text-xs text-ink-soft">Sem WhatsApp do cliente: cadastre em Clientes</span>)
    } else if (a.phone) b.push(<a key="wa" className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" href={waTo(a.phone, 'Olá! ')} target="_blank" rel="noopener"><MessageCircle size={15} /> WhatsApp</a>)
    switch (a.kind) {
      case 'proposta':
        b.push(btn('Abrir', FileSignature, () => go('docs', { docId: a.ref })), btn('Fechou', ThumbsUp, () => setStatus(a.ref, 'fechada')), btn('Não fechou', ThumbsDown, () => setStatus(a.ref, 'recusada')))
        break
      case 'recibo': b.push(btn('Fazer fatura', Receipt, () => receiptFromProposal(a.ref), true)); break
      case 'orcamento':
        b.push(db.orders.some((o) => o.id === a.ref) ? btn('Fazer orçamento', FilePlus2, () => orderToDoc(a.ref), true) : btn('Fazer orçamento', FilePlus2, () => openDoc({ ...blank('orcamento', a.ref, db), status: 'aberta', phone: db.events.find((e) => e.id === a.ref)?.phone }), true))
        break
      case 'congelado': {
        const o = db.orders.find((x) => x.id === a.ref)!
        b.push(btn('Cozinha', ChefHat, () => printKitchen(db, o)), btn('Fazer fatura', Receipt, () => orderToDoc(a.ref), true))
        break
      }
      case 'cobranca': b.push(btn('Fazer cobrança', Receipt, () => openDoc(blank('recibo', a.ref, db))), btn('Registrar recebimento', HandCoins, () => go('financeiro', { tab: 'pag' }))); break
      case 'conta': b.push(btn('Marcar como paga', Check, () => payBill(a.ref), true)); break
      case 'estoque': b.push(btn('Ver estoque', Boxes, () => go('estoque'))); break
      case 'avaliacao': b.push(btn('Ver avaliação', Star, () => go('configuracoes', { tab: 'avaliacoes' }), true)); break
      case 'evento': b.push(btn('Abrir evento', CalendarClock, () => go('agenda', { eventId: a.ref })), btn('Checklist de louças', ClipboardList, () => go('agenda', { eventId: a.ref, checklist: true }))); break
      case 'confirmar': b.push(btn('Confirmado', CalendarCheck, () => set((d) => ({ ...d, events: d.events.map((e) => (e.id === a.ref ? { ...e, status: 'confirmado' } : e)) })))); break
    }
    return b
  }

  return (
    <>
      <PageHead title="Avisos" sub="O que precisa ser feito hoje e nos próximos dias." actions={<button className="btn btn-primary" onClick={() => setWhats(true)}><MessageCirclePlus size={18} /> Registrar pedido do WhatsApp</button>} />
      {whats && <WhatsOrder onClose={() => setWhats(false)} />}
      {all.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <div className="inline-flex rounded-full border border-line bg-white p-0.5 mr-1" role="group" aria-label="Modo de exibição">
            <button onClick={() => setView('cartoes')} aria-pressed={view === 'cartoes'} className={`px-3 py-1 rounded-full text-sm inline-flex items-center gap-1.5 ${view === 'cartoes' ? 'bg-wine text-white' : 'text-ink-soft'}`}><LayoutGrid size={14} /> Cartões</button>
            <button onClick={() => setView('lista')} aria-pressed={view === 'lista'} className={`px-3 py-1 rounded-full text-sm inline-flex items-center gap-1.5 ${view === 'lista' ? 'bg-wine text-white' : 'text-ink-soft'}`}><List size={14} /> Lista</button>
          </div>
          {(['todos', ...kinds] as const).map((k) => {
            const n = k === 'todos' ? all.length : all.filter((a) => a.kind === k).length
            return <button key={k} onClick={() => setFilter(k)} className={`shrink-0 px-3 py-1.5 rounded-full border text-sm whitespace-nowrap ${filter === k ? 'bg-wine text-white border-wine' : 'border-line bg-white text-ink-soft'}`}>{k === 'todos' ? 'Todos' : LABEL[k]} · {n}</button>
          })}
        </div>
      )}
      {list.length === 0 ? <div className="card"><Empty title="Tudo em dia" text="Nenhum aviso agora. Quando uma proposta estiver vencendo, uma conta chegando ou um evento perto, aparece aqui." /></div> : (
        <div className="space-y-8">
          {KIND_ORDER.map((kind) => {
            const items = list.filter((a) => a.kind === kind).sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.date.localeCompare(b.date))
            if (!items.length) return null
            const open = items.filter((a) => !a.done).length
            const Icon = ICON[kind]
            return (
              <section key={kind}>
                <h2 className="text-xl mb-3 flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-wine text-white grid place-items-center"><Icon size={16} /></span>{LABEL[kind]}<span className="text-sm font-normal text-ink-soft">({open === items.length ? open : `${open} a fazer · ${items.length - open} feitos`})</span></h2>
                {view === 'lista' ? (
                  <ul className="card divide-y divide-line overflow-hidden">
                    {items.map((a) => {
                      const w = whenOf(a)
                      return (
                        <li key={a.id} className={`px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 ${a.done ? 'bg-[var(--ok-bg)]/60' : ''}`}>
                          <span className={`w-8 h-8 shrink-0 rounded-full grid place-items-center ${a.done ? 'bg-ok text-white' : 'bg-wine-50 text-wine'}`}>{a.done ? <Check size={16} /> : <Icon size={16} />}</span>
                          <div className="min-w-0 flex-1 basis-60">
                            <p className={`font-medium leading-snug truncate ${a.done ? 'line-through decoration-ok/60' : ''}`}>{a.title}</p>
                            <p className="text-sm text-ink-soft truncate">{a.text}</p>
                          </div>
                          <span className="shrink-0">{a.done ? <Badge tone="ok"><Check size={11} /> Feito</Badge> : <Badge tone={w === 'atrasado' ? 'bad' : w === 'hoje' ? 'warn' : 'neutral'}>{w === 'atrasado' ? 'Atrasado' : w === 'hoje' ? 'Hoje' : 'Próximos dias'}</Badge>}</span>
                          <div className="grid grid-cols-2 sm:grid-cols-[repeat(3,9.5rem)] gap-1.5 ml-auto">
                            {actions(a)}
                            {a.done
                              ? <><button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => undone(a)}><Undo2 size={15} /> Desfazer</button><button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => remove(a)}><X size={15} /> Remover</button></>
                              : <button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => done(a)} aria-label={`Marcar como feito: ${a.title}`}><Check size={15} /> Feito</button>}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <ul className="grid lg:grid-cols-2 gap-3">
                    {items.map((a) => {
                      const w = whenOf(a)
                      return (
                        <li key={a.id} className={`card p-4 flex gap-3 min-w-0 ${a.done ? 'border-ok/50 bg-[var(--ok-bg)]/50' : w === 'atrasado' ? 'border-[var(--danger-line)]' : ''}`}>
                          <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center ${a.done ? 'bg-ok text-white' : 'bg-wine-50 text-wine'}`}>{a.done ? <Check size={18} /> : <Icon size={18} />}</span>
                          <div className="min-w-0 flex-1">
                            <p className={`font-medium leading-snug ${a.done ? 'line-through decoration-ok/60' : ''}`}>{a.title}</p>
                            <p className="text-sm text-ink-soft mt-0.5 break-words">{a.text}</p>
                            <div className="grid grid-cols-2 gap-2 mt-3 [&>*:last-child:nth-child(odd)]:col-span-2">
                              {actions(a)}
                              {a.done
                                ? <><button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => undone(a)}><Undo2 size={15} /> Desfazer</button><button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => remove(a)}><X size={15} /> Remover</button></>
                                : <button className="btn btn-sm btn-ghost w-full justify-center whitespace-nowrap" onClick={() => done(a)} aria-label={`Marcar como feito: ${a.title}`}><Check size={15} /> Feito</button>}
                            </div>
                          </div>
                          <span className="hidden sm:block shrink-0">{a.done ? <Badge tone="ok"><Check size={11} /> Feito</Badge> : <Badge tone={w === 'atrasado' ? 'bad' : w === 'hoje' ? 'warn' : 'neutral'}>{w === 'atrasado' ? 'Atrasado' : w === 'hoje' ? 'Hoje' : 'Próximos dias'}</Badge>}</span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
      {all.some((a) => a.done) && <p className="text-xs text-ink-soft mt-8">Os avisos feitos ficam aqui, em verde, por 3 horas e depois saem sozinhos. Use “Remover” para tirar na hora ou “Desfazer” para voltar um aviso a fazer. <button className="underline" onClick={removeDone}>Remover todos os feitos</button> · <button className="underline" onClick={() => set((d) => ({ ...d, dismissed: [], dismissedAt: {} }))}>Desfazer todos</button></p>}
    </>
  )
}
