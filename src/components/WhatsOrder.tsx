import { useEffect, useState } from 'react'
import { ClipboardPaste, MessageCircle } from 'lucide-react'
import { Field, Input, Modal, Select, Textarea } from './ui'
import { useDB, type Order } from '@/lib/store'
import { EVENT_MENUS, FROZEN_PLANS } from '@/lib/catalog'
import { sameName } from '@/lib/phone'
import { TODAY, uid } from '@/lib/utils'

/** Lê a mensagem que o site monta (linhas "*Rótulo:* valor") ou um texto livre e devolve o que deu para entender.
 *  v15: leitura linha a linha (o rótulo tem que abrir a linha), então "Local" dentro de uma frase não confunde. */
export function parseWhats(msg: string) {
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  const lines = msg.replace(/\r/g, '').split('\n').map((l) => l.trim())
  const fields: Record<string, string> = {}
  for (const l of lines) {
    const m = l.match(/^[*_\s]*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ /]{1,28}?)\s*[*_]*:\s*[*_]*\s*(.+)$/)
    if (m && m[2].replace(/[*_\s]/g, '')) { const k = norm(m[1]); if (!(k in fields)) fields[k] = m[2].replace(/\*/g, '').trim() }
  }
  const get = (...ks: string[]) => { for (const k of ks) { const v = fields[norm(k)]; if (v) return v } return '' }
  const kind: Order['kind'] = /pratos congelados|congelad|di[aá]ria|pratos escolhidos/i.test(msg) && !/or[cç]amento para um evento/i.test(msg) ? 'pratos' : 'evento'
  const dishes = lines.filter((l) => /^[•\-*]\s/.test(l) && !/^\*[^*]+:\*/.test(l))
    .map((l) => l.replace(/^[•\-*]\s*/, '')).map((l) => { const m = l.match(/^(\d+)\s*x\s+(.+)/i); return m ? `${m[1]}x ${m[2]}` : l })
  const date = get('Data', 'Entrega desejada', 'Entrega').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  const plan = FROZEN_PLANS.find((p) => get('Diária', 'Diaria').toLowerCase().includes(p.name.toLowerCase()))
  const yes = (k: string) => /^(sim|s|yes)\b/i.test(get(k))
  return {
    kind, name: get('Nome'), phone: get('Contato', 'Telefone', 'WhatsApp'), type: get('Cardápio', 'Tipo', 'Evento'),
    guests: get('Convidados', 'Pessoas').replace(/\D/g, ''), place: get('Local', 'Endereço / bairro', 'Endereço', 'Bairro'),
    date: date ? `${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}` : '',
    plan: plan?.name ?? '', dishes: dishes.join('\n'), note: get('Observações', 'Observacoes'),
    extras: [yes('Louças') && 'Louças', yes('Bar') && 'Bar'].filter(Boolean) as string[],
  }
}

const BLANK = { kind: 'evento' as Order['kind'], name: '', phone: '', type: '', guests: '', date: '', place: '', plan: FROZEN_PLANS[0].name as string, dishes: '', total: '', note: '', extras: [] as string[] }

