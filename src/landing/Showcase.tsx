// Topo da landing (referência do Ryan + direção de arte): cabeçalho simples com busca, capa grande,
// números grandes, campos de cor lisos, carrossel de destaques, diárias e o caminho do pedido
import { useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import { ArrowRight, Check, Moon, Sun, ChevronLeft, ChevronRight, Hand, ListChecks, LogIn, Menu, MousePointerClick, PartyPopper, Search, Snowflake, UserRound, UtensilsCrossed, X, MessageCircle, Star, Sparkles } from 'lucide-react'
import ICON_WHITE from '@/assets/brand/icone-branco.png'
import { Logo } from '@/components/ui'
import { frozenMenu, usePublicLibrary, usePublicReviews } from '@/lib/library'
import { CHEF_PHOTO, EVENT_PHOTOS, EVENT_IMGS, EVENT_MENUS, FROZEN_PHOTOS, FROZEN_PLANS, HERO_IMG } from '@/lib/catalog'
import { CatIcon } from '@/lib/icons'
import { Stars } from '@/components/Stars'
import { brl } from '@/lib/utils'
import { phoneLabel, useSite } from '@/lib/site'
import { isDark, nextTheme, THEME_NAME, useUi } from '@/lib/ui'

/** Leva à seção de avaliações já com a nota escolhida (clique numa estrela) */
export const startReview = (stars?: number) => { go('avaliacoes'); window.dispatchEvent(new CustomEvent('chef:avaliar', { detail: stars })) }
export const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
/** Escolha que já vai pré-marcada na página de pedido (v14: cada serviço abre em outra aba) */
export type Pick = { plan?: string; cat?: string; dish?: string; menu?: string }
export const orderUrl = (p: Pick) => {
  const qs = new URLSearchParams()
  if (p.menu) qs.set('menu', p.menu)
  if (p.plan) qs.set('plan', p.plan)
  if (p.cat) qs.set('cat', p.cat)
  const q = qs.toString()
  return `#/pedido/${p.menu !== undefined ? 'eventos' : 'congelados'}${q ? `?${q}` : ''}`
}
export const pick = (p: Pick) => { window.open(orderUrl(p), '_blank', 'noopener') }

const NAV = [['servicos', 'Pedidos'], ['como-pedir', 'Como pedir'], ['avaliacoes', 'Avaliações'], ['contato', 'Contato']] as const
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

function SearchBox({ onDone, className = '' }: { onDone?: () => void; className?: string }) {
  const menu = frozenMenu(usePublicLibrary())
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const all = useMemo(() => [
    ...EVENT_MENUS.map((m) => ({ label: m, sub: 'Cardápio de evento', p: { menu: m } as Pick })),
    ...menu.flatMap((c) => c.items.map((d) => ({ label: d, sub: `Congelados · ${c.cat}`, p: { cat: c.cat, dish: d } as Pick }))),
  ], [menu])
  const hits = q.trim().length < 2 ? [] : all.filter((x) => norm(x.label).includes(norm(q.trim()))).slice(0, 7)
  const choose = (p: Pick) => { pick(p); setQ(''); setOpen(false); onDone?.() }
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft pointer-events-none" />
      <input
        className="w-full h-10 rounded-full bg-cream-2 focus:bg-white focus:outline focus:outline-2 focus:outline-wine pl-10 pr-4 text-sm"
        placeholder="Buscar um prato ou cardápio…" aria-label="Buscar um prato ou cardápio" role="combobox" aria-expanded={open && hits.length > 0} aria-controls="busca-res"
        value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) choose(hits[0].p) }}
      />
      {open && q.trim().length >= 2 && (
        <ul id="busca-res" role="listbox" className="absolute z-50 left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl overflow-hidden">
          {hits.length ? hits.map((h) => (
            <li key={h.sub + h.label} role="option" aria-selected={false}>
              <button className="w-full text-left px-4 py-2.5 hover:bg-cream" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(h.p)}>
                <span className="block text-sm">{h.label}</span><span className="block text-xs text-ink-soft">{h.sub}</span>
              </button>
            </li>
          )) : <li className="px-4 py-3 text-sm text-ink-soft">Nada encontrado. Fale com a Chef pelo WhatsApp.</li>}
        </ul>
      )}
    </div>
  )
}

