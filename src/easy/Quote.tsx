import { useMemo, useState } from 'react'
import { Check, ChevronDown, FileEdit, Minus, Pencil, Plus, Printer, ChefHat, MessageCircle, Receipt as ReceiptIcon, ThumbsUp } from 'lucide-react'
import { EVENT_MENUS } from '@/lib/catalog'
import { eventCatalog } from '@/lib/library'
import { renderDoc } from '@/lib/docs'
import { phoneOf, sameName, waTo } from '@/lib/phone'
import { defaultOrcamento, useDB, type Doc } from '@/lib/store'
import { autoMinGuests } from '@/lib/templates'
import { EQUIP_OPTIONS, proposalTotal } from '@/lib/templates'
import { docEditorOpts, useWebEditor } from '@/components/WebEditor'
import { brl, fmtDateWd, fmtWeekday, printHtml, TODAY, uid } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import { baseMenu, type Sel } from './menus'
import { Big, Box, cap, Choice, handoff, inputCls, num, Q } from './ui'

const TOTAL_LINE = 'Valor total do evento'

/** Situação do orçamento em palavras simples */
const STATUS: Record<string, { text: string; cls: string }> = {
  aberta: { text: 'Esperando resposta', cls: 'bg-cream-2 text-ink' },
  fechada: { text: 'Cliente fechou', cls: 'bg-[var(--ok-bg)] text-ok' },
  recusada: { text: 'Não fechou', cls: 'bg-cream-2 text-ink-soft' },
}
function StatusTag({ s }: { s?: string }) {
  const t = STATUS[s ?? 'aberta'] ?? STATUS.aberta
  return <span className={`inline-block rounded-full px-3 py-1 text-base font-semibold ${t.cls}`}>{t.text}</span>
}
const sendText = (d: Doc) => `Olá, ${(d.client || '').split(' ')[0]}! Tudo bem? Aqui é a Chef Edna. Preparei o orçamento${d.eventType ? ` do seu ${d.eventType.toLowerCase()}` : ''}${d.date ? ` para ${fmtDateWd(d.date)}` : ''}, no valor de ${brl(proposalTotal(d))}. Já te envio o PDF. Qualquer dúvida é só falar!`

/** Marca o orçamento como fechado (o app cria o evento na agenda e no financeiro) ou como não fechado */
function useSetStatus() {
  const { set } = useDB()
  return (id: string, status: 'aberta' | 'fechada' | 'recusada') => set((s) => ({ ...s, docs: s.docs.map((x) => (x.id === id ? { ...x, status, updated: TODAY } : x)) }))
}

