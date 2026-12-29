// App fácil: três telas grandes (orçamento, fatura e ponto), usando os mesmos dados e o mesmo login do sistema completo
import { useEffect } from 'react'
import { ArrowLeft, Clock as ClockIcon, FileText, LogOut, Receipt as ReceiptIcon, Settings as Gear } from 'lucide-react'
import { Logo } from '@/components/ui'
import { useDB } from '@/lib/store'
import { EASY_MODE, useUi } from '@/lib/ui'
import { Big, Box, Choice } from './ui'
import Quote from './Quote'
import Receipt from './Receipt'
import Clock from './Clock'

const TILES = [
  { id: 'orcamento', title: 'Orçamento', text: 'Fazer um orçamento para uma cliente', icon: FileText, el: Quote },
  { id: 'recibo', title: 'Fatura', text: 'Fazer uma fatura para cobrar', icon: ReceiptIcon, el: Receipt },
  { id: 'ponto', title: 'Ponto dos funcionários', text: 'Anotar horas e ver quanto pagar', icon: ClockIcon, el: Clock },
] as const

export default function Easy({ page, onLogout }: { page: string; onLogout: () => void }) {
  const { db } = useDB()
  const easy = db.settings.easy
  const tiles = TILES.filter((t) => easy[t.id])
  const cur = tiles.find((t) => t.id === page)
  const config = page === 'config'
  const go = (p: string) => { window.location.hash = `#/facil${p ? `/${p}` : ''}` }
  const first = (easy.name || db.settings.signer || 'Chef').split(' ')[0]

  useEffect(() => {
    // Instalar na tela inicial abre direto no App fácil
    const l = document.createElement('link')
    l.rel = 'manifest'; l.href = './manifest-facil.webmanifest'; l.dataset.easy = '1'
    document.querySelector('link[rel=manifest]')?.remove()
    document.head.appendChild(l)
    return () => { l.remove() }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [page])

  return (
    <div className="min-h-dvh bg-cream text-ink" style={{ fontSize: '1.125rem' }}>
      <header className="sticky top-0 z-20 bg-white border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-2xl mx-auto px-4 h-20 flex items-center gap-3">
          {cur || config ? <button type="button" onClick={() => go('')} className="flex items-center gap-2 h-12 px-4 rounded-2xl border-2 border-line text-xl font-semibold"><ArrowLeft size={24} /> Início</button> : <Logo compact />}
          <span className="flex-1" />
          <button type="button" onClick={() => go('config')} aria-label="Configurações" className={`w-12 h-12 rounded-2xl border-2 grid place-items-center ${config ? 'border-wine text-wine' : 'border-line text-ink-soft'}`}><Gear size={22} /></button>
          <button type="button" onClick={onLogout} aria-label="Sair" className="w-12 h-12 rounded-2xl border-2 border-line grid place-items-center text-ink-soft"><LogOut size={22} /></button>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6 pb-16">
        {config ? <EasyConfig /> : cur ? (
          <>
            <h1 className="text-3xl font-display mb-6">{cur.title}</h1>
            <cur.el onBack={() => go('')} />
          </>
        ) : (
          <div className="space-y-5">
            <div className="mb-2"><h1 className="text-3xl font-display">Olá, {first}!</h1><p className="text-xl text-ink-soft mt-1">O que você quer fazer hoje?</p></div>
            {tiles.length === 0 && <p className="text-xl text-ink-soft">Nenhuma tela está ligada. Peça ao Ryan para ligar em Configurações &gt; App fácil.</p>}
            {tiles.map((t) => (
              <button key={t.id} type="button" onClick={() => go(t.id)} className="w-full text-left rounded-3xl bg-white border-2 border-line p-6 flex items-center gap-5 shadow-[0_10px_30px_-18px_rgba(0,0,0,.3)] active:scale-[.99] transition">
                <span className="w-20 h-20 shrink-0 rounded-2xl bg-wine text-white grid place-items-center"><t.icon size={38} /></span>
                <span><span className="block text-2xl font-display">{t.title}</span><span className="block text-lg text-ink-soft mt-1">{t.text}</span></span>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

/** Configurações do aparelho dentro do App fácil: letras e cor da tela. Os valores do ponto e os cardápios ficam no sistema completo. */
function EasyConfig() {
  const [ui, setUi] = useUi(true)
  const full = () => { try { localStorage.removeItem(EASY_MODE) } catch { /* ok */ } window.location.hash = '#/admin/painel' }
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-display">Configurações</h1>
      <Box className="space-y-3">
        <p className="text-xl font-semibold">Tamanho das letras</p>
        <div className="grid gap-3" role="radiogroup" aria-label="Tamanho das letras">
          {([[16, 'Normal'], [18, 'Grande'], [20, 'Bem grande']] as const).map(([v, l]) => <Choice key={v} on={ui.font === v} onClick={() => setUi({ font: v })}>{l}</Choice>)}
        </div>
      </Box>
      <Box className="space-y-3">
        <p className="text-xl font-semibold">Cor da tela</p>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Cor da tela">
          <Choice on={ui.theme === 'claro'} onClick={() => setUi({ theme: 'claro' })}>Clara</Choice>
          <Choice on={ui.theme === 'escuro'} onClick={() => setUi({ theme: 'escuro' })}>Escura</Choice>
          <Choice on={ui.theme === 'vidro'} onClick={() => setUi({ theme: 'vidro' })}>Vidro</Choice>
          <Choice on={ui.theme === 'auto'} onClick={() => setUi({ theme: 'auto' })}>Automática</Choice>
        </div>
      </Box>
      <p className="text-lg text-ink-soft">O valor da hora, o tempo de almoço e os cardápios base são ajustados pelo Ryan no sistema completo.</p>
      <Big kind="ghost" onClick={full}>Abrir o sistema completo</Big>
    </div>
  )
}
