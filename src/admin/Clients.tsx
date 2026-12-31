import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, LayoutGrid, List, MessageCircle, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { useSort } from '@/lib/sort'
import { photoMax } from '@/lib/photo'
import { toast } from '@/lib/toast'
import { Badge, Empty, Field, Input, Modal, PageHead, Section, Select, Stat, Textarea } from '@/components/ui'
import { useDB, type Client, type DB } from '@/lib/store'
import { docTotal } from '@/lib/docs'
import { phoneOf, sameName, waTo } from '@/lib/phone'
import { brl, fileToPhoto, fmtDate, TODAY, uid } from '@/lib/utils'
import { useAdminNav } from './nav'

const ORIGINS = ['WhatsApp', 'Site', 'Instagram', 'Indicação', 'Cliente antigo', 'Outro']
const BLANK: Client = { id: '', name: '', phone: '', email: '', doc: '', address: '', birthday: '', origin: 'WhatsApp', notes: '', created: TODAY }

/** Tudo o que o cliente já fez com a Chef, achado pelo nome */
export function clientHistory(db: DB, name: string) {
  const events = db.events.filter((e) => sameName(e.client, name)).sort((a, b) => b.date.localeCompare(a.date))
  const docs = db.docs.filter((d) => sameName(d.client, name)).sort((a, b) => b.updated.localeCompare(a.updated))
  const orders = db.orders.filter((o) => sameName(o.name, name)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const approved = docs.filter((d) => d.kind === 'orcamento' && !d.promo && d.status === 'fechada')
  const live = events.filter((e) => e.status !== 'cancelado')
  const spent = live.reduce((a, e) => a + e.value, 0) + orders.filter((o) => o.kind === 'pratos' && o.status === 'convertido').reduce((a, o) => a + o.total, 0)
  const owed = db.payments.filter((p) => live.some((e) => e.id === p.eventId)).reduce((a, p) => a + Math.max(0, p.total - p.paid), 0)
  const last = [...live.map((e) => e.date), ...orders.map((o) => o.createdAt)].filter((d) => d <= TODAY).sort().pop() ?? ''
  const next = live.filter((e) => e.date >= TODAY).map((e) => e.date).sort()[0] ?? ''
  return { events, docs, orders, approved, spent, owed, last, next }
}

export default function Clients() {
  const { db, set } = useDB()
  const { intent, clear } = useAdminNav()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Client | null>(null)
  // v29: os clientes também podem ser vistos em lista (a escolha fica guardada)
  const [view, setViewState] = useState<'cartoes' | 'lista'>(() => { try { return localStorage.getItem('chef-clientes-view') === 'lista' ? 'lista' : 'cartoes' } catch { return 'cartoes' } })
  const setView = (v: 'cartoes' | 'lista') => { setViewState(v); try { localStorage.setItem('chef-clientes-view', v) } catch { /* sem armazenamento */ } }
  useEffect(() => {
    if (intent.clientId) { setEdit(db.clients.find((c) => c.id === intent.clientId) ?? null); clear() }
  }, [intent, db.clients, clear])

  // Nomes que aparecem em eventos, pedidos e documentos e ainda não têm ficha
  const missing = useMemo(() => {
    const names = [...db.events.map((e) => e.client), ...db.orders.map((o) => o.name), ...db.docs.filter((d) => !d.promo).map((d) => d.client)].filter((n) => n.trim())
    const out: string[] = []
    for (const n of names) if (!db.clients.some((c) => sameName(c.name, n)) && !out.some((x) => sameName(x, n))) out.push(n.trim())
    return out
  }, [db])
  const importAll = () => set((d) => ({ ...d, clients: [...d.clients, ...missing.map((name) => ({ ...BLANK, id: uid('k'), name, phone: phoneOf(d, name), origin: d.orders.some((o) => sameName(o.name, name)) ? 'Site' : 'Cliente antigo' }))] }))

  const rows = db.clients.map((c) => ({ c, h: clientHistory(db, c.name) }))
    .filter(({ c }) => !q.trim() || `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.h.next || b.h.last).localeCompare(a.h.next || a.h.last) || a.c.name.localeCompare(b.c.name))

  const listSort = useSort(rows, [({ c }) => c.name, ({ c }) => c.phone, ({ c }) => c.origin, ({ h }) => h.events.length, ({ h }) => h.spent, ({ h }) => h.next || null, ({ h }) => h.owed, null])

  const save = (c: Client) => {
    set((d) => ({ ...d, clients: d.clients.some((x) => x.id === c.id) ? d.clients.map((x) => (x.id === c.id ? c : x)) : [...d.clients, c] }))
    setEdit(null)
  }

  return (
    <>
      <PageHead title="Clientes" sub="Ficha de cada cliente com eventos, propostas e pedidos." actions={<button className="btn btn-primary" onClick={() => setEdit({ ...BLANK, id: uid('k') })}><Plus size={18} /> Novo cliente</button>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
        <Stat label="Clientes" value={String(db.clients.length)} />
        <Stat label="Com evento marcado" value={String(rows.filter((r) => r.h.next).length)} />
        <Stat label="Saldo a receber" value={brl(rows.reduce((a, r) => a + r.h.owed, 0))} />
        <Stat label="Vindos do WhatsApp" value={String(db.clients.filter((c) => c.origin === 'WhatsApp').length)} />
      </div>
      {missing.length > 0 && (
        <div className="card p-4 mb-5 flex flex-wrap items-center gap-3">
          <UserPlus size={20} className="text-wine shrink-0" />
          <p className="text-sm flex-1 min-w-[12rem]"><b>{missing.length} {missing.length === 1 ? 'nome' : 'nomes'}</b> de eventos, pedidos e documentos ainda sem ficha: {missing.slice(0, 4).join(', ')}{missing.length > 4 ? '…' : ''}</p>
          <button className="btn btn-outline btn-sm" onClick={importAll}>Criar as fichas</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[14rem] max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input className="input pl-10" aria-label="Buscar cliente" placeholder="Buscar por nome, telefone ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="inline-flex rounded-full border border-line bg-white p-0.5" role="group" aria-label="Modo de exibição">
          <button onClick={() => setView('cartoes')} aria-pressed={view === 'cartoes'} className={`px-3 py-1 rounded-full text-sm inline-flex items-center gap-1.5 ${view === 'cartoes' ? 'bg-wine text-white' : 'text-ink-soft'}`}><LayoutGrid size={14} /> Cartões</button>
          <button onClick={() => setView('lista')} aria-pressed={view === 'lista'} className={`px-3 py-1 rounded-full text-sm inline-flex items-center gap-1.5 ${view === 'lista' ? 'bg-wine text-white' : 'text-ink-soft'}`}><List size={14} /> Lista</button>
        </div>
      </div>
      {rows.length === 0 ? <div className="card"><Empty title={q ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'} text="As fichas também são criadas sozinhas quando você registra um pedido do WhatsApp." /></div> : view === 'lista' ? (
        <div className="card overflow-x-auto">
          <table className="rtable w-full md:min-w-[760px]">
            <thead><tr>{listSort.th(0, 'Cliente')}{listSort.th(1, 'Telefone')}{listSort.th(2, 'Origem')}{listSort.th(3, 'Eventos', 'th text-right')}{listSort.th(4, 'Total em eventos', 'th text-right')}{listSort.th(5, 'Próximo evento')}{listSort.th(6, 'Saldo a receber', 'th text-right')}<th className="th" /></tr></thead>
            <tbody>
              {listSort.sorted.map(({ c, h }) => (
                <tr key={c.id}>
                  <td className="td"><button className="flex items-center gap-2.5 text-left font-medium hover:underline" onClick={() => setEdit(c)}><Avatar c={c} size="w-8 h-8" />{c.name}</button></td>
                  <td className="td">{c.phone || '—'}</td>
                  <td className="td">{c.origin || '—'}</td>
                  <td className="td text-right tabular-nums">{h.events.length}</td>
                  <td className="td text-right tabular-nums">{h.spent > 0 ? brl(h.spent) : '—'}</td>
                  <td className="td">{h.next ? fmtDate(h.next) : '—'}</td>
                  <td className="td text-right tabular-nums">{h.owed > 0 ? <b className="text-wine">{brl(h.owed)}</b> : '—'}</td>
                  <td className="td text-right">{c.phone && <a className="btn btn-ghost btn-icon" aria-label={`WhatsApp de ${c.name}`} href={waTo(c.phone, `Olá, ${c.name.split(' ')[0]}! `)} target="_blank" rel="noopener"><MessageCircle size={17} /></a>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {rows.map(({ c, h }) => (
            <li key={c.id} className="card p-4 relative hover:border-wine-200 transition-colors min-w-0">
              <div className="flex items-start gap-3">
                <Avatar c={c} />
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium leading-snug"><button className="text-left after:absolute after:inset-0" onClick={() => setEdit(c)}>{c.name}</button></h3>
                  <p className="text-sm text-ink-soft truncate">{c.phone || 'Sem telefone'}{c.origin ? ` · ${c.origin}` : ''}</p>
                </div>
                {c.phone && <a className="btn btn-ghost btn-icon relative z-10" aria-label={`WhatsApp de ${c.name}`} href={waTo(c.phone, `Olá, ${c.name.split(' ')[0]}! `)} target="_blank" rel="noopener"><MessageCircle size={17} /></a>}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3 text-xs">
                <Badge tone="neutral">{h.events.length} {h.events.length === 1 ? 'evento' : 'eventos'}</Badge>
                {h.spent > 0 && <Badge tone="neutral">{brl(h.spent)}</Badge>}
                {h.approved.length > 0 && <Badge tone="ok">{h.approved.length} {h.approved.length === 1 ? 'proposta aprovada' : 'propostas aprovadas'}</Badge>}
                {h.next && <Badge tone="ok">Próximo {fmtDate(h.next)}</Badge>}
                {h.owed > 0 && <Badge tone="warn">Deve {brl(h.owed)}</Badge>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <ClientForm key={edit.id} client={edit} isNew={!db.clients.some((c) => c.id === edit.id)} onClose={() => setEdit(null)} onSave={save} onDelete={(id) => { set((d) => ({ ...d, clients: d.clients.filter((c) => c.id !== id) })); setEdit(null) }} />}
    </>
  )
}

/** Bolinha do cliente: a foto, ou a inicial do nome quando não há foto */
function Avatar({ c, size = 'w-11 h-11' }: { c: Pick<Client, 'name' | 'photo'>; size?: string }) {
  return c.photo
    ? <img src={c.photo} alt={`Foto de ${c.name}`} className={`${size} shrink-0 rounded-full object-cover border border-line`} />
    : <span className={`${size} shrink-0 rounded-full bg-wine-50 text-wine grid place-items-center font-display text-lg`}>{c.name.trim()[0]?.toUpperCase()}</span>
}

function ClientForm({ client, isNew, onClose, onSave, onDelete }: { client: Client; isNew: boolean; onClose: () => void; onSave: (c: Client) => void; onDelete: (id: string) => void }) {
  const { db } = useDB()
  const { go } = useAdminNav()
  const [f, setF] = useState(client)
  const [err, setErr] = useState('')
  const [arm, setArm] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const up = (p: Partial<Client>) => setF((x) => ({ ...x, ...p }))
  const h = clientHistory(db, f.name)
  const submit = () => {
    if (!f.name.trim()) return setErr('Informe o nome.')
    if (db.clients.some((c) => c.id !== f.id && sameName(c.name, f.name))) return setErr('Já existe uma ficha com esse nome.')
    onSave({ ...f, name: f.name.trim() })
  }
  return (
    <Modal wide={!isNew} title={isNew ? 'Novo cliente' : f.name} onClose={onClose} footer={<>
      {!isNew && (arm ? <button className="btn btn-primary mr-auto" onClick={() => onDelete(f.id)}><Trash2 size={16} /> Apagar a ficha</button> : <button className="btn btn-ghost mr-auto" onClick={() => setArm(true)}><Trash2 size={16} /> Excluir</button>)}
      <button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-primary" onClick={submit}>Salvar</button></>}>
      <div className="space-y-3">
        <Section title="Dados" sub={[f.phone, f.email].filter(Boolean).join(' · ')} alert={!!err}>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 flex items-center gap-4">
              <button type="button" className="relative rounded-full group" onClick={() => file.current?.click()} aria-label={f.photo ? 'Trocar a foto do cliente' : 'Adicionar foto do cliente'} title={f.photo ? 'Trocar foto' : 'Adicionar foto'}>
                <Avatar c={f} size="w-20 h-20" />
                <span className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-wine text-white grid place-items-center border-2 border-[var(--surface)] group-hover:brightness-110"><Camera size={15} /></span>
              </button>
              <div className="text-sm">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => file.current?.click()}><Camera size={15} /> {f.photo ? 'Trocar foto' : 'Adicionar foto'}</button>
                {f.photo && <button type="button" className="btn btn-ghost btn-sm ml-1" onClick={() => up({ photo: undefined })}><Trash2 size={15} /> Remover</button>}
                <p className="text-xs text-ink-soft mt-1.5">Opcional. A foto aparece na lista de clientes.</p>
              </div>
              <input ref={file} type="file" accept="image/*" className="hidden" onChange={async (e) => { const x = e.target.files?.[0]; if (x) { try { up({ photo: await fileToPhoto(x, photoMax(400)) }); toast('Foto adicionada') } catch { toast('Não consegui abrir essa foto.', 'erro') } }; e.target.value = '' }} />
            </div>
            <Field label="Nome *" error={err} className="sm:col-span-2"><Input value={f.name} onChange={(e) => up({ name: e.target.value })} invalid={!!err} /></Field>
            <Field label="WhatsApp"><Input type="tel" inputMode="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} placeholder="(11) 90000-0000" /></Field>
            <Field label="E-mail"><Input type="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field>
            <Field label="CPF ou CNPJ"><Input value={f.doc} onChange={(e) => up({ doc: e.target.value })} /></Field>
            <Field label="Aniversário"><Input type="date" value={f.birthday} onChange={(e) => up({ birthday: e.target.value })} /></Field>
            <Field label="Endereço" className="sm:col-span-2"><Input value={f.address} onChange={(e) => up({ address: e.target.value })} /></Field>
            <Field label="Como conheceu"><Select value={f.origin} onChange={(e) => up({ origin: e.target.value })}>{[...new Set([...ORIGINS, f.origin])].map((o) => <option key={o}>{o}</option>)}</Select></Field>
            <Field label="Observações (gostos, restrições, preferências)" className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => up({ notes: e.target.value })} /></Field>
          </div>
        </Section>
        {!isNew && (
          <Section title="Histórico" sub={`${h.events.length} eventos · ${h.docs.length} documentos · ${h.orders.length} pedidos`}>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-cream-2 p-2.5"><span className="text-xs text-ink-soft block">Já contratou</span><b className="tabular-nums text-sm">{brl(h.spent)}</b></div>
              <div className="rounded-2xl bg-cream-2 p-2.5"><span className="text-xs text-ink-soft block">A receber</span><b className="tabular-nums text-sm">{brl(h.owed)}</b></div>
              <div className="rounded-2xl bg-cream-2 p-2.5"><span className="text-xs text-ink-soft block">Último</span><b className="text-sm">{h.last ? fmtDate(h.last) : '—'}</b></div>
            </div>
            {h.events.length + h.docs.length + h.orders.length === 0 && <p className="text-sm text-ink-soft">Nada ainda com esse nome.</p>}
            <ul className="divide-y divide-line text-sm">
              {h.events.map((e) => <li key={e.id}><button className="w-full flex gap-2 py-2 text-left" onClick={() => go('agenda', { eventId: e.id })}><Users size={15} className="text-wine mt-0.5 shrink-0" /><span className="flex-1 min-w-0">{e.type} · {fmtDate(e.date)}<span className="block text-xs text-ink-soft">{e.guests} convidados · {e.status}</span></span><b className="tabular-nums whitespace-nowrap">{brl(e.value)}</b></button></li>)}
              {h.docs.map((d) => <li key={d.id}><button className="w-full flex gap-2 py-2 text-left" onClick={() => go('docs', { docId: d.id })}><span className="flex-1 min-w-0">{d.title}<span className="block text-xs text-ink-soft">{d.kind === 'orcamento' ? `Proposta ${d.status === 'fechada' ? 'aprovada' : d.status === 'recusada' ? 'não fechou' : 'em aberto'}` : d.kind[0].toUpperCase() + d.kind.slice(1)} · {fmtDate(d.updated)}</span></span>{d.kind === 'orcamento' && d.status === 'fechada' && <Badge tone="ok">Aprovada</Badge>}<span className="tabular-nums whitespace-nowrap text-ink-soft">{docTotal(d) ? brl(docTotal(d)) : ''}</span></button></li>)}
              {h.orders.map((o) => <li key={o.id} className="flex gap-2 py-2"><span className="flex-1 min-w-0">Pedido {o.kind === 'pratos' ? 'de congelados' : 'de evento'} · {fmtDate(o.createdAt)}<span className="block text-xs text-ink-soft">{o.source === 'whatsapp' ? 'WhatsApp' : 'Site'} · {o.status}</span></span>{o.total > 0 && <span className="tabular-nums whitespace-nowrap">{brl(o.total)}</span>}</li>)}
            </ul>
          </Section>
        )}
      </div>
    </Modal>
  )
}
