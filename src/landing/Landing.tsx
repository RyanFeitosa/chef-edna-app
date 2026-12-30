import { APP_VERSION_LABEL } from '@/lib/version'
import { useEffect, useState } from 'react'
import { Download, Mail, Send, ShieldCheck, Star } from 'lucide-react'
import { useSite, phoneLabel } from '@/lib/site'
import { Header, Hero, Highlights, SectionHead, Services, Steps, WhyUs, fmtAvg } from './Showcase'
import { usePublicReviews } from '@/lib/library'
import { submit as enviarNaFila } from '@/lib/outbox'
import { EVENT_MENUS, FROZEN_PLANS } from '@/lib/catalog'
import { Stars } from '@/components/Stars'
import { useDB, type Review } from '@/lib/store'
import { fmtDate, siteCfg, TODAY, uid } from '@/lib/utils'
import { toast } from '@/lib/toast'

export default function Landing({ install }: { install?: () => void }) {
  useReveal()
  useGlow()
  return (
    <div className="min-h-dvh bg-cream">
      <Header />
      <Hero />
      <Highlights />
      <WhyUs />
      <Services />
      <Steps />
      <Reviews />
      <Footer install={install} />
    </div>
  )
}

/** Entrada das partes de cada seção ao rolar. Sem script ou com movimento reduzido, tudo já aparece. */
/** Brilho que segue o cursor nos cartões .lift: só atualiza duas variáveis CSS, sem mexer no layout */
function useGlow() {
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let raf = 0
    const h = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('.lift, .glow') as HTMLElement | null
      if (!el) return
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `px`); el.style.setProperty('--my', `px`) })
    }
    document.addEventListener('pointermove', h, { passive: true })
    return () => { document.removeEventListener('pointermove', h); cancelAnimationFrame(raf) }
  }, [])
}

function useReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const root = document.documentElement
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
    const seen = new WeakSet<Element>()
    const scan = () => document.querySelectorAll('[data-reveal]').forEach((el) => { if (!seen.has(el)) { seen.add(el); io.observe(el) } })
    root.classList.add('reveal-on')
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { root.classList.remove('reveal-on'); io.disconnect(); mo.disconnect() }
  }, [])
}

/** Rótulo da nota, como nas avaliações do Google Maps */
const STAR_LABEL = ['', 'Bem abaixo do esperado', 'Abaixo do esperado', 'Bom', 'Muito bom', 'Excepcional']