/** Registrar à mão um pedido que chegou pelo WhatsApp. Também cria a ficha do cliente, se ainda não existir. */
export default function WhatsOrder({ onClose, onDone, kind, initial }: { onClose: () => void; onDone?: (o: Order) => void; kind?: Order['kind']; initial?: string }) {
  const { set } = useDB()
  const [paste, setPaste] = useState(initial ?? '')
  const [f, setF] = useState({ ...BLANK, kind: kind ?? BLANK.kind })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [read, setRead] = useState('')
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const fill = () => {
    const p = parseWhats(paste)
    const plan = FROZEN_PLANS.find((x) => x.name === (p.plan || f.plan))
    setF((x) => ({ ...x, ...Object.fromEntries(Object.entries(p).filter(([, v]) => (Array.isArray(v) ? v.length : v))), total: p.kind === 'pratos' && plan ? String(plan.price) : x.total, note: x.note || p.note || (p.name ? '' : paste.trim()) }))
    setRead(p.name || p.type || p.dishes ? 'Preenchi o que deu para ler. Confira os campos abaixo.' : 'Não reconheci o formato. Coloquei a mensagem nas observações; preencha os campos.')
  }
  useEffect(() => { if (initial?.trim()) fill() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Informe o nome do cliente.'
    if (f.kind === 'pratos' && !f.dishes.trim()) e.dishes = 'Informe os pratos.'
    setErrs(e)
    if (Object.keys(e).length) return
    const items = f.kind === 'pratos'
      ? f.dishes.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(\d+)\s*x\s+(.+)/i); return { name: m ? m[2] : l, qty: m ? +m[1] : 1, price: 0 } })
      : []
    const order: Order = {
      id: uid('o'), kind: f.kind, createdAt: TODAY, name: f.name.trim(), phone: f.phone.trim() || undefined, status: 'novo', source: 'whatsapp', note: f.note.trim() || undefined,
      items, total: +f.total || 0, plan: f.kind === 'pratos' ? f.plan : undefined,
      event: f.kind === 'evento' ? { type: f.type || 'Evento', menus: f.type ? [f.type] : [], extras: f.extras, date: f.date, place: f.place.trim(), guests: +f.guests || 0 } : undefined,
    }
    set((d) => ({
      ...d, orders: [order, ...d.orders],
      clients: d.clients.some((c) => sameName(c.name, order.name)) ? d.clients.map((c) => (sameName(c.name, order.name) && !c.phone && order.phone ? { ...c, phone: order.phone } : c))
        : [...d.clients, { id: uid('k'), name: order.name, phone: order.phone ?? '', email: '', doc: '', address: '', birthday: '', origin: 'WhatsApp', notes: '', created: TODAY }],
    }))
    onDone?.(order)
    onClose()
  }
  return (
    <Modal title="Registrar pedido do WhatsApp" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Registrar pedido</button></>}>
      <div className="space-y-4">
        <div className="rounded-2xl bg-cream-2 p-3 space-y-2">
          <p className="text-sm flex items-center gap-2"><MessageCircle size={16} className="text-wine shrink-0" /> Cole a mensagem do cliente para preencher sozinho (opcional).</p>
          <Textarea aria-label="Mensagem do WhatsApp" rows={4} placeholder="Cole aqui a conversa ou o pedido…" value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button className="btn btn-outline btn-sm" disabled={!paste.trim()} onClick={fill}><ClipboardPaste size={15} /> Preencher com a mensagem</button>
          {read && <p role="status" className="text-xs text-ink-soft">{read}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de pedido">
          {([['evento', 'Evento'], ['pratos', 'Pratos congelados']] as const).map(([id, t]) => (
            <button key={id} role="radio" aria-checked={f.kind === id} onClick={() => up({ kind: id, ...(id === 'pratos' && !f.total ? { total: String(FROZEN_PLANS.find((p) => p.name === f.plan)?.price ?? '') } : {}) })} className={`rounded-2xl border p-3 text-sm font-medium ${f.kind === id ? 'border-wine bg-wine-50 text-wine' : 'border-line'}`}>{t}</button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nome do cliente *" error={errs.name}><Input value={f.name} onChange={(e) => up({ name: e.target.value })} invalid={!!errs.name} /></Field>
          <Field label="WhatsApp do cliente"><Input type="tel" inputMode="tel" placeholder="(11) 90000-0000" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field>
          {f.kind === 'evento' ? <>
            <Field label="Tipo de evento / cardápio"><Select value={f.type} onChange={(e) => up({ type: e.target.value })}>{[...new Set(['', ...EVENT_MENUS, f.type])].map((t) => <option key={t} value={t}>{t || 'Escolha…'}</option>)}</Select></Field>
            <Field label="Data do evento"><Input type="date" value={f.date} onChange={(e) => up({ date: e.target.value })} /></Field>
            <Field label="Convidados"><Input type="number" min={0} value={f.guests} onChange={(e) => up({ guests: e.target.value })} /></Field>
            <Field label="Local"><Input value={f.place} onChange={(e) => up({ place: e.target.value })} /></Field>
          </> : <>
            <Field label="Diária"><Select value={f.plan} onChange={(e) => up({ plan: e.target.value, total: String(FROZEN_PLANS.find((p) => p.name === e.target.value)?.price ?? f.total) })}>{FROZEN_PLANS.map((p) => <option key={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Valor (R$)"><Input type="number" min={0} step="0.01" value={f.total} onChange={(e) => up({ total: e.target.value })} /></Field>
            <Field label="Pratos (um por linha, use 2x para repetir) *" error={errs.dishes} className="sm:col-span-2"><Textarea rows={5} value={f.dishes} onChange={(e) => up({ dishes: e.target.value })} invalid={!!errs.dishes} placeholder={'2x Lasanha à bolonhesa\nBobó de camarão'} /></Field>
          </>}
          <Field label="Observações" className="sm:col-span-2"><Textarea value={f.note} onChange={(e) => up({ note: e.target.value })} /></Field>
        </div>
      </div>
    </Modal>
  )
}
