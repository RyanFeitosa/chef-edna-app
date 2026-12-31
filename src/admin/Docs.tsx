import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, CheckCheck, ChefHat, Copy, FileDown, HandCoins, Download, FilePlus2, FileEdit, FileSignature, FileText, Megaphone, Minus, Plus, Receipt, RotateCcw, Save, Search, Printer, Trash2, UtensilsCrossed, X, ZoomIn, ZoomOut } from 'lucide-react'
import { phoneOf } from '@/lib/phone'
import { Badge, ColorPick, Empty, Field, Input, Modal, PageHead, Section, Seg, Select, Tabs, Textarea } from '@/components/ui'
import OrdersPanel from '@/components/OrdersPanel'
import { contractClauses, defaultOrcamento, EMPTY_PARTY, nextDocNo, useDB, type Doc, type DocKind, type Party } from '@/lib/store'
import { docTotal, invoiceTotals, renderDoc } from '@/lib/docs'
import { DEFAULT_PHOTOS } from '@/lib/paged'
import OptionPicker from '@/components/OptionPicker'
import { EVENT_MENUS, FROZEN_PLANS } from '@/lib/catalog'
import { norm, searchDishes } from '@/lib/search'
import { eventCatalog, frozenMenu, toLines, useLibrary } from '@/lib/library'
import { autoMinGuests, baseValue, DRINK_OPTIONS, EQUIP_OPTIONS, FROZEN_NOTE, frozenLines, introText, mainLine, perPerson, PROPOSAL_OBS, proposalTotal, quoteTitle, STAFF_OPTIONS } from '@/lib/templates'
import ClientInput from '@/components/ClientInput'
import LeaveConfirm from '@/components/LeaveConfirm'
import { useUnsavedGuard } from '@/lib/leaveGuard'
import { useWebEditor } from '@/components/WebEditor'
import { photoMax } from '@/lib/photo'
import { addDays, brl, extenso, fileToPhoto, fmtDate, fmtDateWd, fmtWeekday, printHtml, TODAY, uid } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import PayForm from '@/components/PayForm'
import { invoiceOpen, invoiceOut, isReceived, rowForDoc, type PayRow } from '@/lib/receive'
import { openPdf } from '@/lib/pdfStore'
import { toast } from '@/lib/toast'
import { useAdminNav } from './nav'

type DB = ReturnType<typeof useDB>['db']
type Ev = DB['events'][number]

const KINDS: { id: DocKind; label: string; plural: string; icon: typeof FileText; desc: string }[] = [
  { id: 'orcamento', label: 'Orçamento', plural: 'Orçamentos', icon: FileText, desc: 'Proposta no modelo da Chef, com versão cozinha.' },
  { id: 'recibo', label: 'Fatura', plural: 'Faturas', icon: Receipt, desc: 'Fatura de evento ou de pratos congelados (em azul), com valor total ou adiantamento e Pix.' },
  { id: 'contrato', label: 'Contrato', plural: 'Contratos', icon: FileSignature, desc: 'Cláusulas do contrato padrão, editáveis uma a uma.' },
  { id: 'cardapio', label: 'Cardápio', plural: 'Cardápios', icon: UtensilsCrossed, desc: 'Menu do evento escolhido do cardápio de eventos.' },
  { id: 'cozinha', label: 'Ordem de cozinha', plural: 'Ordens de cozinha', icon: ChefHat, desc: 'Só pratos e quantidades, sem valores: de um evento ou de pratos congelados (em azul).' },
]
type Frozen = 'orcamento' | 'recibo' | 'cozinha'
const FROZEN: { id: Frozen; label: string; desc: string }[] = [
  { id: 'orcamento', label: 'Orçamento de pratos congelados', desc: 'Valores da diária e pratos escolhidos, em azul, com aceite pelo WhatsApp.' },
  { id: 'recibo', label: 'Fatura de pratos congelados', desc: 'Cobrança do pedido de pratos congelados, em azul, com Pix.' },
  { id: 'cozinha', label: 'Ordem de cozinha de pratos congelados', desc: 'Só pratos e quantidades, sem valores, em azul.' },
]