/** Título de seção como na referência: selo pequeno em pílula, título grande centralizado com parte em itálico */
export function SectionHead({ eyebrow, title, italic, after = '', text, className = '' }: { eyebrow: string; title: string; italic: string; after?: string; text?: string; className?: string }) {
  return (
    <div className={`text-center max-w-3xl mx-auto mb-10 sm:mb-14 ${className}`}>
      <span data-reveal className="inline-block rounded-full bg-cream-2 px-4 py-1.5 text-[.68rem] font-semibold tracking-[.16em] uppercase text-ink-soft">{eyebrow}</span>
      <h2 data-reveal style={{ '--d': '60ms' } as React.CSSProperties} className="mt-5 text-[clamp(2.2rem,5.4vw,4.4rem)] leading-[1.02] tracking-[-.02em] font-normal">
        {title} <em className="font-semibold">{italic}</em>{after && <> {after}</>}
      </h2>
      {text && <p data-reveal style={{ '--d': '120ms' } as React.CSSProperties} className="mt-5 text-lg text-ink-soft max-w-2xl mx-auto">{text}</p>}
    </div>
  )
}

export function Header() {
  const [open, setOpen] = useState(false)
  const [solid, setSolid] = useState(false)
  const site = useSite()
  const [ui, setUi] = useUi(false)
  useEffect(() => {
    const h = () => setSolid(window.scrollY > 40)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])
  const nav = (id: string) => { setOpen(false); setTimeout(() => go(id), 50) }
  // Por cima da foto da capa o cabeçalho é transparente e claro; ao rolar, ganha fundo
  const glass = !solid && !open
  return (
    <header className={`fixed top-0 inset-x-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300 ${glass ? 'bg-transparent text-white' : 'bg-cream/95 backdrop-blur text-ink shadow-[0_1px_0_var(--line)]'}`}>
      {site.banner.trim() && <p role="status" className="bg-wine text-white text-center text-sm px-4 py-2">{site.banner}</p>}
      <div className="max-w-[88rem] mx-auto px-4 sm:px-8 h-[72px] grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <button onClick={() => nav('inicio')} aria-label="Chef Edna Francysca, início" className="justify-self-start"><Logo dark={glass} compact /></button>
        <nav className="hidden lg:flex items-center gap-1" aria-label="Principal">
          {NAV.map(([id, l]) => <button key={id} onClick={() => nav(id)} className={`px-4 py-2 rounded-full text-[.92rem] transition-colors ${glass ? 'hover:bg-white/15' : 'hover:bg-cream-2'}`}>{l}</button>)}
        </nav>
        <div className="flex items-center gap-1.5 justify-self-end col-start-3">
          <button className={`w-10 h-10 rounded-full grid place-items-center ${glass ? 'hover:bg-white/15' : 'hover:bg-cream-2'}`} onClick={() => setUi({ theme: nextTheme(ui.theme) })} aria-label={`Tema ${THEME_NAME[ui.theme]}: trocar para ${THEME_NAME[nextTheme(ui.theme)]}`} title={`Tema ${THEME_NAME[ui.theme]}`}>{ui.theme === 'vidro' ? <Sparkles size={18} /> : isDark() ? <Moon size={18} /> : <Sun size={18} />}</button>
          <a href="#/login" className={`hidden sm:inline-flex items-center gap-2 pl-1.5 pr-3 h-10 rounded-full text-sm font-medium tracking-wide ${glass ? 'hover:bg-white/15' : 'hover:bg-cream-2'}`} aria-label="Entrar na área administrativa"><span className={`w-7 h-7 rounded-full grid place-items-center border ${glass ? 'border-white/60' : 'border-line'}`}><LogIn size={14} /></span>ENTRAR</a>
          <a href="#/login" className={`sm:hidden w-10 h-10 rounded-full grid place-items-center ${glass ? 'hover:bg-white/15' : 'hover:bg-cream-2'}`} aria-label="Área administrativa"><UserRound size={18} /></a>
          <button className={`lg:hidden w-10 h-10 rounded-full grid place-items-center ${glass ? 'hover:bg-white/15' : 'hover:bg-cream-2'}`} onClick={() => setOpen(!open)} aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open}>{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden px-4 sm:px-6 pb-6 pt-1 bg-cream">
          <SearchBox className="mb-3" onDone={() => setOpen(false)} />
          <nav className="flex flex-col gap-1" aria-label="Principal móvel">
            {NAV.map(([id, l]) => <button key={id} onClick={() => nav(id)} className="text-left font-display text-3xl py-2">{l}</button>)}
          </nav>
          <div className="flex gap-2 mt-5">
            <button className="btn btn-primary flex-1" onClick={() => nav('servicos')}>Fazer pedido</button>
            <a href="#/login" className="btn btn-ghost">Área administrativa</a>
          </div>
        </div>
      )}
    </header>
  )
}

