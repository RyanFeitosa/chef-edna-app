import { useState } from 'react'
import { Check, MessageSquareQuote, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Badge, Empty, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { Stars } from '@/components/Stars'
import { useDB, type Review } from '@/lib/store'
import { fmtDate, TODAY, uid } from '@/lib/utils'

const SOURCES: Record<NonNullable<Review['source']>, string> = { site: 'Site', whatsapp: 'WhatsApp', google: 'Google Maps', manual: 'Cadastrada à mão' }
const STATUS: Record<Review['status'], { label: string; tone: 'warn' | 'ok' | 'bad' }> = { pendente: { label: 'Aguardando aprovação', tone: 'warn' }, aprovada: { label: 'Aprovada (aparece no site)', tone: 'ok' }, recusada: { label: 'Recusada', tone: 'bad' } }

/** Avaliações dos clientes: aprovar as do site e cadastrar as que chegam por WhatsApp ou Google Maps (v14) */
export default function Reviews() {
  const { db, set } = useDB()
  const all = db.reviews ?? []
  const [tab, setTab] = useState<Review['status'] | 'todas'>('pendente')
  const [form, setForm] = useState<Review | null>(null)
  const list = all.filter((r) => tab === 'todas' || r.status === tab).sort((a, b) => b.date.localeCompare(a.date))
  const count = (s: Review['status']) => all.filter((r) => r.status === s).length
  const put = (r: Review) => set((d) => ({ ...d, reviews: (d.reviews ?? []).some((x) => x.id === r.id) ? (d.reviews ?? []).map((x) => (x.id === r.id ? r : x)) : [r, ...(d.reviews ?? [])] }))
  const setStatus = (r: Review, status: Review['status']) => put({ ...r, status })
  const del = (r: Review) => set((d) => ({ ...d, reviews: (d.reviews ?? []).filter((x) => x.id !== r.id) }))
  const avg = all.filter((r) => r.status === 'aprovada').reduce((a, r, _, l) => a + r.stars / l.length, 0)
  const blank = (): Review => ({ id: uid('r'), name: '', kind: 'evento', what: '', stars: 5, text: '', date: TODAY, status: 'aprovada', source: 'whatsapp' })

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4"><div><h2 className="text-lg">Avaliações dos clientes</h2><p className="text-sm text-ink-soft mt-0.5">As do site só aparecem para o público depois que você aprova.</p></div><button className="btn btn-primary" onClick={() => setForm(blank())}><Plus size={18} /> Nova avaliação</button></div>
      {count('aprovada') > 0 && <p className="text-sm text-ink-soft mb-3">{count('aprovada')} {count('aprovada') === 1 ? 'avaliação aprovada' : 'avaliações aprovadas'} · média <b className="text-ink">{avg.toFixed(1).replace('.', ',')}</b> de 5</p>}
      <Tabs value={tab} onChange={setTab} items={[{ id: 'pendente', label: `Aguardando (${count('pendente')})` }, { id: 'aprovada', label: `Aprovadas (${count('aprovada')})` }, { id: 'recusada', label: `Recusadas (${count('recusada')})` }, { id: 'todas', label: 'Todas' }]} />
      {list.length === 0 ? (
        <div className="card mt-4"><Empty title={tab === 'pendente' ? 'Nenhuma avaliação esperando' : 'Nenhuma avaliação aqui'} text="Quando um cliente avaliar pelo site, ela aparece aqui para você aprovar. Avaliações que chegam pelo WhatsApp ou pelo Google Maps você cadastra em “Nova avaliação”." action={<button className="btn btn-primary" onClick={() => setForm(blank())}>Nova avaliação</button>} /></div>
      ) : (
        <ul className="grid lg:grid-cols-2 gap-3 mt-4">
          {list.map((r) => (
            <li key={r.id} className="card p-4 flex flex-col gap-2 min-w-0">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-full bg-wine text-white grid place-items-center shrink-0 font-display"><MessageSquareQuote size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-tight truncate">{r.name}</p>
                  <p className="text-sm text-ink-soft truncate">{r.kind === 'evento' ? 'Evento' : 'Pratos congelados'}{r.what ? ` · ${r.what}` : ''} · {fmtDate(r.date)}</p>
                </div>
                <Stars value={r.stars} size={16} />
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line">{r.text || <span className="text-ink-soft">Sem comentário.</span>}</p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                <Badge>{SOURCES[r.source ?? 'site']}</Badge>
                <span className="ml-auto flex flex-wrap gap-1.5">
                  {r.status !== 'aprovada' && <button className="btn btn-sm btn-primary" onClick={() => setStatus(r, 'aprovada')}><Check size={15} /> Aprovar</button>}
                  {r.status === 'aprovada' && <button className="btn btn-sm btn-ghost" onClick={() => setStatus(r, 'pendente')}>Tirar do site</button>}
                  {r.status !== 'recusada' && <button className="btn btn-sm btn-ghost" onClick={() => setStatus(r, 'recusada')}><X size={15} /> Recusar</button>}
                  <button className="btn btn-sm btn-ghost btn-icon" aria-label={`Editar avaliação de ${r.name}`} onClick={() => setForm(r)}><Pencil size={15} /></button>
                  <button className="btn btn-sm btn-ghost btn-icon" aria-label={`Excluir avaliação de ${r.name}`} onClick={() => del(r)}><Trash2 size={15} /></button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && <ReviewForm initial={form} isNew={!all.some((x) => x.id === form.id)} onClose={() => setForm(null)} onSave={(r) => { put(r); setForm(null) }} />}
    </>
  )
}

function ReviewForm({ initial, isNew, onClose, onSave }: { initial: Review; isNew: boolean; onClose: () => void; onSave: (r: Review) => void }) {
  const [r, setR] = useState<Review>(initial)
  const [err, setErr] = useState('')
  const up = (p: Partial<Review>) => setR((x) => ({ ...x, ...p }))
  const submit = () => (r.name.trim() ? onSave({ ...r, name: r.name.trim(), what: r.what.trim(), text: r.text.trim() }) : setErr('Informe o nome do cliente.'))
  return (
    <Modal title={isNew ? 'Nova avaliação' : 'Editar avaliação'} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Salvar</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Nome do cliente *" error={err}><Input value={r.name} onChange={(e) => up({ name: e.target.value })} invalid={!!err} /></Field>
        <Field label="Data"><Input type="date" value={r.date} onChange={(e) => up({ date: e.target.value })} /></Field>
        <Field label="Serviço"><Select value={r.kind} onChange={(e) => up({ kind: e.target.value as Review['kind'] })}><option value="evento">Evento</option><option value="congelados">Pratos congelados</option></Select></Field>
        <Field label={r.kind === 'evento' ? 'Cardápio / tipo de evento' : 'Diária ou prato'}><Input value={r.what} placeholder={r.kind === 'evento' ? 'Ex.: Casamento' : 'Ex.: Diária completa'} onChange={(e) => up({ what: e.target.value })} /></Field>
        <Field label="Nota" className="sm:col-span-2"><div className="pt-1"><Stars value={r.stars} onChange={(stars) => up({ stars })} size={26} /></div></Field>
        <Field label="Comentário" className="sm:col-span-2"><Textarea rows={4} value={r.text} onChange={(e) => up({ text: e.target.value })} /></Field>
        <Field label="De onde veio"><Select value={r.source ?? 'manual'} onChange={(e) => up({ source: e.target.value as Review['source'] })}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Situação"><Select value={r.status} onChange={(e) => up({ status: e.target.value as Review['status'] })}><option value="aprovada">Aprovada (aparece no site)</option><option value="pendente">Aguardando aprovação</option><option value="recusada">Recusada</option></Select></Field>
      </div>
    </Modal>
  )
}
