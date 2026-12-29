// Páginas de pedido do site (v14): cada serviço abre numa aba própria com um mini cardápio interativo.
// O cliente preenche os dados, marca os pratos e envia o pedido pronto pelo WhatsApp (sem carrinho, sem pagamento aqui).
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, MessageCircle, Minus, Plus, ShieldCheck, X } from 'lucide-react'
import { Logo } from '@/components/ui'
import { eventCatalog, frozenMenu, usePublicLibrary } from '@/lib/library'
import { dishWeight, EVENT_EXTRAS, EVENT_MENUS, FROZEN_PLANS } from '@/lib/catalog'
import { CatIcon, menuIcon } from '@/lib/icons'
import { submit, type SubmitResult } from '@/lib/outbox'

/** Diz ao cliente a verdade sobre a entrega do pedido ao app da Chef (o WhatsApp continua sendo o canal principal) */
function notifyDelivery(r: SubmitResult) {
  if (r === 'enviado') toast('Pedido registrado também no app da Chef.')
  else if (r === 'fila') toast('Sem conexão com o app da Chef agora. O pedido ficou salvo neste aparelho e será enviado quando a internet voltar. Mande também pelo WhatsApp.', 'erro')
}
import { useDB, type Order } from '@/lib/store'
import { phoneLabel, useSite } from '@/lib/site'
import { brl, TODAY, uid, waUrl } from '@/lib/utils'
import { toast } from '@/lib/toast'

const params = (hash: string) => new URLSearchParams(hash.split('?')[1] ?? '')
const fmtCount = (n: number) => (Number.isInteger(n) ? `${n} ${n === 1 ? 'prato' : 'pratos'}` : `${String(n).replace('.', ',')} pratos`)

function Shell({ title, italic, text, children }: { title: string; italic: string; text: string; children: React.ReactNode }) {
  const site = useSite()
  return (
    <div className="min-h-dvh bg-cream">
      <header className="sticky top-0 z-30 bg-cream/95 backdrop-blur pt-[env(safe-area-inset-top)] shadow-[0_1px_0_var(--line)]">
        <div className="max-w-[88rem] mx-auto px-4 sm:px-8 h-[68px] flex items-center justify-between gap-3">
          <a href="#/" aria-label="Chef Edna Francysca, voltar ao site"><Logo compact /></a>
          <a href="#/" className="btn btn-ghost btn-sm"><ArrowLeft size={15} /> Voltar ao site</a>
        </div>
        {site.banner.trim() && <p role="status" className="bg-wine text-white text-center text-sm px-4 py-1.5">{site.banner}</p>}
      </header>
      <main className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-10 pb-44">
        <div className="max-w-3xl mb-10">
          <h1 className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.02] tracking-[-.02em] font-normal">{title} <em className="font-semibold">{italic}</em></h1>
          <p className="mt-4 text-lg text-ink-soft">{text}</p>
        </div>
        {children}
      </main>
    </div>
  )
}

const Err = ({ m }: { m?: string }) => (m ? <p role="alert" className="text-sm text-[var(--danger)] mt-1">{m}</p> : null)
const Step = ({ n, title, children, hint }: { n: number; title: string; children: React.ReactNode; hint?: React.ReactNode }) => (
  <fieldset className="min-w-0">
    <legend className="font-display text-2xl mb-1 flex items-center gap-3"><span className="w-8 h-8 rounded-full bg-wine text-white text-base grid place-items-center font-sans">{n}</span>{title}</legend>
    {hint && <p className="text-sm text-ink-soft mb-4 ml-11">{hint}</p>}
    <div className={hint ? '' : 'mt-4'}>{children}</div>
  </fieldset>
)