export function Hero() {
  const site = useSite()
  return (
    <section id="inicio" className="relative min-h-[100svh] flex flex-col overflow-hidden bg-rail text-white">
      <img src={HERO_IMG} alt="Mesa de buffet com tábua de frios, pães, queijos e grandes arranjos de flores" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(35,26,29,.6)_0%,rgba(35,26,29,.35)_40%,rgba(35,26,29,.45)_62%,rgba(35,26,29,.88)_100%)]" aria-hidden />
      <div className="relative flex-1 flex flex-col items-center text-center px-5 pt-32 sm:pt-40 pb-14">
        <h1 className="hero-in font-display font-normal leading-[1.02] tracking-[-.02em] text-[clamp(2.6rem,7.4vw,6rem)] max-w-5xl">
          Chef Edna <em className="font-semibold">Francysca.</em><br />
          <span className="text-[.6em] block mt-2">Um sabor inesquecível para o seu evento.</span>
        </h1>
        <div className="mt-auto pt-16 max-w-xl">
          <p style={{ '--i': 2 } as React.CSSProperties} className="hero-in text-base sm:text-lg text-white/90">Buffet para eventos e pratos congelados de casa, feitos pela Chef Edna há mais de 25 anos em São Paulo. Você escolhe aqui e envia pelo WhatsApp.</p>
          <div style={{ '--i': 3 } as React.CSSProperties} className="hero-in mt-7 flex flex-wrap items-center justify-center gap-3">
            <button className="btn btn-light !min-h-12 !px-7" onClick={() => pick({ menu: '' })}>Montar meu evento</button>
            <button className="btn !min-h-12 !px-7 border-white/60 !text-white bg-black/30 backdrop-blur hover:bg-black/45" onClick={() => pick({})}>Pratos congelados <ArrowRight size={17} /></button>
          </div>
          <p style={{ '--i': 4 } as React.CSSProperties} className="hero-in mt-5 text-white/75 text-sm">Pedidos pelo WhatsApp: {phoneLabel(site.whatsapp)}</p>
        </div>
      </div>
    </section>
  )
}