const endTime = (t?: string) => {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${String((h + 4) % 24).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`
}

export function blankInvoice(db: DB, ev?: Ev): Partial<Doc> {
  const pay = db.payments.find((p) => p.eventId === ev?.id)
  const quote = ev && db.docs.find((x) => x.kind === 'orcamento' && x.eventId === ev.id)
  const lines = quote && mainLine(quote).length
    ? [...mainLine(quote), ...quote.lines.map((l) => ({ ...l }))]
    : ev ? [{ desc: `Serviço de buffet · ${ev.type.toLowerCase()}`, qty: 1, unit: pay?.total || ev.value }] : frozenLines()
  const days = db.settings.payDays
  const future = !!ev?.date && ev.date > TODAY
  return {
    title: `Fatura${ev ? ` — ${ev.client}` : ''}`, docNo: nextDocNo(db), lines, paidBefore: pay?.paid ?? 0, service: ev ? 'evento' : 'congelados',
    delivery: TODAY,
    bankId: db.settings.defaultBank || db.settings.banks[0]?.id,
    obs: future ? 'O saldo deve ser pago até o dia do evento.' : `${ev ? '' : `${FROZEN_NOTE}\n`}O pagamento deve ser feito em até ${days} dias após a data de ${ev ? 'realização do evento' : 'entrega'}.`,
  }
}

export function blank(kind: DocKind, evId?: string, db?: DB, promo = false): Doc {
  const ev = db?.events.find((e) => e.id === evId)
  const k = KINDS.find((x) => x.id === kind)!
  const d: Doc = {
    id: uid('d'), kind, title: `${k.label}${ev ? ` — ${ev.client}` : ''}`, client: ev?.client ?? '', eventId: ev?.id, eventType: ev?.type ?? '', date: ev?.date ?? '', time: ev?.time ?? '', place: ev?.place ?? '', guests: ev?.guests ?? 0,
    menu: [], equip: '', lines: [], obs: '', validity: db?.settings.validity || 3, receiptValue: 0, receiptRef: '', receiptMethod: db?.settings.defaultMethod || 'PIX', contract: '', intro: '', updated: TODAY,
  }
  const quote = ev && db?.docs.find((x) => x.kind === 'orcamento' && x.eventId === ev.id)
  if (kind === 'orcamento') Object.assign(d, defaultOrcamento(ev, db?.settings), { title: quoteTitle(d) })
  if (kind === 'cardapio' && promo && db) {
    // Cardápio para divulgar: todas as opções do cardápio, para o cliente escolher
    const o = defaultOrcamento()
    Object.assign(d, { promo: true, title: 'Proposta – Almoço ou Jantar – Padrão', eventType: 'Almoço', intro: introText('Almoço'), greeting: 'Prezado(a)', sel: Object.fromEntries(eventCatalog(db.library).map((c) => [c.cat, [...c.items]])), drinks: o.drinks, staff: o.staff, equip: o.equip, obs: '' })
  } else if (kind === 'cardapio') Object.assign(d, { sel: quote?.sel ? structuredClone(quote.sel) : {}, drinks: quote?.drinks ?? defaultOrcamento().drinks })
  if (kind === 'recibo' && db) Object.assign(d, blankInvoice(db, ev))
  if (kind === 'contrato') {
    Object.assign(d, { endTime: endTime(d.time), pricePP: (quote ? perPerson(quote) : 0) || (ev?.value && ev.guests ? Math.round((ev.value / ev.guests) * 100) / 100 : 0), party: { ...EMPTY_PARTY, name: ev?.client ?? '' } })
    d.clauses = contractClauses(d)
  }
  return d
}

/** Documentos de pratos congelados: orçamento, fatura e ordem de cozinha, cada um separado. `from` copia os dados de outro deles. */
export function blankFrozen(role: Frozen, db: DB, from?: Doc): Doc {
  const d = blank('recibo', undefined, db)
  const title = { orcamento: 'Orçamento — Pratos congelados', recibo: 'Fatura — Pratos congelados', cozinha: 'Ordem de cozinha — Pratos congelados' }[role]
  Object.assign(d, { kind: role, service: 'congelados' as const, title, delivery: TODAY })
  if (role === 'orcamento') Object.assign(d, { docNo: undefined, status: 'aberta' as const, paidBefore: 0, advance: undefined, obs: `${FROZEN_NOTE}\nEste orçamento vale por ${db.settings.validity || 3} dias.` })
  if (role === 'cozinha') Object.assign(d, { docNo: undefined, lines: [], obs: '', bankId: undefined })
  if (from) {
    Object.assign(d, { client: from.client, phone: from.phone, plan: from.plan, dishes: structuredClone(from.dishes ?? []), kobs: from.kobs, delivery: from.delivery || d.delivery, title: `${title.split(' — ')[0]} — ${from.client || 'Pratos congelados'}` })
    if (role !== 'cozinha' && from.lines.some((l) => l.desc.trim())) d.lines = structuredClone(from.lines)
  }
  return d
}

/** Ordem de cozinha de um evento: menu, bebidas e equipamentos (copiados do orçamento do evento, se houver) */
export function blankKitchenEvent(db: DB, evId?: string): Doc {
  const d = blank('cozinha', evId, db)
  const ev = db.events.find((e) => e.id === evId)
  const quote = ev && db.docs.find((x) => x.kind === 'orcamento' && x.eventId === ev.id && x.service !== 'congelados')
  Object.assign(d, { service: 'evento' as const, title: `Ordem de cozinha${ev ? ` — ${ev.client}` : ' — Evento'}`, sel: quote?.sel ? structuredClone(quote.sel) : {}, merge: quote?.merge ? structuredClone(quote.merge) : undefined, drinks: quote?.drinks ?? '', equip: quote?.equip ?? '', kobs: quote?.kobs ?? '' })
  return d
}

/** Fatura criada a partir de uma proposta fechada (usa o evento dela, se houver) */
export function invoiceFromProposal(db: DB, q: Doc): Doc {
  const r = blank('recibo', q.eventId, db)
  if (!q.eventId) Object.assign(r, { client: q.client, title: `Fatura — ${q.client}`, service: 'evento', eventType: q.eventType, date: q.date, place: q.place, guests: q.guests, lines: mainLine(q).length ? [...mainLine(q), ...q.lines] : [{ desc: q.title, qty: 1, unit: docTotal(q) }] })
  return { ...r, phone: q.phone }
}

/** Cópia de um documento para não começar do zero */
export function duplicateDoc(d: Doc, db: DB): Doc {
  return { ...structuredClone(d), id: uid('d'), title: `${d.title} (cópia)`, updated: TODAY, ...(d.kind === 'recibo' ? { docNo: nextDocNo(db) } : {}), ...(d.kind === 'orcamento' ? { status: 'aberta' as const } : {}) }
}

/** Um documento aberto numa aba (v20): o editor fica montado enquanto a aba existir, então nada se perde ao trocar de aba */
export function DocTab({ initial, onClose }: { initial: Doc; onClose: () => void }) {
  const { db, set } = useDB()
  const { openDoc } = useAdminNav()
  const d0 = initial
  const save = (d: Doc) => {
    const nd = { ...d, updated: TODAY }
    set((s) => ({ ...s, docs: s.docs.some((x) => x.id === nd.id) ? s.docs.map((x) => (x.id === nd.id ? nd : x)) : [nd, ...s.docs] }))
    return nd
  }
  const add = (c: Doc) => { set((s) => ({ ...s, docs: [c, ...s.docs] })); openDoc(c) }
  return <Editor doc={d0} onBack={onClose} onSave={save} onDuplicate={(d) => add(duplicateDoc(d, db))} onCreate={add} onDelete={(id) => { set((s) => ({ ...s, docs: s.docs.filter((x) => x.id !== id) })); onClose() }} />
}

export default function Docs() {
  const { db, set } = useDB()
  const { intent, clear, openDoc, go } = useAdminNav()
  const [tab, setTab] = useState<'todos' | 'congelados' | DocKind>('todos')
  const setEditing = (d: Doc) => openDoc(d)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (intent.newDoc) {
      const k = intent.newDoc
      const d = k === 'promo' ? blank('cardapio', undefined, db, true) : k === 'recibo-congelados' ? blankFrozen('recibo', db) : k === 'cozinha-congelados' ? blankFrozen('cozinha', db) : k === 'cozinha-evento' ? blankKitchenEvent(db) : blank(k === 'recibo-evento' ? 'recibo' : k, undefined, db)
      clear()
      create(d)
      return
    }
    if (intent.docId) {
      const d = db.docs.find((x) => x.id === intent.docId)
      if (d) setEditing(d)
      clear()
    }
  }, [intent, db.docs, clear])

  const [payRow, setPayRow] = useState<{ row: PayRow; docId?: string; suggest?: number } | null>(null)
  // v29: documentos concluídos saem do Comercial e ficam só em Arquivos
  const list = db.docs.filter((d) => !d.done && (tab === 'todos' || (tab === 'congelados' ? d.service === 'congelados' : d.kind === tab)))
  const doneCount = db.docs.filter((d) => d.done).length
  const conclude = (d: Doc) => { set((s) => ({ ...s, docs: s.docs.map((x) => (x.id === d.id ? { ...x, done: true, doneAt: TODAY } : x)) })); toast('Documento concluído: agora ele fica só em Arquivos', 'info') }
  const received = (d: Doc) => {
    const row = rowForDoc(db, d)
    if (!row) return toast('Para lançar o recebimento, informe a data do evento e o cliente na proposta.', 'info')
    if (d.kind === 'recibo') return setPayRow({ row, docId: d.id, suggest: invoiceOut(d) })
    setPayRow({ row, suggest: row.p.paid > 0 ? row.bal : docTotal(d) / 2 })
  }
  const invoiceFor = (q: Doc) => { const c = invoiceFromProposal(db, q); set((s) => ({ ...s, docs: [c, ...s.docs] })); setEditing(c) }

  const create = (c: Doc) => {
    set((s) => ({ ...s, docs: [c, ...s.docs] }))
    setEditing(c)
  }

  const duplicate = (d: Doc) => {
    const c = duplicateDoc(d, db)
    set((s) => ({ ...s, docs: [c, ...s.docs] }))
    setEditing(c)
  }


  return (
    <>
      <PageHead title="Comercial" sub="Orçamentos, faturas, contratos e cardápios. Modelos prontos preenchidos com os dados do evento." actions={<button className="btn btn-primary" onClick={() => setCreating(true)}><FilePlus2 size={18} /> Novo documento</button>} />
      <section className="card p-5 mb-6">
        <h2 className="text-lg mb-1">Pedidos do site aguardando orçamento</h2>
        <OrdersPanel />
      </section>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'todos', label: 'Todos' }, ...KINDS.map((k) => ({ id: k.id, label: k.plural })), { id: 'congelados', label: 'Congelados' }]} />
      {list.length === 0 ? (
        <div className="card mt-4"><Empty title="Nenhum documento" text="Crie um orçamento, fatura, contrato, cardápio de divulgação ou ordem de cozinha a partir de um modelo." action={<button className="btn btn-primary" onClick={() => setCreating(true)}>Novo documento</button>} /></div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
          {list.map((d) => {
            const K = KINDS.find((k) => k.id === d.kind)!
            return (
              <div key={d.id} className="card p-5 relative hover:border-wine-200 hover:-translate-y-0.5 transition-all">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-wine-50 text-wine grid place-items-center">{d.promo ? <Megaphone size={20} strokeWidth={1.6} /> : <K.icon size={20} strokeWidth={1.6} />}</span>
                  <span className="flex items-center gap-1">
                    {d.kind === 'orcamento' && !d.promo && <Badge tone={d.status === 'fechada' ? 'ok' : d.status === 'recusada' ? 'bad' : 'warn'}>{d.status === 'fechada' ? 'Fechada' : d.status === 'recusada' ? 'Não fechou' : 'Em aberto'}</Badge>}
                    <Badge tone={d.service === 'congelados' ? 'info' : 'neutral'}>{d.promo ? 'Divulgação' : d.service === 'congelados' ? `Congelados · ${d.kind === 'orcamento' ? 'orçamento' : d.kind === 'recibo' ? 'recibo' : 'cozinha'}` : d.kind === 'cozinha' ? 'Cozinha · evento' : K.label}</Badge>
                    <button className="btn btn-ghost btn-icon relative z-10" aria-label={`Duplicar ${d.title}`} title="Duplicar" onClick={() => duplicate(d)}><Copy size={16} /></button>
                  </span>
                </div>
                <h3 className="text-lg mt-4 leading-snug"><button className="text-left after:absolute after:inset-0" onClick={() => setEditing(d)}>{d.title}</button></h3>
                <p className="text-sm text-ink-soft mt-1">{d.client}{d.date ? ` · ${fmtDateWd(d.date)}` : ''}</p>
                <div className="flex justify-between items-end mt-4 text-sm">
                  <span className="text-ink-soft">Editado em {fmtDate(d.updated)}</span>
                  <b className="text-wine">{d.kind === 'orcamento' ? brl(docTotal(d)) : d.kind === 'recibo' ? brl(invoiceTotals(d).due) : d.kind === 'contrato' ? brl((d.pricePP ?? 0) * d.guests) : ''}</b>
                </div>
                <div className="relative z-10 flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-line">
                  {d.kind === 'orcamento' && !d.promo && d.status === 'fechada' && !d.legacy && <>
                    <button className="btn btn-outline btn-sm" onClick={() => invoiceFor(d)}><Receipt size={14} /> Fazer fatura</button>
                    <button className="btn btn-outline btn-sm" onClick={() => received(d)}><HandCoins size={14} /> Já recebi</button>
                  </>}
                  {d.kind === 'recibo' && (isReceived(d) ? <Badge tone="ok"><Check size={11} /> Recebida</Badge> : invoiceOpen(d) && <button className="btn btn-outline btn-sm" onClick={() => received(d)}><HandCoins size={14} /> Já recebi</button>)}
                  {d.pdf && <button className="btn btn-ghost btn-sm" onClick={async () => { if (!(await openPdf(d.id))) toast('Esse PDF não está neste aparelho.', 'info') }}><FileDown size={14} /> Ver PDF</button>}
                  <button className="btn btn-ghost btn-sm ml-auto" onClick={() => conclude(d)} title="Concluir: sai do Comercial e fica só em Arquivos"><CheckCheck size={14} /> Concluído</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {doneCount > 0 && <p className="text-sm text-ink-soft mt-4">{doneCount} {doneCount === 1 ? 'documento concluído está guardado' : 'documentos concluídos estão guardados'} em <button className="underline" onClick={() => go('arquivos')}>Arquivos</button>.</p>}
      {payRow && <PayForm row={payRow.row} docId={payRow.docId} suggest={payRow.suggest} onClose={() => setPayRow(null)} />}
      {creating && <NewDoc onClose={() => setCreating(false)} onCreate={(d) => { setCreating(false); setEditing(d) }} />}
    </>
  )
}

function NewDoc({ onClose, onCreate }: { onClose: () => void; onCreate: (d: Doc) => void }) {
  const { db } = useDB()
  type Opt = 'orcamento' | 'recibo' | 'contrato' | 'promo' | 'cozinha'
  const [kind, setKind] = useState<Opt>('orcamento')
  const [svc, setSvc] = useState<'evento' | 'congelados'>('evento')
  const [ev, setEv] = useState('')
  const [from, setFrom] = useState('')
  const frozenDocs = db.docs.filter((x) => x.service === 'congelados')
  // Só cinco modelos (pedido do Ryan, v12). Fatura e ordem de cozinha servem para evento ou para pratos congelados.
  const opts: { id: Opt; label: string; icon: typeof FileText; desc: string }[] = [
    { id: 'orcamento', label: 'Orçamento', icon: FileText, desc: 'Proposta do evento no modelo da Chef, com versão para a cozinha.' },
    { id: 'recibo', label: 'Fatura', icon: Receipt, desc: 'De evento ou de pratos congelados (sai em azul), com Pix.' },
    { id: 'contrato', label: 'Contrato', icon: FileSignature, desc: 'Cláusulas do contrato padrão, editáveis uma a uma.' },
    { id: 'promo', label: 'Cardápio de divulgação', icon: Megaphone, desc: 'Cardápio padrão com todas as opções, para mandar a novos clientes.' },
    { id: 'cozinha', label: 'Ordem de cozinha', icon: ChefHat, desc: 'Pratos e quantidades, sem valores: de um evento ou de pratos congelados (azul).' },
  ]
  const both = kind === 'recibo' || kind === 'cozinha'
  const frozen = both && svc === 'congelados'
  const create = () => {
    if (kind === 'promo') return onCreate(blank('cardapio', undefined, db, true))
    if (frozen) return onCreate(blankFrozen(kind as 'recibo' | 'cozinha', db, frozenDocs.find((x) => x.id === from)))
    if (kind === 'cozinha') return onCreate(blankKitchenEvent(db, ev || undefined))
    onCreate(blank(kind, ev || undefined, db))
  }
  return (
    <Modal title="Novo documento" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={create}>Criar a partir do modelo</button></>}>
      <p className="label">Modelo</p>
      <div className="grid sm:grid-cols-2 gap-2 mb-5">
        {opts.map((k) => (
          <button key={k.id} onClick={() => setKind(k.id)} aria-pressed={kind === k.id} className={`text-left p-4 rounded-2xl border transition-all min-w-0 ${kind === k.id ? 'border-wine bg-wine-50' : 'border-line bg-white hover:border-wine-200'} ${k.id === 'cozinha' ? 'sm:col-span-2' : ''}`}>
            <k.icon size={20} className="text-wine mb-2" strokeWidth={1.6} /><b className="block font-display">{k.label}</b><span className="text-sm text-ink-soft">{k.desc}</span>
          </button>
        ))}
      </div>
      {both && (
        <div className="mb-5">
          <p className="label">{kind === 'recibo' ? 'Fatura de' : 'Ordem de cozinha de'}</p>
          <Seg label={kind === 'recibo' ? 'Fatura de' : 'Ordem de cozinha de'} value={svc} onChange={setSvc} items={[{ id: 'evento', label: 'Evento' }, { id: 'congelados', label: 'Pratos congelados' }]} />
          {frozen && <p className="text-xs mt-2 text-[#1F4E8C]">Documentos de pratos congelados saem em azul.</p>}
        </div>
      )}
      {frozen && <Field label="Copiar os dados de outro documento de pratos congelados (opcional)">
        <Select value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">Em branco</option>
          {frozenDocs.map((x) => <option key={x.id} value={x.id}>{x.title} ({fmtDate(x.updated)})</option>)}
        </Select>
      </Field>}
      {kind !== 'promo' && !frozen && <Field label={kind === 'cozinha' ? 'Preencher com o evento (copia o menu do orçamento dele, se houver)' : 'Preencher com os dados do evento (opcional)'}>
        <Select value={ev} onChange={(e) => setEv(e.target.value)}>
          <option value="">Em branco</option>
          {db.events.filter((e) => e.status !== 'cancelado').map((e) => <option key={e.id} value={e.id}>{e.type} — {e.client} ({fmtDate(e.date)})</option>)}
        </Select>
      </Field>}
    </Modal>
  )
}

function Preview({ html, zoom = 1 }: { html: string; zoom?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [w, setW] = useState(340)
  const [h, setH] = useState(1160)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (el.clientWidth) { setW(el.clientWidth); measure() } })
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const measure = () => {
    const win = frame.current?.contentWindow as (Window & { __pronto?: boolean }) | null
    let tries = 0
    const tick = () => {
      if (!win) return
      // Escondida (aba Editar no celular) a página mede 0: tenta de novo depois
      const sh = win.document?.documentElement?.scrollHeight ?? 0
      if ((win.__pronto && sh > 0) || tries++ > 60) { if (sh > 0) setH(sh) }
      else setTimeout(tick, 50)
    }
    tick()
  }
  const FW = 860
  const s = (w / FW) * zoom
  return (
    <div ref={ref} className={`w-full rounded-2xl border border-line bg-[var(--desk)] shadow-[inset_0_1px_3px_rgba(0,0,0,.08)] ${zoom > 1 ? 'overflow-auto' : 'overflow-hidden'}`} style={{ height: zoom > 1 ? Math.min(h * s, 900) : h * s }}>
      <div style={{ width: FW * s, height: h * s }}>
        <iframe ref={frame} title="Pré-visualização" srcDoc={html} onLoad={measure} scrolling="no" style={{ width: FW, height: h, border: 0, transform: `scale(${s})`, transformOrigin: 'top left' }} />
      </div>
    </div>
  )
}

function MenuPicker({ sel, onChange, promo = false }: { sel: Record<string, string[]>; onChange: (s: Record<string, string[]>) => void; promo?: boolean }) {
  const { lib, saveDish, forgetDish, addCat, forgetCat } = useLibrary()
  const [q, setQ] = useState('')
  const [newCat, setNewCat] = useState('')
  const [addTo, setAddTo] = useState('')
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [armed, setArmed] = useState<string | null>(null)
  const catalog = eventCatalog(lib)
  const toggle = (cat: string, item: string) => {
    const cur = sel[cat] ?? []
    onChange({ ...sel, [cat]: cur.includes(item) ? cur.filter((x) => x !== item) : [...cur, item] })
  }
  // Prato novo fica salvo como opção do cardápio para os próximos documentos
  const makeCat = () => {
    const n = newCat.trim()
    if (!n || catalog.some((c) => norm(c.cat) === norm(n))) return
    addCat(n, 2)
    setNewCat('')
  }
  const add = (cat: string) => {
    const t = (custom[cat] ?? '').trim()
    if (!t) return
    if (!catalog.find((c) => c.cat === cat)!.items.includes(t)) saveDish('dishes', cat, t)
    onChange({ ...sel, [cat]: [...(sel[cat] ?? []).filter((x) => x !== t), t] })
    setCustom({ ...custom, [cat]: '' })
  }
  const all = catalog.flatMap((c) => [...new Set([...c.items, ...(sel[c.cat] ?? [])])].map((name) => ({ name, cat: c.cat })))
  const hits = searchDishes(q, all)
  const exactHits = hits.filter((h) => h.exact)
  const similar = hits.filter((h) => !h.exact)
  const typed = q.trim()
  const target = addTo && catalog.some((c) => c.cat === addTo) ? addTo : catalog[0]?.cat ?? ''
  const sameName = typed && all.some((x) => norm(x.name) === norm(typed))
  const addFromSearch = () => {
    if (!typed || !target) return
    if (!catalog.find((c) => c.cat === target)!.items.includes(typed)) saveDish('dishes', target, typed)
    onChange({ ...sel, [target]: [...(sel[target] ?? []).filter((x) => x !== typed), typed] })
    setQ('')
  }
  const hitRow = (h: { item: { name: string; cat: string } }) => (
    <label key={`${h.item.cat}|${h.item.name}`} className="flex items-start gap-2 text-sm py-1 cursor-pointer">
      <input type="checkbox" className="accent-[var(--accent)] w-4 h-4 mt-0.5 shrink-0" checked={(sel[h.item.cat] ?? []).includes(h.item.name)} onChange={() => toggle(h.item.cat, h.item.name)} />
      <span>{h.item.name} <span className="text-xs text-ink-soft">· {h.item.cat}</span></span>
    </label>
  )
  return (
    <div className="space-y-2">
      <div className="rounded-2xl border border-line bg-white p-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <Input aria-label="Pesquisar pratos" placeholder="Pesquisar prato (ex.: salmão, bacalhau, quiche)…" className="!pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {typed && (
          <div className="mt-2">
            {exactHits.length > 0 && <div className="mb-1">{exactHits.map(hitRow)}</div>}
            {similar.length > 0 && <div><p className="text-xs text-ink-soft mt-1">{exactHits.length ? 'Pratos parecidos' : 'Não achei esse nome, mas há pratos parecidos'}</p>{similar.slice(0, 8).map(hitRow)}</div>}
            {!hits.length && <p className="text-sm text-ink-soft">Nenhum prato parecido com “{typed}”.</p>}
            {!sameName && (
              <div className="mt-2 rounded-xl bg-cream p-2.5 flex flex-wrap items-center gap-2">
                <span className="text-sm min-w-0">Não está na lista? Adicionar <b>“{typed}”</b> em</span>
                <Select aria-label="Categoria do novo prato" className="!w-auto" value={target} onChange={(e) => setAddTo(e.target.value)}>{catalog.map((c) => <option key={c.cat} value={c.cat}>{c.cat}</option>)}</Select>
                <button className="btn btn-primary btn-sm" onClick={addFromSearch}><Plus size={15} /> Adicionar prato</button>
              </div>
            )}
          </div>
        )}
      </div>
      {catalog.map((c) => {
        const chosen = sel[c.cat] ?? []
        const extra = chosen.filter((x) => !c.items.includes(x))
        const over = !promo && chosen.length > c.max
        const mine = lib.dishes[c.cat] ?? []
        return (
          <details key={c.cat} className="rounded-2xl border border-line bg-white group" open={!promo && chosen.length > 0}>
            <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none">
              <span className="font-medium min-w-0">{c.cat} <span className="text-xs text-ink-soft font-normal">· {promo ? `cliente escolhe até ${c.max}` : `escolher até ${c.max}`}</span></span>
              <Badge tone={over ? 'warn' : chosen.length ? 'ok' : 'neutral'}>{promo ? `${chosen.length} no cardápio` : `${chosen.length}/${c.max}`}</Badge>
            </summary>
            <div className="px-4 pb-4">
              {over && <p className="text-xs text-[#8a5a0c] mb-2">Passou do limite do cardápio. Tudo bem se foi combinado com o cliente.</p>}
              {promo && <div className="flex gap-2 mb-2"><button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...sel, [c.cat]: [...c.items] })}>Marcar todos</button><button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...sel, [c.cat]: [] })}>Desmarcar todos</button></div>}
              <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                {[...c.items, ...extra].map((i) => (
                  <div key={i} className="flex items-start gap-1">
                    <label className="flex items-start gap-2 text-sm py-1 cursor-pointer flex-1 min-w-0">
                      <input type="checkbox" className="accent-[var(--accent)] w-4 h-4 mt-0.5 shrink-0" checked={chosen.includes(i)} onChange={() => toggle(c.cat, i)} />
                      <span>{i}{extra.includes(i) && <span className="text-ink-soft"> (só neste documento)</span>}{mine.includes(i) && <span className="text-ink-soft"> · novo</span>}</span>
                    </label>
                    {mine.includes(i) && (armed === `${c.cat}|${i}`
                      ? <button className="text-xs text-white bg-wine rounded-full px-2 py-0.5 mt-1 shrink-0" onClick={() => { forgetDish('dishes', c.cat, i); setArmed(null) }}>Apagar prato</button>
                      : <button className="text-ink-soft hover:text-wine p-1 shrink-0" aria-label={`Apagar o prato ${i} do cardápio`} title="Apagar este prato das opções salvas" onClick={() => setArmed(`${c.cat}|${i}`)}><X size={14} /></button>)}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <Input aria-label={`Novo prato em ${c.cat}`} placeholder="Novo prato…" value={custom[c.cat] ?? ''} onChange={(e) => setCustom({ ...custom, [c.cat]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add(c.cat))} />
                <button className="btn btn-ghost btn-sm shrink-0" onClick={() => add(c.cat)}><Plus size={15} /> Salvar prato</button>
              </div>
            </div>
          </details>
        )
      })}
      <div className="rounded-2xl border border-dashed border-line bg-white p-3">
        <p className="label !mb-1">Nova categoria de pratos</p>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Nome da nova categoria" className="flex-1 min-w-48" placeholder="Ex.: Canapé quente, Prato quente, Petiscos…" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), makeCat())} />
          <button className="btn btn-ghost btn-sm shrink-0" disabled={!newCat.trim() || catalog.some((c) => norm(c.cat) === norm(newCat))} onClick={makeCat}><Plus size={15} /> Criar categoria</button>
        </div>
        {newCat.trim() && catalog.some((c) => norm(c.cat) === norm(newCat)) && <p className="text-xs text-[#8a5a0c] mt-1">Já existe uma categoria com esse nome.</p>}
        {catalog.some((c) => c.custom) && <p className="text-xs text-ink-soft mt-2">Suas categorias: {catalog.filter((c) => c.custom).map((c) => <span key={c.cat} className="inline-flex items-center gap-1 mr-2">{c.cat}<button className="hover:text-wine" aria-label={`Apagar a categoria ${c.cat}`} title="Apagar categoria" onClick={() => forgetCat(c.cat)}><X size={12} /></button></span>)}</p>}
      </div>
      <p className="text-xs text-ink-soft">Pratos novos ficam salvos como opção do cardápio e aparecem nos próximos orçamentos e cardápios.</p>
    </div>
  )
}

/** Escolha da carta de apresentação: a padrão ou uma salva pela Chef */
/** Juntar grupos do menu no documento do cliente (a versão cozinha continua separada) */
function MergePicker({ d, up }: { d: Doc; up: (p: Partial<Doc>) => void }) {
  const m = d.merge ?? []
  const set = (k: string, on: boolean) => {
    let n = on ? [...new Set([...m, k])] : m.filter((x) => x !== k)
    if (k === 'pratos' && !on) n = n.filter((x) => x !== 'quiches' && x !== 'acomp')
    up({ merge: n })
  }
  const box = (k: string, label: string, sub?: string, disabled = false) => (
    <label className={`flex items-start gap-2.5 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" className="accent-[var(--accent)] w-4 h-4 mt-0.5 shrink-0" disabled={disabled} checked={m.includes(k)} onChange={(e) => set(k, e.target.checked)} />
      <span><b className="font-medium">{label}</b>{sub && <span className="block text-xs text-ink-soft">{sub}</span>}</span>
    </label>
  )
  return (
    <div className="rounded-2xl bg-cream p-3 space-y-2">
      <p className="label !mb-1">Unificar grupos no documento do cliente</p>
      {box('entradas', 'Entradas Frias e Quentes', 'Junta canapés frios e canapés quentes')}
      {box('pratos', 'Pratos Frios e Quentes', 'Junta pratos frios e pratos quentes')}
      <div className="pl-6 space-y-2">
        {box('quiches', 'Incluir quiches em Pratos Frios e Quentes', undefined, !m.includes('pratos'))}
        {box('acomp', 'Incluir acompanhamentos em Pratos Frios e Quentes', undefined, !m.includes('pratos'))}
      </div>
      <p className="text-xs text-ink-soft">A ordem de cozinha segue a mesma disposição do orçamento.</p>
    </div>
  )
}

