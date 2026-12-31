// v29: Arquivos, um explorador de pastas: uma pasta por cliente, com os orçamentos (fechados e não fechados), as faturas e os demais documentos
import { useMemo, useState } from 'react'
import { Check, CheckCheck, ChevronRight, FileDown, FileSignature, FileText, Folder, FolderOpen, Receipt, RotateCcw, Search, UtensilsCrossed, ChefHat, Undo2 } from 'lucide-react'
import { Badge, Empty, PageHead } from '@/components/ui'
import { docTotal, invoiceTotals } from '@/lib/docs'
import { isReceived, invoiceOpen } from '@/lib/receive'
import { openPdf } from '@/lib/pdfStore'
import { useDB, type Doc } from '@/lib/store'
import { toast } from '@/lib/toast'
import { brl, fmtDate, TODAY } from '@/lib/utils'
import { useAdminNav } from './nav'

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const SEM = '__sem__'
const ICON = { orcamento: FileText, recibo: Receipt, contrato: FileSignature, cardapio: UtensilsCrossed, cozinha: ChefHat } as const
const KIND_LABEL = { orcamento: 'Orçamento', recibo: 'Fatura', contrato: 'Contrato', cardapio: 'Cardápio', cozinha: 'Ordem de cozinha' } as const

interface Folder { key: string; name: string; docs: Doc[] }

