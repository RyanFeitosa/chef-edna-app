import { useEffect, useState } from 'react'
import { StoreProvider } from '@/lib/store'
import Landing from '@/landing/Landing'
import { OrderEvents, OrderFrozen } from '@/landing/Order'
import Login from '@/admin/Login'
import Shell from '@/admin/Shell'
import Easy from '@/easy/Easy'
import { Toaster } from '@/components/ui'
import { StatusBar } from '@/components/StatusBar'
import { announceBootNotes, startPwa } from '@/lib/pwa'
import { startOutbox } from '@/lib/outbox'
import { toast } from '@/lib/toast'
import { cloud, getSession, signOut } from '@/lib/cloud'
import { EASY_MODE, loadUi, useUi } from '@/lib/ui'

const AUTH = 'chef-edna-auth'
const useHash = () => {
  const [h, setH] = useState(window.location.hash)
  useEffect(() => {
    const f = () => {
      setH(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}

export default function App() {
  const hash = useHash()
  const easy = hash.startsWith('#/facil')
  const admin = hash.startsWith('#/admin') || hash.startsWith('#/login') || easy
  useUi(admin)
  // Com banco online, quem decide o acesso é a sessão do Supabase; sem ele, o login de demonstração
  const [auth, setAuth] = useState(() => !cloud() && localStorage.getItem(AUTH) === '1')
  const [checking, setChecking] = useState(() => !!cloud())
  useEffect(() => {
    if (!cloud()) return
    getSession().then((s) => { setAuth(!!s); setChecking(false) }).catch(() => setChecking(false))
  }, [])
  const [prompt, setPrompt] = useState<any>(null)

  useEffect(() => {
    startPwa()
    announceBootNotes()
    const stopOutbox = startOutbox((n) => toast(n > 1 ? `${n} envios que estavam na fila chegaram ao app da Chef.` : 'Um envio que estava na fila chegou ao app da Chef.'))
    const h = (e: Event) => {
      e.preventDefault()
      setPrompt(e)
    }
    window.addEventListener('beforeinstallprompt', h)
    window.addEventListener('appinstalled', () => setPrompt(null))
    return () => { stopOutbox(); window.removeEventListener('beforeinstallprompt', h) }
  }, [])

  const login = () => {
    localStorage.setItem(AUTH, '1')
    setAuth(true)
    window.location.hash = `#/admin/${loadUi().home || 'painel'}`
  }
  const logout = () => {
    signOut()
    localStorage.removeItem(AUTH)
    setAuth(false)
    window.location.hash = easy ? '#/facil' : '#/'
  }
  useEffect(() => { document.title = easy ? 'Chef Edna Francysca · App fácil' : 'Chef Edna Francysca' }, [easy])
  // Aparelho da Chef: depois de abrir o App fácil, o endereço do site abre direto nele, sem a página do cliente
  useEffect(() => {
    try {
      if (easy) localStorage.setItem(EASY_MODE, '1')
      else if ((hash === '' || hash === '#' || hash === '#/') && localStorage.getItem(EASY_MODE) === '1') window.location.hash = '#/facil'
    } catch { /* sem armazenamento */ }
  }, [easy, hash])
  const install = prompt ? () => prompt.prompt().then(() => setPrompt(null)) : undefined

  let view
  if (checking && admin) view = <div className="min-h-dvh grid place-items-center text-ink-soft">Carregando…</div>
  else if (easy) view = auth ? <Easy page={hash.split('/')[2] || ''} onLogout={logout} /> : <Login easy onLogin={() => { localStorage.setItem(AUTH, '1'); setAuth(true) }} />
  else if (hash.startsWith('#/admin')) view = auth ? <Shell page={hash.split('/')[2] || 'painel'} onLogout={logout} /> : <Login onLogin={login} />
  else if (hash.startsWith('#/login')) view = auth ? <Shell page={loadUi().home || "painel"} onLogout={logout} /> : <Login onLogin={login} />
  else if (hash.startsWith('#/pedido/eventos')) view = <OrderEvents hash={hash} />
  else if (hash.startsWith('#/pedido/congelados')) view = <OrderFrozen hash={hash} />
  else view = <Landing install={install} />

  return <StoreProvider>{view}<Toaster /><StatusBar /></StoreProvider>
}