function LetterPicker({ d, up }: { d: Doc; up: (p: Partial<Doc>) => void }) {
  const { lib, saveLetter, forgetLetter } = useLibrary()
  const [name, setName] = useState<string | null>(null)
  const [arm, setArm] = useState(false)
  const letters = [{ id: 'padrao', name: 'Carta padrão', text: introText(d.eventType) }, ...lib.letters]
  const cur = letters.find((l) => l.text === d.intro)?.id ?? ''
  return (
    <div className="rounded-2xl bg-cream p-3 space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Modelo de carta" className="flex-1 min-w-48">
          <Select value={cur} onChange={(e) => { const l = letters.find((x) => x.id === e.target.value); if (l) up({ intro: l.text }); setArm(false) }}>
            {cur === '' && <option value="">{d.intro.trim() ? 'Carta editada (não salva como modelo)' : 'Sem carta'}</option>}
            {letters.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
        {cur === '' && d.intro.trim() && name === null && <button className="btn btn-outline btn-sm" onClick={() => setName('')}><Save size={15} /> Salvar como modelo</button>}
        {cur !== '' && cur !== 'padrao' && (arm
          ? <button className="btn btn-sm bg-wine text-white" onClick={() => { forgetLetter(cur); setArm(false) }}>Apagar modelo</button>
          : <button className="btn btn-ghost btn-sm" onClick={() => setArm(true)}><Trash2 size={15} /> Apagar modelo</button>)}
      </div>
      {name !== null && (
        <div className="flex gap-2">
          <Input aria-label="Nome do modelo" placeholder="Nome do modelo (ex.: Casamento)" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && (saveLetter(name.trim(), d.intro), setName(null))} />
          <button className="btn btn-primary btn-sm shrink-0" disabled={!name.trim()} onClick={() => { saveLetter(name.trim(), d.intro); setName(null) }}>Salvar</button>
          <button className="btn btn-ghost btn-sm shrink-0" onClick={() => setName(null)}>Cancelar</button>
        </div>
      )}
    </div>
  )
}