export default function Quote({ onBack }: { onBack: () => void }) {
  const { db } = useDB()
  const [edit, setEdit] = useState<Doc | 'novo' | null>(null)
  const [done, setDone] = useState<Doc | null>(null)
  const setStatus = useSetStatus()
  const [filter, setFilter] = useState<'todos' | 'aberta' | 'fechada'>('todos')
  if (done) return <Done d={done} onNew={() => { setDone(null); setEdit('novo') }} onBack={onBack} onEdit={() => { setEdit(done); setDone(null) }} />
  if (edit) return <Form doc={edit === 'novo' ? null : edit} onCancel={() => setEdit(null)} onSaved={(d) => { setEdit(null); setDone(d) }} />
  const all = db.docs.filter((d) => d.kind === 'orcamento' && !d.promo && !d.done)
  const list = all.filter((d) => filter === 'todos' || (d.status ?? 'aberta') === filter).sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 20)
  const fazerFatura = (d: Doc) => { handoff.quoteId = d.id; window.location.hash = '#/facil/recibo' }
  return (
    <div className="space-y-5">
      <Big onClick={() => setEdit('novo')} icon={<Plus size={26} />}>Novo orçamento</Big>
      {all.length > 0 && (
        <>
          <h2 className="text-2xl font-display pt-2">Orçamentos feitos</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Filtrar orçamentos">
            <Choice on={filter === 'todos'} onClick={() => setFilter('todos')}>Todos</Choice>
            <Choice on={filter === 'aberta'} onClick={() => setFilter('aberta')}>Esperando</Choice>
            <Choice on={filter === 'fechada'} onClick={() => setFilter('fechada')}>Fechados</Choice>
          </div>
        </>
      )}
      {list.length === 0 && all.length > 0 && <p className="text-xl text-ink-soft">Nenhum orçamento nesta lista.</p>}
      {list.map((d) => {
        const phone = d.phone || phoneOf(db, d.client)
        const st = d.status ?? 'aberta'
        return (
          <Box key={d.id}>
            <div className="flex items-start justify-between gap-3"><p className="text-2xl font-semibold">{d.client || 'Sem nome'}</p><StatusTag s={st} /></div>
            <p className="text-lg text-ink-soft">{[d.eventType, d.date && fmtDateWd(d.date), d.guests && `${d.guests} pessoas`].filter(Boolean).join(' · ')}</p>
            <p className="text-2xl font-display text-wine mt-1">{brl(proposalTotal(d))}</p>
            {st === 'aberta' && (
              <div className="grid grid-cols-2 gap-3 mt-4">
                <Big onClick={() => setStatus(d.id, 'fechada')} icon={<ThumbsUp size={22} />}>Cliente fechou</Big>
                <Big kind="ghost" onClick={() => setStatus(d.id, 'recusada')}>Não fechou</Big>
              </div>
            )}
            {st === 'fechada' && <div className="mt-4"><Big onClick={() => fazerFatura(d)} icon={<ReceiptIcon size={22} />}>Fazer a fatura</Big></div>}
            {st === 'recusada' && <div className="mt-4"><Big kind="ghost" onClick={() => setStatus(d.id, 'aberta')}>Voltar para “esperando”</Big></div>}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Big kind="outline" onClick={() => setEdit(d)} icon={<Pencil size={22} />}>Mudar</Big>
              <Big kind="outline" onClick={() => savePdf(renderDoc(d, 'cliente', db.settings), d.title)} icon={<Printer size={22} />}>PDF</Big>
            </div>
            {phone && <a className="mt-3 w-full min-h-14 rounded-2xl border-2 border-line text-xl font-semibold flex items-center justify-center gap-2" href={waTo(phone, sendText(d))} target="_blank" rel="noopener"><MessageCircle size={22} /> Avisar no WhatsApp</a>}
          </Box>
        )
      })}
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
}

