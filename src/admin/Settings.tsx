import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { EVENT_CATALOG, EVENT_MENUS, FROZEN_MENU } from '@/lib/catalog'
import { CatIcon } from '@/lib/icons'
import { eventCatalog, frozenMenu, useLibrary } from '@/lib/library'
import { norm } from '@/lib/search'
import { defaultMenu } from '@/easy/menus'
import { askNotify, notifyPermission, show } from '@/lib/notify'
import { Check, Cloud, CloudOff, DatabaseBackup, ExternalLink, Eye, EyeOff, KeyRound, Pencil, LogOut, Moon, MonitorSmartphone, Plus, RotateCcw, Sparkles, Sun, Trash2 } from 'lucide-react'
import { ColorPick, Field, Input, Modal, NumberField, PageHead, Row, Seg, Select, Tabs, Textarea, TagList, Toggle } from '@/components/ui'
import { DEFAULT_ALERTS, DEFAULT_SITE, useDB, type AlertPrefs, type EasyPrefs, type Settings as S, type SitePrefs } from '@/lib/store'
import { changePassword, cloud, cloudConfig, cloudFromBuild, saveCloudConfig } from '@/lib/cloud'
import { toast } from '@/lib/toast'
import { phoneLabel } from '@/lib/site'
import { APP_VERSION_LABEL } from '@/lib/version'
import { DEFAULT_UI, useUi, type UiPrefs } from '@/lib/ui'
import { fmtDate } from '@/lib/utils'
import { fmtBytes, measureUsage, type Usage } from '@/lib/storage'
import { CATS_IN, CATS_OUT } from './Finance'
import Banks from './Banks'
import { useAdminNav } from './nav'
import Reviews from './Reviews'
import ImportQuotes from './ImportQuotes'
import { Connect } from './Backup'

type Tab = 'aparencia' | 'empresa' | 'documentos' | 'financeiro' | 'equipe' | 'avisos' | 'site' | 'facil' | 'seguranca' | 'cardapio' | 'avaliacoes' | 'nuvem' | 'importar'
const TABS: { id: Tab; label: string }[] = [
  { id: 'aparencia', label: 'Aparência' }, { id: 'empresa', label: 'Empresa' }, { id: 'documentos', label: 'Documentos' }, { id: 'cardapio', label: 'Cardápio e pratos' }, { id: 'financeiro', label: 'Financeiro' },
  { id: 'equipe', label: 'Equipe' }, { id: 'avisos', label: 'Avisos' }, { id: 'avaliacoes', label: 'Avaliações' }, { id: 'importar', label: 'Importar documentos' }, { id: 'nuvem', label: 'Nuvem (Supabase)' }, { id: 'site', label: 'Site público' }, { id: 'facil', label: 'App fácil' }, { id: 'seguranca', label: 'Segurança e dados' },
]

const Card = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="card p-5 sm:p-6 min-w-0">
    <h2 className="text-lg">{title}</h2>
    {sub && <p className="text-sm text-ink-soft mt-0.5 mb-4">{sub}</p>}
    <div className={sub ? '' : 'mt-4'}>{children}</div>
  </section>
)
const Note = ({ children }: { children: ReactNode }) => <p className="text-xs text-ink-soft mt-4 flex items-start gap-1.5"><Check size={13} className="text-ok mt-0.5 shrink-0" />{children}</p>

export default function Settings() {
  const { intent, clear } = useAdminNav()
  const [tab, setTab] = useState<Tab>('aparencia')
  useEffect(() => { if (intent.tab && TABS.some((t) => t.id === intent.tab)) { setTab(intent.tab as Tab); clear() } }, [intent, clear])
  return (
    <>
      <PageHead title="Configurações" sub="Ajuste o app do seu jeito. As mudanças valem na hora." />
      <div className="mb-5 max-w-full overflow-hidden"><Tabs value={tab} onChange={setTab} items={TABS} /></div>
      <div className={`space-y-4 ${tab === 'importar' ? 'max-w-5xl' : 'max-w-4xl'}`}>
        {tab === 'aparencia' && <Appearance />}
        {tab === 'empresa' && <Company />}
        {tab === 'documentos' && <Documents />}
        {tab === 'cardapio' && <MenuManager />}
        {tab === 'financeiro' && <Finance />}
        {tab === 'equipe' && <Team />}
        {tab === 'avisos' && <AlertsPrefs />}
        {tab === 'avaliacoes' && <Reviews />}
        {tab === 'importar' && <ImportQuotes />}
        {tab === 'nuvem' && <CloudTab />}
        {tab === 'site' && <Site />}
        {tab === 'facil' && <EasyApp />}
        {tab === 'seguranca' && <Security />}
      </div>
    </>
  )
}

function useSettings() {
  const { db, set } = useDB()
  return { st: db.settings, up: (p: Partial<S>) => set((d) => ({ ...d, settings: { ...d.settings, ...p } })), db, set }
}

/* ---------- Aparência (vale só para este aparelho) ---------- */
/** c = cor de destaque; l = fundo claro; h = realce; d = cinza escuro (as 4 faixas da amostra) */
const ACCENTS: { id: UiPrefs['accent']; label: string; c: string; l?: string; h?: string; d?: string }[] = [
  { id: 'vinho', label: 'Vermelho escuro', c: '#8A1A24', l: '#FFFFFF', h: '#F2B81C', d: '#2F2A2C' },
  { id: 'militar', label: 'Verde militar', c: '#4A5A35', l: '#F4F5EE', h: '#D8C07A', d: '#1A2016' },
  { id: 'marinho', label: 'Azul escuro', c: '#17325F', l: '#F1F4FA', h: '#F0C04A', d: '#0F1A2E' },
  { id: 'pastel', label: 'Amarelo pastel', c: '#8A6A12', l: '#F3E3A2', h: '#F4DC8C', d: '#2B230D' },
  { id: 'vermelho', label: 'Vermelho', c: '#C62828' }, { id: 'azul', label: 'Azul', c: '#1F5FA8' },
  { id: 'verde', label: 'Verde', c: '#2E7D4F' }, { id: 'grafite', label: 'Grafite', c: '#3B2F33' }, { id: 'dourado', label: 'Dourado', c: '#9A6A0A' },
]
const HOMES = [['painel', 'Painel'], ['avisos', 'Avisos'], ['agenda', 'Agenda'], ['docs', 'Comercial'], ['financeiro', 'Financeiro']]

