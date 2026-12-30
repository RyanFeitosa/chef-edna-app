import { useRef, useState } from 'react'
import { useSort } from '@/lib/sort'
import { ImagePlus, AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CalendarCheck, CornerUpLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Badge, Empty, Field, Input, Modal, PageHead, Select, Tabs } from '@/components/ui'
import { eventName, useDB, type Move, type Stock as StockItem } from '@/lib/store'
import { toast } from '@/lib/toast'
import { photoMax } from '@/lib/photo'
import { fileToPhoto, fmtDate, TODAY, uid } from '@/lib/utils'

type Kind = Move['kind']
const KIND_LABEL: Record<Kind, string> = { entrada: 'Entrada', baixa: 'Baixa', reserva: 'Reserva', devolução: 'Devolução' }
// Efeito de cada movimentação no estoque (para refazer as contas ao editar ou excluir o histórico)
const effect = (kind: Kind, qty: number) => ({ entrada: { total: qty, inUse: 0 }, baixa: { total: -qty, inUse: 0 }, reserva: { total: 0, inUse: qty }, devolução: { total: 0, inUse: -qty } })[kind]
const KIND_TONE: Record<Kind, 'ok' | 'bad' | 'info' | 'neutral'> = { entrada: 'ok', baixa: 'bad', reserva: 'info', devolução: 'neutral' }