function Done({ d: saved, onNew, onBack, onEdit }: { d: Doc; onNew: () => void; onBack: () => void; onEdit: () => void }) {
  const { db, set } = useDB()
  const d = db.docs.find((x) => x.id === saved.id) ?? saved
  const ed = useWebEditor()
  return (
    <div className="space-y-4">
      {ed.node}
      <Box className="text-center">
        <span className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-[var(--ok-bg)] text-ok mb-3"><Check size={34} /></span>
        <p className="text-2xl font-display">Orçamento salvo!</p>
        <p className="text-xl mt-1">{d.client}</p>
        <p className="text-3xl font-display text-wine mt-2">{brl(proposalTotal(d))}</p>
      </Box>
      <Big onClick={() => savePdf(renderDoc(d, 'cliente', db.settings), d.title)} icon={<Printer size={24} />}>Baixar PDF</Big>
      {(d.phone || phoneOf(db, d.client)) && <a className="w-full min-h-16 rounded-2xl border-2 border-wine text-wine bg-white text-xl font-semibold flex items-center justify-center gap-3" href={waTo(d.phone || phoneOf(db, d.client), sendText(d))} target="_blank" rel="noopener"><MessageCircle size={24} /> Avisar a cliente no WhatsApp</a>}
      {(d.status ?? 'aberta') === 'aberta' && <Big kind="outline" onClick={() => set((s) => ({ ...s, docs: s.docs.map((x) => (x.id === d.id ? { ...x, status: 'fechada' as const, updated: TODAY } : x)) }))} icon={<ThumbsUp size={24} />}>A cliente já fechou</Big>}
      {d.status === 'fechada' && <p className="text-center text-xl text-ok font-semibold">Cliente fechou! Faça a fatura em “Fatura”.</p>}
      <Big kind="outline" onClick={() => printHtml(renderDoc(d, 'cliente', db.settings))} icon={<Printer size={24} />}>Imprimir</Big>
      <Big kind="outline" onClick={() => ed.open(renderDoc(d, 'cliente', db.settings), d.title, docEditorOpts(d, 'cliente', set))} icon={<FileEdit size={24} />}>Editar documento</Big>
      <Big kind="outline" onClick={() => printHtml(renderDoc(d, 'cozinha', db.settings))} icon={<ChefHat size={24} />}>Folha da cozinha</Big>
      <Big kind="ghost" onClick={onEdit} icon={<Pencil size={22} />}>Mudar este orçamento</Big>
      <Big kind="ghost" onClick={onNew} icon={<Plus size={22} />}>Fazer outro orçamento</Big>
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
}

function Form({ doc, onCancel, onSaved }: { doc: Doc | null; onCancel: () => void; onSaved: (d: Doc) => void }) {
  const { db, set } = useDB()
  const easy = db.settings.easy
  const totalLine = doc?.lines.find((l) => l.desc === TOTAL_LINE)
  const [f, setF] = useState({
    client: doc?.client ?? '', phone: doc?.phone ?? '', time: doc?.time ?? '', obs: doc?.obs ?? '', guests: doc ? String(doc.guests || '') : '', type: doc?.eventType ?? '', date: doc?.date ?? '', place: doc?.place ?? '',
    equip: (doc?.equip ?? '').split('\n').map((x) => x.trim()).filter(Boolean),
    mode: (doc && !doc.pricePP && totalLine ? 'total' : 'pp') as 'pp' | 'total', value: doc ? String((doc.pricePP || totalLine?.unit) ?? '') : '',
  })
  const [sel, setSel] = useState<Sel>(doc?.sel ?? {})
  const [showMenu, setShowMenu] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const guests = Math.max(0, Math.round(num(f.guests)))
  const total = f.mode === 'pp' ? num(f.value) * guests : num(f.value)
  const equipOpts = useMemo(() => [...new Set([...EQUIP_OPTIONS, ...db.library.equip, ...f.equip])], [db.library.equip, f.equip])

  const [obsEdited, setObsEdited] = useState(!!doc)
  // Ao escolher a cliente que já existe, o telefone vem sozinho
  const pickClient = (name: string) => up({ client: name, ...(f.phone.trim() ? {} : { phone: phoneOf(db, name) }) })
  // Observações já vêm com o texto padrão do tipo de evento, até a Chef mexer nelas
  const pickType = (t: string) => { up({ type: t, ...(obsEdited ? {} : { obs: defaultOrcamento({ type: t }, db.settings).obs ?? '' }) }); setSel(baseMenu(t, easy)) }
  const toggleDish = (cat: string, item: string) => setSel((s) => { const cur = s[cat] ?? []; return { ...s, [cat]: cur.includes(item) ? cur.filter((x) => x !== item) : [...cur, item] } })
  const toggleEquip = (e: string) => up({ equip: f.equip.includes(e) ? f.equip.filter((x) => x !== e) : [...f.equip, e] })

  const save = () => {
    const e: Record<string, string> = {}
    if (!f.client.trim()) e.client = 'Escreva o nome da cliente.'
    if (!guests && f.mode === 'pp') e.guests = 'Diga quantas pessoas.'
    if (!f.type) e.type = 'Escolha o tipo de evento.'
    if (!f.date) e.date = 'Escolha a data.'
    if (!(num(f.value) > 0)) e.value = 'Escreva o valor.'
    setErrs(e)
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('[role=alert]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); return }
    const base: Doc = doc ?? {
      id: uid('d'), kind: 'orcamento', title: '', client: '', eventType: '', date: '', time: '', place: '', guests: 0, menu: [], equip: '', lines: [], obs: '', validity: db.settings.validity || 3,
      receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY, ...defaultOrcamento({ type: f.type }, db.settings), status: 'aberta',
    }
    const others = base.lines.filter((l) => l.desc !== TOTAL_LINE)
    const saved: Doc = {
      ...base, title: `Orçamento — ${f.client.trim()}`, client: f.client.trim(), eventType: f.type, date: f.date, place: f.place.trim(), guests,
      equip: f.equip.join('\n'), sel, updated: TODAY, phone: f.phone.trim() || undefined, time: f.time, obs: f.obs, ...(!doc || !base.minGuests || base.minGuests === autoMinGuests(base.guests || 0) ? { minGuests: autoMinGuests(guests) } : {}),
      intro: (doc ? base.intro : defaultOrcamento({ type: f.type }, db.settings).intro) ?? '',
      pricePP: f.mode === 'pp' ? num(f.value) : 0,
      lines: f.mode === 'total' ? [{ desc: TOTAL_LINE, qty: 1, unit: num(f.value) }, ...others] : others,
    }
    set((s) => ({
      ...s, docs: doc ? s.docs.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...s.docs],
      clients: s.clients.some((c) => sameName(c.name, saved.client)) ? s.clients.map((c) => (sameName(c.name, saved.client) && !c.phone && saved.phone ? { ...c, phone: saved.phone } : c)) : [...s.clients, { id: uid('k'), name: saved.client, phone: saved.phone ?? '', email: '', doc: '', address: '', birthday: '', origin: 'App fácil', notes: '', created: TODAY }],
    }))
    onSaved(saved)
  }

  return (
    <div className="space-y-7">
      <Q label="1. Nome da cliente *" error={errs.client}>
        <input className={inputCls} list="easy-clients" value={f.client} onChange={(e) => pickClient(e.target.value)} placeholder="Ex.: Maria Silva" autoComplete="off" />
        <datalist id="easy-clients">{db.clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      </Q>
      <Q label="2. WhatsApp da cliente" hint="Serve para avisar a cliente com um toque. Se ela já está cadastrada, o número aparece sozinho.">
        <input className={inputCls} type="tel" inputMode="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} placeholder="(11) 99999-9999" autoComplete="off" />
      </Q>
      <Q group label={f.mode === 'pp' ? '3. Quantas pessoas? *' : '3. Quantas pessoas? (se não souber, deixe em branco)'} error={errs.guests}>
        <div className="flex gap-3">
          <button type="button" aria-label="Menos uma pessoa" className="w-16 h-14 shrink-0 rounded-2xl border-2 border-line bg-white grid place-items-center" onClick={() => up({ guests: String(Math.max(0, guests - 5)) })}><Minus size={26} /></button>
          <input className={`${inputCls} text-center font-semibold`} inputMode="numeric" value={f.guests} onChange={(e) => up({ guests: e.target.value.replace(/\D/g, '') })} placeholder="A definir" />
          <button type="button" aria-label="Mais uma pessoa" className="w-16 h-14 shrink-0 rounded-2xl border-2 border-line bg-white grid place-items-center" onClick={() => up({ guests: String(guests + 5) })}><Plus size={26} /></button>
        </div>
        <span className="block text-lg text-ink-soft mt-2">Os botões de mais e menos mudam de 5 em 5.</span>
      </Q>
      <Q group label="4. Tipo de evento *" error={errs.type}>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de evento">
          {EVENT_MENUS.map((t) => <Choice key={t} on={f.type === t} onClick={() => pickType(t)}>{t}</Choice>)}
        </div>
        {f.type && (
          <div className="mt-4 rounded-2xl bg-cream-2 p-4">
            <p className="text-lg font-semibold">Cardápio de {f.type.toLowerCase()} já pronto</p>
            <p className="text-lg text-ink-soft">{Object.values(sel).flat().length} pratos escolhidos para você.</p>
            <button type="button" className="mt-2 text-lg font-semibold text-wine underline flex items-center gap-1" onClick={() => setShowMenu((v) => !v)}>{showMenu ? 'Fechar os pratos' : 'Mudar os pratos'}<ChevronDown size={20} className={showMenu ? 'rotate-180' : ''} /></button>
            {showMenu && eventCatalog(db.library).map((c) => (
              <div key={c.cat} className="mt-4">
                <p className="text-lg font-semibold">{c.cat} <span className="font-normal text-ink-soft">(sugerido até {c.max})</span></p>
                <div className="mt-2 space-y-2">
                  {c.items.map((it) => { const on = (sel[c.cat] ?? []).includes(it); return <button key={it} type="button" role="checkbox" aria-checked={on} onClick={() => toggleDish(c.cat, it)} className={`w-full text-left rounded-xl border-2 px-3 py-3 text-lg flex gap-3 items-start ${on ? 'border-wine bg-white' : 'border-line bg-white/60'}`}><span className={`mt-0.5 w-6 h-6 shrink-0 rounded-md border-2 grid place-items-center ${on ? 'bg-wine border-wine text-white' : 'border-line'}`}>{on && <Check size={16} />}</span>{it}</button> })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Q>
      <Q label="5. Data do evento *" error={errs.date} hint={f.date ? <b className="text-wine text-2xl">{cap(fmtWeekday(f.date))}</b> : 'Depois de escolher, aparece o dia da semana.'}>
        <input type="date" className={inputCls} value={f.date} onChange={(e) => up({ date: e.target.value })} />
      </Q>
      <Q label="6. Horário do evento" hint="Se ainda não sabe, pode deixar em branco.">
        <input type="time" className={inputCls} value={f.time} onChange={(e) => up({ time: e.target.value })} />
      </Q>
      <Q label="7. Local do evento">
        <input className={inputCls} value={f.place} onChange={(e) => up({ place: e.target.value })} placeholder="São Paulo - SP" />
      </Q>
      <Q group label="8. Equipamentos (toque nos que vão)">
        <div className="space-y-3">
          {equipOpts.map((e) => { const on = f.equip.includes(e); return <button key={e} type="button" role="checkbox" aria-checked={on} onClick={() => toggleEquip(e)} className={`w-full text-left rounded-2xl border-2 px-4 py-4 text-xl flex gap-3 items-center ${on ? 'border-wine bg-wine-50' : 'border-line bg-white'}`}><span className={`w-7 h-7 shrink-0 rounded-lg border-2 grid place-items-center ${on ? 'bg-wine border-wine text-white' : 'border-line'}`}>{on && <Check size={18} />}</span>{e}</button> })}
        </div>
      </Q>
      <Q group label="9. Valor *" error={errs.value}>
        <div className="grid grid-cols-2 gap-3 mb-3" role="radiogroup" aria-label="Como cobrar">
          <Choice on={f.mode === 'pp'} onClick={() => up({ mode: 'pp' })}>Por pessoa</Choice>
          <Choice on={f.mode === 'total'} onClick={() => up({ mode: 'total' })}>Valor total</Choice>
        </div>
        <div className="relative"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink-soft">R$</span><input className={`${inputCls} pl-14`} inputMode="decimal" value={f.value} onChange={(e) => up({ value: e.target.value })} placeholder={f.mode === 'pp' ? 'Valor de cada pessoa' : 'Valor do evento inteiro'} /></div>
      </Q>
      <Q label="10. Observações para a cliente" hint="Aparecem no final do orçamento. Já vem o texto padrão; pode mudar.">
        <textarea className="w-full rounded-2xl border-2 border-line bg-white px-4 py-3 text-xl text-ink focus:outline-none focus:border-wine" rows={4} value={f.obs} onChange={(e) => { setObsEdited(true); up({ obs: e.target.value }) }} />
      </Q>
      <Box className="text-center bg-cream-2">
        <p className="text-lg text-ink-soft">{f.mode === 'pp' && guests ? `${guests} pessoas × ${brl(num(f.value))}` : 'Total do orçamento'}</p>
        <p className="text-4xl font-display text-wine">{brl(total)}</p>
      </Box>
      <div className="space-y-3">
        <Big onClick={save} icon={<Check size={26} />}>Salvar orçamento</Big>
        <Big kind="ghost" onClick={onCancel}>Voltar sem salvar</Big>
      </div>
    </div>
  )
}
