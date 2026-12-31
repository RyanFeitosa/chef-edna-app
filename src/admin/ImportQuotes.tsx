// Importar orçamentos antigos (v16): lê vários .docx/.pdf, mostra a revisão campo a campo e só salva o que a Chef confirmar
import { useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, FileText, FileUp, SkipForward, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui'
import { useDB, type Doc } from '@/lib/store'
import { fileLines } from '@/lib/quoteRead'
import { parseQuote, type Parsed } from '@/lib/quoteParse'
import { introText, quoteTitle } from '@/lib/templates'
import { EVENT_MENUS } from '@/lib/catalog'
import { TODAY, uid } from '@/lib/utils'
import { toast } from '@/lib/toast'
import { useAdminNav } from './nav'
import { blank, blankFrozen } from './Docs'
import { putPdf } from '@/lib/pdfStore'

/** Valores do formulário de revisão (tudo texto, como a pessoa digita) */
interface F {
  client: string; phone: string; eventType: string; service: 'evento' | 'congelados'; date: string; time: string; place: string; guests: string; equip: string
  priceMode: 'pessoa' | 'total'; price: string; minGuests: string; validity: string; issued: string; greeting: string
  staff: string; drinks: string; obs: string; sel: Record<string, string>; dishes: string
  /** v29: o que é o documento e como ele fica no sistema */
  kind: 'orcamento' | 'recibo'; status: 'fechada' | 'aberta' | 'recusada'; paid: boolean; docNo: string; upcoming: boolean; done: boolean; attach: boolean
}
type Status = 'pendente' | 'salvo' | 'ignorado' | 'erro'
interface Item { id: string; file: string; raw?: File; status: Status; error?: string; parsed?: Parsed; f?: F; lines?: string[]; savedDocId?: string }

const num = (s: string) => { const t = s.trim(); if (!t) return 0; const n = /,/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0 }
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const money = (n: number) => (n ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '')
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

const toForm = (p: Parsed, name = ''): F => ({
  client: p.client, phone: '', eventType: p.eventType, service: p.service, date: p.date, time: p.time, place: p.place, guests: p.guests ? String(p.guests) : '', equip: p.equip,
  priceMode: p.priceMode, price: money(p.priceMode === 'pessoa' ? p.pricePP : p.totalValue), minGuests: p.minGuests ? String(p.minGuests) : '', validity: p.validity ? String(p.validity) : '', issued: p.issued, greeting: p.greeting,
  staff: p.staff.join('\n'), drinks: p.drinks.join('\n'), obs: p.obs.join('\n'), sel: Object.fromEntries(Object.entries(p.sel).map(([k, v]) => [k, v.join('\n')])), dishes: p.dishes.join('\n'),
  kind: /fatura|recibo|invoice/i.test(name) ? 'recibo' : 'orcamento', status: 'aberta', paid: false, docNo: '', upcoming: false, done: true, attach: true,
})

/** Monta o documento no formato de orçamento do app a partir do que foi revisado */
function buildDoc(f: F, p: Parsed, db: ReturnType<typeof useDB>['db'], file?: File): Doc {
  const d = buildBase(f, p, db)
  // v29: situação, arquivo e conclusão. Documento antigo não mexe na agenda nem nos avisos, a não ser que o evento ainda vá acontecer.
  if (f.kind === 'orcamento') d.status = f.status
  d.legacy = !f.upcoming
  if (f.done) { d.done = true; d.doneAt = TODAY }
  if (f.attach && file) d.pdf = { name: file.name, size: file.size }
  return d
}
function buildBase(f: F, p: Parsed, db: ReturnType<typeof useDB>['db']): Doc {
  const guests = Math.round(num(f.guests))
  const price = num(f.price)
  if (f.kind === 'recibo') {
    const d = blank('recibo', undefined, db)
    const congelados = f.service === 'congelados'
    Object.assign(d, {
      client: f.client.trim(), phone: f.phone.trim() || undefined, title: `Fatura — ${f.client.trim() || 'cliente'}${f.docNo.trim() ? ` nº ${f.docNo.trim()}` : ''}`, docNo: f.docNo.trim() || undefined,
      service: congelados ? 'congelados' as const : 'evento' as const, eventType: f.eventType.trim(), date: f.date, place: f.place.trim(), guests, issued: f.issued || TODAY, delivery: f.date || undefined,
      lines: [{ desc: congelados ? 'Pratos congelados (fatura importada)' : `Serviço de buffet${f.eventType.trim() ? ` · ${f.eventType.trim().toLowerCase()}` : ''} (fatura importada)`, qty: 1, unit: price }],
      paidBefore: 0, advance: undefined, obs: lines(f.obs).join('\n'),
      ...(f.paid ? { received: price, receivedAt: f.issued || TODAY } : {}),
    })
    return d
  }
  const common = { client: f.client.trim(), phone: f.phone.trim() || undefined, date: f.date, time: f.time, place: f.place.trim(), guests, issued: f.issued || TODAY, validity: Math.round(num(f.validity)) || db.settings.validity || 3, obs: lines(f.obs).join('\n'), status: 'aberta' as const }
  if (f.service === 'congelados') {
    const d = blankFrozen('orcamento', db)
    const dishes = lines(f.dishes).map((name) => ({ name, qty: 1 }))
    const unit = f.priceMode === 'pessoa' ? price : price
    Object.assign(d, common, {
      title: `Orçamento — Pratos congelados — ${common.client || 'cliente'}`, delivery: f.date, dishes,
      lines: price ? [{ desc: `Pratos congelados (${dishes.length} ${dishes.length === 1 ? 'prato' : 'pratos'}${guests ? `, para ${guests} pessoas cada` : ''})`, qty: f.priceMode === 'pessoa' && guests ? guests : 1, unit }] : [],
    })
    return d
  }
  const d = blank('orcamento', undefined, db)
  const sel = Object.fromEntries(Object.entries(f.sel).map(([k, v]) => [k, lines(v)]).filter(([, v]) => (v as string[]).length))
  Object.assign(d, common, {
    eventType: f.eventType.trim(), greeting: f.greeting.trim() || db.settings.greeting || 'Prezado(a)', intro: introText(f.eventType.trim()), equip: f.equip.trim(), staff: lines(f.staff).join('\n'), drinks: lines(f.drinks).join('\n'),
    sel, merge: p.merge.length ? p.merge : undefined, priceMode: f.priceMode, pricePP: f.priceMode === 'pessoa' ? price : 0, totalValue: f.priceMode === 'total' ? price : 0, minGuests: Math.round(num(f.minGuests)) || 0,
  })
  d.title = quoteTitle(d)
  return d
}

const FIELD_FOR: Record<string, string> = { client: 'client', eventType: 'eventType', guests: 'guests', date: 'date', place: 'place', price: 'price', validity: 'validity', issued: 'issued', menu: 'sel', dishes: 'dishes', staff: 'staff' }
const LABEL: Record<string, string> = { client: 'cliente', eventType: 'tipo de evento', guests: 'convidados', date: 'data', place: 'local', price: 'valor', validity: 'validade', issued: 'data de emissão', menu: 'cardápio', dishes: 'pratos', staff: 'equipe (staff)' }

export default function ImportQuotes() {
  const { db, set } = useDB()
  const { go } = useAdminNav()
  const [items, setItems] = useState<Item[]>([])
  const [cur, setCur] = useState(0)
  const [busy, setBusy] = useState('')
  const [addClient, setAddClient] = useState(true)
  const [showRaw, setShowRaw] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const pick = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => /\.(docx|pdf|doc)$/i.test(f.name))
    if (!list.length) return toast('Escolha arquivos .docx ou .pdf.')
    const out: Item[] = []
    for (let i = 0; i < list.length; i++) {
      setBusy(`Lendo ${i + 1} de ${list.length}: ${list[i].name}`)
      try {
        const ls = await fileLines(list[i])
        const p = parseQuote(ls, list[i].name)
        if (!ls.some((x) => x.trim())) throw new Error('Não achei texto neste arquivo. Se for um PDF escaneado (foto), ele não pode ser lido.')
        out.push({ id: uid('i'), file: list[i].name, raw: list[i], status: 'pendente', parsed: p, f: toForm(p, list[i].name), lines: ls })
      } catch (e) {
        out.push({ id: uid('i'), file: list[i].name, status: 'erro', error: e instanceof Error ? e.message : String(e) })
      }
    }
    setBusy('')
    setItems((x) => { const n = [...x, ...out]; setCur(x.length); return n })
  }

  const it = items[cur] as Item | undefined
  const patch = (fn: (f: F) => F) => setItems((xs) => xs.map((x, i) => (i === cur && x.f ? { ...x, f: fn(x.f) } : x)))
  const upd = <K extends keyof F>(k: K, v: F[K]) => patch((f) => ({ ...f, [k]: v }))
  const mark = (status: Status, extra?: Partial<Item>) => setItems((xs) => xs.map((x, i) => (i === cur ? { ...x, status, ...extra } : x)))
  const nextPending = (from: number, xs: Item[]) => { const k = xs.findIndex((x, i) => i > from && x.status === 'pendente'); return k >= 0 ? k : xs.findIndex((x) => x.status === 'pendente') }
  const goNext = () => { const k = nextPending(cur, items.map((x, i) => (i === cur ? { ...x, status: 'salvo' as Status } : x))); if (k >= 0) setCur(k) }

  const dup = it?.f ? db.docs.find((d) => d.kind === it.f!.kind && d.date === it.f!.date && !!it.f!.client.trim() && norm(d.client) === norm(it.f!.client)) : undefined
  const problems = (() => {
    if (!it?.f) return []
    const f = it.f
    const out: string[] = []
    if (!f.client.trim()) out.push('Informe o cliente.')
    if (f.kind === 'orcamento' && f.service === 'evento' && !f.eventType.trim()) out.push('Informe o tipo de evento.')
    if (f.kind === 'orcamento' && !f.date) out.push('Informe a data.')
    if (f.upcoming && f.kind === 'orcamento' && f.status === 'fechada' && !f.date) out.push('Informe a data do evento para ele entrar na agenda.')
    if (!num(f.price)) out.push('Informe o valor.')
    return out
  })()

  const save = (open = false) => {
    if (!it?.f || !it.parsed || problems.length) return
    const d = buildDoc(it.f, it.parsed, db, it.raw)
    if (d.pdf && it.raw) putPdf(d.id, it.raw).catch(() => toast('Não consegui guardar o PDF neste aparelho; o registro foi salvo sem ele.', 'info'))
    const cats = it.f.kind === 'orcamento' && it.f.service === 'evento' ? it.parsed.newCats.filter((c) => (d.sel?.[c] ?? []).length && !(db.library.cats ?? []).some((x) => x.cat === c)) : []
    set((s) => ({
      ...s,
      docs: [d, ...s.docs],
      library: cats.length ? { ...s.library, cats: [...(s.library.cats ?? []), ...cats.map((cat) => ({ cat, max: 20 }))] } : s.library,
      clients: addClient && d.client && !s.clients.some((c) => norm(c.name) === norm(d.client))
        ? [{ id: uid('c'), name: d.client, phone: d.phone ?? '', email: '', doc: '', address: d.place, birthday: '', origin: 'Orçamento importado', notes: '', created: TODAY }, ...s.clients]
        : s.clients,
    }))
    mark('salvo', { savedDocId: d.id })
    toast(`${d.kind === 'recibo' ? 'Fatura' : 'Orçamento'} de ${d.client} salv${d.kind === 'recibo' ? 'a' : 'o'}.`)
    if (open) go('docs', { docId: d.id }); else goNext()
  }
  const skip = () => { mark('ignorado'); const k = nextPending(cur, items.map((x, i) => (i === cur ? { ...x, status: 'ignorado' as Status } : x))); if (k >= 0) setCur(k) }

  const left = items.filter((x) => x.status === 'pendente').length
  const flagMsg = (k: string) => it?.parsed?.flags[k]
  const missing = (k: string) => it?.parsed?.missing.includes(Object.keys(FIELD_FOR).find((m) => FIELD_FOR[m] === k) ?? '__') && !((it.f as unknown as Record<string, string>)[k] ?? '').toString().trim()
  const Note = ({ k }: { k: string }) => {
    const m = flagMsg(k)
    const miss = missing(k)
    if (!m && !miss) return null
    return <span className="flex items-start gap-1.5 text-[.78rem] text-[#8a5d06] dark:text-[var(--hl)] mt-1"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{m ?? 'Não encontrei no documento. Preencha ou deixe em branco.'}</span>
  }
  const cls = (k: string) => `input ${flagMsg(k) || missing(k) ? '!border-[var(--hl)] !bg-[color-mix(in_srgb,var(--hl)_12%,var(--surface))]' : ''}`
  const L = (label: string, k: string, body: React.ReactNode, wide = false) => <label className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="label">{label}</span>{body}<Note k={k} /></label>

  return (
    <div className="space-y-4">
      <section className="card p-5 sm:p-6">
        <h2 className="text-lg">Importar orçamentos e faturas antigos</h2>
        <p className="text-sm text-ink-soft mt-0.5">Escolha vários arquivos Word (.docx) ou PDF de orçamentos (propostas) e de faturas. O app lê cliente, tipo de evento, data, local, convidados, cardápio, valores e observações, mostra tudo para você conferir e só salva o que você confirmar. Para cada documento você diz se o orçamento está fechado ou em aberto, se a fatura já foi recebida e se ele já está concluído (fica só em Arquivos). O PDF original pode ficar guardado neste aparelho. Os arquivos são lidos aqui e não são enviados para a internet.</p>
        <div
          className="mt-4 rounded-2xl border-2 border-dashed border-line p-6 text-center cursor-pointer hover:border-wine hover:bg-wine-50 transition-colors"
          onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files) }}
          role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click() }} aria-label="Escolher arquivos para importar">
          <Upload className="mx-auto text-wine" size={26} />
          <b className="block mt-2 font-medium">Toque para escolher os arquivos ou solte aqui</b>
          <span className="text-sm text-ink-soft">.docx (melhor resultado) e .pdf (melhor esforço). Pode escolher vários de uma vez.</span>
          <input ref={input} type="file" multiple accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { if (e.target.files?.length) void pick(e.target.files); e.target.value = '' }} />
        </div>
        {busy && <p className="mt-3 text-sm text-ink-soft" role="status">{busy}…</p>}
        <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={addClient} onChange={(e) => setAddClient(e.target.checked)} /> Cadastrar o cliente em Clientes quando ainda não existir</label>
      </section>

      {items.length > 0 && (
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-base">{left ? `${left} para revisar` : 'Tudo revisado'} · {items.length} {items.length === 1 ? 'arquivo' : 'arquivos'}</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => { setItems([]); setCur(0) }}>Limpar a lista</button>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Arquivos lidos">
            {items.map((x, i) => (
              <li key={x.id}>
                <button onClick={() => setCur(i)} aria-current={i === cur} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm max-w-[18rem] ${i === cur ? 'border-wine bg-wine-50' : 'border-line hover:bg-cream-2'}`}>
                  <FileText size={14} className="shrink-0" /><span className="truncate">{x.file.replace(/\.(docx|pdf)$/i, '')}</span>
                  <Badge tone={x.status === 'salvo' ? 'ok' : x.status === 'erro' ? 'bad' : x.status === 'ignorado' ? 'neutral' : 'warn'}>{x.status === 'pendente' ? (x.parsed && (Object.keys(x.parsed.flags).length || x.parsed.missing.length) ? 'conferir' : 'revisar') : x.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {it?.status === 'erro' && (
        <section className="card p-5 sm:p-6 border-[var(--danger-line)]">
          <b className="flex items-center gap-2"><AlertTriangle size={18} className="text-[var(--danger)]" /> Não consegui ler {it.file}</b>
          <p className="text-sm text-ink-soft mt-1">{it.error}</p>
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => { setItems((xs) => xs.filter((_, i) => i !== cur)); setCur(0) }}><Trash2 size={14} /> Tirar da lista</button>
        </section>
      )}

      {it?.f && it.parsed && (
        <section className="card p-5 sm:p-6" aria-label={`Revisão de ${it.file}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[.14em] text-ink-soft">Revisão {cur + 1} de {items.length}</p>
              <h3 className="text-xl mt-0.5 break-words">{it.file}</h3>
            </div>
            {it.status !== 'pendente' && <Badge tone={it.status === 'salvo' ? 'ok' : 'neutral'}>{it.status === 'salvo' ? 'Já salvo' : 'Ignorado'}</Badge>}
          </div>
          {it.parsed.notes.map((n) => <p key={n} className="notice-warn mt-3 text-sm rounded-xl border p-3">{n}</p>)}
          {dup && <p className="notice-warn mt-3 text-sm rounded-xl border p-3">Já existe um orçamento de {dup.client} nesta data ({dup.title}). Se salvar, ficam dois.</p>}
          {it.status === 'pendente' || it.status === 'ignorado' ? (
            <>
              <div className="mt-5 rounded-2xl border border-line bg-cream-2/50 p-4 grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <span className="label">O que é este documento?</span>
                  <div className="inline-flex rounded-full border border-line p-0.5" role="group" aria-label="Tipo de documento">
                    {([['orcamento', 'Orçamento / proposta'], ['recibo', 'Fatura']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={it.f!.kind === k} onClick={() => upd('kind', k)} className={`touch-44 px-4 py-1.5 rounded-full text-sm ${it.f!.kind === k ? 'bg-wine text-white' : 'text-ink-soft'}`}>{l}</button>)}
                  </div>
                </div>
                {it.f.kind === 'orcamento'
                  ? <label className="block"><span className="label">Situação do orçamento</span><select className="input" value={it.f.status} onChange={(e) => upd('status', e.target.value as F['status'])}><option value="fechada">Fechado (o cliente aprovou)</option><option value="aberta">Em aberto</option><option value="recusada">Não fechou</option></select></label>
                  : <><label className="block"><span className="label">Número da fatura</span><input className="input" value={it.f.docNo} onChange={(e) => upd('docNo', e.target.value)} placeholder="Como está no PDF" /></label>
                    <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={it.f.paid} onChange={(e) => upd('paid', e.target.checked)} /> Esta fatura já foi recebida (não vai aparecer como “a receber”)</label></>}
                <label className="flex items-start gap-2 text-sm sm:col-span-2"><input className="mt-1" type="checkbox" checked={it.f.upcoming} onChange={(e) => upd('upcoming', e.target.checked)} /><span>O evento <b>ainda vai acontecer</b>: usa as regras normais do app (entra na agenda e no financeiro, gera avisos). Deixe desmarcado para documentos antigos, só para guardar o registro.</span></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={it.f.done} onChange={(e) => upd('done', e.target.checked)} /> Já concluído (fica só em Arquivos)</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={it.f.attach} onChange={(e) => upd('attach', e.target.checked)} /> Guardar o arquivo original (PDF) neste aparelho</label>
              </div>
              <div className="mt-5 grid sm:grid-cols-2 gap-4">
                {L('Cliente *', 'client', <input className={cls('client')} value={it.f.client} onChange={(e) => upd('client', e.target.value)} />)}
                {L('Telefone (para o WhatsApp)', 'phone', <input className="input" inputMode="tel" value={it.f.phone} onChange={(e) => upd('phone', e.target.value)} placeholder="Não vem nos documentos antigos" />)}
                <div className="sm:col-span-2">
                  <span className="label">Serviço</span>
                  <div className="inline-flex rounded-full border border-line p-0.5" role="group" aria-label="Serviço">
                    {([['evento', 'Evento'], ['congelados', 'Pratos congelados']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={it.f!.service === k} onClick={() => upd('service', k)} className={`touch-44 px-4 py-1.5 rounded-full text-sm ${it.f!.service === k ? 'bg-wine text-white' : 'text-ink-soft'}`}>{l}</button>)}
                  </div>
                  <Note k="service" />
                </div>
                {it.f.service === 'evento' && L(it.f.kind === 'recibo' ? 'Tipo de evento' : 'Tipo de evento *', 'eventType', <><input className={cls('eventType')} list="imp-tipos" value={it.f.eventType} onChange={(e) => upd('eventType', e.target.value)} /><datalist id="imp-tipos">{[...EVENT_MENUS, ...(db.eventTypes ?? [])].map((t) => <option key={t} value={t} />)}</datalist></>)}
                {L(it.f.kind === 'recibo' ? 'Data do evento' : 'Data *', 'date',<input type="date" className={cls('date')} value={it.f.date} onChange={(e) => upd('date', e.target.value)} />)}
                {L('Horário', 'time', <input type="time" className={cls('time')} value={it.f.time} onChange={(e) => upd('time', e.target.value)} />)}
                {L('Convidados', 'guests', <input className={cls('guests')} inputMode="numeric" value={it.f.guests} onChange={(e) => upd('guests', e.target.value)} />)}
                {L('Local', 'place', <textarea rows={2} className={cls('place')} value={it.f.place} onChange={(e) => upd('place', e.target.value)} />, true)}
                {it.f.kind === 'orcamento' && it.f.service === 'evento' && L('Equipamentos', 'equip', <input className={cls('equip')} value={it.f.equip} onChange={(e) => upd('equip', e.target.value)} />, true)}
              </div>

              <h4 className="mt-6 mb-2 font-medium">Valores</h4>
              <div className="grid sm:grid-cols-4 gap-4">
                {it.f.kind === 'orcamento' && <label className="block"><span className="label">Como cobra</span><select className="input" value={it.f.priceMode} onChange={(e) => upd('priceMode', e.target.value as F['priceMode'])}><option value="pessoa">Por pessoa</option><option value="total">Valor total</option></select></label>}
                {L(it.f.kind === 'recibo' || it.f.priceMode === 'total' ? 'Valor total (R$) *' : 'Valor por pessoa (R$) *', 'price', <input className={cls('price')} inputMode="decimal" value={it.f.price} onChange={(e) => upd('price', e.target.value)} />)}
                {it.f.kind === 'orcamento' && it.f.service === 'evento' && L('Serviço mínimo (pessoas)', 'minGuests', <input className="input" inputMode="numeric" value={it.f.minGuests} onChange={(e) => upd('minGuests', e.target.value)} />)}
                {it.f.kind === 'orcamento' && L('Validade (dias)', 'validity', <input className={cls('validity')} inputMode="numeric" value={it.f.validity} onChange={(e) => upd('validity', e.target.value)} />)}
                {L('Emitido em', 'issued', <input type="date" className={cls('issued')} value={it.f.issued} onChange={(e) => upd('issued', e.target.value)} />)}
              </div>

              {it.f.kind === 'orcamento' && <>
              <h4 className="mt-6 mb-2 font-medium">{it.f.service === 'evento' ? 'Cardápio' : 'Pratos'} <span className="text-ink-soft font-normal text-sm">(um por linha)</span></h4>
              {it.f.service === 'evento' ? (
                <div className="grid sm:grid-cols-2 gap-4">
                  {Object.keys(it.f.sel).length === 0 && <p className="sm:col-span-2 notice-warn text-sm rounded-xl border p-3">Não encontrei pratos neste documento.</p>}
                  {Object.entries(it.f.sel).map(([cat, v]) => (
                    <label key={cat} className="block"><span className="label">{cat}{it.parsed!.newCats.includes(cat) && <i className="not-italic ml-1 text-[.7rem] text-ink-soft">(categoria nova)</i>}</span><textarea className="input" rows={Math.min(10, lines(v).length + 1)} value={v} onChange={(e) => patch((f) => ({ ...f, sel: { ...f.sel, [cat]: e.target.value } }))} /></label>
                  ))}
                </div>
              ) : L('Pratos', 'dishes', <textarea className={cls('dishes')} rows={Math.min(10, lines(it.f.dishes).length + 1)} value={it.f.dishes} onChange={(e) => upd('dishes', e.target.value)} />, true)}

              {it.f.service === 'evento' && (
                <div className="grid sm:grid-cols-3 gap-4 mt-4">
                  {L('Equipe (staff)', 'staff', <textarea className={cls('staff')} rows={Math.max(4, lines(it.f.staff).length + 1)} value={it.f.staff} onChange={(e) => upd('staff', e.target.value)} />)}
                  <label className="block"><span className="label">Bebidas</span><textarea className="input" rows={Math.max(4, lines(it.f.drinks).length + 1)} value={it.f.drinks} onChange={(e) => upd('drinks', e.target.value)} /></label>
                  <label className="block"><span className="label">Saudação</span><input className="input" value={it.f.greeting} onChange={(e) => upd('greeting', e.target.value)} placeholder="Prezado(a)" /></label>
                </div>
              )}
              </>}
              <div className="mt-4">{L('Observações', 'obs', <textarea className={cls('obs')} rows={Math.min(12, lines(it.f.obs).length + 1)} value={it.f.obs} onChange={(e) => upd('obs', e.target.value)} />, true)}</div>

              <button className="mt-5 flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink" onClick={() => setShowRaw(!showRaw)} aria-expanded={showRaw}><ChevronDown size={16} className={`transition-transform ${showRaw ? 'rotate-180' : ''}`} /> Ver o texto lido do arquivo (para comparar)</button>
              {showRaw && <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-cream-2 p-3 text-xs whitespace-pre-wrap">{(it.lines ?? []).filter((x) => x.trim()).join('\n')}</pre>}

              {problems.length > 0 && <p role="alert" className="mt-4 text-sm text-[var(--danger)]">{problems.join(' ')}</p>}
              <div className="mt-5 flex flex-wrap gap-2 items-center border-t border-line pt-4">
                <button className="btn btn-primary" disabled={problems.length > 0} onClick={() => save(false)}><Check size={17} /> {dup ? 'Salvar mesmo assim' : 'Salvar'}{left > 1 ? ' e ir para o próximo' : ''}</button>
                <button className="btn btn-ghost" disabled={problems.length > 0} onClick={() => save(true)}><FileUp size={17} /> Salvar e abrir</button>
                <button className="btn btn-ghost" onClick={skip}><SkipForward size={17} /> Pular</button>
                <button className="btn btn-ghost" onClick={() => { setItems((xs) => xs.filter((_, i) => i !== cur)); setCur(0) }}><Trash2 size={17} /> Descartar</button>
              </div>
              {it.parsed.missing.length > 0 && <p className="text-xs text-ink-soft mt-3">Não encontrei no documento: {it.parsed.missing.map((m) => LABEL[m] ?? m).join(', ')}.</p>}
            </>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {it.savedDocId && <button className="btn btn-primary" onClick={() => go('docs', { docId: it.savedDocId })}><FileUp size={17} /> Abrir o orçamento</button>}
              {left > 0 && <button className="btn btn-ghost" onClick={() => { const k = nextPending(cur, items); if (k >= 0) setCur(k) }}>Ir para o próximo</button>}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