/* ---------------------------------- EVENTOS ---------------------------------- */
export function OrderEvents({ hash }: { hash: string }) {
  const { set } = useDB()
  const site = useSite()
  const paused = site.pauseEvents
  const lib = usePublicLibrary()
  const catalog = eventCatalog(lib)
  const start = params(hash).get('menu') ?? ''
  const [type, setType] = useState(EVENT_MENUS.includes(start) ? start : '')
  const [cat, setCat] = useState(catalog[0]?.cat ?? '')
  const [sel, setSel] = useState<Record<string, string[]>>({})
  const [need, setNeed] = useState<Record<string, boolean | null>>({ loucas: null, bar: null })
  const [f, setF] = useState({ name: '', phone: '', date: '', place: '', guests: '', note: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  useEffect(() => { document.title = 'Monte o seu evento · Chef Edna Francysca' }, [])

  const total = Object.values(sel).reduce((a, x) => a + x.length, 0)
  const toggle = (c: string, item: string, max: number) => setSel((s) => {
    const cur = s[c] ?? []
    if (cur.includes(item)) return { ...s, [c]: cur.filter((x) => x !== item) }
    if (cur.length >= max) { toast(`Em ${c} dá para escolher até ${max}. Tire um prato para trocar.`, 'info'); return s }
    return { ...s, [c]: [...cur, item] }
  })

  const send = () => {
    const e: Record<string, string> = {}
    if (paused) e.type = 'Os pedidos de evento estão pausados no momento.'
    else if (!type) e.type = 'Escolha o tipo de evento ou cardápio.'
    if (!f.name.trim()) e.name = 'Informe seu nome.'
    if (f.date && f.date < TODAY) e.date = 'Escolha uma data futura.'
    if (f.guests && (!Number.isInteger(+f.guests) || +f.guests < 1)) e.guests = 'Número inválido.'
    setErrs(e)
    if (Object.keys(e).length) { document.getElementById('erro-evento')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    const fmt = (iso: string) => iso.split('-').reverse().join('/')
    const yn = (k: string) => (need[k] === null ? 'a combinar' : need[k] ? 'sim' : 'não')
    const extras = EVENT_EXTRAS.filter((x) => need[x.id]).map((x) => x.name)
    const groups = catalog.map((c) => ({ cat: c.cat, items: sel[c.cat] ?? [] })).filter((g) => g.items.length)
    // Mensagem legível para qualquer pessoa e no padrão que o app reconhece: uma linha "*Rótulo:* valor" por dado
    const msg = [
      '*PEDIDO DE ORÇAMENTO – EVENTO*',
      'Olá, Chef Edna! Gostaria de solicitar um orçamento para um evento.',
      '',
      '*DADOS DO EVENTO*',
      `*Cardápio:* ${type}`,
      f.guests ? `*Convidados:* ${f.guests} pessoas` : null,
      f.date ? `*Data:* ${fmt(f.date)}` : null,
      f.place.trim() ? `*Local:* ${f.place.trim()}` : null,
      `*Louças:* ${yn('loucas')}`,
      `*Bar:* ${yn('bar')}`,
      groups.length ? '' : null,
      groups.length ? '*CARDÁPIO MONTADO*' : null,
      ...groups.flatMap((g) => [`_${g.cat}_`, ...g.items.map((i) => `• ${i}`)]),
      f.note.trim() ? '' : null,
      f.note.trim() ? `*Observações:* ${f.note.trim()}` : null,
      '',
      '*MEUS DADOS*',
      `*Nome:* ${f.name.trim()}`,
      f.phone.trim() ? `*Contato:* ${f.phone.trim()}` : null,
      '',
      'Aguardo seu retorno. Obrigado(a)!',
    ].filter((l) => l !== null).join('\n')
    const order: Order = {
      id: uid('o'), kind: 'evento', createdAt: TODAY, name: f.name.trim(), phone: f.phone.trim() || undefined, status: 'novo', total: 0, note: f.note.trim() || undefined,
      items: groups.flatMap((g) => g.items.map((name) => ({ name, qty: 1, price: 0, cat: g.cat }))),
      event: { type, menus: [type], extras, date: f.date, place: f.place, guests: +f.guests || 0 },
    }
    set((d) => ({ ...d, orders: [order, ...d.orders] }), true)
    toast('Abrindo o WhatsApp para enviar o pedido…')
    void submit({ k: 'o', v: order }).then(notifyDelivery)
    window.open(waUrl(msg), '_blank', 'noopener')
  }

  const cur =catalog.find((c) => c.cat === cat) ?? catalog[0]
  return (
    <Shell title="Monte o seu evento," italic="do seu jeito" text="Conte sobre a celebração, escolha os pratos de cada grupo e envie pelo WhatsApp. A Chef responde com um orçamento sob medida, sem compromisso.">
      {paused && <p role="status" className="notice-warn mb-8 rounded-2xl px-4 py-3 text-sm">Estamos sem receber pedidos de eventos no momento. Veja o aviso no topo ou fale com a Chef pelo WhatsApp {phoneLabel(site.whatsapp)}.</p>}
      <div className="space-y-12">
        <Step n={1} title="Tipo de evento ou cardápio">
          <div id="erro-evento" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5" role="group" aria-label="Tipo de evento">
            {EVENT_MENUS.map((t) => {
              const Icon = menuIcon(t)
              const on = type === t
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => setType(t)} className={`min-w-0 flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all hover:-translate-y-0.5 ${on ? 'bg-wine border-wine text-white shadow-[0_0_0_1px_var(--color-wine)]' : 'bg-[var(--surface)] border-line hover:border-wine-200'}`}>
                  <span className={`w-9 h-9 shrink-0 rounded-xl grid place-items-center ${on ? 'bg-white/15' : 'bg-wine-50 text-wine'}`}><Icon size={18} strokeWidth={1.7} /></span>
                  <span className="font-medium leading-tight min-w-0">{t}</span>
                </button>
              )
            })}
          </div>
          <Err m={errs.type} />
        </Step>

        <Step n={2} title="Sobre o evento">
          <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
            <div>
              <label className="label" htmlFor="ev-name">Seu nome *</label>
              <input id="ev-name" className="input" aria-invalid={!!errs.name} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />
              <Err m={errs.name} />
            </div>
            <div><label className="label" htmlFor="ev-phone">Telefone / WhatsApp</label><input id="ev-phone" className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></div>
            <div>
              <label className="label" htmlFor="ev-date">Data</label>
              <input id="ev-date" type="date" min={TODAY} className="input" aria-invalid={!!errs.date} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
              <Err m={errs.date} />
            </div>
            <div>
              <label className="label" htmlFor="ev-guests">Nº de convidados</label>
              <input id="ev-guests" type="number" min={1} inputMode="numeric" className="input" aria-invalid={!!errs.guests} value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })} />
              <Err m={errs.guests} />
            </div>
            <div className="sm:col-span-2"><label className="label" htmlFor="ev-place">Local</label><input id="ev-place" className="input" placeholder="Bairro ou nome do espaço" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></div>
          </div>
        </Step>

        <Step n={3} title="Escolha os pratos" hint="Toque numa categoria e marque os pratos que você gostaria. Cada grupo tem um limite, e a Chef ajusta tudo com você no orçamento. Se não quiser escolher agora, pode pular.">
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x" role="tablist" aria-label="Categorias do cardápio">
            {catalog.map((c) => {
              const on = c.cat === cat
              const n = (sel[c.cat] ?? []).length
              return (
                <button key={c.cat} role="tab" aria-selected={on} onClick={() => setCat(c.cat)} className={`snap-start shrink-0 inline-flex items-center gap-2 rounded-full border pl-3 pr-4 h-12 transition-all hover:-translate-y-0.5 ${on ? 'bg-wine border-wine text-white' : 'bg-[var(--surface)] border-line hover:border-wine-200'}`}>
                  <span className={`w-7 h-7 rounded-full grid place-items-center ${on ? 'bg-white/15' : 'bg-wine-50 text-wine'}`}><CatIcon cat={c.cat} size={16} /></span>
                  <span className="font-medium whitespace-nowrap">{c.cat}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 tabular-nums ${on ? 'bg-white/20' : n ? 'bg-wine text-white' : 'bg-cream-2 text-ink-soft'}`}>{n}/{c.max}</span>
                </button>
              )
            })}
          </div>
          {cur && (
            <div className="mt-3 rounded-[1.6rem] border border-line bg-[var(--surface)] p-4 sm:p-5">
              <p className="flex items-center gap-2 font-display text-xl mb-1"><CatIcon cat={cur.cat} size={22} className="text-wine" />{cur.cat}</p>
              <p className="text-sm text-ink-soft mb-4">Escolha até <b>{cur.max}</b> · marcados: <b>{(sel[cur.cat] ?? []).length}</b></p>
              <ul className="grid sm:grid-cols-2 gap-2">
                {cur.items.map((n) => {
                  const on = (sel[cur.cat] ?? []).includes(n)
                  const full = !on && (sel[cur.cat] ?? []).length >= cur.max
                  return (
                    <li key={n}>
                      <button type="button" aria-pressed={on} onClick={() => toggle(cur.cat, n, cur.max)} className={`w-full flex items-center gap-3 text-left rounded-2xl border px-3.5 py-2.5 text-[.95rem] leading-snug transition-colors ${on ? 'border-wine bg-wine-50' : full ? 'border-line bg-cream opacity-55' : 'border-line bg-cream hover:border-wine-200'}`}>
                        <span className={`w-6 h-6 rounded-full border-2 grid place-items-center shrink-0 ${on ? 'border-wine bg-wine text-white' : 'border-wine-200'}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                        <span className="min-w-0">{n}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </Step>

        <Step n={4} title="Serviços extras">
          <div className="grid gap-3 max-w-3xl">
            {EVENT_EXTRAS.map((x) => (
              <div key={x.id} className="p-4 rounded-2xl border border-line bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
                <span><span className="font-medium block leading-tight">Precisa de {x.name.toLowerCase()}?</span><span className="text-sm text-ink-soft">{x.desc}</span></span>
                <span className="inline-flex rounded-full border border-line p-0.5" role="group" aria-label={x.name}>
                  {[true, false].map((v) => <button key={String(v)} type="button" aria-pressed={need[x.id] === v} onClick={() => setNeed({ ...need, [x.id]: v })} className={`touch-44 px-4 py-1.5 rounded-full text-sm transition-colors ${need[x.id] === v ? 'bg-wine text-white' : 'text-ink-soft hover:text-ink'}`}>{v ? 'Sim' : 'Não'}</button>)}
                </span>
              </div>
            ))}
            <div><label className="label" htmlFor="ev-note">Observações (alergias, restrições, pedidos especiais)</label><textarea id="ev-note" rows={3} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          </div>
        </Step>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4 pointer-events-none">
        <div className="pointer-events-auto max-w-5xl mx-auto bg-rail text-white rounded-[1.5rem] shadow-2xl p-4 sm:p-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <p className="text-sm text-white/80 min-w-0">{type ? <><b className="text-white">{type}</b>{f.guests ? ` · ${f.guests} convidados` : ''}{f.date ? ` · ${f.date.split('-').reverse().join('/')}` : ''} · {total} {total === 1 ? 'prato escolhido' : 'pratos escolhidos'}</> : 'Escolha o tipo de evento para pedir seu orçamento.'}<span className="block text-white/60 flex items-center gap-1.5 mt-0.5"><ShieldCheck size={14} /> Você só precisa apertar enviar no WhatsApp.</span></p>
          <button className="btn btn-primary w-full sm:w-auto !bg-[#25a35a] hover:!bg-[#1e8a4b]" onClick={send} disabled={paused}><MessageCircle size={18} /> Pedir orçamento pelo WhatsApp</button>
        </div>
      </div>
    </Shell>
  )
}

/* ------------------------------- PRATOS CONGELADOS ------------------------------- */
export function OrderFrozen({ hash }: { hash: string }) {
  const { set } = useDB()
  const site = useSite()
  const paused = site.pauseFrozen
  const MENU = frozenMenu(usePublicLibrary())
  const q = params(hash)
  const [planId, setPlanId] = useState(FROZEN_PLANS.some((p) => p.id === q.get('plan')) ? q.get('plan')! : '')
  const [sel, setSel] = useState<Record<string, number>>({})
  const [cat, setCat] = useState(MENU.some((c) => c.cat === q.get('cat')) ? q.get('cat')! : MENU[0].cat)
  const [f, setF] = useState({ name: '', phone: '', place: '', date: '', note: '' })
  const [err, setErr] = useState('')
  useEffect(() => { document.title = 'Pratos congelados · Chef Edna Francysca' }, [])

  const plan = FROZEN_PLANS.find((p) => p.id === planId)
  const chosen = useMemo(() => Object.entries(sel).filter(([, n]) => n > 0), [sel])
  const count = chosen.reduce((a, [n, k]) => a + dishWeight(n) * k, 0)
  const left = plan ? plan.dishes - count : 0
  const setQty = (n: string, k: number) => setSel((s) => { const o = { ...s }; if (k > 0) o[n] = k; else delete o[n]; return o })
  const choosePlan = (id: string) => {
    setPlanId(id)
    const max = FROZEN_PLANS.find((p) => p.id === id)!.dishes
    setSel((s) => { const out: Record<string, number> = {}; let c = 0; for (const [n, k] of Object.entries(s)) for (let i = 0; i < k; i++) if (c + dishWeight(n) <= max) { out[n] = (out[n] ?? 0) + 1; c += dishWeight(n) } return out })
  }

  const send = () => {
    if (paused) return setErr('Os pedidos de pratos congelados estão pausados no momento.')
    if (!plan) return setErr('Escolha a diária (completa ou meia).')
    if (left > 0) return setErr(`Escolha mais ${fmtCount(left)} para completar a ${plan.name.toLowerCase()}.`)
    if (!f.name.trim()) { setErr('Informe seu nome para enviarmos o pedido.'); document.getElementById('fz-name')?.focus(); return }
    setErr('')
    const fmt = (iso: string) => iso.split('-').reverse().join('/')
    const msg = [
      '*PEDIDO – PRATOS CONGELADOS*',
      'Olá, Chef Edna! Quero fazer um pedido de pratos congelados.',
      '',
      '*DADOS DO PEDIDO*',
      `*Diária:* ${plan.name}`,
      `*Pratos:* ${plan.dishes} pratos, porções para ${plan.people} pessoas`,
      `*Valor:* ${brl(plan.price)} + ingredientes (nota fiscal), entrega e embalagens`,
      f.date ? `*Entrega desejada:* ${fmt(f.date)}` : null,
      f.place.trim() ? `*Endereço / bairro:* ${f.place.trim()}` : null,
      '',
      '*PRATOS ESCOLHIDOS*',
      ...chosen.map(([n, k]) => `• ${k > 1 ? `${k}x ` : ''}${n}`),
      f.note.trim() ? '' : null,
      f.note.trim() ? `*Observações:* ${f.note.trim()}` : null,
      '',
      '*MEUS DADOS*',
      `*Nome:* ${f.name.trim()}`,
      f.phone.trim() ? `*Contato:* ${f.phone.trim()}` : null,
      '',
      'Obrigado(a)!',
    ].filter((l) => l !== null).join('\n')
    const note = [f.date ? `Entrega desejada: ${fmt(f.date)}` : '', f.place.trim() ? `Endereço: ${f.place.trim()}` : '', f.note.trim()].filter(Boolean).join(' · ')
    const order: Order = { id: uid('o'), kind: 'pratos', createdAt: TODAY, name: f.name.trim(), phone: f.phone.trim() || undefined, plan: plan.name, items: chosen.map(([n, k]) => ({ name: n, qty: k, price: 0 })), total: plan.price, status: 'novo', note: note || undefined }
    set((d) => ({ ...d, orders: [order, ...d.orders] }), true)
    toast('Abrindo o WhatsApp para enviar o pedido…')
    void submit({ k: 'o', v: order }).then(notifyDelivery)
    window.open(waUrl(msg), '_blank', 'noopener')
  }

  const c = MENU.find((x) => x.cat === cat)!
  return (
    <Shell title="Monte a sua" italic="diária de congelados" text="Escolha a diária, marque os pratos do cardápio e envie o pedido direto pelo WhatsApp. O acerto é combinado com a Chef.">
      {paused && <p role="status" className="notice-warn mb-8 rounded-2xl px-4 py-3 text-sm">Estamos sem receber pedidos de pratos congelados no momento. Veja o aviso no topo ou fale com a Chef pelo WhatsApp {phoneLabel(site.whatsapp)}.</p>}
      <div className="space-y-12">
        <Step n={1} title="Escolha a diária">
          <div className="grid sm:grid-cols-2 gap-4 max-w-3xl" role="radiogroup" aria-label="Diária">
            {FROZEN_PLANS.map((p) => {
              const on = planId === p.id
              return (
                <label key={p.id} className={`relative cursor-pointer rounded-[1.4rem] border p-5 transition-all hover:-translate-y-0.5 ${on ? 'border-wine bg-wine-50' : 'border-line bg-[var(--surface)] hover:border-wine-200'}`}>
                  <input type="radio" name="plano" className="sr-only" checked={on} onChange={() => choosePlan(p.id)} />
                  <span className="flex items-start justify-between gap-3">
                    <span><b className="font-display text-2xl block">{p.name}</b><span className="text-ink-soft">{p.dishes} pratos · porções para {p.people} pessoas</span></span>
                    <span className={`w-6 h-6 rounded-full border-2 grid place-items-center shrink-0 ${on ? 'border-wine bg-wine text-white' : 'border-wine-200'}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                  </span>
                  <span className="block font-display text-3xl text-wine mt-4">{brl(p.price)}</span>
                </label>
              )
            })}
          </div>
        </Step>

        <Step n={2} title="Escolha os pratos" hint={plan ? <>Escolha <b>{plan.dishes} pratos</b>, de uma ou várias categorias. Pode repetir o mesmo prato com o <b>+</b>. Cada 2 sopas valem 1 prato.</> : 'Escolha uma diária para liberar o cardápio.'}>
          <div className={plan ? '' : 'opacity-50 pointer-events-none'}>
            <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3" role="tablist" aria-label="Categorias">
              {MENU.map((m) => {
                const on = m.cat === cat
                const n = m.items.reduce((a, x) => a + (sel[x] ?? 0), 0)
                return (
                  <button key={m.cat} role="tab" aria-selected={on} onClick={() => setCat(m.cat)} className={`relative min-w-0 rounded-[1.3rem] border px-3 py-4 text-center transition-all hover:-translate-y-0.5 ${on ? 'bg-wine border-wine text-white shadow-lg' : 'bg-[var(--surface)] border-line hover:border-wine-200'}`}>
                    <span className={`mx-auto w-12 h-12 rounded-full grid place-items-center ${on ? 'bg-white/15' : 'bg-wine-50 text-wine'}`}><CatIcon cat={m.cat} size={24} /></span>
                    <span className="block font-medium mt-2 leading-tight">{m.cat}</span>
                    <span className={`block text-xs ${on ? 'text-white/75' : 'text-ink-soft'}`}>{m.items.length} opções</span>
                    {n > 0 && <span className={`absolute top-2 right-2 text-xs font-semibold rounded-full min-w-6 h-6 px-1.5 grid place-items-center ${on ? 'bg-white text-wine' : 'bg-wine text-white'}`}>{n}</span>}
                  </button>
                )
              })}
            </div>
            <div className="mt-4 rounded-[1.6rem] border border-line bg-[var(--surface)] p-4 sm:p-5">
              <p className="flex items-center gap-2 font-display text-xl mb-4"><CatIcon cat={c.cat} size={22} className="text-wine" />{c.cat}</p>
              <ul className="grid sm:grid-cols-2 gap-2 content-start">
                {c.items.map((n) => {
                  const k = sel[n] ?? 0
                  const full = left < dishWeight(n)
                  return (
                    <li key={n} className={`flex gap-2 items-center rounded-2xl border pl-3.5 pr-1.5 py-1.5 text-[.95rem] leading-snug transition-colors ${k ? 'border-wine bg-wine-50' : 'border-line bg-cream'}`}>
                      <button type="button" className={`touch-44 flex-1 min-w-0 text-left py-1.5 ${full && !k ? 'opacity-50 cursor-not-allowed' : ''}`} disabled={full && !k} onClick={() => !k && setQty(n, 1)} aria-label={k ? n : `Adicionar ${n}`}>
                        {n}{dishWeight(n) < 1 && <span className="block text-xs text-ink-soft">vale meio prato</span>}
                      </button>
                      {k > 0 ? (
                        <span className="flex items-center gap-0.5 shrink-0 rounded-full bg-[var(--surface)] border border-wine-100">
                          <button type="button" className="touch-44 w-9 h-9 grid place-items-center rounded-full text-wine hover:bg-wine-50" aria-label={`Tirar um ${n}`} onClick={() => setQty(n, k - 1)}><Minus size={16} /></button>
                          <b className="w-5 text-center tabular-nums text-wine" aria-live="polite">{k}</b>
                          <button type="button" className="touch-44 w-9 h-9 grid place-items-center rounded-full text-wine hover:bg-wine-50 disabled:opacity-30" aria-label={`Mais um ${n}`} disabled={full} onClick={() => setQty(n, k + 1)}><Plus size={16} /></button>
                        </span>
                      ) : (
                        <button type="button" className="touch-44 w-9 h-9 shrink-0 grid place-items-center rounded-full border-2 border-wine text-wine disabled:opacity-30" aria-label={`Adicionar ${n}`} disabled={full} onClick={() => setQty(n, 1)}><Plus size={16} /></button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
            {chosen.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Pratos escolhidos">
                {chosen.map(([n, k]) => <button key={n} onClick={() => setQty(n, 0)} className="text-sm rounded-full bg-wine-50 text-wine-dark border border-wine-100 pl-3 pr-2 py-1 inline-flex items-center gap-1.5 text-left">{k > 1 && <b>{k}×</b>} {n} <X size={14} aria-label="Remover" className="shrink-0" /></button>)}
              </div>
            )}
          </div>
          <p className="mt-6 text-sm rounded-2xl bg-cream-2 p-4 max-w-3xl"><b>Como funciona a cobrança:</b> o valor da diária é o serviço da Chef. Os ingredientes são comprados pela Chef e repassados a você pela nota fiscal, e a taxa de entrega e as embalagens também ficam por sua conta. Aceitamos sugestões de pratos além dos que já constam no cardápio: é só avisar no WhatsApp.</p>
        </Step>

        <Step n={3} title="Seus dados">
          <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
            <div><label className="label" htmlFor="fz-name">Seu nome *</label><input id="fz-name" className="input" aria-invalid={!!err && !f.name.trim()} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></div>
            <div><label className="label" htmlFor="fz-phone">Telefone / WhatsApp</label><input id="fz-phone" className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></div>
            <div><label className="label" htmlFor="fz-date">Entrega desejada</label><input id="fz-date" type="date" min={TODAY} className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div><label className="label" htmlFor="fz-place">Endereço ou bairro da entrega</label><input id="fz-place" className="input" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} autoComplete="street-address" /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="fz-note">Observações (restrições, pedidos especiais)</label><textarea id="fz-note" rows={3} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          </div>
        </Step>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4 pointer-events-none">
        <div className="pointer-events-auto max-w-5xl mx-auto bg-rail text-white rounded-[1.5rem] shadow-2xl p-4 sm:p-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            {plan
              ? <><p className="text-sm text-white/70">{plan.name} · <b className="text-white font-display text-base">{brl(plan.price)}</b> + ingredientes (nota fiscal), entrega e embalagens</p>
                <p className="text-sm mt-1">{left > 0 ? `${fmtCount(count)} de ${plan.dishes} escolhidos · faltam ${fmtCount(left)}` : `Pronto! ${plan.dishes} pratos escolhidos.`}</p></>
              : <p className="text-sm text-white/80">Escolha a diária para começar.</p>}
            {err && <p role="alert" className="text-sm text-[#ffb4ab] mt-1">{err}</p>}
          </div>
          <button className="btn btn-primary !bg-[#25a35a] hover:!bg-[#1e8a4b]" onClick={send} disabled={paused}><MessageCircle size={18} /> Enviar pedido pelo WhatsApp <ArrowRight size={16} /></button>
        </div>
      </div>
    </Shell>
  )
}
