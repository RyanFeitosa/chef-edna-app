import { useState } from 'react'
import { Check, CheckCheck, FileEdit, MessageCircle, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { invoiceFromProposal } from '@/admin/Docs'
import { invoiceTotals, renderDoc } from '@/lib/docs'
import { phoneOf, sameName, waTo } from '@/lib/phone'
import { invoiceOut, isReceived, rowForDoc, receivePayment } from '@/lib/receive'
import { nextDocNo, useDB, type Doc } from '@/lib/store'
import { docEditorOpts, useWebEditor } from '@/components/WebEditor'
import { brl, fmtDate, fmtDateWd, printHtml, TODAY, uid } from '@/lib/utils'
import { proposalTotal } from '@/lib/templates'
import { savePdf } from '@/lib/pdf'
import { Big, Box, Choice, handoff, inputCls, num, Q } from './ui'

const METHODS = ['PIX', 'Dinheiro', 'Cartão', 'Transferência']
const cobrarText = (d: Doc, valor: number) => `Olá, ${(d.client || '').split(' ')[0]}! Tudo bem? Aqui é a Chef Edna. Segue a fatura${d.docNo ? ` nº ${d.docNo}` : ''}, no valor de ${brl(valor)}. Já te envio o PDF. Obrigada!`

export default function Receipt({ onBack }: { onBack: () => void }) {
  const { db, set } = useDB()
  // "Fazer a fatura" vindo da tela de Orçamento: abre já com os dados do orçamento fechado
  const [seed, setSeed] = useState<Doc | null>(() => {
    const q = handoff.quoteId ? db.docs.find((x) => x.id === handoff.quoteId) : undefined
    handoff.quoteId = ''
    return q ? invoiceFromProposal(db, q) : null
  })
  const [edit, setEdit] = useState<Doc | 'novo' | null>(seed ? 'novo' : null)
  const [done, setDone] = useState<Doc | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const ed = useWebEditor()
  const live = done ? db.docs.find((x) => x.id === done.id) ?? done : null

  const markReceived = (d: Doc, method: string) => set((s) => {
    const cur = s.docs.find((x) => x.id === d.id)
    if (!cur) return s
    const row = rowForDoc(s, cur)
    if (row) return receivePayment(s, row, invoiceOut(cur), method, cur.bankId, { docId: cur.id })
    // sem linha de pagamento (documento antigo): só marca como recebida
    return { ...s, docs: s.docs.map((x) => (x.id === cur.id ? { ...x, received: invoiceTotals(cur).due, receivedAt: TODAY } : x)) }
  })

  if (done && live) return (
    <div className="space-y-4">
      {ed.node}
      <Box className="text-center">
        <span className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-[var(--ok-bg)] text-ok mb-3"><Check size={34} /></span>
        <p className="text-2xl font-display">Fatura salva!</p>
        <p className="text-xl mt-1">{done.client}</p>
        <p className="text-3xl font-display text-wine mt-2">{brl(invoiceTotals(done).due)}</p>{invoiceTotals(done).adv > 0 && <p className="text-lg text-ink-soft">adiantamento · saldo restante {brl(invoiceTotals(done).balance)}</p>}
      </Box>
      <Big onClick={() => savePdf(renderDoc(live, 'cliente', db.settings), live.title)} icon={<Printer size={24} />}>Baixar PDF</Big>
      {(live.phone || phoneOf(db, live.client)) && <a className="w-full min-h-16 rounded-2xl border-2 border-wine text-wine bg-white text-xl font-semibold flex items-center justify-center gap-3" href={waTo(live.phone || phoneOf(db, live.client), cobrarText(live, invoiceTotals(live).due))} target="_blank" rel="noopener"><MessageCircle size={24} /> Cobrar no WhatsApp</a>}
      <Big kind="outline" onClick={() => printHtml(renderDoc(live, 'cliente', db.settings))} icon={<Printer size={24} />}>Imprimir</Big>
      <Big kind="outline" onClick={() => ed.open(renderDoc(live, 'cliente', db.settings), live.title, docEditorOpts(live, 'cliente', set))} icon={<FileEdit size={24} />}>Editar documento</Big>
      <Big kind="ghost" onClick={() => { setEdit(done); setDone(null) }} icon={<Pencil size={22} />}>Mudar esta fatura</Big>
      <Big kind="ghost" onClick={() => { setSeed(null); setDone(null); setEdit('novo') }} icon={<Plus size={22} />}>Fazer outra fatura</Big>
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
  if (edit) return <Form doc={edit === 'novo' ? null : edit} seed={edit === 'novo' ? seed : null} onCancel={() => { setEdit(null); setSeed(null) }} onSaved={(d) => { setEdit(null); setSeed(null); setDone(d) }} />

  const list = db.docs.filter((d) => d.kind === 'recibo' && !d.done).sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 20)
  // orçamentos que o cliente fechou e ainda não têm fatura
  const pendentes = db.docs.filter((q) => q.kind === 'orcamento' && !q.promo && !q.legacy && q.status === 'fechada' && q.service !== 'congelados' && !db.docs.some((r) => r.kind === 'recibo' && ((q.eventId && r.eventId === q.eventId) || (!q.eventId && sameName(r.client, q.client)))))
  return (
    <div className="space-y-5">
      <Big onClick={() => { setSeed(null); setEdit('novo') }} icon={<Plus size={26} />}>Nova fatura</Big>
      {pendentes.length > 0 && (
        <>
          <h2 className="text-2xl font-display pt-2">Clientes que fecharam e ainda sem fatura</h2>
          {pendentes.map((q) => (
            <Box key={q.id}>
              <p className="text-2xl font-semibold">{q.client}</p>
              <p className="text-lg text-ink-soft">{[q.eventType, q.date && fmtDateWd(q.date)].filter(Boolean).join(' · ')}</p>
              <p className="text-2xl font-display text-wine mt-1">{brl(proposalTotal(q))}</p>
              <div className="mt-4"><Big onClick={() => { setSeed(invoiceFromProposal(db, q)); setEdit('novo') }} icon={<Plus size={22} />}>Fazer a fatura</Big></div>
            </Box>
          ))}
        </>
      )}
      {list.length > 0 && <h2 className="text-2xl font-display pt-2">Faturas feitas</h2>}
      {list.map((d) => {
        const t = invoiceTotals(d)
        const paid = isReceived(d)
        const phone = d.phone || phoneOf(db, d.client)
        return (
          <Box key={d.id}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-2xl font-semibold">{d.client || 'Sem nome'}</p>
              <span className={`inline-block rounded-full px-3 py-1 text-base font-semibold ${paid ? 'bg-[var(--ok-bg)] text-ok' : 'bg-cream-2 text-ink'}`}>{paid ? 'Recebida' : 'A receber'}</span>
            </div>
            <p className="text-lg text-ink-soft">Fatura de {fmtDate(d.issued || d.updated)}{d.docNo ? ` · nº ${d.docNo}` : ''}</p>
            <p className="text-2xl font-display text-wine mt-1">{brl(t.due)}{t.adv > 0 ? ' (adiantamento)' : ''}</p>
            {!paid && (confirm === d.id ? (
              <div className="mt-4 rounded-2xl bg-cream-2 p-4 space-y-3">
                <p className="text-xl font-semibold">Como a cliente pagou {brl(invoiceOut(d))}?</p>
                <div className="grid grid-cols-2 gap-3">{METHODS.map((m) => <Choice key={m} on={false} onClick={() => { markReceived(d, m); setConfirm(null) }}>{m}</Choice>)}</div>
                <Big kind="ghost" onClick={() => setConfirm(null)}>Cancelar</Big>
              </div>
            ) : <div className="mt-4"><Big onClick={() => setConfirm(d.id)} icon={<CheckCheck size={22} />}>Já recebi</Big></div>)}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Big kind="outline" onClick={() => setEdit(d)} icon={<Pencil size={22} />}>Mudar</Big>
              <Big kind="outline" onClick={() => savePdf(renderDoc(d, 'cliente', db.settings), d.title)} icon={<Printer size={22} />}>PDF</Big>
            </div>
            {!paid && phone && <a className="mt-3 w-full min-h-14 rounded-2xl border-2 border-line text-xl font-semibold flex items-center justify-center gap-2" href={waTo(phone, cobrarText(d, t.due))} target="_blank" rel="noopener"><MessageCircle size={22} /> Cobrar no WhatsApp</a>}
          </Box>
        )
      })}
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
}

interface Row { desc: string; value: string }

function Form({ doc, seed, onCancel, onSaved }: { doc: Doc | null; seed: Doc | null; onCancel: () => void; onSaved: (d: Doc) => void }) {
  const { db, set } = useDB()
  const banks = db.settings.banks
  const src = doc ?? seed
  const [f, setF] = useState({
    client: src?.client ?? '', phone: src?.phone ?? '', date: doc?.issued || doc?.updated || TODAY,
    advKind: (doc?.advance?.kind ?? (seed ? 'pct' : '')) as '' | 'pct' | 'valor', advVal: doc?.advance?.value ? String(doc.advance.value) : seed ? '50' : '', delivery: src?.delivery || src?.date || '',
    bankId: src?.bankId ?? (db.settings.defaultBank || banks[0]?.id || ''), obs: src?.obs ?? '',
  })
  const [rows, setRows] = useState<Row[]>(src?.lines.length ? src.lines.map((l) => ({ desc: l.desc, value: String(l.qty * l.unit || '') })) : [{ desc: '', value: '' }])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const setRow = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const total = rows.reduce((a, r) => a + num(r.value), 0)
  const adv = f.advKind && num(f.advVal) > 0 ? Math.min(total, f.advKind === 'pct' ? (total * num(f.advVal)) / 100 : num(f.advVal)) : 0
  const pickClient = (name: string) => up({ client: name, ...(f.phone.trim() ? {} : { phone: phoneOf(db, name) }) })

  const save = () => {
    const e: Record<string, string> = {}
    if (!f.client.trim()) e.client = 'Escreva o nome da cliente.'
    if (!rows.some((r) => r.desc.trim() && num(r.value) > 0)) e.items = 'Escreva pelo menos um item com valor.'
    setErrs(e)
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('[role=alert]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); return }
    const lines = rows.filter((r) => r.desc.trim() && num(r.value) > 0).map((r) => ({ desc: r.desc.trim(), qty: 1, unit: num(r.value) }))
    const base: Doc = doc ?? seed ?? {
      id: uid('d'), kind: 'recibo', title: '', client: '', eventType: '', date: '', time: '', place: '', guests: 0, menu: [], equip: '', lines: [], obs: '', validity: 15,
      receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY, docNo: nextDocNo(db), paidBefore: 0,
    }
    const saved: Doc = {
      ...base, service: base.service ?? 'simples', title: `Fatura — ${f.client.trim()}`, client: f.client.trim(), phone: f.phone.trim() || undefined, lines, updated: f.date, date: f.delivery, delivery: f.delivery,
      issued: f.date, due: undefined, bankId: f.bankId || undefined,
      advance: f.advKind && num(f.advVal) > 0 ? { kind: f.advKind, value: num(f.advVal) } : undefined,
      obs: f.obs,
    }
    set((s) => ({
      ...s, docs: doc ? s.docs.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...s.docs],
      clients: s.clients.some((c) => sameName(c.name, saved.client)) ? s.clients.map((c) => (sameName(c.name, saved.client) && !c.phone && saved.phone ? { ...c, phone: saved.phone } : c)) : [...s.clients, { id: uid('k'), name: saved.client, phone: saved.phone ?? '', email: '', doc: '', address: '', birthday: '', origin: 'App fácil', notes: '', created: TODAY }],
    }))
    onSaved(saved)
  }

  return (
    <div className="space-y-7">
      {seed && !doc && <Box className="bg-cream-2 text-lg">Os dados vieram do orçamento fechado de <b>{seed.client}</b>. É só conferir e salvar.</Box>}
      <Q label="1. Nome da cliente *" error={errs.client}>
        <input className={inputCls} list="easy-clients2" value={f.client} onChange={(e) => pickClient(e.target.value)} placeholder="Ex.: Maria Silva" autoComplete="off" />
        <datalist id="easy-clients2">{db.clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      </Q>
      <Q label="2. WhatsApp da cliente" hint="Serve para cobrar com um toque. Se ela já está cadastrada, o número aparece sozinho.">
        <input className={inputCls} type="tel" inputMode="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} placeholder="(11) 99999-9999" autoComplete="off" />
      </Q>
      <Q label="3. Data da fatura (pode mudar)"><input type="date" className={inputCls} value={f.date} onChange={(e) => up({ date: e.target.value })} /></Q>
      <Q label="4. Data da entrega ou do evento (se tiver)"><input type="date" className={inputCls} value={f.delivery} onChange={(e) => up({ delivery: e.target.value })} /></Q>
      <div>
        <span className="block text-xl font-semibold mb-2">5. Itens e valores</span>
        <div className="space-y-4">
          {rows.map((r, i) => (
            <Box key={i} className="!p-4 space-y-3">
              <input className={inputCls} aria-label={`Item ${i + 1}`} value={r.desc} onChange={(e) => setRow(i, { desc: e.target.value })} placeholder="O que foi? Ex.: Buffet de casamento" />
              <div className="flex gap-3">
                <div className="relative flex-1"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink-soft">R$</span><input className={`${inputCls} pl-14`} aria-label={`Valor do item ${i + 1}`} inputMode="decimal" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} placeholder="Valor" /></div>
                {rows.length > 1 && <button type="button" aria-label="Tirar este item" className="w-14 h-14 shrink-0 rounded-2xl border-2 border-line grid place-items-center text-wine" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 size={22} /></button>}
              </div>
            </Box>
          ))}
        </div>
        {errs.items && <p role="alert" className="text-lg font-medium text-[var(--danger)] mt-2">{errs.items}</p>}
        <div className="mt-3"><Big kind="outline" onClick={() => setRows((r) => [...r, { desc: '', value: '' }])} icon={<Plus size={22} />}>Adicionar outro item</Big></div>
      </div>
      <div>
        <span className="block text-xl font-semibold mb-2">6. Cobrar o valor total ou um adiantamento?</span>
        <div className="grid gap-3" role="radiogroup" aria-label="Tipo de fatura">
          <Choice on={f.advKind === ''} onClick={() => up({ advKind: '', advVal: '' })}>Valor total</Choice>
          <Choice on={f.advKind === 'pct'} onClick={() => up({ advKind: 'pct', advVal: f.advVal || '50' })}>Adiantamento em porcentagem (%)</Choice>
          <Choice on={f.advKind === 'valor'} onClick={() => up({ advKind: 'valor', advVal: '' })}>Adiantamento em reais (R$)</Choice>
        </div>
        {f.advKind && <input className={`${inputCls} mt-3`} inputMode="decimal" aria-label="Valor do adiantamento" value={f.advVal} onChange={(e) => up({ advVal: e.target.value })} placeholder={f.advKind === 'pct' ? 'Quantos %? Ex.: 50' : 'Quantos reais? Ex.: 2000'} />}
      </div>
      <div>
        <span className="block text-xl font-semibold mb-2">7. Conta para pagamento</span>
        {banks.length ? (
          <div className="grid gap-3" role="radiogroup" aria-label="Conta para pagamento">
            {banks.map((b) => <Choice key={b.id} on={f.bankId === b.id} onClick={() => up({ bankId: b.id })}><span className="block font-semibold">{b.label || b.bank}</span><span className={`block text-lg ${f.bankId === b.id ? 'text-white/85' : 'text-ink-soft'}`}>{[b.bank, b.pixKey && `Pix ${b.pixKey}`].filter(Boolean).join(' · ')}</span></Choice>)}
          </div>
        ) : <Box className="bg-cream-2 text-lg">Ainda não tem conta cadastrada. Peça ao Ryan para cadastrar em Configurações &gt; Empresa. A fatura sai sem os dados de pagamento.</Box>}
      </div>
      <Q label="8. Observações (prazo de pagamento, avisos)" hint="Aparecem no final da fatura.">
        <textarea className="w-full rounded-2xl border-2 border-line bg-white px-4 py-3 text-xl text-ink focus:outline-none focus:border-wine" rows={3} value={f.obs} onChange={(e) => up({ obs: e.target.value })} />
      </Q>
      <Box className="text-center bg-cream-2">
        <p className="text-lg text-ink-soft">{adv > 0 ? 'Adiantamento a pagar' : 'Total a pagar'}</p>
        <p className="text-4xl font-display text-wine">{brl(adv > 0 ? adv : total)}</p>
        {adv > 0 && <p className="text-lg text-ink-soft mt-1">Saldo restante: {brl(Math.max(0, total - adv))}</p>}
      </Box>
      <div className="space-y-3">
        <Big onClick={save} icon={<Check size={26} />}>Salvar fatura</Big>
        <Big kind="ghost" onClick={onCancel}>Voltar sem salvar</Big>
      </div>
    </div>
  )
}
