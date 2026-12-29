import { useState } from 'react'
import { Copy, Download, FileEdit, FilePlus2, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import { Empty, Field, Input, Modal, Section, Select, Textarea } from '@/components/ui'
import { useDB, type DB, type Settings, type StaffList } from '@/lib/store'
import { eventGrid, renderSimple } from '@/lib/paged'
import { useWebEditor } from '@/components/WebEditor'
import { esc, fmtDate, printHtml, TODAY, uid } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'

const dot = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '')
const titleFor = (client: string, date: string) => `Lista Staff – ${client || 'Cliente'}${date ? ` – ${dot(date)}` : ''}`

export function renderStaffList(l: StaffList, S: Settings) {
  return renderSimple(S, l.title, 'Lista de Staff', `${esc(l.client)}${l.date ? ` · ${fmtDate(l.date)}` : ''}`, [
    `<h1 class="ctitle">${esc(l.title)}</h1>`,
    eventGrid([['Cliente', l.client || '—'], ['Data', l.date ? fmtDate(l.date) : '—'], ['Local', l.place || '—', true], ['Chegada da equipe', l.arrival ? `às ${l.arrival.replace(':', 'h')}` : '—']]),
    `<h2 class="h2 keep">Staff</h2>`,
    `<table class="ktable"><thead><tr><th style="width:8mm">#</th><th>Nome completo</th><th>RG / CPF</th></tr></thead><tbody>${l.people.filter((p) => p.name.trim()).map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.doc || '—')}</td></tr>`).join('') || '<tr><td colspan="3">Nenhuma pessoa na lista.</td></tr>'}</tbody></table>`,
    l.cars.some((c) => c.model.trim() || c.plate.trim()) ? `<h2 class="h2 keep">Carros</h2>` : '',
    l.cars.some((c) => c.model.trim() || c.plate.trim()) ? `<table class="ktable"><thead><tr><th>Modelo e cor</th><th>Placa</th></tr></thead><tbody>${l.cars.filter((c) => c.model.trim() || c.plate.trim()).map((c) => `<tr><td>${esc(c.model)}</td><td><b>${esc(c.plate.toUpperCase())}</b></td></tr>`).join('')}</tbody></table>` : '',
    l.notes.trim() ? `<h2 class="h2 keep">Observações</h2>` : '',
    l.notes.trim() ? `<p class="para" style="white-space:pre-line">${esc(l.notes)}</p>` : '',
  ])
}

const blank = (db: DB): StaffList => ({ id: uid('l'), title: titleFor('', ''), client: '', date: '', place: '', arrival: '', people: [], cars: [{ model: '', plate: '' }], notes: '', updated: TODAY })

export default function StaffLists() {
  const { db, set } = useDB()
  const [edit, setEdit] = useState<StaffList | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const ed = useWebEditor()
  const lists = [...db.staffLists].sort((a, b) => b.date.localeCompare(a.date))
  const save = (l: StaffList) => set((d) => ({ ...d, staffLists: d.staffLists.some((x) => x.id === l.id) ? d.staffLists.map((x) => (x.id === l.id ? l : x)) : [l, ...d.staffLists] }))

  return (
    <div className="mt-4">
      {ed.node}
      <div className="card p-5 flex flex-wrap items-center gap-4">
        <p className="text-sm text-ink-soft flex-1 min-w-60">Lista com nome e documento da equipe e os carros, para liberar a entrada em condomínios e portarias. O documento de cada pessoa vem do cadastro do colaborador.</p>
        <button className="btn btn-primary" onClick={() => setEdit(blank(db))}><FilePlus2 size={17} /> Nova lista</button>
      </div>
      <div className="card mt-4">
        {lists.length === 0 ? <Empty title="Nenhuma lista ainda" text="Crie a primeira lista de staff para um evento." /> : (
          <ul className="divide-y divide-line">
            {lists.map((l) => (
              <li key={l.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1"><b className="block">{l.title}</b><span className="text-sm text-ink-soft">{l.people.length} pessoas · {l.cars.filter((c) => c.plate).length} carros{l.arrival ? ` · chegada ${l.arrival}` : ''}</span></div>
                <button className="btn btn-outline btn-sm" onClick={() => ed.open(renderStaffList(l, db.settings), l.title)}><FileEdit size={15} /> Editar documento</button>
                <button className="btn btn-primary btn-sm" onClick={() => savePdf(renderStaffList(l, db.settings), l.title)}><Download size={15} /> PDF</button>
                <button className="btn btn-ghost btn-icon" aria-label="Duplicar lista" title="Duplicar" onClick={() => setEdit({ ...structuredClone(l), id: uid('l'), title: `${l.title} (cópia)`, updated: TODAY })}><Copy size={15} /></button>
                <button className="btn btn-ghost btn-icon" aria-label="Editar lista" onClick={() => setEdit(l)}><Pencil size={15} /></button>
                {armed === l.id
                  ? <button className="btn btn-sm bg-wine text-white" onClick={() => { set((d) => ({ ...d, staffLists: d.staffLists.filter((x) => x.id !== l.id) })); setArmed(null) }}>Excluir</button>
                  : <button className="btn btn-ghost btn-icon" aria-label="Excluir lista" onClick={() => setArmed(l.id)}><Trash2 size={15} /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {edit && <ListForm key={edit.id} l={edit} onClose={() => setEdit(null)} onSave={(l, print) => { save(l); setEdit(null); if (print) savePdf(renderStaffList(l, db.settings), l.title) }} />}
    </div>
  )
}

function ListForm({ l, onClose, onSave }: { l: StaffList; onClose: () => void; onSave: (l: StaffList, print: boolean) => void }) {
  const { db } = useDB()
  const [f, setF] = useState(l)
  const [autoTitle, setAutoTitle] = useState(l.title === titleFor(l.client, l.date))
  const up = (p: Partial<StaffList>) => setF((x) => {
    const n = { ...x, ...p }
    return autoTitle ? { ...n, title: titleFor(n.client, n.date) } : n
  })
  const fromEvent = (id: string) => {
    const e = db.events.find((x) => x.id === id)
    if (!e) return up({ eventId: undefined })
    up({ eventId: id, client: e.client, date: e.date, place: e.place })
  }
  const has = (name: string) => f.people.some((p) => p.name === name)
  const toggleStaff = (name: string, doc: string) => up({ people: has(name) ? f.people.filter((p) => p.name !== name) : [...f.people, { name, doc }] })
  const extra = f.people.filter((p) => !db.staff.some((s) => s.name === p.name))

  return (
    <Modal title="Lista de Staff" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-outline" onClick={() => onSave({ ...f, updated: TODAY }, false)}>Salvar</button><button className="btn btn-primary" onClick={() => onSave({ ...f, updated: TODAY }, true)}><Download size={16} /> Salvar e baixar PDF</button></>}>
      <div className="space-y-3">
      <Section title="Informações" open sub={[f.client || 'Sem cliente', f.date ? fmtDate(f.date) : '', f.arrival ? `chegada ${f.arrival}` : ''].filter(Boolean).join(' · ')}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Evento"><Select value={f.eventId ?? ''} onChange={(e) => fromEvent(e.target.value)}><option value="">Sem evento vinculado</option>{db.events.filter((e) => e.status !== 'cancelado').map((e) => <option key={e.id} value={e.id}>{fmtDate(e.date)} · {e.type} — {e.client}</option>)}</Select></Field>
        <Field label="Cliente"><Input value={f.client} onChange={(e) => up({ client: e.target.value })} /></Field>
        <Field label="Data"><Input type="date" value={f.date} onChange={(e) => up({ date: e.target.value })} /></Field>
        <Field label="Horário de chegada"><Input type="time" value={f.arrival} onChange={(e) => up({ arrival: e.target.value })} /></Field>
        <Field label="Local / condomínio" className="sm:col-span-2"><Input value={f.place} onChange={(e) => up({ place: e.target.value })} /></Field>
        <Field label="Título do documento" className="sm:col-span-2"><Input value={f.title} onChange={(e) => { setAutoTitle(false); setF({ ...f, title: e.target.value }) }} /></Field>
      </div>
      </Section>

      <Section title="Staff" sub={`${f.people.filter((p) => p.name.trim()).length} pessoas`}>
      <div className="grid sm:grid-cols-2 gap-2">
        {db.staff.filter((s) => s.active).map((s) => (
          <label key={s.id} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm cursor-pointer ${has(s.name) ? 'border-wine bg-wine-50' : 'border-line'}`}>
            <input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={has(s.name)} onChange={() => toggleStaff(s.name, s.doc ?? '')} />
            <span className="min-w-0"><span className="block truncate">{s.name}</span><span className={`text-xs ${s.doc ? 'text-ink-soft' : 'text-[var(--danger)]'}`}>{s.doc || 'sem documento no cadastro'}</span></span>
          </label>
        ))}
      </div>
      <p className="label">Outras pessoas (fora do cadastro)</p>
      <div className="space-y-2">
        {extra.map((p) => {
          const i = f.people.indexOf(p)
          return (
            <div key={i} className="grid grid-cols-[1fr_11rem_2.25rem] gap-2">
              <Input aria-label="Nome" placeholder="Nome completo" value={p.name} onChange={(e) => up({ people: f.people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <Input aria-label="Documento" placeholder="RG ou CPF" value={p.doc} onChange={(e) => up({ people: f.people.map((x, j) => (j === i ? { ...x, doc: e.target.value } : x)) })} />
              <button className="btn btn-ghost btn-icon" aria-label="Remover pessoa" onClick={() => up({ people: f.people.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => up({ people: [...f.people, { name: '', doc: '' }] })}><UserPlus size={15} /> Adicionar pessoa</button>
        {!has(db.settings.signer) && <button className="btn btn-ghost btn-sm" onClick={() => up({ people: [{ name: db.settings.signer, doc: '' }, ...f.people] })}><Plus size={15} /> Incluir {db.settings.signer.split(' ')[0]}</button>}
      </div>
      </Section>

      <Section title="Carros" sub={f.cars.filter((c) => c.plate.trim()).map((c) => c.plate).join(', ') || 'Nenhum carro'}>
      <div className="space-y-2">
        {f.cars.map((c, i) => (
          <div key={i} className="grid grid-cols-[1fr_9rem_2.25rem] gap-2">
            <Input aria-label="Modelo e cor" placeholder="Modelo e cor (ex.: HR-V azul perolado)" value={c.model} onChange={(e) => up({ cars: f.cars.map((x, j) => (j === i ? { ...x, model: e.target.value } : x)) })} />
            <Input aria-label="Placa" placeholder="Placa" value={c.plate} onChange={(e) => up({ cars: f.cars.map((x, j) => (j === i ? { ...x, plate: e.target.value.toUpperCase() } : x)) })} />
            <button className="btn btn-ghost btn-icon" aria-label="Remover carro" onClick={() => up({ cars: f.cars.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <button className="btn btn-ghost btn-sm" onClick={() => up({ cars: [...f.cars, { model: '', plate: '' }] })}><Plus size={15} /> Adicionar carro</button>
      </Section>
      <Section title="Observações" sub={f.notes.trim() || 'Nenhuma'}>
        <Textarea aria-label="Observações" value={f.notes} onChange={(e) => up({ notes: e.target.value })} />
      </Section>
      </div>
    </Modal>
  )
}