export default function Files() {
  const { db, set } = useDB()
  const { openDoc } = useAdminNav()
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'todos' | 'fechados' | 'naofechados' | 'faturas' | 'andamento'>('todos')

  const folders = useMemo(() => {
    const m = new Map<string, Folder>()
    const add = (key: string, name: string) => { if (!m.has(key)) m.set(key, { key, name, docs: [] }); return m.get(key)! }
    for (const c of db.clients) if (c.name.trim()) add(norm(c.name), c.name.trim())
    for (const d of db.docs) {
      if (d.promo) continue
      const name = d.client.trim()
      add(name ? norm(name) : SEM, name || 'Sem cliente').docs.push(d)
    }
    return [...m.values()].sort((a, b) => (a.key === SEM ? 1 : b.key === SEM ? -1 : a.name.localeCompare(b.name)))
  }, [db.clients, db.docs])

  const quotes = (f: Folder) => f.docs.filter((d) => d.kind === 'orcamento')
  const folder = folders.find((f) => f.key === open)

  const toggleDone = (d: Doc, done: boolean) => {
    set((s) => ({ ...s, docs: s.docs.map((x) => (x.id === d.id ? { ...x, done, doneAt: done ? TODAY : undefined } : x)) }), true)
    toast(done ? 'Documento concluído: fica só aqui em Arquivos' : 'Documento voltou para o Comercial', 'info')
  }

  const Row = ({ d }: { d: Doc }) => {
    const Icon = ICON[d.kind]
    const value = d.kind === 'orcamento' ? docTotal(d) : d.kind === 'recibo' ? invoiceTotals(d).due : null
    return (
      <li className="px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
        <span className="w-9 h-9 shrink-0 rounded-lg bg-wine-50 text-wine grid place-items-center"><Icon size={18} strokeWidth={1.6} /></span>
        <div className="min-w-0 flex-1 basis-56">
          <button className="font-medium leading-snug text-left hover:underline truncate max-w-full block" onClick={() => openDoc(d)}>{d.title}</button>
          <p className="text-xs text-ink-soft truncate">{KIND_LABEL[d.kind]}{d.service === 'congelados' ? ' · congelados' : ''}{d.date ? ` · evento em ${fmtDate(d.date)}` : ''} · editado em {fmtDate(d.updated)}{value !== null ? ` · ${brl(value)}` : ''}</p>
        </div>
        <span className="flex flex-wrap items-center gap-1">
          {d.kind === 'orcamento' && <Badge tone={d.status === 'fechada' ? 'ok' : d.status === 'recusada' ? 'bad' : 'warn'}>{d.status === 'fechada' ? 'Fechado' : d.status === 'recusada' ? 'Não fechou' : 'Em aberto'}</Badge>}
          {d.kind === 'recibo' && (isReceived(d) ? <Badge tone="ok"><Check size={11} /> Recebida</Badge> : invoiceOpen(d) ? <Badge tone="warn">A receber</Badge> : null)}
          {d.legacy && <Badge tone="info">Importado</Badge>}
          {d.done ? <Badge tone="neutral"><CheckCheck size={11} /> Concluído</Badge> : <Badge tone="info">No Comercial</Badge>}
        </span>
        <span className="flex items-center gap-1 ml-auto">
          {d.pdf && <button className="btn btn-ghost btn-sm" onClick={async () => { if (!(await openPdf(d.id))) toast('Esse PDF não está neste aparelho.', 'info') }}><FileDown size={14} /> PDF</button>}
          <button className="btn btn-outline btn-sm" onClick={() => openDoc(d)}>Abrir</button>
          {d.done
            ? <button className="btn btn-ghost btn-sm" onClick={() => toggleDone(d, false)} title="Volta para o Comercial"><Undo2 size={14} /> Reabrir</button>
            : <button className="btn btn-ghost btn-sm" onClick={() => toggleDone(d, true)} title="Concluir: sai do Comercial e fica só aqui"><CheckCheck size={14} /> Concluir</button>}
        </span>
      </li>
    )
  }

  const Group = ({ title, docs, tone }: { title: string; docs: Doc[]; tone: 'ok' | 'warn' | 'info' | 'neutral' }) => {
    if (!docs.length) return null
    const color = tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-[var(--warn,#b7791f)]' : tone === 'info' ? 'text-wine' : 'text-ink-soft'
    return (
      <details open className="group">
        <summary className="flex items-center gap-2 cursor-pointer list-none py-2 select-none">
          <ChevronRight size={16} className="transition-transform group-open:rotate-90 text-ink-soft" />
          <FolderOpen size={20} className={color} />
          <b className="font-medium">{title}</b><span className="text-sm text-ink-soft">({docs.length})</span>
        </summary>
        <ul className="card divide-y divide-line overflow-hidden ml-6">{docs.sort((a, b) => b.updated.localeCompare(a.updated)).map((d) => <Row key={d.id} d={d} />)}</ul>
      </details>
    )
  }

  if (folder) {
    const all = folder.docs
    const inFilter = (d: Doc) => filter === 'todos' || (filter === 'andamento' ? !d.done : filter === 'faturas' ? d.kind === 'recibo' : filter === 'fechados' ? d.kind === 'orcamento' && d.status === 'fechada' : d.kind === 'orcamento' && d.status !== 'fechada')
    const docs = all.filter(inFilter)
    const fechados = docs.filter((d) => d.kind === 'orcamento' && d.status === 'fechada')
    const naoFechados = docs.filter((d) => d.kind === 'orcamento' && d.status !== 'fechada')
    const faturas = docs.filter((d) => d.kind === 'recibo')
    const outros = docs.filter((d) => d.kind !== 'orcamento' && d.kind !== 'recibo')
    return (
      <>
        <PageHead title="Arquivos" sub="Uma pasta para cada cliente, com orçamentos, faturas e demais documentos." />
        <nav className="flex items-center gap-1.5 text-sm mb-4" aria-label="Caminho">
          <button className="underline text-ink-soft" onClick={() => { setOpen(null); setFilter('todos') }}>Arquivos</button>
          <ChevronRight size={14} className="text-ink-soft" /><b>{folder.name}</b>
        </nav>
        <div className="flex flex-wrap gap-2 mb-5">
          {([['todos', `Tudo · ${all.length}`], ['fechados', `Orçamentos fechados · ${all.filter((d) => d.kind === 'orcamento' && d.status === 'fechada').length}`], ['naofechados', `Não fechados · ${all.filter((d) => d.kind === 'orcamento' && d.status !== 'fechada').length}`], ['faturas', `Faturas · ${all.filter((d) => d.kind === 'recibo').length}`], ['andamento', `No Comercial · ${all.filter((d) => !d.done).length}`]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full border text-sm whitespace-nowrap ${filter === k ? 'bg-wine text-white border-wine' : 'border-line bg-white text-ink-soft'}`}>{l}</button>
          ))}
        </div>
        {docs.length === 0 ? <div className="card"><Empty title="Pasta vazia" text={all.length ? 'Nenhum documento neste filtro.' : 'Quando você criar orçamentos e faturas para este cliente, eles aparecem aqui.'} /></div> : (
          <div className="space-y-3">
            <Group title="Orçamentos fechados" docs={fechados} tone="ok" />
            <Group title="Orçamentos não fechados" docs={naoFechados} tone="warn" />
            <Group title="Faturas" docs={faturas} tone="info" />
            <Group title="Outros documentos" docs={outros} tone="neutral" />
          </div>
        )}
      </>
    )
  }

  const shown = folders.filter((f) => !q.trim() || norm(f.name).includes(norm(q)))
  return (
    <>
      <PageHead title="Arquivos" sub="Uma pasta para cada cliente, com orçamentos (fechados e não fechados), faturas e demais documentos." />
      <div className="relative max-w-md mb-5">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input className="input pl-9" placeholder="Buscar pasta de cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pasta de cliente" />
      </div>
      {shown.length === 0 ? <div className="card"><Empty title="Nenhuma pasta" text={q ? 'Nenhum cliente com esse nome.' : 'Cadastre um cliente ou crie um documento para a primeira pasta aparecer.'} /></div> : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {shown.map((f) => {
            const qs = quotes(f)
            const closed = qs.filter((d) => d.status === 'fechada').length
            const inv = f.docs.filter((d) => d.kind === 'recibo').length
            const inProgress = f.docs.filter((d) => !d.done).length
            return (
              <li key={f.key}>
                <button onClick={() => setOpen(f.key)} className="card w-full text-left p-4 flex gap-3 hover:border-wine-200 hover:-translate-y-0.5 transition-all">
                  <span className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center ${closed ? 'bg-[var(--ok-bg)] text-ok' : 'bg-wine-50 text-wine'}`}>{f.docs.length ? <FolderOpen size={24} strokeWidth={1.5} /> : <Folder size={24} strokeWidth={1.5} />}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block font-medium leading-snug truncate">{f.name}</b>
                    <span className="block text-xs text-ink-soft mt-0.5">{f.docs.length === 0 ? 'Pasta vazia' : `${qs.length} ${qs.length === 1 ? 'orçamento' : 'orçamentos'}${closed ? ` (${closed} ${closed === 1 ? 'fechado' : 'fechados'})` : ''} · ${inv} ${inv === 1 ? 'fatura' : 'faturas'}`}</span>
                    {inProgress > 0 && <span className="inline-block mt-1.5"><Badge tone="info">{inProgress} no Comercial</Badge></span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-xs text-ink-soft mt-6 flex items-center gap-1.5"><RotateCcw size={12} /> Documento que você não marcou como concluído aparece aqui e no Comercial. Ao concluir, ele sai do Comercial e fica só aqui.</p>
    </>
  )
}
