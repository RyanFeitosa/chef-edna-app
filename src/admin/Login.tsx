import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LogIn } from 'lucide-react'
import { Field, Input, Logo } from '@/components/ui'
import { cloud, signIn } from '@/lib/cloud'

export default function Login({ onLogin, easy = false }: { onLogin: () => void; easy?: boolean }) {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [errs, setErrs] = useState<{ email?: string; pass?: string; form?: string }>({})

  const online = !!cloud()
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const er: typeof errs = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) er.email = 'Informe um e-mail válido.'
    if (pass.length < 4) er.pass = 'A senha deve ter ao menos 4 caracteres.'
    if (!er.email && !er.pass) {
      if (online) {
        setBusy(true)
        const msg = await signIn(email.trim(), pass)
        setBusy(false)
        if (msg) er.form = msg
      } else if (!(email.trim().toLowerCase() === 'admin@chefedna.com.br' && pass === 'chef2026')) er.form = 'E-mail ou senha incorretos.'
    }
    setErrs(er)
    if (!Object.keys(er).length) onLogin()
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1fr_1.1fr] bg-cream">
      <div className="hidden lg:flex bg-wine text-white p-14 flex-col justify-between relative overflow-hidden">
        <div className="absolute -bottom-40 -left-32 w-[480px] h-[480px] rounded-full bg-white/5" aria-hidden />
        <div className="[&_img]:!h-24"><Logo dark /></div>
        <div className="relative">
          <p className="eyebrow !text-wine-200 mb-4">Área administrativa</p>
          <p className="font-display text-5xl leading-[1.08] max-w-md">Tudo o que o seu buffet precisa, em um só lugar.</p>
          <p className="text-white/70 mt-5 max-w-sm">Agenda, orçamentos, financeiro, estoque e equipe — organizados para você cozinhar sem preocupação.</p>
        </div>
        <span />
      </div>
      <main className="grid place-items-center p-6">
        <form onSubmit={submit} noValidate className="w-full max-w-sm rise">
          {!easy && <a href="#/" className="touch-44 inline-flex items-center gap-2 text-sm text-ink-soft hover:text-wine mb-8"><ArrowLeft size={16} /> Voltar ao site</a>}
          <div className="lg:hidden mb-8"><Logo /></div>
          <h1 className="text-3xl">Entrar</h1>
          <p className="text-ink-soft mt-1 mb-8">{easy ? 'Entre para fazer orçamentos, faturas e o ponto dos funcionários.' : 'Acesso exclusivo para a administração.'}</p>
          <div className="space-y-4">
            <Field label="E-mail" error={errs.email}>
              <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!errs.email} placeholder="voce@exemplo.com.br" />
            </Field>
            <Field label="Senha" error={errs.pass}>
              <div className="relative">
                <Input type={show ? 'text' : 'password'} autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} invalid={!!errs.pass} />
                <button type="button" onClick={() => setShow(!show)} className="touch-44 grid place-items-center absolute right-1 top-1/2 -translate-y-1/2 text-ink-soft" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
            </Field>
            {errs.form && <p role="alert" className="text-sm text-[var(--danger)] bg-[var(--danger-bg)] rounded-xl px-4 py-3">{errs.form}</p>}
            <button className="btn btn-primary w-full" disabled={busy}><LogIn size={18} /> {busy ? 'Entrando…' : 'Entrar'}</button>
          </div>
          {!online && <div className="mt-8 rounded-2xl bg-wine-50 border border-wine-100 p-4 text-sm text-ink-soft">
            <b className="text-wine">Acesso de demonstração</b>
            <p className="mt-1">admin@chefedna.com.br · chef2026</p>
            <button type="button" className="text-wine underline mt-2" onClick={() => { setEmail('admin@chefedna.com.br'); setPass('chef2026') }}>Preencher automaticamente</button>
          </div>}
        </form>
      </main>
    </div>
  )
}