/** Carrossel em leque (o cartão do meio maior, os dos lados menores). Reage ao passar o mouse, ao clicar e ao arrastar (mouse e dedo). */
export function Highlights() {
  const items = [
    { img: EVENT_IMGS[0], title: 'Casamento', tag: 'Evento', sub: 'Do coquetel de boas-vindas ao jantar, com louças, bar e equipe.', chips: ['Coquetel', 'Jantar'], p: { menu: 'Casamento' } as Pick },
    { img: EVENT_IMGS[1], title: 'Coquetel', tag: 'Evento', sub: 'Canapés frios e quentes, finger foods e mesa de frios.', chips: ['Canapés', 'Bar'], p: { menu: 'Coquetel' } as Pick },
    { img: EVENT_PHOTOS.almoco, title: 'Almoço e jantar', tag: 'Evento', sub: 'Buffet completo com entradas, pratos quentes e sobremesas.', chips: ['Buffet', 'Sobremesas'], p: { menu: 'Jantar' } as Pick },
    { img: EVENT_PHOTOS.aniversario, title: 'Aniversário', tag: 'Evento', sub: 'Salgados, mesa de doces e o cardápio do jeito da família.', chips: ['Salgados', 'Doces'], p: { menu: 'Aniversário' } as Pick },
    { img: EVENT_PHOTOS.brunch, title: 'Brunch', tag: 'Evento', sub: 'Frios, queijos, pães, frutas e bebidas.', chips: ['Frios', 'Frutas'], p: { menu: 'Brunch' } as Pick },
    { img: EVENT_PHOTOS.happy, title: 'Happy hour', tag: 'Evento', sub: 'Tábuas, petiscos e drinks para a turma.', chips: ['Petiscos', 'Drinks'], p: { menu: 'Happy hour' } as Pick },
  ]
  const n = items.length
  const [i, setI] = useState(0)
  const [drag, setDrag] = useState(0)
  const [touched, setTouched] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const st = useRef({ x: 0, id: -1, moved: false, down: false, t: 0 })
  const blockClick = useRef(false)
  const move = (d: number) => { setTouched(true); setI((x) => (((x + d) % n) + n) % n) }
  const step = () => (box.current?.querySelector('article')?.clientWidth ?? 280) * 0.82
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    st.current = { x: e.clientX, id: e.pointerId, moved: false, down: true, t: Date.now() }
  }
  const onMove = (e: React.PointerEvent) => {
    const s = st.current
    if (!s.down) return
    const dx = e.clientX - s.x
    if (!s.moved && Math.abs(dx) > 7) { s.moved = true; try { box.current?.setPointerCapture(s.id) } catch { /* sem captura */ } }
    if (s.moved) setDrag(dx)
  }
  const onUp = (e: React.PointerEvent) => {
    const s = st.current
    if (!s.down) return
    s.down = false
    if (!s.moved) return
    const dx = e.clientX - s.x
    const fast = Math.abs(dx) / Math.max(1, Date.now() - s.t) > 0.5
    let steps = Math.round(-dx / step())
    if (steps === 0 && fast && Math.abs(dx) > 30) steps = dx < 0 ? 1 : -1
    setDrag(0)
    if (steps) move(steps)
    blockClick.current = true
    setTimeout(() => { blockClick.current = false }, 80)
  }
  return (
    <section id="destaques" className="pt-24 lg:pt-32 overflow-hidden">
      <SectionHead eyebrow="O cardápio" title="Conheça os" italic="mais pedidos" after="da Chef" />
      <div ref={box} className={`group/car relative h-[27rem] sm:h-[30rem] select-none touch-pan-y outline-none ${st.current.moved && drag ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDragStart={(e) => e.preventDefault()}
        tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1) }}
        aria-roledescription="carrossel" aria-label="Destaques do cardápio. Use as setas do teclado, arraste ou clique nos cartões.">
        {items.map((x, k) => {
          let off = k - i
          if (off > n / 2) off -= n
          if (off < -n / 2) off += n
          const pos = off + drag / step()
          const a = Math.abs(pos)
          if (a > 3.2) return null
          const center = Math.abs(off) === 0
          return (
            <article key={x.title} aria-hidden={!center} className={`group/card absolute top-0 left-1/2 w-[15.5rem] sm:w-[17.5rem] ${drag ? '' : 'transition-[transform,opacity] duration-[800ms] ease-[cubic-bezier(.22,.8,.24,1)]'} will-change-transform`}
              style={{ transform: `translateX(calc(-50% + ${pos * 82}%)) scale(${1 - Math.min(a, 2.5) * 0.1})`, zIndex: 10 - Math.round(a), opacity: a > 1.5 ? Math.max(0, 3 - a) / 1.5 * 0.85 : 1 - Math.max(0, a - 1) * 0.3, transformOrigin: 'center 40%' }}>
              <div className={`relative h-[24rem] sm:h-[27rem] rounded-[1.6rem] overflow-hidden bg-rail text-white transition-all duration-300 group-hover/card:-translate-y-3 group-hover/card:shadow-[0_30px_70px_-20px_rgba(35,26,29,.7)] group-hover/card:ring-2 group-hover/card:ring-[var(--hl)] ${center ? 'shadow-[0_24px_60px_-20px_rgba(35,26,29,.55)]' : ''}`}
                onClick={() => { if (blockClick.current) return; if (center) pick(x.p); else setI(k) }}>
                {x.img
                  ? <img src={x.img} alt="" loading="lazy" draggable={false} className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover/card:scale-110" />
                  : <span className="absolute inset-0 bg-[linear-gradient(160deg,var(--accent),var(--accent-dark))] grid place-items-start justify-items-center pt-14 text-white/90" aria-hidden><CatIcon cat={(x as { cat?: string }).cat ?? ''} size={96} strokeWidth={1.1} /></span>}
                <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(35,26,29,0)_30%,rgba(35,26,29,.55)_55%,rgba(35,26,29,.92))]" aria-hidden />
                <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col gap-2.5">
                  <span className="flex items-center justify-between gap-2"><b className="font-display text-2xl leading-tight">{x.title}</b><span className="shrink-0 rounded-full bg-[#fff] text-[#231a1d] text-[.68rem] font-semibold px-2.5 py-0.5">{x.tag}</span></span>
                  <p className="text-[.82rem] text-white/80 leading-snug line-clamp-2">{x.sub}</p>
                  <span className="flex gap-1.5">{x.chips.map((c) => <span key={c} className="rounded-full border border-white/35 px-2.5 py-0.5 text-[.7rem]">{c}</span>)}</span>
                  <button tabIndex={center ? 0 : -1} className="mt-1 w-full h-11 rounded-full bg-[#fff] text-[#231a1d] font-medium group-hover/card:bg-[var(--hl)] transition-colors">{center ? 'Escolher' : 'Ver'}</button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
      <p className={`text-center text-sm text-ink-soft mt-2 flex items-center justify-center gap-2 ${touched ? 'opacity-60' : 'animate-pulse'}`}><MousePointerClick size={16} className="text-wine" /> Arraste, use as setas ou clique num cartão</p>
      <div className="flex items-center justify-center gap-5 mt-4">
        <button className="w-12 h-12 rounded-full border-2 border-ink bg-[var(--surface)] text-ink grid place-items-center hover:text-white hover:bg-wine hover:border-wine hover:scale-105 transition-all" onClick={() => move(-1)} aria-label="Destaque anterior"><ChevronLeft size={20} /></button>
        <button className="touch-44 inline-flex items-center font-medium hover:text-wine" onClick={() => go('servicos')}>Ver como pedir</button>
        <button className="w-12 h-12 rounded-full border-2 border-ink bg-[var(--surface)] text-ink grid place-items-center hover:bg-wine hover:border-wine hover:text-white hover:scale-105 transition-all" onClick={() => move(1)} aria-label="Próximo destaque"><ChevronRight size={20} /></button>
      </div>
      <p className="sr-only" aria-live="polite">{items[i].title}</p>
    </section>
  )
}

const avgOf = (rs: { stars: number }[]) => (rs.length ? rs.reduce((a, r) => a + r.stars, 0) / rs.length : 0)
export const fmtAvg = (n: number) => n.toFixed(1).replace('.', ',')

/** Sobre a Chef: texto, mosaico de 3 cartões (escuro, foto, o que oferecemos) e uma faixa com as avaliações dos clientes */
export function WhyUs() {
  const site = useSite()
  const reviews = usePublicReviews()
  const top = reviews.filter((r) => r.text.trim())
  const strip = useRef<HTMLUListElement>(null)
  const avg = avgOf(reviews)
  const offers = [[PartyPopper, 'Eventos', 'Cardápio, louças, bar e equipe, do coquetel ao jantar.'], [Snowflake, 'Pratos congelados', 'Porções para 6 pessoas, prontas para aquecer.'], [MessageCircle, 'Pedido pelo WhatsApp', 'Você monta no site e envia a mensagem pronta.']] as const
  return (
    <section id="sobre" className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-24 lg:pt-36">
      <div className="text-center max-w-4xl mx-auto mb-12">
        <span data-reveal className="inline-block rounded-full bg-cream-2 px-4 py-1.5 text-[.68rem] font-semibold tracking-[.16em] uppercase text-ink-soft">Sobre a Chef</span>
        <p data-reveal className="mt-5 text-[clamp(1.2rem,2.2vw,1.7rem)] leading-snug">Comida feita com cuidado, serviço pontual e uma Chef que acompanha o seu evento do primeiro contato até o último prato servido. Cardápio, louças, bar e equipe: você combina tudo com uma pessoa só.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-3 sm:gap-4">
        <div data-reveal className="lift rounded-[1.6rem] bg-rail text-white p-6 sm:p-7 flex flex-col min-h-[19rem]">
          <span className="flex items-center justify-between"><HatIconMini /><span className="flex items-center gap-2 text-xs text-white/70">pelo WhatsApp <i className="w-8 h-[1.1rem] rounded-full bg-[#25a35a] relative after:absolute after:right-0.5 after:top-0.5 after:w-3.5 after:h-3.5 after:rounded-full after:bg-white" /></span></span>
          <p className="mt-auto text-lg sm:text-xl leading-snug">Você escolhe aqui, envia a mensagem pronta e a Chef responde com o orçamento <b className="font-semibold">sob medida, sem compromisso.</b></p>
          <button className="mt-6 h-12 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 font-medium transition-colors" onClick={() => pick({ menu: '' })}>Montar meu evento</button>
        </div>
        <div data-reveal style={{ '--d': '80ms' } as React.CSSProperties} className="relative rounded-[1.6rem] overflow-hidden min-h-[19rem] bg-wine-100">
          <img src={CHEF_PHOTO} alt="A Chef Edna apresentando um prato de massa folhada dourada" loading="lazy" className="absolute inset-0 w-full h-full object-cover object-[50%_0%]" />
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/45 backdrop-blur-md text-white text-sm px-6 py-2.5 border border-white/30">Feito pela Chef Edna</span>
        </div>
        <div data-reveal style={{ '--d': '160ms' } as React.CSSProperties} className="lift rounded-[1.6rem] bg-cream-2 p-6 sm:p-7 flex flex-col min-h-[19rem]">
          <b className="font-display text-[2.1rem] leading-[1.05] font-normal">Do evento <em className="font-semibold">à sua mesa</em></b>
          <span className="text-sm text-ink-soft mt-2">{site.delivery}</span>
          <ul className="mt-auto pt-5 space-y-3.5 text-sm">
            {offers.map(([I, t, d]) => (
              <li key={t} className="flex items-start gap-3">
                <span className="w-9 h-9 shrink-0 rounded-full bg-wine text-white grid place-items-center"><I size={17} /></span>
                <span><b className="block font-medium">{t}</b><span className="text-ink-soft">{d}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-16 lg:mt-20 rounded-[1.8rem] bg-rail text-white px-6 sm:px-10 py-9 grid lg:grid-cols-[auto_minmax(0,1fr)] gap-8 lg:gap-14 items-center">
        <div data-reveal className="text-center lg:text-left">
          {reviews.length ? <b className="block font-display font-normal text-[clamp(3rem,6vw,4.6rem)] leading-none tracking-[-.02em]">{fmtAvg(avg)}</b> : null}
          <span className="mt-2 inline-flex items-center gap-0.5" role="group" aria-label="Clique numa estrela para avaliar a Chef">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-label={`Avaliar com ${n} ${n === 1 ? 'estrela' : 'estrelas'}`} title={`Avaliar com ${n} ${n === 1 ? 'estrela' : 'estrelas'}`} onClick={() => startReview(n)} className="touch-44 grid place-items-center p-0.5 rounded-full transition-transform hover:scale-125 focus-visible:scale-125">
                <Star size={22} strokeWidth={1.6} className={n <= Math.round(avg) ? 'fill-[var(--hl,#f2b81c)] text-[var(--hl,#f2b81c)]' : 'text-white/60'} />
              </button>
            ))}
          </span>
          <span className="block text-sm text-white/65 mt-1.5">{reviews.length ? `${reviews.length} ${reviews.length === 1 ? 'avaliação' : 'avaliações'} de clientes` : 'Ainda sem avaliações'}</span>
        </div>
        {top.length ? (
          <div className="min-w-0">
            <ul ref={strip} className="flex gap-6 overflow-x-auto snap-x snap-mandatory pb-1 scroll-smooth">
              {top.map((r, k) => (
                <li key={r.id} data-reveal style={{ '--d': `${Math.min(k, 3) * 70}ms` } as React.CSSProperties} className="snap-start shrink-0 basis-full md:basis-[calc((100%-3rem)/3)] min-w-0">
                  <Stars value={r.stars} size={14} />
                  <p className="mt-2 text-[.95rem] leading-snug text-white/90 line-clamp-4">“{r.text}”</p>
                  <p className="mt-2 text-sm text-white/60">{r.name} · {r.what || (r.kind === 'evento' ? 'Evento' : 'Pratos congelados')}</p>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-center gap-3">
              {top.length > 3 && <>
                <button type="button" aria-label="Avaliações anteriores" onClick={() => strip.current?.scrollBy({ left: -(strip.current.clientWidth), behavior: 'smooth' })} className="w-10 h-10 rounded-full border border-white/50 text-white grid place-items-center hover:bg-white/15"><ChevronLeft size={18} /></button>
                <button type="button" aria-label="Próximas avaliações" onClick={() => strip.current?.scrollBy({ left: strip.current.clientWidth, behavior: 'smooth' })} className="w-10 h-10 rounded-full border border-white/50 text-white grid place-items-center hover:bg-white/15"><ChevronRight size={18} /></button>
              </>}
              <button type="button" className="text-sm text-white/80 underline underline-offset-4 hover:text-white" onClick={() => go('avaliacoes')}>Ver as {reviews.length} avaliações{top.length > 3 ? '' : ' e avaliar a Chef'}</button>
            </div>
          </div>
        ) : (
          <div data-reveal><p className="text-lg leading-snug">Já provou a comida da Chef? Conte como foi: a sua avaliação ajuda outras famílias a escolher.</p><button className="mt-4 btn btn-light" onClick={() => startReview()}>Avaliar a Chef <ArrowRight size={16} /></button></div>
        )}
      </div>
    </section>
  )
}
const HatIconMini = () => <span className="w-10 h-10 rounded-full bg-wine grid place-items-center"><img src={ICON_WHITE} alt="" aria-hidden className="w-6" /></span>

/** Cards de serviço (referência: "Service listing cards"): Eventos grande, e as duas diárias de congelados */
export function Services() {
  const menu = frozenMenu(usePublicLibrary())
  const dishes = menu.reduce((a, c) => a + c.items.length, 0)
  const demo = ['Canapés frios', 'Pratos quentes', 'Sobremesas']
  const tint = 'color-mix(in srgb, var(--gold) 20%, var(--surface))'
  return (
    <section id="servicos" className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-24 lg:pt-36 scroll-mt-20">
      <SectionHead eyebrow="Faça seu pedido" title="O que você" italic="precisa?" text="Escolha o serviço. Cada um abre uma página só para montar o pedido, com o cardápio interativo e o envio pronto pelo WhatsApp." />
      <div className="grid md:grid-cols-[1.1fr_1fr] md:grid-rows-2 gap-3 sm:gap-4">
        <a href="#/pedido/eventos" target="_blank" rel="noopener" data-reveal aria-label="Eventos: montar o meu evento (abre em outra aba)" className="glow group md:row-span-2 relative rounded-[1.6rem] overflow-hidden bg-rail text-white min-h-[32rem] flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(35,26,29,.6)]">
          <img src={EVENT_IMGS[0]} alt="" aria-hidden loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
          <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(35,26,29,.15)_0%,rgba(35,26,29,.35)_45%,rgba(35,26,29,.92)_80%)]" aria-hidden />
          <div className="relative flex-1 min-h-[18rem]" aria-hidden>
            <div className="absolute left-[7%] top-[9%] text-ink w-[78%] rounded-2xl bg-[var(--surface)] shadow-lg p-4 transition-transform duration-500 group-hover:-translate-y-1.5">
              <div className="rounded-full bg-cream-2 h-10 px-4 flex items-center gap-2 text-[.95rem]"><UtensilsCrossed size={15} className="text-wine" /> Casamento<span className="w-px h-4 bg-ink-soft/60 animate-pulse" /></div>
              <ul className="mt-3 space-y-2.5 text-[.95rem]">
                {demo.map((d, k) => (
                  <li key={d} className="flex items-center gap-2.5"><span className="w-7 h-7 rounded-full bg-wine-50 text-wine grid place-items-center"><CatIcon cat={d} size={14} /></span><span className={k === 2 ? 'text-ink-soft/60' : ''}>{d}</span>{k < 2 && <Check size={15} className="ml-auto text-ok" />}</li>
                ))}
              </ul>
            </div>
            <div className="absolute right-[6%] top-[52%] w-[52%] rounded-2xl bg-[var(--surface)] text-ink shadow-xl p-4 text-center transition-transform duration-500 group-hover:translate-y-1.5">
              <span className="mx-auto w-11 h-11 rounded-full border-2 border-[#25a35a] text-[#25a35a] grid place-items-center"><Check size={22} strokeWidth={2.5} /></span>
              <b className="block mt-2 font-medium">Pedido pronto</b><span className="text-xs text-ink-soft">é só enviar no WhatsApp</span>
            </div>
          </div>
          <div className="relative p-6 sm:p-8">
            <b className="font-display text-3xl sm:text-4xl font-normal block">Eventos</b>
            <p className="mt-2 text-white/85 max-w-md">Casamento, aniversário, coquetel, brunch e mais. Escolha o tipo de evento e os pratos, e a Chef responde com o orçamento.</p>
            <span className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#fff] text-[#231a1d] px-5 h-11 font-medium transition-colors group-hover:bg-wine group-hover:!text-white">Montar meu evento <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /></span>
          </div>
        </a>
        {FROZEN_PLANS.map((p, k) => (
          <a key={p.id} href={`#/pedido/congelados?plan=${p.id}`} target="_blank" rel="noopener" data-reveal style={{ '--d': `${(k + 1) * 80}ms`, background: k ? 'var(--canvas-2)' : tint } as React.CSSProperties} aria-label={`${p.name}: ${p.dishes} pratos por ${brl(p.price)} (abre em outra aba)`}
            className="glow group relative rounded-[1.6rem] overflow-hidden min-h-[15rem] grid grid-cols-[1.1fr_1fr] gap-3 p-6 sm:p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-28px_rgba(35,26,29,.6)]">
            <div className="flex flex-col min-w-0">
              <b className="font-display text-2xl sm:text-[1.7rem] leading-tight">{p.name}</b>
              <p className="text-sm text-ink-soft mt-2">{p.dishes} pratos escolhidos por você, em porções para {p.people} pessoas. Entrega em São Paulo.</p>
              <span className="font-display text-xl mt-2">{brl(p.price)}</span>
              <span className="mt-auto pt-4"><span className="inline-flex items-center gap-2 rounded-lg bg-[#231a1d] text-[#fff] px-4 h-10 text-sm font-medium transition-colors group-hover:bg-wine">Escolher <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" /></span></span>
            </div>
            <div className="relative self-center" aria-hidden>
              <div className="rounded-2xl bg-[var(--surface)] shadow-lg p-3.5 transition-transform duration-500 group-hover:-rotate-2 group-hover:-translate-y-1">
                <span className="inline-block rounded-full bg-wine text-white text-[.68rem] font-semibold px-2.5 py-0.5">{p.dishes} pratos</span>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {['Carnes bovinas', 'Peixes', 'Aves', 'Suínos', 'Massas', 'Sopas'].slice(0, k ? 3 : 6).map((c) => <span key={c} className="aspect-square rounded-xl bg-wine-50 text-wine grid place-items-center"><CatIcon cat={c} size={20} /></span>)}
                </div>
                <p className="mt-2.5 text-[.7rem] text-ink-soft text-center">{dishes} pratos no cardápio</p>
              </div>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

export function Steps() {
  const steps = [
    [Hand, 'Escolha', 'Eventos, ou uma diária de congelados (completa ou meia).', 'bg-wine text-white', 'bg-white/20 border-white/40'],
    [ListChecks, 'Personalize', 'Numa página só do serviço, marque os pratos e conte os detalhes.', 'bg-[var(--gold)] text-[#231a1d]', 'bg-black/10 border-black/25'],
    [MessageCircle, 'Envie', 'A mensagem vai pronta para o WhatsApp. É só apertar enviar e a Chef responde.', 'bg-rail text-white', 'bg-white/15 border-white/30'],
  ] as const
  return (
    <section id="como-pedir" className="max-w-[88rem] mx-auto px-4 sm:px-8 pt-24 lg:pt-36 scroll-mt-20">
      <SectionHead eyebrow="Como pedir" title="Escolha, personalize e" italic="envie" after="pelo WhatsApp" />
      <ol className="grid md:grid-cols-3 gap-3 sm:gap-4">
        {steps.map(([I, t, d, tone, ic], k) => (
          <li key={t} data-reveal style={{ '--d': `${k * 80}ms` } as React.CSSProperties}>
            <button type="button" onClick={() => go('servicos')} aria-label={`${k + 1}. ${t}: ${d} Toque para escolher entre evento ou pratos congelados.`}
              className={`group w-full h-full text-left rounded-[1.6rem] ${tone} p-7 flex flex-col gap-6 min-h-[13rem] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_26px_50px_-24px_rgba(35,26,29,.65)] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hl)]`}>
              <span className="flex items-center justify-between">
                <span className={`w-12 h-12 rounded-full border grid place-items-center transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[-8deg] ${ic}`}><I size={22} /></span>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100">Escolher <ArrowRight size={15} /></span>
              </span>
              <span className="mt-auto"><b className="font-display text-3xl block leading-none">{t}</b><span className="block opacity-85 mt-3">{d}</span></span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-center gap-3 mt-10">
        <button className="btn btn-primary !min-h-12 !px-7" onClick={() => pick({})}>Começar pelos congelados <ArrowRight size={18} /></button>
        <button className="btn btn-ghost !min-h-12 !px-7" onClick={() => pick({ menu: '' })}>Começar pelo evento</button>
      </div>
    </section>
  )
}
