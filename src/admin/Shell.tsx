import Backup from './Backup'
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { NavCtx, type Intent } from './nav'
import { LayoutDashboard, FileText, CalendarDays, Wallet, Boxes, Users, LogOut, Cloud, CloudOff, Bell, Contact, Menu, Moon, Search, Settings as Gear, Sun, Globe, Star, Plus, X, Sparkles, FolderOpen } from 'lucide-react'
import { HatIcon, Logo } from '@/components/ui'
import LeaveConfirm from '@/components/LeaveConfirm'
import { activeGuard, useDirtyKeys } from '@/lib/leaveGuard'
import { useDB, type Doc } from '@/lib/store'
import { APP_VERSION_LABEL } from '@/lib/version'
import { TODAY } from '@/lib/utils'
import { toast } from '@/lib/toast'
import { useCloudSync, type SyncStatus } from '@/lib/sync'
import { computeAlerts } from '@/lib/alerts'
import { useDesktopNotify } from '@/lib/notify'
import { isDark, nextTheme, THEME_NAME, useIdle, useUi } from '@/lib/ui'
import Alerts from './Alerts'
import Clients from './Clients'
import Dashboard from './Dashboard'
import Docs, { DocTab } from './Docs'
import Files from './Files'
import Agenda from './Agenda'
import Finance from './Finance'
import Stock from './Stock'
import HR from './HR'
import Settings from './Settings'
import SearchBox from './Search'

type Page = { id: string; label: string; short: string; icon: ComponentType<any>; el: ComponentType }
const PAGES: Page[] = [
  { id: 'painel', label: 'Painel', short: 'Painel', icon: LayoutDashboard, el: Dashboard },
  { id: 'avisos', label: 'Avisos', short: 'Avisos', icon: Bell, el: Alerts },
  { id: 'docs', label: 'Comercial', short: 'Comercial', icon: FileText, el: Docs },
  { id: 'arquivos', label: 'Arquivos', short: 'Arquivos', icon: FolderOpen, el: Files },
  { id: 'agenda', label: 'Agenda', short: 'Agenda', icon: CalendarDays, el: Agenda },
  { id: 'financeiro', label: 'Financeiro', short: 'Caixa', icon: Wallet, el: Finance },
  { id: 'clientes', label: 'Clientes', short: 'Clientes', icon: Contact, el: Clients },
  { id: 'estoque', label: 'Estoque', short: 'Estoque', icon: Boxes, el: Stock },
  { id: 'rh', label: 'Gestão RH', short: 'Equipe', icon: Users, el: HR },
]
const SETTINGS_PAGE: Page = { id: 'configuracoes', label: 'Configurações', short: 'Ajustes', icon: Gear, el: Settings }
// No celular estas ficam no botão "Mais"
const MORE = ['arquivos', 'clientes', 'estoque', 'rh', 'configuracoes']

export const SYNC_LABEL: Record<SyncStatus, string> = { off: 'Só neste aparelho', syncing: 'Sincronizando…', ok: 'Sincronizado', offline: 'Sem internet: salvo no aparelho', error: 'Erro ao sincronizar' }
function SyncIcon({ s, size = 18 }: { s: SyncStatus; size?: number }) {
  return s === 'ok' || s === 'syncing' ? <Cloud size={size} className={s === 'ok' ? 'text-[#3aa66a]' : 'animate-pulse'} /> : <CloudOff size={size} className="text-[#d9822b]" />
}