export default function Stock() {
  const { db, set } = useDB()
  const [tab, setTab] = useState<'itens' | 'hist'>('itens')
  const [q, setQ] = useState('')
  const [act, setAct] = useState<{ item: StockItem; kind: Kind } | null>(null)
  const [newItem, setNewItem] = useState(false)
  const [editItem, setEditItem] = useState<StockItem | null>(null)
  const [editMove, setEditMove] = useState<Move | null>(null)
  const [armMove, setArmMove] = useState<string | null>(null)
  const shift = (stock: StockItem[], m: Pick<Move, 'itemId' | 'kind' | 'qty'>, sign: 1 | -1) => {
    const e = effect(m.kind, m.qty)
    return stock.map((x) => (x.id === m.itemId ? { ...x, total: Math.max(0, x.total + sign * e.total), inUse: Math.max(0, x.inUse + sign * e.inUse) } : x))
  }
  const removeMove = (m: Move) => { set((s) => ({ ...s, stock: shift(s.stock, m, -1), moves: s.moves.filter((x) => x.id !== m.id) })); setArmMove(null) }
  const saveMove = (old: Move, m: Move) => { set((s) => ({ ...s, stock: shift(shift(s.stock, old, -1), m, 1), moves: s.moves.map((x) => (x.id === m.id ? m : x)) })); setEditMove(null) }
  const saveItem = (i: StockItem) => {
    set((s) => {
      const old = s.stock.find((x) => x.id === i.id)!
      const diff = i.total - old.total
      const moves = diff ? [{ id: uid('m'), itemId: i.id, kind: (diff > 0 ? 'entrada' : 'baixa') as Kind, qty: Math.abs(diff), date: TODAY, note: 'Ajuste de quantidade' }, ...s.moves] : s.moves
      return { ...s, stock: s.stock.map((x) => (x.id === i.id ? i : x)), moves }
    })
    setEditItem(null)
  }
  const deleteItem = (id: string) => { set((s) => ({ ...s, stock: s.stock.filter((x) => x.id !== id), moves: s.moves.filter((m) => m.itemId !== id) })); setEditItem(null) }

  const items = db.stock.filter((s) => (s.name + s.cat).toLowerCase().includes(q.toLowerCase()))
  const low = db.stock.filter((s) => s.total - s.inUse < s.min)
  const itemSort = useSort(items, [(s) => s.name, (s) => s.total, (s) => s.inUse, (s) => s.total - s.inUse, (s) => s.min, (s) => (s.total - s.inUse < s.min ? 0 : 1), null])
  const moveSort = useSort(db.moves, [(m) => m.date, (m) => db.stock.find((s) => s.id === m.itemId)?.name, (m) => KIND_LABEL[m.kind], (m) => m.qty, (m) => (m.eventId ? eventName(db, m.eventId) : ''), (m) => m.note, null])

  const apply = (item: StockItem, kind: Kind, qty: number, eventId: string | undefined, note: string) => {
    const delta = { entrada: { total: qty, inUse: 0 }, baixa: { total: -qty, inUse: 0 }, reserva: { total: 0, inUse: qty }, devolução: { total: 0, inUse: -qty } }[kind]
    set((s) => ({
      ...s,
      stock: s.stock.map((x) => (x.id === item.id ? { ...x, total: x.total + delta.total, inUse: x.inUse + delta.inUse } : x)),
      moves: [{ id: uid('m'), itemId: item.id, kind, qty, eventId, date: TODAY, note }, ...s.moves],
    }))
    setAct(null)
  }

  return (
    <>
      <PageHead title="Estoque" sub="Louças, talheres, taças e equipamentos." actions={<button className="btn btn-primary" onClick={() => setNewItem(true)}><Plus size={18} /> Novo item</button>} />
      {low.length > 0 && (
        <div className="rounded-2xl bg-wine-50 border border-wine-100 p-4 mb-5 flex gap-3 text-sm">
          <AlertTriangle className="text-wine shrink-0" size={20} />
          <p><b className="text-wine">{low.length} {low.length === 1 ? 'item abaixo' : 'itens abaixo'} do mínimo:</b> {low.map((s) => `${s.name} (${s.total - s.inUse})`).join(', ')}.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Tabs value={tab} onChange={setTab} items={[{ id: 'itens', label: 'Materiais' }, { id: 'hist', label: 'Histórico' }]} />
        {tab === 'itens' && <div className="relative ml-auto w-full sm:w-64"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" /><input className="input !pl-10" placeholder="Buscar item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar item" /></div>}
      </div>

      {tab === 'itens' && (items.length === 0 ? <div className="card"><Empty title="Nenhum item encontrado" text="Ajuste a busca ou cadastre um novo item." /></div> : (
        <>
          <div className="card overflow-x-auto hidden md:block">
            <table className="rtable w-full md:min-w-[820px]">
              <thead><tr>{itemSort.th(0, 'Item')}{itemSort.th(1, 'Total', 'th text-right')}{itemSort.th(2, 'Em uso', 'th text-right')}{itemSort.th(3, 'Disponível', 'th text-right')}{itemSort.th(4, 'Mínimo', 'th text-right')}{itemSort.th(5, 'Situação')}<th className="th">Ações</th></tr></thead>
              <tbody>
                {itemSort.sorted.map((s) => {
                  const av = s.total - s.inUse
                  return (
                    <tr key={s.id}>
                      <td className="td"><span className="flex items-center gap-3"><Photo s={s} /><span><b>{s.name}</b><span className="block text-xs text-ink-soft">{s.cat}</span></span></span></td>
                      <td className="td text-right tabular-nums">{s.total}</td><td className="td text-right tabular-nums">{s.inUse}</td>
                      <td className={`td text-right tabular-nums font-semibold ${av < s.min ? 'text-wine' : ''}`}>{av}</td><td className="td text-right tabular-nums">{s.min}</td>
                      <td className="td">{av < s.min ? <Badge tone="bad"><AlertTriangle size={12} /> Baixo</Badge> : <Badge tone="ok">Ok</Badge>}</td>
                      <td className="td"><Actions s={s} on={(kind) => setAct({ item: s, kind })} onEdit={() => setEditItem(s)} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">
            {items.map((s) => {
              const av = s.total - s.inUse
              return (
                <div key={s.id} className={`card p-4 ${av < s.min ? 'border-wine-200' : ''}`}>
                  <div className="flex justify-between gap-2"><div className="flex items-center gap-3"><Photo s={s} /><div><b>{s.name}</b><p className="text-xs text-ink-soft">{s.cat}</p></div></div>{av < s.min ? <Badge tone="bad">Baixo</Badge> : <Badge tone="ok">Ok</Badge>}</div>
                  <dl className="grid grid-cols-4 gap-2 text-center mt-3 text-xs text-ink-soft">
                    {[['Total', s.total], ['Em uso', s.inUse], ['Disp.', av], ['Mín.', s.min]].map(([l, v]) => <div key={l as string} className="bg-cream rounded-xl py-2"><dt>{l}</dt><dd className={`text-base font-display ${l === 'Disp.' && av < s.min ? 'text-wine' : 'text-ink'}`}>{v}</dd></div>)}
                  </dl>
                  <div className="mt-3"><Actions s={s} on={(kind) => setAct({ item: s, kind })} onEdit={() => setEditItem(s)} /></div>
                </div>
              )
            })}
          </div>
        </>
      ))}

      {tab === 'hist' && (
        <div className="card overflow-x-auto">
          {db.moves.length === 0 ? <Empty title="Sem movimentações" /> : (
            <table className="rtable w-full md:min-w-[640px]">
              <thead><tr>{moveSort.th(0, 'Data')}{moveSort.th(1, 'Item')}{moveSort.th(2, 'Tipo')}{moveSort.th(3, 'Qtd.', 'th text-right')}{moveSort.th(4, 'Evento')}{moveSort.th(5, 'Observação')}<th className="th">Ações</th></tr></thead>
              <tbody>{moveSort.sorted.map((m) => <tr key={m.id}><td className="td whitespace-nowrap">{fmtDate(m.date)}</td><td className="td">{db.stock.find((s) => s.id === m.itemId)?.name}</td><td className="td"><Badge tone={KIND_TONE[m.kind]}>{KIND_LABEL[m.kind]}</Badge></td><td className="td text-right tabular-nums">{m.qty}</td><td className="td">{m.eventId ? eventName(db, m.eventId) : '—'}</td><td className="td text-ink-soft">{m.note}</td>
                <td className="td"><span className="inline-flex gap-1">
                  <button className="btn btn-ghost btn-icon" aria-label="Editar movimentação" onClick={() => setEditMove(m)}><Pencil size={15} /></button>
                  {armMove === m.id
                    ? <button className="btn btn-sm bg-wine text-white" onClick={() => removeMove(m)}>Excluir e refazer saldo</button>
                    : <button className="btn btn-ghost btn-icon" aria-label="Excluir movimentação" onClick={() => setArmMove(m.id)}><Trash2 size={15} /></button>}
                </span></td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
      {act && <MoveForm item={act.item} kind={act.kind} onClose={() => setAct(null)} onSave={apply} />}
      {db.moves.length > 0 && tab === 'hist' && <p className="text-xs text-ink-soft mt-2">Editar ou excluir uma movimentação refaz o saldo do item.</p>}
      {editItem && <ItemForm key={editItem.id} item={editItem} onClose={() => setEditItem(null)} onSave={saveItem} onDelete={deleteItem} />}
      {editMove && <MoveEdit m={editMove} onClose={() => setEditMove(null)} onSave={(m) => saveMove(editMove, m)} />}
      {newItem && <ItemForm onClose={() => setNewItem(false)} onSave={(i) => { set((s) => ({ ...s, stock: [...s.stock, i], moves: [{ id: uid('m'), itemId: i.id, kind: 'entrada', qty: i.total, date: TODAY, note: 'Cadastro inicial' }, ...s.moves] })); setNewItem(false) }} />}
    </>
  )
}

function Actions({ s, on, onEdit }: { s: StockItem; on: (k: Kind) => void; onEdit: () => void }) {
  const b = 'btn btn-ghost btn-sm'
  return (
    <div className="flex flex-wrap gap-1.5">
      <button className={b} onClick={() => on('entrada')}><ArrowDownToLine size={14} /> Entrada</button>
      <button className={b} onClick={() => on('baixa')}><ArrowUpFromLine size={14} /> Baixa</button>
      <button className={b} onClick={() => on('reserva')}><CalendarCheck size={14} /> Reservar</button>
      {s.inUse > 0 && <button className={b} onClick={() => on('devolução')}><CornerUpLeft size={14} /> Devolver</button>}
      <button className={b} onClick={onEdit}><Pencil size={14} /> Editar</button>
    </div>
  )
}

function MoveForm({ item, kind, onClose, onSave }: { item: StockItem; kind: Kind; onClose: () => void; onSave: (i: StockItem, k: Kind, q: number, ev: string | undefined, n: string) => void }) {
  const { db } = useDB()
  const needsEvent = kind === 'reserva' || kind === 'devolução'
  const [qty, setQty] = useState('')
  const [ev, setEv] = useState(needsEvent ? (db.events.find((e) => e.date >= TODAY && e.status !== 'cancelado')?.id ?? '') : '')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<{ qty?: string; ev?: string }>({})
  const av = item.total - item.inUse
  const max = kind === 'devolução' ? item.inUse : kind === 'entrada' ? Infinity : av
  const submit = () => {
    const e: typeof err = {}
    const n = +qty
    if (!Number.isInteger(n) || n < 1) e.qty = 'Informe uma quantidade inteira maior que zero.'
    else if (n > max) e.qty = kind === 'devolução' ? `Apenas ${item.inUse} em uso.` : `Apenas ${av} disponíveis.`
    if (needsEvent && !ev) e.ev = 'Selecione o evento.'
    setErr(e)
    if (!Object.keys(e).length) onSave(item, kind, n, ev || undefined, note)
  }
  return (
    <Modal title={`${KIND_LABEL[kind]} — ${item.name}`} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Confirmar</button></>}>
      <p className="text-sm text-ink-soft mb-4">Total {item.total} · em uso {item.inUse} · disponível <b className="text-ink">{av}</b></p>
      <div className="grid gap-4">
        <Field label="Quantidade *" error={err.qty}><Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} invalid={!!err.qty} autoFocus /></Field>
        {(needsEvent || kind === 'baixa') && <Field label={needsEvent ? 'Evento *' : 'Evento (opcional)'} error={err.ev}><Select value={ev} onChange={(e) => setEv(e.target.value)} invalid={!!err.ev}>{!needsEvent && <option value="">Nenhum</option>}{needsEvent && <option value="">Selecione…</option>}{db.events.filter((e) => e.status !== 'cancelado').map((e) => <option key={e.id} value={e.id}>{e.type} — {e.client} ({fmtDate(e.date)})</option>)}</Select></Field>}
        <Field label="Observação"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'baixa' ? 'Ex.: quebra, perda, consumo' : ''} /></Field>
      </div>
    </Modal>
  )
}

function MoveEdit({ m, onClose, onSave }: { m: Move; onClose: () => void; onSave: (m: Move) => void }) {
  const { db } = useDB()
  const [f, setF] = useState(m)
  const ok = Number.isInteger(f.qty) && f.qty > 0 && !!f.date
  return (
    <Modal title="Editar movimentação" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={!ok} onClick={() => onSave(f)}>Salvar</button></>}>
      <p className="text-sm text-ink-soft mb-4">{db.stock.find((s) => s.id === m.itemId)?.name}. O saldo do item é refeito com os valores novos.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Tipo"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })}>{(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select></Field>
        <Field label="Quantidade"><Input type="number" min={1} value={f.qty || ''} onChange={(e) => setF({ ...f, qty: +e.target.value })} /></Field>
        <Field label="Data"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Evento"><Select value={f.eventId ?? ''} onChange={(e) => setF({ ...f, eventId: e.target.value || undefined })}><option value="">Nenhum</option>{db.events.map((e) => <option key={e.id} value={e.id}>{e.type} — {e.client} ({fmtDate(e.date)})</option>)}</Select></Field>
        <Field label="Observação" className="sm:col-span-2"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}

function ItemForm({ item, onClose, onSave, onDelete }: { item?: StockItem; onClose: () => void; onSave: (i: StockItem) => void; onDelete?: (id: string) => void }) {
  const [f, setF] = useState(item ? { name: item.name, cat: item.cat, total: String(item.total), min: String(item.min), photo: item.photo ?? '' } : { name: '', cat: 'Louças', total: '', min: '', photo: '' })
  const [arm, setArm] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Informe o nome.'
    if (!(+f.total >= 0) || f.total === '') e.total = 'Informe a quantidade.'
    if (!(+f.min >= 0) || f.min === '') e.min = 'Informe o mínimo.'
    if (item && +f.total < item.inUse) e.total = `Há ${item.inUse} em uso; o total não pode ser menor.`
    setErrs(e)
    if (!Object.keys(e).length) onSave({ id: item?.id ?? uid('s'), name: f.name.trim(), cat: f.cat, total: +f.total, inUse: item?.inUse ?? 0, min: +f.min, photo: f.photo || undefined })
  }
  return (
    <Modal title={item ? 'Editar item' : 'Novo item de estoque'} onClose={onClose} footer={<>
      {item && onDelete && (arm ? <button className="btn bg-wine text-white mr-auto" onClick={() => onDelete(item.id)}>Excluir item e histórico</button> : <button className="btn btn-ghost mr-auto" onClick={() => setArm(true)}><Trash2 size={16} /> Excluir</button>)}
      <button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>{item ? 'Salvar' : 'Cadastrar'}</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Nome *" error={errs.name} className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} invalid={!!errs.name} /></Field>
        <Field label="Categoria"><Select value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{['Louças', 'Talheres', 'Taças e copos', 'Enxoval', 'Equipamentos', 'Insumos'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Quantidade total *" error={errs.total}><Input type="number" min={0} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} invalid={!!errs.total} /></Field>
        <Field label="Quantidade mínima *" error={errs.min}><Input type="number" min={0} value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} invalid={!!errs.min} /></Field>
        <div className="sm:col-span-2 flex items-center gap-3">
          <button type="button" className="w-20 h-20 rounded-2xl border border-dashed border-wine-200 bg-cream grid place-items-center overflow-hidden text-wine" onClick={() => file.current?.click()} aria-label="Escolher foto do produto">{f.photo ? <img src={f.photo} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={22} />}</button>
          <span className="text-sm text-ink-soft">Foto do produto (opcional). Toque para tirar ou escolher uma foto.</span>
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={async (e) => { const x = e.target.files?.[0]; if (x) { try { setF({ ...f, photo: await fileToPhoto(x, photoMax()) }); toast('Foto adicionada') } catch { toast('Não consegui abrir essa foto.', 'erro') } }; e.target.value = '' }} />
        </div>
      </div>
    </Modal>
  )
}

/** Foto do item: toque para trocar */
function Photo({ s }: { s: StockItem }) {
  const { set } = useDB()
  const file = useRef<HTMLInputElement>(null)
  const [big, setBig] = useState(false)
  const setPhoto = (photo?: string) => set((d) => ({ ...d, stock: d.stock.map((x) => (x.id === s.id ? { ...x, photo } : x)) }))
  const pick = async (f: File) => { try { setPhoto(await fileToPhoto(f, photoMax())); toast('Foto atualizada') } catch { toast('Não consegui abrir essa foto.', 'erro') } }
  return (
    <>
      <button type="button" title={s.photo ? 'Ver foto' : 'Adicionar foto'} aria-label={s.photo ? `Ver foto de ${s.name}` : `Adicionar foto de ${s.name}`} onClick={() => (s.photo ? setBig(true) : file.current?.click())} className="w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-cream border border-line grid place-items-center text-ink-soft hover:border-wine-200 hover:text-wine">
        {s.photo ? <img src={s.photo} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={18} />}
      </button>
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} />
      {big && s.photo && (
        <Modal title={s.name} onClose={() => setBig(false)} footer={<>
          <button className="btn btn-ghost mr-auto" onClick={() => { setPhoto(undefined); setBig(false); toast('Foto removida', 'info') }}><Trash2 size={16} /> Remover foto</button>
          <button className="btn btn-outline" onClick={() => file.current?.click()}><ImagePlus size={16} /> Trocar foto</button>
          <button className="btn btn-primary" onClick={() => setBig(false)}>Fechar</button>
        </>}>
          <img src={s.photo} alt={`Foto de ${s.name}`} className="w-full max-h-[70dvh] object-contain rounded-2xl bg-cream" />
        </Modal>
      )}
    </>
  )
}