function Appearance() {
  const [ui, setUi] = useUi(true)
  const themes: { id: UiPrefs['theme']; label: string; icon: typeof Sun; bg: string; fg: string }[] = [
    { id: 'claro', label: 'Claro', icon: Sun, bg: '#fafafa', fg: '#18181b' }, { id: 'escuro', label: 'Escuro', icon: Moon, bg: '#09090b', fg: '#f4f4f5' },
    { id: 'vidro', label: 'Vidro', icon: Sparkles, bg: 'linear-gradient(135deg,#3b1a4f,#14305f 60%,#5a2a2e)', fg: '#ffffff' }, { id: 'auto', label: 'Automático', icon: MonitorSmartphone, bg: 'linear-gradient(110deg,#fafafa 50%,#09090b 50%)', fg: '#8a1a24' },
  ]
  return (
    <>
      <Card title="Tema" sub="Claro para o escritório, Escuro para ambientes com pouca luz e Vidro com painéis translúcidos. O automático segue o celular ou o computador.">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="radiogroup" aria-label="Tema">
          {themes.map((t) => (
            <button key={t.id} role="radio" aria-checked={ui.theme === t.id} onClick={() => setUi({ theme: t.id })} className={`rounded-2xl border p-3 text-left transition-all ${ui.theme === t.id ? 'border-wine shadow-[0_0_0_1px_var(--accent)]' : 'border-line hover:border-wine-200'}`}>
              <span className="block h-14 rounded-xl border border-line grid place-items-center" style={{ background: t.bg, color: t.fg }}><t.icon size={22} /></span>
              <span className="block text-sm font-medium mt-2">{t.label}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Cores e leitura">
        <Row title="Combinação de cores" desc="Cada combinação traz cor de destaque, fundo claro, realce e um tom escuro que combinam entre si. A cor de destaque pinta o menu lateral, os botões e o cabeçalho das tabelas. O site e os documentos mantêm as cores da marca.">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full sm:w-auto" role="radiogroup" aria-label="Combinação de cores">
            {ACCENTS.map((a) => (
              <button key={a.id} role="radio" aria-checked={ui.accent === a.id} aria-label={a.label} onClick={() => setUi({ accent: a.id })} className={`rounded-2xl border p-2.5 text-left transition-all ${ui.accent === a.id ? 'border-[var(--ink)] shadow-[0_0_0_1px_var(--ink)]' : 'border-line hover:border-ink-soft'}`}>
                <span className="flex h-9 rounded-xl overflow-hidden border border-line" aria-hidden>
                  <i className="flex-[2]" style={{ background: a.c }} /><i className="flex-1" style={{ background: a.l ?? '#FFFFFF' }} /><i className="flex-1" style={{ background: a.h ?? '#F2B81C' }} /><i className="flex-1" style={{ background: a.d ?? '#2F2A2C' }} />
                </span>
                <span className="flex items-center justify-between text-sm font-medium mt-1.5">{a.label}{ui.accent === a.id && <Check size={15} strokeWidth={3} />}</span>
              </button>
            ))}
          </div>
        </Row>
        <Row title="Tamanho do texto" desc="Aumenta tudo na tela, ótimo para quem prefere letras grandes."><Seg label="Tamanho do texto" value={ui.font} onChange={(font) => setUi({ font })} items={[{ id: 15, label: 'Pequeno' }, { id: 16, label: 'Normal' }, { id: 18, label: 'Grande' }, { id: 20, label: 'Enorme' }]} /></Row>
        <Row title="Espaçamento" desc="Compacta mostra mais informação em cada tela."><Seg label="Espaçamento" value={ui.density} onChange={(density) => setUi({ density })} items={[{ id: 'confortavel', label: 'Confortável' }, { id: 'compacta', label: 'Compacta' }]} /></Row>
        <Row title="Reduzir animações" desc="Desliga os movimentos e transições."><Toggle label="Reduzir animações" on={ui.reduceMotion} onChange={(reduceMotion) => setUi({ reduceMotion })} /></Row>
      </Card>
      <Card title="Navegação">
        <Row title="Menu lateral (computador)" desc="No celular a barra de baixo é sempre a mesma."><Seg label="Menu lateral" value={ui.sidebar} onChange={(sidebar) => setUi({ sidebar })} items={[{ id: 'icones', label: 'Só ícones' }, { id: 'rotulos', label: 'Ícones e nomes' }, { id: 'larga', label: 'Largo' }]} /></Row>
        <Row title="Página ao entrar"><Select aria-label="Página ao entrar" value={ui.home} onChange={(e) => setUi({ home: e.target.value })}>{HOMES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</Select></Row>
      </Card>
      <div className="flex items-center gap-3"><button className="btn btn-ghost btn-sm" onClick={() => setUi(DEFAULT_UI)}><RotateCcw size={15} /> Voltar ao padrão</button><span className="text-xs text-ink-soft">Estas opções valem só neste aparelho.</span></div>
    </>
  )
}

/* ---------- Empresa ---------- */
const FIELDS: { k: keyof S; label: string; wide?: boolean }[] = [
  { k: 'company', label: 'Nome da empresa' }, { k: 'tagline', label: 'Descrição' }, { k: 'cnpj', label: 'CNPJ' }, { k: 'city', label: 'Cidade' },
  { k: 'phone', label: 'WhatsApp' }, { k: 'instagram', label: 'Instagram' }, { k: 'email', label: 'E-mail', wide: true },
]
function Company() {
  const { st, up } = useSettings()
  return (
    <>
      <Card title="Dados da empresa" sub="Aparecem nos orçamentos, contratos e faturas.">
        <div className="grid sm:grid-cols-2 gap-4">
          {FIELDS.map((x) => <Field key={x.k} label={x.label} className={x.wide ? 'sm:col-span-2' : ''}><Input value={String(st[x.k] ?? '')} onChange={(e) => up({ [x.k]: e.target.value } as Partial<S>)} /></Field>)}
        </div>
      </Card>
      <Card title="Contas bancárias" sub="Saem no quadro “Dados para pagamento” da fatura. A estrela marca a conta padrão.">
        <Banks banks={st.banks} def={st.defaultBank} onChange={(banks, defaultBank) => up({ banks, defaultBank })} />
        <Note>Ficam salvas junto com os seus dados, no aparelho e no banco online (só administradores veem). Nunca vão para o código nem para o site.</Note>
      </Card>
      <Card title="Contrato" sub="Texto que identifica a contratada no início do contrato e o nome de quem assina.">
        <div className="space-y-4">
          <Field label="Nome de quem assina pela contratada"><Input value={st.signer ?? ''} onChange={(e) => up({ signer: e.target.value })} /></Field>
          <Field label="Qualificação da contratada (CPF, endereço etc.)"><Textarea className="input min-h-28" value={st.contractor ?? ''} onChange={(e) => up({ contractor: e.target.value })} /></Field>
        </div>
      </Card>
    </>
  )
}

/* ---------- Cardápio e pratos (v14): trocar o nome, esconder ou acrescentar pratos ---------- */
function MenuManager() {
  const L = useLibrary()
  const [kind, setKind] = useState<'eventos' | 'congelados'>('eventos')
  const [edit, setEdit] = useState<{ cat: string; from: string; to: string } | null>(null)
  const [add, setAdd] = useState<Record<string, string>>({})
  const lib = L.lib
  const cats = kind === 'eventos' ? eventCatalog(lib).map((c) => ({ cat: c.cat, items: c.items })) : frozenMenu(lib).map((c) => ({ cat: c.cat, items: c.items }))
  const hidden = lib.hidden ?? []
  const key: 'dishes' | 'frozen' = kind === 'eventos' ? 'dishes' : 'frozen'
  const origin = (cat: string) => (kind === 'eventos' ? EVENT_CATALOG : FROZEN_MENU).find((c) => c.cat === cat)?.items ?? []
  const hiddenOf = (cat: string) => hidden.filter((h) => origin(cat).some((o) => (lib.renames?.[o] ?? o) === h))
  const doRename = () => { if (edit && edit.to.trim() && edit.to.trim() !== edit.from) L.renameDish(key, edit.cat, edit.from, edit.to.trim()); setEdit(null) }
  return (
    <Card title="Cardápio e pratos" sub="Troque o nome de um prato, tire dele das opções ou acrescente pratos novos. Vale para os orçamentos novos e para o site. Documentos já feitos não mudam.">
      <Seg label="Cardápio" value={kind} onChange={setKind} items={[{ id: 'eventos', label: 'Eventos' }, { id: 'congelados', label: 'Pratos congelados' }]} />
      <div className="mt-4 space-y-3">
        {cats.map((c) => (
          <details key={c.cat} className="rounded-2xl border border-line bg-[var(--surface)]">
            <summary className="px-4 py-3 cursor-pointer list-none flex items-center gap-2 font-medium"><CatIcon cat={c.cat} size={18} className="text-wine" />{c.cat}<span className="text-xs text-ink-soft font-normal">· {c.items.length} pratos</span></summary>
            <div className="px-4 pb-4 space-y-1">
              {[...c.items, ...hiddenOf(c.cat)].map((n) => {
                const off = hidden.includes(n)
                return (
                  <div key={n} className={`flex items-center gap-2 text-sm py-1 ${off ? 'opacity-50' : ''}`}>
                    {edit?.cat === c.cat && edit.from === n
                      ? <><Input aria-label={`Novo nome de ${n}`} className="flex-1" value={edit.to} autoFocus onChange={(e) => setEdit({ ...edit, to: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') doRename(); if (e.key === 'Escape') setEdit(null) }} /><button className="btn btn-primary btn-sm" onClick={doRename}>Salvar</button><button className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button></>
                      : <><span className="flex-1 min-w-0">{n}{off && <span className="text-ink-soft"> (escondido)</span>}</span>
                        <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Renomear ${n}`} title="Trocar o nome" onClick={() => setEdit({ cat: c.cat, from: n, to: n })}><Pencil size={14} /></button>
                        <button className="btn btn-ghost btn-icon btn-sm" aria-label={off ? `Mostrar ${n}` : `Esconder ${n}`} title={off ? 'Voltar às opções' : 'Tirar das opções'} onClick={() => L.hideDish(n, !off)}>{off ? <Eye size={14} /> : <EyeOff size={14} />}</button></>}
                  </div>
                )
              })}
              <div className="flex gap-2 pt-2">
                <Input aria-label={`Novo prato em ${c.cat}`} placeholder="Novo prato…" value={add[c.cat] ?? ''} onChange={(e) => setAdd({ ...add, [c.cat]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (add[c.cat] ?? '').trim()) { L.saveDish(key, c.cat, add[c.cat].trim()); setAdd({ ...add, [c.cat]: '' }) } }} />
                <button className="btn btn-ghost btn-sm shrink-0" disabled={!(add[c.cat] ?? '').trim()} onClick={() => { L.saveDish(key, c.cat, add[c.cat].trim()); setAdd({ ...add, [c.cat]: '' }) }}><Plus size={15} /> Salvar prato</button>
              </div>
            </div>
          </details>
        ))}
      </div>
    </Card>
  )
}

/* ---------- Documentos ---------- */
function DishCategories() {
  const lib = useLibrary()
  const cat = eventCatalog(lib.lib)
  const [name, setName] = useState('')
  const [max, setMax] = useState(2)
  const dup = cat.some((c) => norm(c.cat) === norm(name))
  const create = () => { if (name.trim() && !dup) { lib.addCat(name.trim(), max); setName('') } }
  return (
    <Card title="Categorias de pratos" sub="Grupos do cardápio de eventos, usados nos orçamentos e cardápios. Crie uma nova quando um prato não se encaixar em nenhuma (ex.: Canapé quente, Prato quente).">
      <div className="divide-y divide-line">
        {cat.map((c) => (
          <div key={c.cat} className="flex items-center gap-3 py-2 text-sm">
            <span className="flex-1 min-w-0 font-medium">{c.cat}</span>
            <span className="text-ink-soft">{c.items.length} pratos · até {c.max}</span>
            {c.custom ? <button className="btn btn-ghost btn-sm" onClick={() => lib.forgetCat(c.cat)}><Trash2 size={15} /> Apagar</button> : <span className="text-xs text-ink-soft w-16 text-right">padrão</span>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2 pt-3">
        <Field label="Nova categoria" className="flex-1 min-w-48"><Input value={name} placeholder="Nome da categoria" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} /></Field>
        <Field label="Cliente escolhe até"><NumberField label="Quantidade" value={max} min={1} max={30} suffix="opções" onCommit={setMax} /></Field>
        <button className="btn btn-primary" disabled={!name.trim() || dup} onClick={create}><Plus size={16} /> Criar categoria</button>
      </div>
      {dup && name.trim() && <p className="text-xs text-[#8a5a0c]">Já existe uma categoria com esse nome.</p>}
    </Card>
  )
}

function Documents() {
  const { st, up } = useSettings()
  return (
    <>
      <Card title="Orçamentos" sub="Valores que já vêm preenchidos quando você cria uma proposta nova.">
        <Row title="Validade da proposta" desc="Depois desse prazo o app avisa para você falar com o cliente."><NumberField label="Validade em dias" value={st.validity} min={1} max={365} suffix="dias" onCommit={(validity) => up({ validity })} /></Row>
        <Row title="Mínimo de convidados"><NumberField label="Mínimo de convidados" value={st.minGuests} min={0} suffix="pessoas" onCommit={(minGuests) => up({ minGuests })} /></Row>
        <Row title="Saudação da carta"><Select aria-label="Saudação" value={st.greeting} onChange={(e) => up({ greeting: e.target.value })}>{['Prezado(a)', 'Prezados', 'Olá', 'Querido(a)'].map((g) => <option key={g}>{g}</option>)}</Select></Row>
      </Card>
      <DishCategories />
      <Card title="Faturas">
        <Row title="Forma de pagamento padrão"><Select aria-label="Forma de pagamento padrão" value={st.defaultMethod} onChange={(e) => up({ defaultMethod: e.target.value })}>{['PIX', 'Transferência', 'Dinheiro', 'Cartão', 'Boleto'].map((m) => <option key={m}>{m}</option>)}</Select></Row>
      </Card>
      <Card title="Rodapé dos documentos" sub="Frase que aparece no rodapé de orçamentos, faturas, contratos e relatórios.">
        <Field label="Frase"><Input value={st.slogan} onChange={(e) => up({ slogan: e.target.value })} /></Field>
      </Card>
      <Card title="Cor do cabeçalho e do rodapé" sub="Vale para os documentos gerados (proposta, fatura, contrato, cardápio, relatórios). Prefira cores escuras: a logo e o texto do cabeçalho são brancos. Em cada documento dá para escolher outra cor.">
        <div className="space-y-4">
          <div><p className="label">Cabeçalho</p><ColorPick label="Cor do cabeçalho" value={st.headColor ?? ''} fallback="#8A1A24" onChange={(headColor) => up({ headColor })} auto="Vinho da marca" /></div>
          <div><p className="label">Rodapé</p><ColorPick label="Cor do rodapé" value={st.footColor ?? ''} fallback="#231A1D" onChange={(footColor) => up({ footColor })} auto="Grafite da marca" /></div>
        </div>
      </Card>
    </>
  )
}

/* ---------- Financeiro ---------- */
function Finance() {
  const { st, up } = useSettings()
  return (
    <>
      <Card title="Metas do mês" sub="Aparecem no Painel como barras de progresso.">
        <Row title="Meta de faturamento"><NumberField label="Meta de faturamento" prefix="R$" value={st.goalRevenue} min={0} step={500} onCommit={(goalRevenue) => up({ goalRevenue })} /></Row>
        <Row title="Meta de eventos"><NumberField label="Meta de eventos" value={st.goalEvents} min={0} suffix="eventos" onCommit={(goalEvents) => up({ goalEvents })} /></Row>
      </Card>
      <Card title="Categorias do caixa" sub="Crie as suas além das padrão. Elas aparecem ao lançar uma entrada ou saída.">
        <div className="space-y-5">
          <div><p className="label">Entradas</p><TagList values={st.catsIn} fixed={CATS_IN} onChange={(catsIn) => up({ catsIn })} placeholder="Nova categoria de entrada" /></div>
          <div><p className="label">Saídas</p><TagList values={st.catsOut} fixed={CATS_OUT} onChange={(catsOut) => up({ catsOut })} placeholder="Nova categoria de saída" /></div>
        </div>
      </Card>
    </>
  )
}

/* ---------- Equipe ---------- */
function Team() {
  const { st, up } = useSettings()
  return (
    <Card title="Pagamento da equipe" sub="Regras usadas no ponto e no cálculo de pagamento de quem trabalha sem evento (produção).">
      <Row title="Hora extra" desc="Os colaboradores são freelancers: não há adicional de hora extra. Horista recebe valor × horas trabalhadas, diarista recebe a diária e evento paga o valor combinado."><span className="text-sm text-ink-soft">Sem hora extra</span></Row>
    </Card>
  )
}

/* ---------- Avisos ---------- */
const KINDS: [string, string, string][] = [
  ['proposta', 'Validade de propostas', 'Propostas em aberto perto de vencer'], ['recibo', 'Proposta fechada sem recibo', 'Lembra de fazer a cobrança'], ['orcamento', 'Orçamentos a fazer', 'Pedidos e eventos sem proposta'],
  ['congelado', 'Pedidos de pratos congelados', 'Para preparar e entregar'], ['cobranca', 'Saldos a receber', 'Clientes com valor em aberto'], ['conta', 'Contas a pagar', 'Luz, água, impostos e outras'],
  ['estoque', 'Estoque baixo', 'Itens abaixo do mínimo'], ['evento', 'Eventos chegando', 'Eventos confirmados nos próximos dias'], ['confirmar', 'Eventos a confirmar', 'Eventos ainda pendentes'], ['aniversario', 'Aniversário de clientes', 'Da ficha do cliente'], ['avaliacao', 'Avaliações para aprovar', 'Avaliações enviadas pelo site'],
]
function AlertsPrefs() {
  const { st, up, set } = useSettings()
  const a = st.alerts
  const put = (p: Partial<AlertPrefs>) => up({ alerts: { ...a, ...p } })
  const [ui, setUi] = useUi(true)
  const [perm, setPerm] = useState(notifyPermission())
  const turn = async (on: boolean) => {
    if (on && perm !== 'granted') { const r = await askNotify(); setPerm(r); if (r !== 'granted') return }
    setUi({ notify: on })
    if (on) show('Avisos ligados', 'Você vai receber os avisos do dia aqui no computador.')
  }
  return (
    <>
      <Card title="Notificações no computador" sub="Mostra os avisos do dia como notificação, com o app aberto no navegador ou instalado. Vale só neste aparelho.">
        <Row title="Avisar no computador" desc={perm === 'unsupported' ? 'Este navegador não permite notificações.' : perm === 'denied' ? 'O navegador bloqueou. Libere as notificações deste site no cadeado ao lado do endereço.' : 'Atrasos e tarefas de hoje aparecem uma vez por dia, sem repetir.'}><Toggle label="Avisar no computador" on={ui.notify && perm === 'granted'} onChange={turn} /></Row>
        {ui.notify && perm === 'granted' && <Row title="Testar agora"><button className="btn btn-outline btn-sm" onClick={() => show('Teste de aviso', 'Se você viu isto, está funcionando.')}>Enviar teste</button></Row>}
      </Card>
      <Card title="O que avisar" sub="Desligue os avisos que você não quer ver na aba Avisos.">
        {KINDS.map(([id, t, d]) => <Row key={id} title={t} desc={d}><Toggle label={t} on={!a.off.includes(id)} onChange={(v) => put({ off: v ? a.off.filter((x) => x !== id) : [...a.off, id] })} /></Row>)}
      </Card>
      <Card title="Com quanta antecedência" sub="Quantos dias antes de cada coisa o aviso aparece.">
        <Row title="Validade da proposta"><NumberField label="Dias antes de vencer" value={a.proposalDays} min={0} max={30} suffix="dias antes" onCommit={(proposalDays) => put({ proposalDays })} /></Row>
        <Row title="Eventos chegando"><NumberField label="Dias antes do evento" value={a.eventDays} min={0} max={60} suffix="dias antes" onCommit={(eventDays) => put({ eventDays })} /></Row>
        <Row title="Contas a pagar"><NumberField label="Dias antes do vencimento" value={a.billDays} min={0} max={60} suffix="dias antes" onCommit={(billDays) => put({ billDays })} /></Row>
        <Row title="Saldos a receber"><NumberField label="Dias antes do evento" value={a.receiveDays} min={0} max={60} suffix="dias antes" onCommit={(receiveDays) => put({ receiveDays })} /></Row>
        <Row title="Eventos a confirmar"><NumberField label="Dias antes do evento" value={a.confirmDays} min={0} max={90} suffix="dias antes" onCommit={(confirmDays) => put({ confirmDays })} /></Row>
      </Card>
      <Card title="Contador">
        <Row title="Mostrar o número de avisos no menu" desc="Bolinha com a quantidade de avisos atrasados e de hoje."><Toggle label="Mostrar contador" on={a.badge} onChange={(badge) => put({ badge })} /></Row>
        <Row title="Avisos marcados como feitos" desc="Eles ficam escondidos. Traga todos de volta quando quiser."><button className="btn btn-ghost btn-sm" onClick={() => set((d) => ({ ...d, dismissed: [], dismissedAt: {} }))}>Mostrar de novo</button></Row>
        <Row title="Voltar ao padrão"><button className="btn btn-ghost btn-sm" onClick={() => put({ ...DEFAULT_ALERTS })}><RotateCcw size={15} /> Restaurar</button></Row>
      </Card>
    </>
  )
}

/* ---------- Site público ---------- */
function Site() {
  const { st, up } = useSettings()
  const s = st.site
  const put = (p: Partial<SitePrefs>) => up({ site: { ...s, ...p } })
  return (
    <>
      <Card title="Contatos do site" sub="Aparecem no rodapé e nos botões do site. O WhatsApp é para onde vão os pedidos.">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="WhatsApp que recebe os pedidos"><Input type="tel" inputMode="tel" value={phoneLabel(s.whatsapp)} onChange={(e) => put({ whatsapp: e.target.value.replace(/\D/g, '') })} placeholder="(11) 90000-0000" /></Field>
          <Field label="Instagram"><Input value={s.instagram} onChange={(e) => put({ instagram: e.target.value })} /></Field>
          <Field label="E-mail" className="sm:col-span-2"><Input type="email" value={s.email} onChange={(e) => put({ email: e.target.value })} /></Field>
          <Field label="Texto sobre a entrega" className="sm:col-span-2"><Input value={s.delivery} onChange={(e) => put({ delivery: e.target.value })} /></Field>
        </div>
      </Card>
      <Card title="Avisos no site" sub="Use quando estiver de férias ou sem agenda para receber pedidos.">
        <div className="space-y-4">
          <Field label="Faixa de aviso no topo do site (deixe vazio para não mostrar)"><Input value={s.banner} onChange={(e) => put({ banner: e.target.value })} placeholder="Ex.: Em férias de 20/12 a 05/01. Pedidos a partir de 06/01." /></Field>
          <div>
            <Row title="Pausar pedidos de pratos congelados" desc="O botão de pedir fica desligado e o site explica o motivo."><Toggle label="Pausar pratos congelados" on={s.pauseFrozen} onChange={(pauseFrozen) => put({ pauseFrozen })} /></Row>
            <Row title="Pausar pedidos de eventos"><Toggle label="Pausar eventos" on={s.pauseEvents} onChange={(pauseEvents) => put({ pauseEvents })} /></Row>
          </div>
        </div>
        <Note>Com o banco online ligado, o que você mudar aqui chega ao site dos clientes sozinho. Sem ele, vale só neste aparelho.</Note>
      </Card>
      <div className="flex flex-wrap gap-2 items-center"><a className="btn btn-outline btn-sm" href="#/"><ExternalLink size={15} /> Ver o site</a><button className="btn btn-ghost btn-sm" onClick={() => put({ ...DEFAULT_SITE })}><RotateCcw size={15} /> Voltar ao padrão</button></div>
    </>
  )
}

/* ---------- Segurança e dados ---------- */
/** Ligar o app ao banco online (Supabase): passo a passo curto e os dois campos para colar (v15) */
function CloudTab() {
  const { sync } = useAdminNav()
  const cfg = cloudConfig()
  const online = !!cloud()
  const fromBuild = cloudFromBuild()
  const steps: [string, ReactNode][] = [
    ['Crie o projeto', <>Em <a className="underline" href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a>, entre com o Google, clique em <b>New project</b>, nome <b>chef-edna</b>, região <b>South America (São Paulo)</b> e guarde a senha do banco.</>],
    ['Crie as tabelas', <>No menu <b>SQL Editor &gt; New query</b>, cole todo o conteúdo do arquivo <b>schema.sql</b> (vai junto com o app, pasta <b>supabase</b>) e clique em <b>Run</b>.</>],
    ['Crie o seu login', <>Em <b>Authentication &gt; Users &gt; Add user</b>, coloque o e-mail e a senha que vai usar no app e marque <b>Auto Confirm User</b>. Depois rode no SQL Editor a linha do arquivo <b>PASSO-A-PASSO-SUPABASE-v15.md</b> (passo 3) com o seu e-mail.</>],
    ['Copie o endereço e a chave', <>Em <b>Project Settings &gt; API</b>, copie a <b>Project URL</b> e a chave <b>anon / publishable</b>. Nunca use a <b>service_role</b>.</>],
    ['Cole aqui embaixo', <>Cole nos dois campos e toque em <b>Ligar e entrar</b>. O app testa a conexão antes de ligar e avisa se algo estiver errado.</>],
  ]
  return (
    <>
      <Card title="Situação do banco online">
        <Row title={online ? 'Ligado' : 'Desligado'} desc={online ? (sync.status === 'ok' ? `Sincronizado${sync.lastSync ? ` em ${new Date(sync.lastSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}. Celular e computador mostram os mesmos dados.` : sync.status === 'syncing' ? 'Sincronizando…' : 'Sem conexão ou com erro. Os dados ficam salvos no aparelho.') : 'Os dados ficam só neste aparelho. Ligue o banco online para ver o mesmo no celular e no computador e receber os pedidos do site.'}>
          <span className="inline-flex items-center gap-2 text-sm">{online ? <Cloud size={18} className="text-ok" /> : <CloudOff size={18} className="text-ink-soft" />}{online ? 'Ligado' : 'Desligado'}</span>
        </Row>
        {online && cfg && <Row title="Projeto ligado" desc={fromBuild ? 'Configurado na publicação do site (não dá para trocar por aqui).' : 'Você pode trocar colando outro endereço e chave abaixo, ou desligar.'}><span className="text-sm text-ink-soft break-all">{cfg.url}</span></Row>}
        {online && !fromBuild && <Row title="Desligar" desc="Volta a guardar tudo só neste aparelho. Os dados no Supabase continuam lá."><button className="btn btn-ghost btn-sm" onClick={() => { saveCloudConfig(null); toast('Banco online desligado. Recarregando…', 'info'); setTimeout(() => location.reload(), 700) }}>Desligar</button></Row>}
      </Card>
      <Card title="Passo a passo (uns 15 minutos)" sub="O plano gratuito do Supabase é suficiente. Só precisa fazer uma vez.">
        <ol className="space-y-3">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-3"><span className="w-7 h-7 shrink-0 rounded-full bg-wine text-white grid place-items-center text-sm font-medium">{i + 1}</span><p className="text-sm"><b className="font-medium">{t}.</b> <span className="text-ink-soft">{d}</span></p></li>
          ))}
        </ol>
      </Card>
      {!fromBuild && <Card title={online ? 'Trocar o projeto ligado' : 'Colar o endereço e a chave'}><Connect startOpen /></Card>}
    </>
  )
}

function Security() {
  const { db, reset, clearAll } = useDB()
  const { openBackup, logout, sync } = useAdminNav()
  const [zero, setZero] = useState(false)
  const [zeroOk, setZeroOk] = useState(false)
  const [ui, setUi] = useUi(true)
  const online = !!cloud()
  const [pw, setPw] = useState({ a: '', b: '' })
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [arm, setArm] = useState(false)
  const [usage, setUsage] = useState<Usage | null>(null)
  useEffect(() => { const t = setTimeout(() => { measureUsage().then(setUsage) }, 800); return () => clearTimeout(t) }, [db])
  const savePw = async () => {
    if (pw.a.length < 8) return (toast('Use pelo menos 8 caracteres.', 'erro'), setMsg({ ok: false, t: 'Use pelo menos 8 caracteres.' }))
    if (pw.a !== pw.b) return (toast('As senhas não são iguais.', 'erro'), setMsg({ ok: false, t: 'As senhas não são iguais.' }))
    const err = await changePassword(pw.a)
    setMsg(err ? { ok: false, t: err } : { ok: true, t: 'Senha alterada.' })
    toast(err ? err : 'Senha alterada.', err ? 'erro' : 'ok')
    if (!err) setPw({ a: '', b: '' })
  }
  const counts: [string, number][] = [['Eventos', db.events.length], ['Documentos', db.docs.length], ['Clientes', db.clients.length], ['Pedidos', db.orders.length], ['Lançamentos', db.cash.length], ['Itens de estoque', db.stock.length], ['Colaboradores', db.staff.length]]
  return (
    <>
      <Card title="Acesso">
        <Row title="Sair sozinho depois de um tempo parado" desc="Protege o app se você deixar o celular ou o computador aberto."><Select aria-label="Sair por inatividade" value={ui.idle} onChange={(e) => setUi({ idle: +e.target.value })}>{[[0, 'Nunca'], [5, '5 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Row>
        <Row title="Sair agora"><button className="btn btn-ghost btn-sm" onClick={logout}><LogOut size={15} /> Sair</button></Row>
        <div className="pt-4 border-t border-line">
          <p className="font-medium flex items-center gap-2"><KeyRound size={16} className="text-wine" /> Trocar a senha</p>
          {online ? (
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <Field label="Nova senha"><Input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></Field>
              <Field label="Repita a nova senha"><Input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></Field>
              <div className="sm:col-span-2 flex items-center gap-3"><button className="btn btn-primary btn-sm" onClick={savePw} disabled={!pw.a}>Salvar senha</button>{msg && <span role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-danger'}`}>{msg.t}</span>}</div>
            </div>
          ) : <p className="text-sm text-ink-soft mt-1">Disponível quando o banco online estiver ligado. Hoje o app usa o acesso de demonstração.</p>}
        </div>
      </Card>
      <Card title="Dados e banco online">
        <Row title="Banco online" desc={online ? (sync.status === 'ok' ? `Sincronizado${sync.lastSync ? ` em ${new Date(sync.lastSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}` : sync.status === 'syncing' ? 'Sincronizando…' : 'Sem conexão ou com erro. Os dados ficam salvos no aparelho.') : 'Desligado: os dados ficam só neste aparelho.'}>
          <span className="inline-flex items-center gap-2 text-sm">{online ? <Cloud size={18} className="text-ok" /> : <CloudOff size={18} className="text-ink-soft" />}{online ? 'Ligado' : 'Desligado'}</span>
        </Row>
        <Row title="Backup, restaurar e ligar o banco online" desc="Baixe uma cópia dos dados, restaure um backup ou comece do zero."><button className="btn btn-primary btn-sm" onClick={openBackup}><DatabaseBackup size={15} /> Abrir</button></Row>
        <Row title="Onde os dados ficam e espaço usado" desc={usage?.mode === 'pasta' ? `Pasta "${usage.folder}" no computador. Fotos ficam fora do arquivo de dados.` : usage?.mode === 'navegador' ? 'Armazenamento do navegador (IndexedDB). No computador, escolha uma pasta em Dados e backup.' : 'Armazenamento simples do navegador (limite de ~5 MB).'}><b className="tabular-nums">{usage ? fmtBytes(usage.jsonBytes + usage.photoBytes) : '…'}</b></Row>
        <div className="pt-4 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          {counts.map(([l, n]) => <div key={l} className="rounded-2xl bg-cream-2 p-2.5"><b className="font-display text-xl block">{n}</b><span className="text-xs text-ink-soft">{l}</span></div>)}
        </div>
        {!online && (
          <Row title="Restaurar os dados de exemplo" desc="Apaga o que você lançou e volta aos exemplos.">
            {arm ? <span className="inline-flex gap-2"><button className="btn btn-primary btn-sm" onClick={() => { reset(); setArm(false); toast('Dados de exemplo restaurados', 'info') }}>Confirmar</button><button className="btn btn-ghost btn-sm" onClick={() => setArm(false)}>Cancelar</button></span> : <button className="btn btn-ghost btn-sm" onClick={() => setArm(true)}><RotateCcw size={15} /> Restaurar</button>}
          </Row>
        )}
      </Card>
      <Card title="Começar do zero" sub="Para usar o app com os dados reais: apaga todos os exemplos de uma vez.">
        <Row title="Apagar os exemplos" desc="Apaga eventos, documentos, pedidos, clientes, lançamentos do caixa, contas, estoque e equipe. Ficam os dados da empresa, as contas bancárias, as preferências e as opções salvas (pratos, bebidas, cartas).">
          <button className="btn btn-primary btn-sm" onClick={() => { setZeroOk(false); setZero(true) }}><Trash2 size={15} /> Começar do zero</button>
        </Row>
      </Card>
      {zero && (
        <Modal title="Começar do zero?" onClose={() => setZero(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setZero(false)}>Cancelar</button>
          <button className="btn bg-[var(--danger)] text-white" disabled={!zeroOk} onClick={() => { clearAll(); setZero(false); toast('Pronto: o app está vazio para os dados reais.', 'ok') }}><Trash2 size={16} /> Apagar tudo e começar</button>
        </>}>
          <div className="space-y-4 text-sm">
            <p>Isto apaga <b>tudo o que está lançado agora</b>{online ? ', também no banco online e nos outros aparelhos' : ''}:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {counts.map(([l, n]) => <div key={l} className="rounded-2xl bg-cream-2 p-2.5"><b className="font-display text-xl block">{n}</b><span className="text-xs text-ink-soft">{l}</span></div>)}
            </div>
            <p className="text-ink-soft">Continuam: dados da empresa, contas bancárias, metas, categorias, preferências e as opções salvas. Não dá para desfazer, a não ser restaurando um backup.</p>
            <button className="btn btn-outline btn-sm" onClick={() => { setZero(false); openBackup() }}><DatabaseBackup size={15} /> Fazer um backup antes</button>
            <label className="flex items-start gap-2.5 rounded-2xl border border-line p-3 cursor-pointer"><input type="checkbox" className="mt-1 accent-[var(--accent)] w-4 h-4" checked={zeroOk} onChange={(e) => setZeroOk(e.target.checked)} /><span>Entendi. Quero apagar os exemplos e começar com os dados reais.</span></label>
          </div>
        </Modal>
      )}
      <p className="text-xs text-ink-soft">Atualizado em {fmtDate(new Date().toISOString().slice(0, 10))} · Chef Edna Francysca, {APP_VERSION_LABEL.toLowerCase()}</p>
    </>
  )
}

/* ---------- App fácil (versão simples para a Chef) ---------- */
function EasyApp() {
  const { db } = useDB()
  const { st, up } = useSettings()
  const e = st.easy
  const put = (p: Partial<EasyPrefs>) => up({ easy: { ...e, ...p } })
  const link = window.location.href.split('#')[0] + '#/facil'
  const [copied, setCopied] = useState(false)
  const [type, setType] = useState(EVENT_MENUS[0])
  const menu = e.menus[type] ?? defaultMenu(type)
  const custom = !!e.menus[type]
  const toggle = (cat: string, item: string) => {
    const cur = menu[cat] ?? []
    put({ menus: { ...e.menus, [type]: { ...menu, [cat]: cur.includes(item) ? cur.filter((x) => x !== item) : [...cur, item] } } })
  }
  return (
    <>
      <Card title="Telas do App fácil" sub="Uma versão bem simples, com letras grandes, só com o que a Chef usa. Ela usa os mesmos dados e o mesmo login deste sistema.">
        <Row title="Orçamento" desc="Nome, pessoas, tipo de evento, data, local, equipamentos e valor."><Toggle label="Orçamento" on={e.orcamento} onChange={(orcamento) => put({ orcamento })} /></Row>
        <Row title="Fatura" desc="Nome, datas, itens e valores e a conta para pagamento."><Toggle label="Fatura" on={e.recibo} onChange={(recibo) => put({ recibo })} /></Row>
        <Row title="Ponto dos funcionários" desc="Entrada, saída, almoço e valor da hora, com o cálculo do pagamento."><Toggle label="Ponto dos funcionários" on={e.ponto} onChange={(ponto) => put({ ponto })} /></Row>
        <Row title="Nome no cumprimento" desc="Aparece em “Olá, ...!”. Vazio usa o primeiro nome de quem assina."><Input aria-label="Nome no cumprimento" className="!w-44" value={e.name} placeholder="Edna" onChange={(ev) => put({ name: ev.target.value })} /></Row>
      </Card>
      <Card title="Como abrir" sub="Mande este link para o celular da Chef. No navegador, use “Adicionar à tela inicial” para virar um ícone só dela.">
        <p className="rounded-xl bg-cream-2 px-3 py-2.5 text-sm break-all">{link}</p>
        <div className="flex flex-wrap gap-2 mt-3">
          <a className="btn btn-primary btn-sm" href="#/facil"><ExternalLink size={15} /> Abrir o App fácil</a>
          <button className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(link).then(() => { toast('Link copiado'); setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => toast('Não consegui copiar o link', 'erro')) }}>{copied ? 'Link copiado' : 'Copiar o link'}</button>
        </div>
        <Note>A conta para pagamento da fatura vem de Empresa &gt; Contas bancárias. O sistema completo continua igual.</Note>
      </Card>
      <Card title="Ponto" sub="Valores que já vêm preenchidos na tela de ponto.">
        <Row title="Valor da hora" desc="Padrão para quem ainda não tem valor cadastrado."><NumberField label="Valor da hora" value={e.hourRate} min={0} max={1000} suffix="R$ por hora" onCommit={(hourRate) => put({ hourRate })} /></Row>
        <Row title="Tempo de almoço" desc="Quanto desconta quando marca “almoçou: sim”."><NumberField label="Minutos de almoço" value={e.lunchMin} min={0} max={180} suffix="minutos" onCommit={(lunchMin) => put({ lunchMin })} /></Row>
      </Card>
      <Card title="Cardápio base de cada evento" sub="Ao escolher o tipo de evento no orçamento, estes pratos já vêm marcados. A Chef ainda pode mudar na hora.">
        <Row title="Tipo de evento"><Select aria-label="Tipo de evento" value={type} onChange={(ev) => setType(ev.target.value)}>{EVENT_MENUS.map((t) => <option key={t} value={t}>{t}{e.menus[t] ? ' (ajustado)' : ''}</option>)}</Select></Row>
        {eventCatalog(db.library).map((c) => (
          <div key={c.cat} className="pt-3">
            <p className="text-sm font-medium">{c.cat} <span className="text-ink-soft font-normal">({(menu[c.cat] ?? []).length} marcados)</span></p>
            <div className="mt-1.5 grid sm:grid-cols-2 gap-1.5">
              {c.items.map((it) => { const on = (menu[c.cat] ?? []).includes(it); return <label key={it} className="flex gap-2 items-start text-sm rounded-lg border border-line px-2.5 py-1.5 cursor-pointer"><input type="checkbox" className="mt-0.5" checked={on} onChange={() => toggle(c.cat, it)} />{it}</label> })}
            </div>
          </div>
        ))}
        {custom && <button className="btn btn-ghost btn-sm mt-4" onClick={() => { const m = { ...e.menus }; delete m[type]; put({ menus: m }) }}><RotateCcw size={15} /> Voltar ao padrão deste evento</button>}
      </Card>
    </>
  )
}