/** Avaliações dos clientes (v14): lista das aprovadas e formulário. Toda avaliação nova espera a aprovação da Chef no app. */
function Reviews() {
  const { set } = useDB()
  const all = usePublicReviews()
  const [more, setMore] = useState(false)
  const [f, setF] = useState({ name: '', kind: 'evento' as Review['kind'], what: '', stars: 0, text: '', hp: '' })
  const [hover, setHover] = useState(0)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState(false)
  useEffect(() => {
    const h = (e: Event) => {
      const n = (e as CustomEvent<number | undefined>).detail
      if (typeof n === 'number') setF((x) => ({ ...x, stars: n }))
      setSent(false)
      setTimeout(() => document.getElementById('av-nome')?.focus({ preventScroll: true }), 700)
    }
    window.addEventListener('chef:avaliar', h)
    return () => window.removeEventListener('chef:avaliar', h)
  }, [])
  const shown = more ? all : all.slice(0, 6)
  const avg = all.length ? all.reduce((a, r) => a + r.stars, 0) / all.length : 0
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (f.hp) return // campo escondido: só robô preenche
    if (f.stars < 1) return setErr('Toque nas estrelas para dar a sua nota.')
    if (!f.name.trim()) return setErr('Informe o seu nome.')
    if (!f.what) return setErr(f.kind === 'evento' ? 'Escolha o evento ou cardápio que você contratou.' : 'Escolha a diária de pratos congelados.')
    if (f.text.trim().length < 5) return setErr('Escreva uma pequena descrição de como foi.')
    let last = 0
    try { last = +(localStorage.getItem('chef-edna-ultima-avaliacao') ?? 0) } catch { /* sem armazenamento */ }
    if (Date.now() - last < 60000) return setErr('Aguarde um minuto para enviar outra avaliação.')
    setErr('')
    const r: Review = { id: uid('r'), name: f.name.trim().slice(0, 60), kind: f.kind, what: f.what, stars: f.stars, text: f.text.trim().slice(0, 500), date: TODAY, status: 'pendente', source: 'site' }
    set((d) => ({ ...d, reviews: [r, ...(d.reviews ?? [])] }), true)
    void enviarNaFila({ k: 'r', v: r }).then((res) => { if (res === 'fila') toast('Sem conexão agora: sua avaliação será enviada quando a internet voltar.', 'info') })
    try { localStorage.setItem('chef-edna-ultima-avaliacao', String(Date.now())) } catch { /* sem armazenamento */ }
    setSent(true)
    toast('Obrigado! Recebemos a sua avaliação.')
  }
  const whatOptions = f.kind === 'evento' ? [...EVENT_MENUS, 'Outro evento'] : FROZEN_PLANS.map((p) => p.name)
  return (
    <section id="avaliacoes" className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-24 lg:pt-36 scroll-mt-20">
      <SectionHead eyebrow="Avaliações" title="O que dizem" italic="nossos clientes" text={all.length ? `${fmtAvg(avg)} de 5 em ${all.length} ${all.length === 1 ? 'avaliação' : 'avaliações'}.` : 'As avaliações aprovadas pela Chef aparecem aqui.'} />
      <div className="grid gap-6 lg:gap-10">
        <div>
          {all.length === 0 ? (
            <p className="rounded-[1.6rem] border border-dashed border-line p-8 text-ink-soft text-center">Ainda não há avaliações por aqui. Seja a primeira pessoa a contar como foi!</p>
          ) : (
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {shown.map((r, k) => (
                <li key={r.id} data-reveal style={{ '--d': `${(k % 4) * 60}ms` } as React.CSSProperties} className="lift rounded-[1.6rem] bg-[var(--surface)] border border-line p-6 flex flex-col gap-3">
                  <Stars value={r.stars} size={17} />
                  <p className="leading-relaxed">“{r.text || 'Ótimo atendimento.'}”</p>
                  <p className="mt-auto text-sm text-ink-soft"><b className="text-ink font-medium">{r.name}</b> · {r.kind === 'evento' ? 'Evento' : 'Pratos congelados'}{r.what ? ` (${r.what})` : ''} · {fmtDate(r.date)}</p>
                </li>
              ))}
            </ul>
          )}
          {all.length > 6 && !more && <div className="text-center mt-6"><button className="btn btn-ghost" onClick={() => setMore(true)}>Ver todas as {all.length} avaliações</button></div>}
        </div>
        <form onSubmit={submit} className="rounded-[1.6rem] bg-rail text-white p-6 sm:p-8 lg:p-10 w-full" aria-label="Avaliar os serviços da Chef">
          {sent ? (
            <div className="text-center py-8">
              <span className="mx-auto w-14 h-14 rounded-full bg-[#25a35a] grid place-items-center"><Send size={24} /></span>
              <b className="block font-display text-2xl mt-4">Obrigado!</b>
              <p className="text-white/75 mt-2">Sua avaliação foi enviada. Ela aparece aqui no site assim que a Chef aprovar.</p>
              <button type="button" className="btn btn-light mt-5" onClick={() => { setSent(false); setF({ name: '', kind: 'evento', what: '', stars: 0, text: '', hp: '' }) }}>Enviar outra</button>
            </div>
          ) : (
            <>
              <b className="font-display text-2xl block">Avalie a Chef</b>
              <p className="text-white/70 text-sm mt-1">Conte como foi. A avaliação aparece no site depois de aprovada.</p>
              <div className="mt-6 flex flex-col items-center text-center" onMouseLeave={() => setHover(0)}>
                <span className="inline-flex items-center gap-1.5" role="radiogroup" aria-label="Sua nota">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={f.stars === n} aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}: ${STAR_LABEL[n]}`} onMouseEnter={() => setHover(n)} onClick={() => setF({ ...f, stars: n })} className="touch-44 grid place-items-center p-1 rounded-full transition-transform hover:scale-110">
                      <Star size={40} strokeWidth={1.5} className={n <= (hover || f.stars) ? 'fill-[#f2b81c] text-[#f2b81c]' : 'text-white/35'} />
                    </button>
                  ))}
                </span>
                <b className="mt-1 h-6 font-medium">{STAR_LABEL[hover || f.stars] ?? ''}</b>
              </div>
              <div className="mt-6 grid gap-5 lg:grid-cols-3">
                <div><label className="label !text-white/75" htmlFor="av-nome">Seu nome *</label><input id="av-nome" className="input !bg-white/10 !border-white/20 !text-white" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></div>
                <div>
                  <p className="label !text-white/75">O que você contratou? *</p>
                  <div className="flex w-full h-[46px] rounded-full border border-white/25 p-0.5" role="group" aria-label="Serviço">
                    {([['evento', 'Evento'], ['congelados', 'Pratos congelados']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k, what: '' })} className={`touch-44 flex-1 px-3 rounded-full text-sm whitespace-nowrap transition-colors ${f.kind === k ? 'bg-[#fff] text-[#231a1d]' : 'text-white/75 hover:text-white'}`}>{l}</button>)}
                  </div>
                </div>
                <div>
                  <label className="label !text-white/75" htmlFor="av-what">{f.kind === 'evento' ? 'Qual evento ou cardápio?' : 'Qual diária?'} *</label>
                  <select id="av-what" className="input !bg-white/10 !border-white/20 !text-white" value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })}>
                    <option value="" className="text-ink">Escolha…</option>
                    {whatOptions.map((o) => <option key={o} value={o} className="text-ink">{o}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-3">
                  <label className="label !text-white/75" htmlFor="av-texto">Conte como foi a sua experiência *</label><textarea id="av-texto" rows={4} maxLength={500} placeholder="Conte como foi a sua experiência com a Chef" className="input !bg-white/10 !border-white/20 !text-white resize-y min-h-28" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /><span className="block text-right mt-1 text-xs text-white/50">{f.text.length}/500</span>
                </div>
                <input tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] w-px h-px opacity-0" name="site" value={f.hp} onChange={(e) => setF({ ...f, hp: e.target.value })} />
                {err && <p role="alert" className="lg:col-span-3 text-sm text-[#ffb4ab]">{err}</p>}
                <div className="lg:col-span-3 flex flex-col sm:flex-row sm:items-center gap-4">
                  <button type="submit" className="btn btn-primary sm:min-w-64"><Send size={17} /> Enviar avaliação</button>
                  <p className="text-xs text-white/55 flex items-center gap-1.5"><ShieldCheck size={13} /> Só o seu nome e o que você escrever aparecem no site.</p>
                </div>
              </div>
            </>
          )}
        </form>
      </div>
    </section>
  )
}

const WaIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15c-1.49 0-2.95-.4-4.22-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 4.54 0 8.23 3.69 8.23 8.23s-3.7 8.24-8.2 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.29Z" /></svg>
const IgIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" /></svg>

function Footer({ install }: { install?: () => void }) {
  const site = useSite()
  const ig = site.instagram.replace(/^@/, '')
  const items = [
    [<Mail size={22} />, 'E-mail', site.email, `mailto:${site.email}`],
    [<WaIcon />, 'WhatsApp', phoneLabel(site.whatsapp), `https://wa.me/${siteCfg.whatsapp}`],
    [<IgIcon />, 'Instagram', site.instagram, `https://instagram.com/${ig}`],
  ] as const
  return (
    <footer id="contato" className="bg-rail text-white scroll-mt-16 mt-24 lg:mt-40 overflow-hidden">
      <div className="max-w-[88rem] mx-auto px-4 sm:px-6 pt-16 lg:pt-24 grid lg:grid-cols-[1fr_1.2fr] gap-12">
        <div>
          <p data-reveal className="font-display text-[clamp(2rem,4vw,3.4rem)] leading-[1.02] max-w-md">Um sabor inesquecível para o seu evento.</p>
          <p className="text-white/70 mt-5">{site.delivery}</p>
          {install && <button onClick={install} className="btn mt-6 border-white/30 text-white hover:bg-white/10"><Download size={16} /> Instalar aplicativo</button>}
        </div>
        <ul className="grid sm:grid-cols-3 gap-4">
          {items.map(([ic, l, v, h], i) => (
            <li key={l} data-reveal style={{ '--d': `${i * 80}ms` } as React.CSSProperties} className="min-w-0">
              <a href={h} target={h.startsWith('http') ? '_blank' : undefined} rel="noopener" aria-label={`${l}: ${v}`} className="group flex flex-col gap-3 h-full rounded-2xl border border-white/15 p-5 transition-colors hover:bg-white/10 hover:border-white/40">
                <span className="w-12 h-12 rounded-full bg-white/10 grid place-items-center transition-colors group-hover:bg-wine">{ic}</span>
                <span><span className="block text-white/60 text-sm">{l}</span><span className="block mt-0.5 text-base break-words">{v}</span></span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <p aria-hidden className="max-w-[88rem] mx-auto px-4 sm:px-6 mt-14 lg:mt-20 pb-[.12em] font-display font-semibold leading-[1.05] tracking-[-.03em] text-[clamp(3rem,13vw,13rem)] text-white whitespace-nowrap">Chef Edna</p>
      <p className="max-w-[88rem] mx-auto px-4 sm:px-6 py-6 text-sm text-white/60 relative bg-rail">© 2026 Chef Edna Francysca · Buffet de eventos · São Paulo/SP<span className="float-right text-white/25 text-xs leading-5">{APP_VERSION_LABEL.replace('Versão ', 'v')} · <a href="#/login" className="hover:text-white/70 transition-colors" aria-label="Acesso restrito da equipe">Equipe</a></span></p>
    </footer>
  )
}
