import { useState } from 'react'
import { Check, FileEdit, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { invoiceTotals, renderDoc } from '@/lib/docs'
import { nextDocNo, useDB, type Doc } from '@/lib/store'
import { docEditorOpts, useWebEditor } from '@/components/WebEditor'
import { brl, fmtDate, printHtml, TODAY, uid } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import { Big, Box, Choice, inputCls, num, Q } from './ui'

export default function Receipt({ onBack }: { onBack: () => void }) {
  const { db, set } = useDB()
  const [edit, setEdit] = useState<Doc | 'novo' | null>(null)
  const [done, setDone] = useState<Doc | null>(null)
  const total = (d: Doc) => d.lines.reduce((a, l) => a + l.qty * l.unit, 0)
  const ed = useWebEditor()
  const live = done ? db.docs.find((x) => x.id === done.id) ?? done : null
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
          <Big kind="outline" onClick={() => printHtml(renderDoc(live, 'cliente', db.settings))} icon={<Printer size={24} />}>Imprimir</Big>
      <Big kind="outline" onClick={() => ed.open(renderDoc(live, 'cliente', db.settings), live.title, docEditorOpts(live, 'cliente', set))} icon={<FileEdit size={24} />}>Editar documento</Big>
      <Big kind="ghost" onClick={() => { setEdit(done); setDone(null) }} icon={<Pencil size={22} />}>Mudar esta fatura</Big>
      <Big kind="ghost" onClick={() => { setDone(null); setEdit('novo') }} icon={<Plus size={22} />}>Fazer outra fatura</Big>
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
  if (edit) return <Form doc={edit === 'novo' ? null : edit} onCancel={() => setEdit(null)} onSaved={(d) => { setEdit(null); setDone(d) }} />
  const list = db.docs.filter((d) => d.kind === 'recibo').sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 12)
  return (
    <div className="space-y-5">
      <Big onClick={() => setEdit('novo')} icon={<Plus size={26} />}>Nova fatura</Big>
      {list.length > 0 && <h2 className="text-2xl font-display pt-2">Faturas feitas</h2>}
      {list.map((d) => (
        <Box key={d.id}>
          <p className="text-2xl font-semibold">{d.client || 'Sem nome'}</p>
          <p className="text-lg text-ink-soft">Fatura de {fmtDate(d.updated)}{d.docNo ? ` · nº ${d.docNo}` : ''}</p>
          <p className="text-2xl font-display text-wine mt-1">{brl(invoiceTotals(d).due)}{invoiceTotals(d).adv > 0 ? ' (adiantamento)' : ''}</p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <Big kind="outline" onClick={() => setEdit(d)} icon={<Pencil size={22} />}>Mudar</Big>
            <Big onClick={() => savePdf(renderDoc(d, 'cliente', db.settings), d.title)} icon={<Printer size={22} />}>PDF</Big>
          </div>
        </Box>
      ))}
      <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
    </div>
  )
}

interface Row { desc: string; value: string }

function Form({ doc, onCancel, onSaved }: { doc: Doc | null; onCancel: () => void; onSaved: (d: Doc) => void }) {
  const { db, set } = useDB()
  const banks = db.settings.banks
  const [f, setF] = useState({
    client: doc?.client ?? '', date: doc?.issued || doc?.updated || TODAY,
    advKind: (doc?.advance?.kind ?? '') as '' | 'pct' | 'valor', advVal: doc?.advance?.value ? String(doc.advance.value) : '', delivery: doc?.delivery || doc?.date || '',
    bankId: doc?.bankId ?? (db.settings.defaultBank || banks[0]?.id || ''),
  })
  const [rows, setRows] = useState<Row[]>(doc?.lines.length ? doc.lines.map((l) => ({ desc: l.desc, value: String(l.qty * l.unit || '') })) : [{ desc: '', value: '' }])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const setRow = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const total = rows.reduce((a, r) => a + num(r.value), 0)
  const adv = f.advKind && num(f.advVal) > 0 ? Math.min(total, f.advKind === 'pct' ? (total * num(f.advVal)) / 100 : num(f.advVal)) : 0

  const save = () => {
    const e: Record<string, string> = {}
    if (!f.client.trim()) e.client = 'Escreva o nome da cliente.'
    if (!rows.some((r) => r.desc.trim() && num(r.value) > 0)) e.items = 'Escreva pelo menos um item com valor.'
    setErrs(e)
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('[role=alert]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); return }
    const lines = rows.filter((r) => r.desc.trim() && num(r.value) > 0).map((r) => ({ desc: r.desc.trim(), qty: 1, unit: num(r.value) }))
    const base: Doc = doc ?? {
      id: uid('d'), kind: 'recibo', title: '', client: '', eventType: '', date: '', time: '', place: '', guests: 0, menu: [], equip: '', lines: [], obs: '', validity: 15,
      receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY, docNo: nextDocNo(db), paidBefore: 0,
    }
    const saved: Doc = {
      ...base, service: 'simples', title: `Fatura — ${f.client.trim()}`, client: f.client.trim(), lines, updated: f.date, date: f.delivery, delivery: f.delivery,
      issued: f.date, due: undefined, bankId: f.bankId || undefined,
      advance: f.advKind && num(f.advVal) > 0 ? { kind: f.advKind, value: num(f.advVal) } : undefined,
      obs: base.obs,
    }
    set((s) => ({ ...s, docs: doc ? s.docs.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...s.docs] }))
    onSaved(saved)
  }

  return (
    <div className="space-y-7">
      <Q label="1. Nome da cliente *" error={errs.client}>
        <input className={inputCls} list="easy-clients2" value={f.client} onChange={(e) => up({ client: e.target.value })} placeholder="Ex.: Maria Silva" autoComplete="off" />
        <datalist id="easy-clients2">{db.clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      </Q>
      <Q label="2. Data da fatura (pode mudar)"><input type="date" className={inputCls} value={f.date} onChange={(e) => up({ date: e.target.value })} /></Q>
      <Q label="3. Data da entrega ou do evento (se tiver)"><input type="date" className={inputCls} value={f.delivery} onChange={(e) => up({ delivery: e.target.value })} /></Q>
      <div>
        <span className="block text-xl font-semibold mb-2">4. Itens e valores</span>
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
        <span className="block text-xl font-semibold mb-2">5. Conta para pagamento</span>
        {banks.length ? (
          <div className="grid gap-3" role="radiogroup" aria-label="Conta para pagamento">
            {banks.map((b) => <Choice key={b.id} on={f.bankId === b.id} onClick={() => up({ bankId: b.id })}><span className="block font-semibold">{b.label || b.bank}</span><span className={`block text-lg ${f.bankId === b.id ? 'text-white/85' : 'text-ink-soft'}`}>{[b.bank, b.pixKey && `Pix ${b.pixKey}`].filter(Boolean).join(' · ')}</span></Choice>)}
          </div>
        ) : <Box className="bg-cream-2 text-lg">Ainda não tem conta cadastrada. Peça ao Ryan para cadastrar em Configurações &gt; Empresa. A fatura sai sem os dados de pagamento.</Box>}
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