export default function Shell({ page, onLogout }: { page: string; onLogout: () => void }) {
  const [intent, setIntent] = useState<Intent>({})
  const [backup, setBackup] = useState(false)
  const [search, setSearch] = useState(false)
  const [more, setMore] = useState(false)
  const { db } = useDB()
  const sync = useCloudSync()
  const [ui, setUi] = useUi(true)
  useIdle(ui.idle, onLogout)
  const all = [...PAGES, SETTINGS_PAGE]
  const [leave, setLeave] = useState<{ run: () => void; save?: () => boolean | void } | null>(null)
  /** Abas (v20): cada ferramenta ou documento aberto fica numa aba e continua como estava ao trocar */
  type Tab = { id: string; type: 'page'; page: string } | { id: string; type: 'doc'; doc: Doc }
  const nid = useRef(1)
  const [tabs, setTabs] = useState<Tab[]>(() => [{ id: 't0', type: 'page', page }])
  const [activeId, setActiveId] = useState('t0')
  const [pick, setPick] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  /** Arrastar aba: a aba arrastada vai para o lugar da aba onde foi solta (como no Chrome) */
  const moveTab = (from: string, to: string) => setTabs((ts) => {
    const a = ts.findIndex((x) => x.id === from), b = ts.findIndex((x) => x.id === to)
    if (a < 0 || b < 0 || a === b) return ts
    const next = [...ts]; const [m] = next.splice(a, 1); next.splice(b, 0, m); return next
  })
  const dirtyKeys = useDirtyKeys()
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0]
  const cur = all.find((p) => p.id === (active.type === 'page' ? active.page : 'docs')) ?? PAGES[0]
  const MAX_TABS = 10
  const tabNo = () => `t${nid.current++}`
  const setPageOf = (id: string, p: string) => setTabs((ts) => ts.map((t) => (t.id === id && t.type === 'page' ? { ...t, page: p } : t)))
  /** Confirma antes de sair do app se houver documento alterado e não salvo */
  const guarded = (run: () => void) => {
    const g = activeGuard()
    if (!g) return run()
    setLeave({ run, save: g.save })
  }
  const newTab = (t: Tab) => {
    if (tabs.length >= MAX_TABS) { toast('Feche alguma aba antes de abrir outra (máximo de 10).', 'info'); return false }
    setTabs((ts) => [...ts, t]); setActiveId(t.id); return true
  }
  const openDoc = (d: Doc) => {
    const ex = tabs.find((t) => t.type === 'doc' && t.doc.id === d.id)
    if (ex) return setActiveId(ex.id)
    newTab({ id: tabNo(), type: 'doc', doc: d })
  }
  const go = (p: string, i: Intent = {}) => {
    setMore(false)
    if (i.docId) { const d = db.docs.find((x) => x.id === i.docId); if (d) return openDoc(d) }
    setIntent(i)
    if (active.type === 'page') setPageOf(active.id, p)
    else {
      const last = [...tabs].reverse().find((t) => t.type === 'page')
      if (last) { setPageOf(last.id, p); setActiveId(last.id) } else newTab({ id: tabNo(), type: 'page', page: p })
    }
    window.location.hash = `#/admin/${p}`
  }
  const openPageTab = (p: string) => { setPick(false); if (newTab({ id: tabNo(), type: 'page', page: p })) { setIntent({}); window.location.hash = `#/admin/${p}` } }
  const closeTab = (id: string) => {
    const t = tabs.find((x) => x.id === id)
    if (!t) return
    const doIt = () => {
      setTabs((ts) => { const rest = ts.filter((x) => x.id !== id); return rest.length ? rest : [{ id: tabNo(), type: 'page', page: 'painel' }] })
      if (id === activeId) { const i = tabs.findIndex((x) => x.id === id); const next = tabs[i + 1] ?? tabs[i - 1]; setActiveId(next?.id ?? '') }
    }
    const g = t.type === 'doc' ? activeGuard(`doc:${t.doc.id}`) : undefined
    if (g) setLeave({ run: doIt, save: g.save }); else doIt()
  }
  // Hash mudou por fora (botão voltar, link): leva a aba de ferramenta atual para lá
  useEffect(() => { if (active.type === 'page' && active.page !== page) setPageOf(active.id, page) }, [page])
  const logout = () => guarded(onLogout)
  const tabLabel = (t: Tab) => (t.type === 'page' ? all.find((p) => p.id === t.page)?.label ?? 'Painel' : (db.docs.find((x) => x.id === t.doc.id)?.title || t.doc.title || 'Documento'))
  const ctxFor = (id: string) => ({ go, intent: id === active.id ? intent : {}, clear: () => setIntent({}), openDoc, openBackup: () => setBackup(true), logout, sync })

  const alerts = useMemo(() => computeAlerts(db), [db])
  useDesktopNotify(alerts, ui.notify)
  const urgent = alerts.filter((a) => a.date <= TODAY).length
  const badge = db.settings.alerts.badge ? urgent : 0
  const first = (db.settings.signer || 'Chef').split(' ')[0]

  // Atalhos: "/" ou Ctrl+K abrem a busca
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setSearch(true) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const wide = ui.sidebar === 'larga'
  const labels = ui.sidebar !== 'icones'
  const toggleTheme = () => setUi({ theme: nextTheme(ui.theme) })
  const themeNext = THEME_NAME[nextTheme(ui.theme)]

  const navBtn = (p: Page) => {
    const on = p.id === cur.id
    return (
      <button key={p.id} onClick={() => go(p.id)} aria-current={on ? 'page' : undefined} title={p.label} aria-label={p.label}
        className={`relative flex items-center rounded-xl transition-colors ${wide ? 'gap-3 px-3.5 py-2.5 text-left text-[.95rem]' : 'flex-col justify-center gap-1 py-2.5'} side-item`}>
        <p.icon size={wide ? 19 : 21} strokeWidth={1.7} />
        {(wide || labels) && <span className={wide ? '' : 'text-[.66rem] leading-none'}>{wide ? p.label : p.short}</span>}
        {p.id === 'avisos' && badge > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold grid place-items-center ${on ? 'bg-white text-wine' : 'bg-[var(--hl)] text-[#231a1d]'} ${wide ? 'ml-auto' : 'absolute top-1 right-1.5 min-w-4 h-4 px-1 text-[.6rem]'}`}>{badge}</span>}
      </button>
    )
  }
  const foot = (onClick: (() => void) | undefined, href: string | undefined, icon: ComponentType<any>, label: string) => {
    const I = icon
    const cls = `side-item flex items-center rounded-xl transition-colors ${wide ? 'gap-3 px-3.5 py-2.5 text-[.95rem]' : 'flex-col justify-center gap-1 py-2'}`
    const inner = <><I size={wide ? 19 : 20} strokeWidth={1.7} />{(wide || labels) && <span className={wide ? '' : 'text-[.62rem] leading-none'}>{label}</span>}</>
    return href ? <a href={href} className={cls} title={label} aria-label={label}>{inner}</a> : <button onClick={onClick} className={cls} title={label} aria-label={label}>{inner}</button>
  }

  return (
    <NavCtx.Provider value={ctxFor(active.id)}>
      {leave && <LeaveConfirm onStay={() => setLeave(null)} onLeave={() => { const r = leave.run; setLeave(null); r() }} onSave={leave.save ? () => { if (leave.save!() !== false) { const r = leave.run; setLeave(null); r() } else setLeave(null) } : undefined} />}
      <div className="min-h-dvh lg:flex">
        <aside className={`hidden lg:flex flex-col sticky top-0 h-dvh overflow-y-auto no-scrollbar shrink-0 side-rail py-6 ${wide ? 'w-64 px-5' : labels ? 'w-[5.75rem] px-2.5' : 'w-[4.75rem] px-2.5'}`}>
          <button onClick={() => go('painel')} aria-label="Chef Edna Francysca, início" className={`mb-8 ${wide ? 'px-2' : 'grid place-items-center'}`}>
            {wide ? <Logo dark /> : <span className="w-11 h-11 rounded-full bg-[var(--rail-hover)] grid place-items-center"><HatIcon size={26} /></span>}
          </button>
          {wide && <p className="nav-label mb-2.5">Menu principal</p>}
          <nav className="flex flex-col gap-1 shrink-0" aria-label="ERP">{PAGES.map(navBtn)}</nav>
          <div className="mt-auto pt-6 flex flex-col gap-1 shrink-0">
            {wide && <p className="nav-label mb-1.5">Outros</p>}
            {sync.status !== 'off' && foot(() => setBackup(true), undefined, (p: { size?: number }) => <SyncIcon s={sync.status} size={p.size} />, SYNC_LABEL[sync.status].split(':')[0])}
            {navBtn(SETTINGS_PAGE)}
            {foot(undefined, '#/', Globe, 'Ver o site')}
            {foot(logout, undefined, LogOut, 'Sair')}
          </div>
        </aside>

        <div className="min-w-0 flex-1 flex flex-col min-h-dvh bg-cream overflow-x-clip">
          <header className="sticky top-0 z-30 bg-cream/95 backdrop-blur pt-[env(safe-area-inset-top)]">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10">
              <div className="h-16 lg:h-24 flex items-center gap-2.5 sm:gap-3 lg:border-b border-line">
                <span className="lg:hidden w-10 h-10 rounded-full bg-wine text-white grid place-items-center shrink-0"><HatIcon size={24} /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg lg:text-[1.6rem] leading-tight truncate">Olá, {first}!</p>
                  <p className="text-xs lg:text-sm text-ink-soft truncate">{urgent > 0 ? <>Hoje há <b>{urgent}</b> {urgent === 1 ? 'aviso' : 'avisos'} para ver</> : 'Tudo em dia por hoje'}</p>
                </div>
                <button className="btn-round" onClick={() => setSearch(true)} aria-label="Buscar (atalho: barra)" title="Buscar"><Search size={18} /></button>
                <button className="btn-round" onClick={toggleTheme} aria-label={`Trocar para o tema ${themeNext}`} title={`Tema: ${THEME_NAME[ui.theme]}. Toque para o tema ${themeNext}`}>{ui.theme === 'vidro' ? <Sparkles size={18} /> : isDark() ? <Moon size={18} /> : <Sun size={18} />}</button>
                <button className="btn-round" onClick={() => go('avisos')} aria-label={`Avisos${urgent ? `: ${urgent} para hoje` : ''}`} title="Avisos">
                  <Bell size={18} />{urgent > 0 && <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-wine ring-2 ring-[var(--surface)]" />}
                </button>
                <span className="hidden lg:grid w-12 h-12 rounded-full bg-wine text-white place-items-center shrink-0 ml-1" title={db.settings.signer || 'Chef'}><HatIcon size={28} /></span>
              </div>
            </div>
          </header>
          <main className="flex-1 px-4 sm:px-8 lg:px-10 pt-4 lg:pt-7 pb-28 lg:pb-12 max-w-[1400px] w-full min-w-0 mx-auto">
            <div className="flex items-end gap-1 -mx-1 px-1 mb-4 border-b border-line">
            <div role="tablist" aria-label="Abas abertas (arraste para mudar a ordem)" className="flex items-end gap-1 overflow-x-auto no-scrollbar min-w-0">
              {tabs.map((t) => {
                const on = t.id === active.id
                const dirty = t.type === 'doc' && dirtyKeys.has(`doc:${t.doc.id}`)
                const Ic = t.type === 'page' ? all.find((p) => p.id === t.page)?.icon ?? LayoutDashboard : FileText
                const over = dragId && overId === t.id && dragId !== t.id
                return (
                  <div key={t.id} role="presentation" draggable
                    onDragStart={(e) => { setDragId(t.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id) }}
                    onDragOver={(e) => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (overId !== t.id) setOverId(t.id) }}
                    onDrop={(e) => { e.preventDefault(); if (dragId) moveTab(dragId, t.id); setDragId(null); setOverId(null) }}
                    onDragEnd={() => { setDragId(null); setOverId(null) }}
                    className={`group shrink-0 max-w-[14rem] flex items-center rounded-t-xl border border-b-0 cursor-grab active:cursor-grabbing ${dragId === t.id ? 'opacity-40' : ''} ${over ? 'border-l-2 border-l-[var(--hl)]' : ''} ${on ? 'bg-white border-line -mb-px font-medium text-wine' : 'bg-cream-2 border-transparent text-ink-soft hover:bg-white/70'}`}>
                    <button role="tab" aria-selected={on} onClick={() => { setActiveId(t.id); if (t.type === 'page') window.location.hash = `#/admin/${t.page}` }} className="flex items-center gap-1.5 pl-3 pr-1 py-2 text-sm min-w-0" title={tabLabel(t)}>
                      <Ic size={15} className="shrink-0" /><span className="truncate">{tabLabel(t)}</span>{dirty && <span className="w-2 h-2 rounded-full bg-[var(--hl)] shrink-0" title="Não salvo" aria-label="Não salvo" />}
                    </button>
                    {tabs.length > 1 && <button onClick={() => closeTab(t.id)} aria-label={`Fechar aba ${tabLabel(t)}`} className="p-1.5 mr-1 rounded-md hover:bg-wine-50"><X size={13} /></button>}
                  </div>
                )
              })}
            </div>
              <div className="relative shrink-0 mb-1 ml-1">
                <button onClick={() => setPick(!pick)} aria-label="Abrir nova aba" aria-expanded={pick} title="Nova aba (abrir outra ferramenta)" className="w-8 h-8 rounded-lg grid place-items-center hover:bg-wine-50 text-wine"><Plus size={17} /></button>
                {pick && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setPick(false)} aria-hidden />
                    <div role="menu" className="absolute left-0 top-9 z-40 w-48 rounded-2xl border border-line bg-white shadow-lg p-1.5">
                      {all.map((p) => <button key={p.id} role="menuitem" onClick={() => openPageTab(p.id)} className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-left hover:bg-wine-50"><p.icon size={16} />{p.label}</button>)}
                    </div>
                  </>
                )}
              </div>
            </div>
            {tabs.map((t) => {
              const on = t.id === active.id
              const P = t.type === 'page' ? all.find((p) => p.id === t.page)?.el ?? Dashboard : null
              return (
                <div key={t.id} role="tabpanel" hidden={!on} className={on ? '' : 'hidden'}>
                  <NavCtx.Provider value={ctxFor(t.id)}>
                    {t.type === 'page' ? (P && <P key={t.page} />) : <DocTab initial={t.doc} onClose={() => closeTab(t.id)} />}
                  </NavCtx.Provider>
                </div>
              )
            })}
            <p className="text-center text-xs text-ink-soft/70 mt-10">Chef Edna Francysca · {APP_VERSION_LABEL}</p>
          </main>
        </div>

        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)] border-t border-line grid grid-cols-6 pb-[env(safe-area-inset-bottom)]" aria-label="ERP">
          {PAGES.filter((p) => !MORE.includes(p.id)).map((p) => {
            const on = p.id === cur.id
            return (
              <button key={p.id} onClick={() => go(p.id)} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-[.68rem] relative ${on ? 'text-wine font-medium' : 'text-ink-soft'}`}>
                {on && <span className="absolute top-0 w-8 h-[3px] rounded-b-full bg-[var(--hl)]" />}
                <p.icon size={21} strokeWidth={on ? 2 : 1.6} />
                {p.id === 'avisos' && badge > 0 && <span className="absolute top-1.5 left-1/2 ml-1.5 min-w-4 h-4 px-1 rounded-full bg-wine text-white text-[.6rem] font-semibold grid place-items-center">{badge}</span>}
                {p.short}
              </button>
            )
          })}
          <button onClick={() => setMore(true)} aria-expanded={more} className={`flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-[.68rem] relative ${MORE.includes(cur.id) ? 'text-wine font-medium' : 'text-ink-soft'}`}>
            {MORE.includes(cur.id) && <span className="absolute top-0 w-8 h-[3px] rounded-b-full bg-[var(--hl)]" />}
            <Menu size={21} strokeWidth={MORE.includes(cur.id) ? 2 : 1.6} />
            Mais
          </button>
        </nav>
        {more && (
          <div className="lg:hidden fixed inset-0 z-50 bg-rail/40" onClick={() => setMore(false)}>
            <div role="dialog" aria-label="Mais páginas" className="absolute bottom-0 inset-x-0 bg-[var(--surface)] rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
              {all.filter((p) => MORE.includes(p.id)).map((p) => (
                <button key={p.id} onClick={() => go(p.id)} className={`flex flex-col items-center gap-1.5 rounded-2xl border py-4 text-sm ${p.id === cur.id ? 'border-wine bg-wine-50 text-wine' : 'border-line'}`}><p.icon size={22} strokeWidth={1.6} />{p.label === 'Gestão RH' ? 'Equipe' : p.label}</button>
              ))}
              <a href="#/" className="flex flex-col items-center gap-1.5 rounded-2xl border border-line py-4 text-sm"><Globe size={22} strokeWidth={1.6} />Ver o site</a>
              <button onClick={() => { setMore(false); setBackup(true) }} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line py-4 text-sm"><SyncIcon s={sync.status} size={22} />Dados e backup</button>
              <button onClick={logout} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line py-4 text-sm"><LogOut size={22} strokeWidth={1.6} />Sair</button>
            </div>
          </div>
        )}
      </div>
      {search && <SearchBox onClose={() => setSearch(false)} />}
      {backup && <Backup onClose={() => setBackup(false)} sync={sync} />}
    </NavCtx.Provider>
  )
}