/** Pratos de um pedido de congelados, com quantidade (o mesmo prato pode vir mais de uma vez) */
function FrozenPicker({ dishes, onChange }: { dishes: { name: string; qty: number }[]; onChange: (d: { name: string; qty: number }[]) => void }) {
  const { lib, saveDish } = useLibrary()
  const menu = frozenMenu(lib)
  const [cat, setCat] = useState(menu[0].cat)
  const [text, setText] = useState('')
  const qty = (n: string) => dishes.find((x) => x.name === n)?.qty ?? 0
  const setQty = (n: string, q: number) => onChange(q <= 0 ? dishes.filter((x) => x.name !== n) : dishes.some((x) => x.name === n) ? dishes.map((x) => (x.name === n ? { ...x, qty: q } : x)) : [...dishes, { name: n, qty: q }])
  const c = menu.find((x) => x.cat === cat)!
  const total = dishes.reduce((a, x) => a + x.qty, 0)
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex flex-wrap gap-1.5 mb-3">
        {menu.map((m) => {
          const n = m.items.reduce((a, i) => a + qty(i), 0)
          return <button key={m.cat} onClick={() => setCat(m.cat)} className={`px-3 py-1 rounded-full border text-sm ${cat === m.cat ? 'bg-wine text-white border-wine' : 'border-line'}`}>{m.cat}{n ? ` · ${n}` : ''}</button>
        })}
      </div>
      <ul className="divide-y divide-line">
        {c.items.map((i) => (
          <li key={i} className="flex items-center gap-2 py-1.5 text-sm">
            <span className={`flex-1 min-w-0 ${qty(i) ? 'font-medium' : ''}`}>{i}</span>
            <span className="flex items-center gap-1 shrink-0">
              <button className="btn btn-ghost btn-icon !min-h-8 !w-8" aria-label={`Tirar um ${i}`} disabled={!qty(i)} onClick={() => setQty(i, qty(i) - 1)}><Minus size={14} /></button>
              <b className="w-6 text-center tabular-nums">{qty(i)}</b>
              <button className="btn btn-ghost btn-icon !min-h-8 !w-8" aria-label={`Mais um ${i}`} onClick={() => setQty(i, qty(i) + 1)}><Plus size={14} /></button>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 mt-2">
        <Input aria-label={`Novo prato em ${cat}`} placeholder={`Novo prato em ${cat}…`} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-ghost btn-sm shrink-0" disabled={!text.trim()} onClick={() => { const t = text.trim(); if (!c.items.includes(t)) saveDish('frozen', cat, t); setQty(t, qty(t) + 1); setText('') }}><Plus size={15} /> Salvar prato</button>
      </div>
      {dishes.length > 0 && <p className="text-sm mt-3"><b>{total} {total === 1 ? 'prato' : 'pratos'}:</b> {dishes.map((x) => `${x.qty > 1 ? `${x.qty}× ` : ''}${x.name}`).join(', ')}</p>}
    </div>
  )
}

/** Fotos da carta de apresentação: trocar cada uma pela do aparelho ou voltar à padrão */
function PhotoSlots({ d, up }: { d: Doc; up: (p: Partial<Doc>) => void }) {
  const [busy, setBusy] = useState(-1)
  const cur = (i: number) => d.photos?.[i] || DEFAULT_PHOTOS[i]
  const set = (i: number, v: string) => { const n = [0, 1, 2, 3].map((k) => d.photos?.[k] ?? ''); n[i] = v; up({ photos: n.some(Boolean) ? n : undefined }) }
  const pick = async (i: number, f: File | undefined) => {
    if (!f) return
    setBusy(i)
    try { set(i, await fileToPhoto(f, photoMax())); toast('Foto trocada') } catch { toast('Não consegui abrir essa foto.', 'erro') }
    setBusy(-1)
  }
  return (
    <div>
      <p className="text-sm text-ink-soft mb-3">As 4 fotos que saem na primeira folha da proposta. Escolha uma foto do aparelho para trocar.</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-line p-2 bg-white">
            <img src={cur(i)} alt={`Foto ${i + 1} da proposta`} className="w-full aspect-[4/3] object-cover rounded-xl" />
            <div className="flex flex-wrap gap-1.5 mt-2">
              <label className="btn btn-outline btn-sm cursor-pointer flex-1 justify-center">{busy === i ? 'Abrindo…' : 'Trocar'}<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pick(i, f) }} /></label>
              {d.photos?.[i] && <button className="btn btn-ghost btn-sm" onClick={() => set(i, '')}><RotateCcw size={14} /> Padrão</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ClauseEditor({ clauses, onChange, onReset }: { clauses: string[]; onChange: (c: string[]) => void; onReset: () => void }) {
  const [armed, setArmed] = useState<number | null>(null)
  const move = (i: number, dir: -1 | 1) => {
    const c = [...clauses]
    const j = i + dir
    if (j < 0 || j >= c.length) return
    ;[c[i], c[j]] = [c[j], c[i]]
    onChange(c)
  }
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <p className="label !mb-0">Cláusulas ({clauses.length})</p>
        <button className="btn btn-ghost btn-sm" onClick={onReset}><RotateCcw size={14} /> Restaurar cláusulas padrão</button>
      </div>
      <ol className="space-y-3">
        {clauses.map((c, i) => (
          <li key={i} className="rounded-2xl border border-line bg-white p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <b className="text-wine text-sm">Cláusula {i + 1}ª</b>
              <span className="flex gap-1">
                <button className="btn btn-ghost btn-icon !min-h-8 !w-8" aria-label="Subir cláusula" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                <button className="btn btn-ghost btn-icon !min-h-8 !w-8" aria-label="Descer cláusula" disabled={i === clauses.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                {armed === i
                  ? <button className="btn btn-sm !min-h-8 bg-wine text-white" onClick={() => { onChange(clauses.filter((_, j) => j !== i)); setArmed(null) }}>Confirmar exclusão</button>
                  : <button className="btn btn-ghost btn-icon !min-h-8 !w-8" aria-label={`Excluir cláusula ${i + 1}`} onClick={() => setArmed(i)}><Trash2 size={14} /></button>}
              </span>
            </div>
            <Textarea rows={4} aria-label={`Texto da cláusula ${i + 1}`} value={c} onChange={(e) => onChange(clauses.map((x, j) => (j === i ? e.target.value : x)))} />
          </li>
        ))}
      </ol>
      <button className="btn btn-outline btn-sm mt-3" onClick={() => onChange([...clauses, ''])}><Plus size={15} /> Adicionar cláusula</button>
      <p className="text-xs text-ink-soft mt-2">A numeração (Cláusula 1ª, 2ª…) é feita sozinha. Se mudar a ordem, confira referências como “Cláusula 4ª” dentro do texto.</p>
    </div>
  )
}

/** Criar um tipo de evento novo na hora (fica salvo para os próximos documentos) */
function NewType({ onAdd }: { onAdd: (t: string) => void }) {
  const [open, setOpen] = useState(false)
  const [t, setT] = useState('')
  const add = () => { const v = t.trim(); if (!v) return; onAdd(v); setT(''); setOpen(false) }
  if (!open) return <button type="button" className="text-sm text-wine underline mt-1.5" onClick={() => setOpen(true)}>+ Criar novo tipo de evento</button>
  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <Input className="flex-1 min-w-[10rem]" aria-label="Novo tipo de evento" placeholder="Ex.: Formatura, Bodas de prata" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} autoFocus />
      <button type="button" className="btn btn-primary btn-sm" onClick={add}>Adicionar</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancelar</button>
    </div>
  )
}

function Editor({ doc, onBack, onSave: onSaveProp, onDelete, onDuplicate, onCreate }: { doc: Doc; onBack: () => void; onSave: (d: Doc) => Doc; onDelete: (id: string) => void; onDuplicate: (d: Doc) => void; onCreate: (d: Doc) => void }) {
  const { db, set } = useDB()
  const L = useLibrary()
  const [d, setD] = useState<Doc>(doc)
  const [base, setBase] = useState<Doc>(doc)
  const onSave = (x: Doc) => { setBase(x); return onSaveProp(x) }
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [variant, setVariant] = useState<'cliente' | 'cozinha'>('cliente')
  const [pane, setPane] = useState<'editar' | 'ver'>('editar')
  const [zoom, setZoom] = useState(1)
  const [armDel, setArmDel] = useState(false)
  const [armBack, setArmBack] = useState(false)
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(d) !== JSON.stringify(base)
  const K = KINDS.find((k) => k.id === d.kind)!
  const up = (p: Partial<Doc>) => setD((x) => {
    const n = { ...x, ...p }
    // Orçamento: o título acompanha [tipo de evento] - [cliente] - [data], enquanto a Chef não escrever outro
    if (x.kind === 'orcamento' && !x.promo && x.service !== 'congelados' && ('eventType' in p || 'client' in p || 'date' in p) && (!x.title.trim() || x.title === quoteTitle(x) || /^(Orçamento|Proposta)( — .*)?$/.test(x.title))) n.title = quoteTitle(n)
    // v18: serviço mínimo acompanha os convidados (5 a menos), enquanto a Chef não escrever outro valor
    if (x.kind === 'orcamento' && !x.promo && x.service !== 'congelados' && 'guests' in p && (p.guests ?? 0) > 0) {
      const prevAuto = autoMinGuests(x.guests || 0)
      if (!x.minGuests || x.minGuests === prevAuto || x.minGuests === (db.settings.minGuests || 15)) n.minGuests = autoMinGuests(p.guests ?? 0)
    }
    // Contrato: valor, convidados, data, local e horário mudam também nas cláusulas que ainda estão como o modelo
    if (x.kind === 'contrato' && x.clauses && (['pricePP', 'guests', 'date', 'place', 'time', 'endTime', 'eventType'] as const).some((k) => k in p)) {
      const old = contractClauses(x)
      if (old.length === x.clauses.length) { const nw = contractClauses(n); n.clauses = x.clauses.map((c, i) => (c === old[i] ? nw[i] : c)) }
    }
    return n
  })
  const html = useMemo(() => renderDoc(d, variant, db.settings), [d, variant, db.settings])
  const total = docTotal(d)
  const party: Party = d.party ?? { ...EMPTY_PARTY, name: d.client }
  const upParty = (p: Partial<Party>) => up({ party: { ...party, ...p } })

  const computeErrs = () => {
    const e: Record<string, string> = {}
    if (!d.title.trim()) e.title = 'Dê um título ao documento.'
    if (!d.promo && !d.client.trim()) e.client = 'Informe o cliente.'
    if ((d.kind === 'recibo' || isFrozenQuote) && !(total > 0)) e.lines = 'Adicione ao menos um item com valor.'
    if (d.kind === 'orcamento' && !d.promo && !isFrozenQuote && !(baseValue(d) > 0)) e.pricePP = d.priceMode === 'total' ? 'Informe o valor total.' : 'Informe o valor por pessoa.'
    const needsEvent = !d.promo && !isFrozenQuote && (d.kind === 'orcamento' || d.kind === 'cardapio' || d.kind === 'contrato')
    if (needsEvent && !d.eventType.trim()) e.eventType = 'Escolha o tipo de evento.'
    if (needsEvent && d.kind !== 'cardapio' && !d.date) e.date = 'Informe a data do evento.'
    if ((d.kind === 'recibo' || isFrozenQuote || isKitchen) && !d.promo) { if (d.service === 'congelados' && !d.delivery) e.delivery = 'Informe a data de entrega.' }
    if (d.kind === 'contrato') {
      if (!party.name.trim()) e.pName = 'Informe o nome do contratante.'
      if (!party.cpf.trim()) e.pCpf = 'Informe o CPF.'
      if (!party.address.trim()) e.pAddress = 'Informe o endereço.'
      if (!((d.pricePP ?? 0) > 0)) e.cPrice = 'Informe o valor por pessoa.'
    }
    return e
  }
  const validate = () => {
    const e = computeErrs()
    setErrs(e)
    return !Object.keys(e).length
  }
  // Depois do primeiro aviso, os campos deixam de ficar vermelhos assim que são preenchidos (v13)
  useEffect(() => {
    setErrs((cur) => (Object.keys(cur).length ? computeErrs() : cur))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d])
  const doSave = () => validate() && onSave(d)
  useUnsavedGuard(dirty, () => { if (!validate()) return false; onSave(d); return true }, `doc:${doc.id}`)
  const pdf = async (v: 'cliente' | 'cozinha' = 'cliente') => {
    if (!validate()) return
    onSave(d)
    setBusy(true)
    await savePdf(renderDoc(d, v, db.settings), `${d.title}${v === 'cozinha' ? ' cozinha' : ''}`)
    setBusy(false)
  }
  const printNow = async () => {
    if (!validate()) return
    onSave(d)
    setBusy(true)
    await printHtml(renderDoc(d, variant, db.settings))
    setBusy(false)
  }
  const ed = useWebEditor()
  const editWeb = (v: 'cliente' | 'cozinha' = 'cliente') => {
    if (!validate()) return
    const saved = onSave(d)
    setD(saved)
    ed.open(renderDoc(saved, v, db.settings), `${saved.title}${v === 'cozinha' ? ' (cozinha)' : ''}`, {
      customized: !!saved.custom?.[v] && !saved.customOff?.[v],
      onSave: (html) => { const nd = { ...saved, custom: { ...saved.custom, [v]: html }, customOff: { ...saved.customOff, [v]: false } }; setD(nd); onSave(nd) },
      onReset: () => { const c = { ...saved.custom }; delete c[v]; const nd = { ...saved, custom: c, customOff: { ...saved.customOff, [v]: false } }; setD(nd); onSave(nd) },
    })
  }
  const fromEvent = (id: string) => {
    const ev = db.events.find((e) => e.id === id)
    if (!ev) return up({ eventId: undefined })
    up({ eventId: id, client: d.client || ev.client, eventType: ev.type, date: ev.date, time: ev.time, place: ev.place, guests: ev.guests })
  }
  const linesEditor = (
    <>
      <div className="space-y-2">
        {d.lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_3.75rem_7rem_2.25rem] sm:grid-cols-[1fr_4.5rem_8.5rem_2.25rem] gap-2">
            <Input aria-label="Descrição" placeholder="Descrição" value={l.desc} onChange={(e) => up({ lines: d.lines.map((x, j) => (j === i ? { ...x, desc: e.target.value } : x)) })} />
            <Input aria-label="Quantidade" type="number" min={0} value={l.qty} onChange={(e) => up({ lines: d.lines.map((x, j) => (j === i ? { ...x, qty: +e.target.value } : x)) })} />
            <Input aria-label="Valor unitário" type="number" min={0} step="0.01" value={l.unit} onChange={(e) => up({ lines: d.lines.map((x, j) => (j === i ? { ...x, unit: +e.target.value } : x)) })} />
            <button className="btn btn-ghost btn-icon" aria-label="Remover item" onClick={() => up({ lines: d.lines.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      {errs.lines && <p role="alert" className="text-[.78rem] text-[var(--danger)] mt-1">{errs.lines}</p>}
      <button className="btn btn-ghost btn-sm mt-2" onClick={() => up({ lines: [...d.lines, { desc: '', qty: 1, unit: 0 }] })}><Plus size={15} /> Adicionar item</button>
    </>
  )
  const isFrozenBill = d.kind === 'recibo' && d.service === 'congelados'
  const isFrozenQuote = d.kind === 'orcamento' && d.service === 'congelados'
  const isKitchenEv = d.kind === 'cozinha' && d.service === 'evento'
  const isKitchen = d.kind === 'cozinha' && !isKitchenEv
  const isFz = isFrozenBill || isFrozenQuote || isKitchen
  const role: Frozen | null = isFrozenQuote ? 'orcamento' : isFrozenBill ? 'recibo' : isKitchen ? 'cozinha' : null
  const menuCount = Object.values(d.sel ?? {}).reduce((a, x) => a + x.length, 0)
  const infoSub = [d.promo ? d.eventType : d.client || 'Sem cliente', isFz ? (d.delivery ? `entrega ${fmtDate(d.delivery)}` : '') : d.date ? fmtDateWd(d.date) : '', !isFz && d.guests ? `${d.guests} convidados` : ''].filter(Boolean).join(' · ')
  const hasKitchen = d.kind === 'orcamento' && !isFrozenQuote
  const pick = (k: 'drinks' | 'staff' | 'equip', options: string[], placeholder: string) => (
    <OptionPicker options={options} custom={L.lib[k]} value={toLines(d[k])} onChange={(v) => up({ [k]: v.join('\n') })} onSave={(t) => L.save(k, t)} onForget={(t) => L.forget(k, t)} placeholder={placeholder} />
  )
  const extrasPickers = (
    <>
      <div><p className="label">Bebidas</p>{pick('drinks', DRINK_OPTIONS, 'Nova bebida…')}</div>
      <div><p className="label">Staff </p>{pick('staff', STAFF_OPTIONS, 'Nova função…')}</div>
      <div><p className="label">Equipamentos</p>{pick('equip', EQUIP_OPTIONS, 'Novo equipamento…')}</div>
    </>
  )

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <button className="btn btn-ghost btn-sm" onClick={() => (dirty ? setArmBack(true) : onBack())}><ArrowLeft size={16} /> Documentos</button>
        {armBack && <LeaveConfirm onStay={() => setArmBack(false)} onLeave={onBack} onSave={() => { if (validate()) { onSave(d); onBack() } else setArmBack(false) }} />}
        <span className="font-display text-xl flex items-center gap-2 ml-1"><K.icon size={20} className="text-wine" /> {K.label}</span>
        {dirty && <Badge tone="warn">Não salvo</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          {armDel
            ? <button className="btn btn-danger btn-sm" onClick={() => onDelete(d.id)}><Trash2 size={15} /> Confirmar exclusão</button>
            : <button className="btn btn-danger-ghost btn-sm" onClick={() => setArmDel(true)}><Trash2 size={15} /> Excluir</button>}
          <span className="hidden sm:block w-px self-stretch bg-[var(--line)] mx-0.5" aria-hidden />
          <button className="btn btn-ghost btn-sm" onClick={() => onDuplicate(validate() ? onSave(d) : d)}><Copy size={15} /> Duplicar</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={printNow} title="Abre a impressão do navegador"><Printer size={15} /> Imprimir</button>
          <div className="relative group">
            <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => pdf('cliente')}><Download size={15} /> {busy ? 'Preparando…' : `Baixar PDF${hasKitchen ? ' (cliente)' : ''}`}</button>
            {hasKitchen && (
              <div className="absolute right-0 top-full pt-1.5 z-30 hidden group-hover:block group-focus-within:block [@media(pointer:coarse)]:block">
                <button className="btn btn-dark btn-sm whitespace-nowrap shadow-lg" disabled={busy} onClick={() => pdf('cozinha')}><ChefHat size={15} /> Baixar PDF da cozinha</button>
              </div>
            )}
          </div>
          <button className="btn btn-primary btn-sm" onClick={doSave}><Save size={15} /> Salvar</button>
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => editWeb('cliente')} title="Abre o documento num editor parecido com o Word, aqui no app"><FileEdit size={15} /> Editar documento{hasKitchen ? ' (cliente)' : ''}</button>
          {hasKitchen && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => editWeb('cozinha')} title="Editar a folha da cozinha"><FileEdit size={15} /> Editar cozinha</button>}
        </div>
      </div>
      {ed.node}
      {role && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-soft">Criar a partir deste documento:</span>
          {FROZEN.filter((f) => f.id !== role && f.id !== 'orcamento').map((f) => <button key={f.id} className="btn btn-outline btn-sm" onClick={() => onCreate(blankFrozen(f.id, db, validate() ? onSave(d) : d))}>{f.id === 'cozinha' ? <ChefHat size={15} /> : f.id === 'recibo' ? <Receipt size={15} /> : <FileText size={15} />} {f.label}</button>)}
        </div>
      )}
      {d.custom?.[variant] && !d.customOff?.[variant] && (
        <div className="mb-4 rounded-2xl bg-wine-50 px-4 py-3 text-sm flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[16rem]">Este documento está com a <b>edição manual (tipo Word)</b>. Os campos abaixo continuam abertos, mas só aparecem no documento se você usar o modelo automático. Sua edição manual fica guardada.</p>
          <button className="btn btn-outline btn-sm" onClick={() => up({ customOff: { ...d.customOff, [variant]: true } })}>Usar os campos (modelo automático)</button>
        </div>
      )}
      {d.custom?.[variant] && d.customOff?.[variant] && (
        <div className="mb-4 rounded-2xl bg-cream-2 border border-line px-4 py-3 text-sm flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[16rem]">O documento está usando o <b>modelo automático</b> (os campos valem). A sua edição manual está guardada.</p>
          <button className="btn btn-outline btn-sm" onClick={() => up({ customOff: { ...d.customOff, [variant]: false } })}>Voltar à edição manual</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { const c = { ...d.custom }; delete c[variant]; up({ custom: c, customOff: { ...d.customOff, [variant]: false } }) }}>Apagar edição manual</button>
        </div>
      )}
      {Object.keys(errs).length > 0 && <p role="alert" className="mb-4 rounded-2xl border border-[var(--danger-line)] bg-[var(--danger-bg)] text-[var(--danger)] px-4 py-3 text-sm">Preencha os campos marcados com <b>*</b> em vermelho para salvar ou gerar o documento: {Object.values(errs).join(' ')}</p>}
      <p className="mb-3 text-xs text-ink-soft"><b className="text-[var(--danger)]">*</b> Campo obrigatório</p>
      <div className="xl:hidden mb-4"><Tabs value={pane} onChange={setPane} items={[{ id: 'editar', label: 'Editar' }, { id: 'ver', label: 'Pré-visualizar' }]} /></div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start [&>*]:min-w-0">
        <div className={`space-y-3 ${pane === 'ver' ? 'hidden xl:block' : ''}`}>
          <Section title="Informações" open sub={infoSub} alert={!!(errs.title || errs.client || errs.eventType || errs.date || errs.delivery)}>
            {d.promo && <p className="text-sm rounded-2xl bg-wine-50 p-3">Cardápio para divulgar a novos clientes, sem evento. Saem todas as opções marcadas e quantas o cliente pode escolher em cada grupo.</p>}
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Título *" error={errs.title} className="sm:col-span-2"><Input value={d.title} onChange={(e) => up({ title: e.target.value })} invalid={!!errs.title} /></Field>
              {d.kind === 'recibo' && (
                <Field label="Fatura de" className="sm:col-span-2">
                  <Select value={d.service ?? 'evento'} onChange={(e) => {
                    const service = e.target.value as Doc['service']
                    const empty = !d.lines.some((l) => l.desc.trim() && l.unit > 0)
                    up(service === 'congelados' && empty ? { service, lines: frozenLines(), obs: d.obs || FROZEN_NOTE } : { service })
                  }}><option value="evento">Evento</option><option value="congelados">Pratos congelados</option></Select>
                </Field>
              )}
              {d.kind === 'cozinha' && (
                <Field label="Ordem de cozinha de" className="sm:col-span-2">
                  <Select value={isKitchenEv ? 'evento' : 'congelados'} onChange={(e) => up({ service: e.target.value as Doc['service'] })}><option value="evento">Evento</option><option value="congelados">Pratos congelados (azul)</option></Select>
                </Field>
              )}
              {!isFz && !d.promo && <Field label="Evento vinculado"><Select value={d.eventId ?? ''} onChange={(e) => fromEvent(e.target.value)}><option value="">Nenhum</option>{db.events.map((e) => <option key={e.id} value={e.id}>{e.type} — {e.client}</option>)}</Select></Field>}
              {!d.promo && <Field label="Cliente *" error={errs.client} className={isFz ? 'sm:col-span-2' : ''}><ClientInput value={d.client} onChange={(client) => up({ client })} onPick={(_n, phone) => { if (phone && !d.phone) up({ phone }) }} invalid={!!errs.client} /></Field>}
              {!d.promo && (d.kind === 'orcamento' || d.kind === 'recibo') && <Field label="WhatsApp do cliente"><Input type="tel" inputMode="tel" value={d.phone ?? ''} placeholder={phoneOf(db, d.client) || '(11) 90000-0000'} onChange={(e) => up({ phone: e.target.value })} /></Field>}
              {d.kind === 'orcamento' && !d.promo && <Field label="Andamento da proposta"><Select value={d.status ?? 'aberta'} onChange={(e) => up({ status: e.target.value as Doc['status'] })}><option value="aberta">Em aberto (aguardando o cliente)</option><option value="fechada">Fechada</option><option value="recusada">Não fechou</option></Select></Field>}
              {d.promo && <Field label="Tipo de cardápio"><Select value={d.eventType} onChange={(e) => up({ eventType: e.target.value, ...(d.intro === introText(d.eventType) ? { intro: introText(e.target.value) } : {}) })}>{[...new Set([...EVENT_MENUS, ...(db.eventTypes ?? []), d.eventType])].map((t) => <option key={t}>{t}</option>)}</Select><NewType onAdd={(t) => { set((x) => ({ ...x, eventTypes: [...new Set([...(x.eventTypes ?? []), t])] })); up({ eventType: t }) }} /></Field>}
              {!isFz && !d.promo && (
                <>
                  <Field label={d.kind === 'recibo' || isKitchenEv ? 'Tipo de evento / cardápio' : 'Tipo de evento / cardápio *'} error={errs.eventType}><Select value={d.eventType} onChange={(e) => up({ eventType: e.target.value, ...(d.kind === 'orcamento' && d.intro === introText(d.eventType) ? { intro: introText(e.target.value) } : {}) })}>{[...new Set(['', ...EVENT_MENUS, ...(db.eventTypes ?? []), d.eventType])].map((t) => <option key={t} value={t}>{t || 'Escolha…'}</option>)}</Select><NewType onAdd={(t) => { set((x) => ({ ...x, eventTypes: [...new Set([...(x.eventTypes ?? []), t])] })); up({ eventType: t, ...(d.kind === 'orcamento' && d.intro === introText(d.eventType) ? { intro: introText(t) } : {}) }) }} /></Field>
                  {d.kind !== 'recibo' && <Field label={`${d.date ? `Data do evento · ${fmtWeekday(d.date)}` : 'Data do evento'}${d.kind === 'cardapio' || isKitchenEv ? '' : ' *'}`} error={errs.date}><Input type="date" value={d.date} onChange={(e) => up({ date: e.target.value })} invalid={!!errs.date} /></Field>}
                  <Field label="Horário de início"><Input type="time" value={d.time} onChange={(e) => up({ time: e.target.value })} /></Field>
                  {d.kind === 'contrato' && <Field label="Horário de término"><Input type="time" value={d.endTime ?? ''} onChange={(e) => up({ endTime: e.target.value })} /></Field>}
                  <Field label="Nº de convidados"><Input type="number" min={0} placeholder="A definir" value={d.guests || ''} onChange={(e) => up({ guests: +e.target.value })} /></Field>
                  <Field label="Local" className="sm:col-span-2"><Input placeholder="São Paulo - SP" value={d.place} onChange={(e) => up({ place: e.target.value })} /></Field>
                </>
              )}
              {(isFrozenQuote || isKitchen) && <Field label="Data de entrega *" error={errs.delivery}><Input type="date" value={d.delivery ?? ''} onChange={(e) => up({ delivery: e.target.value })} invalid={!!errs.delivery} /></Field>}
              {d.kind === 'recibo' && (
                <>
                  <Field label="Nº da fatura"><Input value={d.docNo ?? ''} onChange={(e) => up({ docNo: e.target.value })} /></Field>
                  {isFrozenBill
                    ? <Field label="Data de entrega *" error={errs.delivery}><Input type="date" value={d.delivery ?? ''} onChange={(e) => up({ delivery: e.target.value })} invalid={!!errs.delivery} /></Field>
                    : <Field label={d.date ? `Data do evento · ${fmtWeekday(d.date)}` : 'Data do evento'}><Input type="date" value={d.date} onChange={(e) => up({ date: e.target.value })} /></Field>}
                  <Field label="Data da fatura"><Input type="date" value={d.issued || d.updated} onChange={(e) => up({ issued: e.target.value })} /></Field>
                </>
              )}
            </div>
          </Section>

          {((d.kind === 'orcamento' && !isFrozenQuote) || d.promo) && (
            <Section title="Carta de apresentação" sub={d.intro.trim() ? `${d.greeting || 'Prezado(a)'} · sai sozinha na 1ª página` : 'Sem carta'}>
              <LetterPicker d={d} up={up} />
              <div className="grid sm:grid-cols-[10rem_1fr] gap-4">
                <Field label="Saudação"><Select value={d.greeting ?? 'Prezado(a)'} onChange={(e) => up({ greeting: e.target.value })}>{['Prezado(a)', 'Prezada Sra.', 'Prezado Sr.', 'Prezados'].map((g) => <option key={g}>{g}</option>)}</Select></Field>
                <p className="text-xs text-ink-soft self-end pb-2">Palavras entre **asteriscos** saem em negrito.{d.promo ? ' Deixe em branco para não ter carta.' : ''}</p>
              </div>
              <Field label="Carta"><Textarea rows={10} value={d.intro} onChange={(e) => up({ intro: e.target.value })} /></Field>
            </Section>
          )}

          {((d.kind === 'orcamento' && !isFrozenQuote) || d.promo) && d.intro.trim() && (
            <Section title="Fotos da proposta" sub={(d.photos ?? []).some(Boolean) ? 'Fotos trocadas' : 'Fotos padrão'}>
              <PhotoSlots d={d} up={up} />
            </Section>
          )}

          {((d.kind === 'orcamento' && !isFrozenQuote) || d.kind === 'cardapio' || isKitchenEv) && (
            <Section title="Menu" sub={`${menuCount} ${menuCount === 1 ? 'prato' : 'pratos'}${(d.merge ?? []).length ? ' · grupos unificados' : ''}`} plain>
              <MenuPicker promo={!!d.promo} sel={d.sel ?? {}} onChange={(sel) => up({ sel })} />
              {!d.promo && <div className="mt-3"><MergePicker d={d} up={up} /></div>}
            </Section>
          )}

          {((d.kind === 'orcamento' && !isFrozenQuote) || d.kind === 'cardapio' || isKitchenEv) && (
            <Section title="Bebidas" sub={toLines(d.drinks).join(', ') || 'Nenhuma'}>{pick('drinks', DRINK_OPTIONS, 'Nova bebida…')}</Section>
          )}
          {((d.kind === 'orcamento' && !isFrozenQuote) || d.promo) && (
            <>
              <Section title="Staff" sub={toLines(d.staff).join(', ')}>
                {pick('staff', STAFF_OPTIONS, 'Nova função…')}
              </Section>
              <Section title="Equipamentos" sub={toLines(d.equip).join(', ') || 'Nenhum'}>{pick('equip', EQUIP_OPTIONS, 'Novo equipamento…')}</Section>
            </>
          )}

          {isKitchenEv && (
            <>
              <Section title="Equipamentos" sub={toLines(d.equip).join(', ') || 'Nenhum'}>{pick('equip', EQUIP_OPTIONS, 'Novo equipamento…')}</Section>
              <Section title="Observações para a cozinha" sub={d.kobs?.trim() || 'Nenhuma'}>
                <Field label="Uma por linha"><Textarea rows={3} placeholder="Ex.: 3 convidados veganos, servir sobremesa às 22h" value={d.kobs ?? ''} onChange={(e) => up({ kobs: e.target.value })} /></Field>
              </Section>
            </>
          )}

          {d.kind === 'orcamento' && !isFrozenQuote && (
            <Section title="Valores" sub={`${d.priceMode === 'total' ? 'valor total' : `${brl(d.pricePP ?? 0)} por pessoa`} · total ${brl(proposalTotal(d))}`} alert={!!errs.pricePP}>
              <div><p className="label">Como cobrar</p><Seg label="Como cobrar" value={d.priceMode ?? 'pessoa'} onChange={(priceMode) => up({ priceMode, ...(priceMode === 'total' && !d.totalValue && d.pricePP && d.guests ? { totalValue: Math.round(d.pricePP * d.guests * 100) / 100 } : {}), ...(priceMode === 'pessoa' && !d.pricePP && d.totalValue && d.guests ? { pricePP: perPerson({ ...d, priceMode: 'total' }) } : {}) })} items={[{ id: 'pessoa', label: 'Valor por pessoa' }, { id: 'total', label: 'Valor total' }]} /></div>
              <div className="grid sm:grid-cols-3 gap-4">
                {d.priceMode === 'total'
                  ? <Field label="Valor total do buffet (R$) *" error={errs.pricePP}><Input type="number" min={0} step="0.01" value={d.totalValue || ''} onChange={(e) => up({ totalValue: +e.target.value })} invalid={!!errs.pricePP} /></Field>
                  : <Field label="Valor por pessoa (R$) *" error={errs.pricePP}><Input type="number" min={0} step="0.01" value={d.pricePP || ''} onChange={(e) => up({ pricePP: +e.target.value })} invalid={!!errs.pricePP} /></Field>}
                <Field label="Serviço mínimo (pessoas)"><Input type="number" min={0} value={d.minGuests || ''} onChange={(e) => up({ minGuests: +e.target.value })} /></Field>
                <Field label="Validade (dias)"><Input type="number" min={1} value={d.validity} onChange={(e) => up({ validity: +e.target.value })} /></Field>
              </div>
              {d.priceMode === 'total' && perPerson(d) > 0 && <p className="text-xs text-ink-soft">Equivale a {brl(perPerson(d))} por pessoa com {d.guests} convidados.</p>}
              <div><p className="label">Adicionais (opcional)</p>{linesEditor}</div>
              <div className="rounded-2xl bg-wine-50 p-4 text-sm flex flex-wrap justify-between gap-2">
                <span>Total <b className="font-display text-lg text-wine">{brl(proposalTotal(d))}</b></span>
                <span className="text-ink-soft">50% no aceite {brl(proposalTotal(d) / 2)} · 50% ao término {brl(proposalTotal(d) / 2)}</span>
              </div>
            </Section>
          )}

          {d.kind === 'orcamento' && !isFrozenQuote && (
            <Section title="Observações" sub={`${toLines(d.obs).length} observações${d.kobs?.trim() ? ' · com obs. para a cozinha' : ''}`}>
              <div><p className="label">Observações da proposta (numeradas sozinhas)</p><OptionPicker wide options={PROPOSAL_OBS} custom={L.lib.obs} value={toLines(d.obs)} onChange={(v) => up({ obs: v.join('\n') })} onSave={(t) => L.save('obs', t)} onForget={(t) => L.forget('obs', t)} placeholder="Nova observação…" /></div>
              <Field label="Observações para a cozinha (só saem na versão cozinha)"><Textarea rows={3} placeholder="Ex.: 3 convidados veganos, servir sobremesa às 22h" value={d.kobs ?? ''} onChange={(e) => up({ kobs: e.target.value })} /></Field>
            </Section>
          )}
          {d.kind === 'cardapio' && (
            <Section title="Observação" sub={d.obs.trim() || 'Nenhuma'}>
              <Field label={d.promo ? 'Sai no fim do cardápio' : 'Observação'}><Textarea value={d.obs} onChange={(e) => up({ obs: e.target.value })} /></Field>
            </Section>
          )}

          {isFrozenQuote && (
            <Section title="Itens e valores" sub={`Total ${brl(total)}`} alert={!!errs.lines}>
              <div><p className="label">Itens do orçamento <b className="text-[var(--danger)]" title="Obrigatório">*</b> (quantidade 1 mostra só o valor)</p>{linesEditor}</div>
              <div className="rounded-2xl bg-[#EDF2FA] text-[#143766] p-4 text-sm flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-48">Orçamento de pratos congelados sai em <b>azul</b>. Ingredientes (nota fiscal), entrega e embalagens são cobrados do cliente.</span>
                <button className="btn btn-sm bg-[#1F4E8C] text-white" onClick={() => up({ lines: [...d.lines.filter((l) => l.desc.trim()), ...frozenLines().slice(1).filter((f) => !d.lines.some((l) => l.desc === f.desc))], obs: d.obs.includes('nota fiscal') ? d.obs : [d.obs, FROZEN_NOTE].filter(Boolean).join('\n') })}>Incluir ingredientes, entrega e embalagens</button>
              </div>
              <Field label="Validade (dias)"><Input type="number" min={1} value={d.validity} onChange={(e) => up({ validity: +e.target.value })} /></Field>
              <Field label="Observação"><Textarea value={d.obs} onChange={(e) => up({ obs: e.target.value })} /></Field>
            </Section>
          )}

          {(isFrozenQuote || isKitchen) && (
            <Section title={isKitchen ? 'Pratos para a cozinha' : 'Pratos escolhidos'} sub={`${d.plan || 'Sem diária'} · ${(d.dishes ?? []).reduce((a, x) => a + x.qty, 0)} pratos`}>
              <Field label="Diária"><Select value={d.plan ?? ''} onChange={(e) => up({ plan: e.target.value || undefined })}><option value="">Escolha…</option>{FROZEN_PLANS.map((p) => <option key={p.id} value={p.name}>{p.name} · {p.dishes} pratos</option>)}</Select></Field>
              <FrozenPicker dishes={d.dishes ?? []} onChange={(dishes) => up({ dishes })} />
              {isKitchen && <Field label="Observações para a cozinha"><Textarea rows={2} placeholder="Ex.: sem cebola, porções menores de arroz" value={d.kobs ?? ''} onChange={(e) => up({ kobs: e.target.value })} /></Field>}
            </Section>
          )}

          {d.kind === 'recibo' && (() => {
            const t = invoiceTotals(d)
            return (
              <>
                <Section title="Itens e valores" sub={`Total a pagar ${brl(t.due)}`} alert={!!errs.lines}>
                  {!isFrozenBill && d.lines.length > 0 && (
                    <div><p className="label">Valor do serviço (primeiro item)</p>
                      <Seg label="Valor do serviço" value={d.priceMode ?? (d.lines[0].qty > 1 ? 'pessoa' : 'total')} onChange={(m) => {
                        const l0 = d.lines[0]
                        const tot = Math.round(l0.qty * l0.unit * 100) / 100
                        const g = d.guests || 0
                        up({ priceMode: m, lines: [m === 'total' ? { ...l0, qty: 1, unit: tot } : g > 0 ? { ...l0, qty: g, unit: Math.round((tot / g) * 100) / 100 } : l0, ...d.lines.slice(1)] })
                      }} items={[{ id: 'pessoa', label: 'Valor por pessoa' }, { id: 'total', label: 'Valor total' }]} />
                      <p className="text-xs text-ink-soft mt-1">{(d.priceMode ?? (d.lines[0].qty > 1 ? 'pessoa' : 'total')) === 'pessoa' ? 'Preencha o valor por pessoa e a quantidade de pessoas no primeiro item.' : 'Preencha o valor total no primeiro item (quantidade 1).'}</p>
                    </div>
                  )}
                  <div><p className="label">Itens cobrados <b className="text-[var(--danger)]" title="Obrigatório">*</b> (quantidade 1 mostra só o valor)</p>{linesEditor}</div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="Fatura">
                      <Select value={d.advance?.kind ?? ''} onChange={(e) => up({ advance: e.target.value ? { kind: e.target.value as 'pct' | 'valor', value: d.advance?.value ?? (e.target.value === 'pct' ? 50 : 0) } : undefined })}>
                        <option value="">Valor total</option><option value="pct">Adiantamento em % do total</option><option value="valor">Adiantamento em R$</option>
                      </Select>
                    </Field>
                    {d.advance && <Field label={d.advance.kind === 'pct' ? 'Porcentagem do adiantamento (%)' : 'Valor do adiantamento (R$)'}><Input type="number" min={0} max={d.advance.kind === 'pct' ? 100 : undefined} step="0.01" value={d.advance.value || ''} onChange={(e) => up({ advance: { kind: d.advance!.kind, value: +e.target.value } })} /></Field>}
                  </div>
                  <Field label="Já pago pelo cliente (R$)"><Input type="number" min={0} step="0.01" value={d.paidBefore || ''} onChange={(e) => up({ paidBefore: +e.target.value })} /></Field>
                  {isFrozenBill && (
                    <div className="rounded-2xl bg-[#EDF2FA] text-[#143766] p-4 text-sm flex flex-wrap items-center gap-3">
                      <span className="flex-1 min-w-48">Fatura de pratos congelados sai em <b>azul</b>. Ingredientes (nota fiscal), entrega e embalagens são cobrados do cliente.</span>
                      <button className="btn btn-sm bg-[#1F4E8C] text-white" onClick={() => up({ lines: [...d.lines.filter((l) => l.desc.trim()), ...frozenLines().slice(1).filter((f) => !d.lines.some((l) => l.desc === f.desc))], obs: d.obs.includes('nota fiscal') ? d.obs : [d.obs, FROZEN_NOTE].filter(Boolean).join('\n') })}>Incluir ingredientes, entrega e embalagens</button>
                    </div>
                  )}
                  <div className={`rounded-2xl ${isFrozenBill ? 'bg-[#1F4E8C]' : 'bg-wine'} text-white p-4 flex flex-wrap justify-between items-center gap-2`}>
                    <span className="text-sm text-white/80">Subtotal {brl(t.subtotal)}{t.paid ? ` · já pago ${brl(t.paid)}` : ''}</span>
                    <span>{t.adv ? 'Adiantamento a pagar' : 'Total a pagar'} <b className="font-display text-xl">{brl(t.due)}</b></span>
                    <span className="basis-full text-xs text-white/75">{t.due ? extenso(t.due) : ''}{t.adv ? ` · saldo restante ${brl(t.balance)}` : ''}</span>
                  </div>
                </Section>
                <Section title="Pagamento e observação" sub={db.settings.banks.find((b) => b.id === (d.bankId ?? db.settings.defaultBank))?.label || 'Conta para pagamento'}>
                  <Field label="Conta para pagamento">
                    {db.settings.banks.length
                      ? <Select value={d.bankId ?? db.settings.defaultBank ?? ''} onChange={(e) => up({ bankId: e.target.value })}>{db.settings.banks.map((b) => <option key={b.id} value={b.id}>{b.label || b.bank} · {b.holder}</option>)}</Select>
                      : <p className="text-sm text-ink-soft">Nenhuma conta cadastrada. Cadastre em <b>Dados da empresa &gt; Contas bancárias</b>, no menu lateral.</p>}
                  </Field>
                  <Field label="Observação"><Textarea value={d.obs} onChange={(e) => up({ obs: e.target.value })} /></Field>
                </Section>
              </>
            )
          })()}

          {d.kind === 'contrato' && (
            <>
              <Section title="Contratante" sub={party.name || 'Nome, CPF e endereço'} alert={!!(errs.pName || errs.pCpf || errs.pAddress)}>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Nome completo *" error={errs.pName} className="sm:col-span-2"><Input value={party.name} onChange={(e) => upParty({ name: e.target.value })} invalid={!!errs.pName} /></Field>
                  <Field label="Nacionalidade"><Input value={party.nationality} onChange={(e) => upParty({ nationality: e.target.value })} /></Field>
                  <Field label="Estado civil"><Input value={party.civil} onChange={(e) => upParty({ civil: e.target.value })} /></Field>
                  <Field label="Profissão"><Input value={party.job} onChange={(e) => upParty({ job: e.target.value })} /></Field>
                  <Field label="CPF *" error={errs.pCpf}><Input value={party.cpf} onChange={(e) => upParty({ cpf: e.target.value })} invalid={!!errs.pCpf} /></Field>
                  <Field label="RG"><Input value={party.rg} onChange={(e) => upParty({ rg: e.target.value })} /></Field>
                  <Field label="Endereço completo *" error={errs.pAddress} className="sm:col-span-2"><Input value={party.address} onChange={(e) => upParty({ address: e.target.value })} invalid={!!errs.pAddress} /></Field>
                </div>
                <p className="text-xs text-ink-soft">A qualificação da contratada (nome, CPF e endereço da Chef) fica em <b>Dados da empresa</b>.</p>
              </Section>
              <Section title="Valor" sub={`${brl(d.pricePP ?? 0)} por pessoa · total ${brl((d.pricePP ?? 0) * (d.guests || 0))}`} alert={!!errs.cPrice}>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Valor por pessoa (R$) *" error={errs.cPrice}><Input type="number" min={0} step="0.01" value={d.pricePP || ''} onChange={(e) => up({ pricePP: +e.target.value })} invalid={!!errs.cPrice} /></Field>
                  <Field label="Nº de convidados"><Input type="number" min={0} placeholder="A definir" value={d.guests || ''} onChange={(e) => up({ guests: +e.target.value })} /></Field>
                </div>
                <div className="rounded-2xl bg-wine-50 p-4 text-sm flex flex-wrap justify-between gap-2">
                  <span>Valor total do contrato <b className="font-display text-lg text-wine">{brl((d.pricePP ?? 0) * (d.guests || 0))}</b></span>
                  <span className="text-ink-soft">{d.guests || 0} pessoas × {brl(d.pricePP ?? 0)} · 50% no aceite {brl(((d.pricePP ?? 0) * (d.guests || 0)) / 2)}</span>
                </div>
                <p className="text-xs text-ink-soft">O valor total e as cláusulas de valor e pagamento são atualizados sozinhos quando você muda o valor por pessoa ou o número de convidados (cláusulas que você reescreveu à mão ficam como estão).</p>
              </Section>
              <Section title="Cláusulas" sub={`${(d.clauses ?? []).length} cláusulas`}>
                <p className="text-xs text-ink-soft">Data, local, horário, convidados e valor são atualizados sozinhos nas cláusulas padrão. Se você reescreveu uma cláusula à mão e quer os dados novos nela, use “Restaurar cláusulas padrão”.</p>
                <ClauseEditor clauses={d.clauses ?? []} onChange={(clauses) => up({ clauses })} onReset={() => up({ clauses: contractClauses(d) })} />
              </Section>
            </>
          )}

          <Section title="Cores do documento" sub={d.headColor || d.footColor ? 'Cores só deste documento' : 'Usa as cores das Configurações'}>
            <div className="space-y-4">
              <div><p className="label">Cabeçalho</p><ColorPick label="Cor do cabeçalho" value={d.headColor ?? ''} fallback={db.settings.headColor || '#8A1A24'} auto="Das Configurações" onChange={(headColor) => up({ headColor })} /></div>
              <div><p className="label">Rodapé</p><ColorPick label="Cor do rodapé" value={d.footColor ?? ''} fallback={db.settings.footColor || '#231A1D'} auto="Das Configurações" onChange={(footColor) => up({ footColor })} /></div>
            </div>
          </Section>
        </div>

        <div className={`xl:sticky xl:top-6 ${pane === 'editar' ? 'hidden xl:block' : ''}`}>
          {hasKitchen && <div className="mb-3"><Tabs value={variant} onChange={setVariant} items={[{ id: 'cliente', label: 'Versão do cliente' }, { id: 'cozinha', label: 'Versão cozinha' }]} /></div>}
          <div className="flex flex-wrap items-center gap-1.5 mb-2 text-sm" role="toolbar" aria-label="Visualização do documento">
            <span className="text-ink-soft mr-1">Zoom</span>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} disabled={zoom <= 0.5} aria-label="Diminuir o zoom"><ZoomOut size={16} /></button>
            <button className="btn btn-ghost btn-sm min-w-16 tabular-nums" onClick={() => setZoom(1)} title="Ajustar à largura">{zoom === 1 ? 'Ajustado' : `${Math.round(zoom * 100)}%`}</button>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))} disabled={zoom >= 2} aria-label="Aumentar o zoom"><ZoomIn size={16} /></button>
            <span className="ml-auto text-xs text-ink-soft hidden sm:inline">Folha A4</span>
          </div>
          <div className="xl:max-h-[calc(100dvh-9.5rem)] xl:overflow-y-auto rounded-2xl"><Preview html={html} zoom={zoom} /></div>
          <p className="text-xs text-ink-soft mt-2">“Baixar PDF” salva o arquivo direto, igual a esta pré-visualização. “Imprimir” abre a impressão do navegador (papel A4, margens “Nenhuma”).</p>
        </div>
      </div>
    </div>
  )
}
