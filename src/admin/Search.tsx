import { useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, CalendarDays, ChefHat, Contact, FileSignature, FileText, Megaphone, Receipt, Search as SearchIcon, ShoppingBag, Star, UtensilsCrossed, Wallet, Wrench, X, Users, Settings as Gear, Palette, MessageCirclePlus, HandCoins, Clock, Globe, DatabaseBackup, FolderOpen } from 'lucide-react'
import { useDB } from '@/lib/store'
import { eventCatalog, frozenMenu } from '@/lib/library'
import { fmtDate, TODAY } from '@/lib/utils'
import { useAdminNav, type Intent } from './nav'
import type { ComponentType } from 'react'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

type Tool = { t: string; s: string; k: string; icon: ComponentType<{ size?: number }>; page?: string; intent?: Intent; run?: 'backup' | 'site' }
/** Ferramentas do app: a Chef digita o que quer fazer e clica na opção (k = palavras que também levam até ela) */
const TOOLS: Tool[] = [
  { t: 'Novo orçamento de evento', s: 'Comercial · proposta com versão cozinha', k: 'orcamento proposta evento casamento festa novo criar fazer', icon: FileText, page: 'docs', intent: { newDoc: 'orcamento' } },
  { t: 'Nova fatura de evento', s: 'Comercial · cobrança com Pix', k: 'fatura recibo cobranca evento pix pagamento novo fazer', icon: Receipt, page: 'docs', intent: { newDoc: 'recibo-evento' } },
  { t: 'Fatura de pratos congelados', s: 'Comercial · cobrança em azul', k: 'fatura recibo cobranca pratos congelados marmita diaria pix novo fazer', icon: Receipt, page: 'docs', intent: { newDoc: 'recibo-congelados' } },
  { t: 'Ordem de cozinha de evento', s: 'Comercial · pratos e observações numa folha', k: 'ordem cozinha producao evento imprimir', icon: ChefHat, page: 'docs', intent: { newDoc: 'cozinha-evento' } },
  { t: 'Ordem de cozinha de pratos congelados', s: 'Comercial · em azul', k: 'ordem cozinha producao congelados pratos imprimir', icon: ChefHat, page: 'docs', intent: { newDoc: 'cozinha-congelados' } },
  { t: 'Novo contrato', s: 'Comercial · cláusulas editáveis', k: 'contrato clausulas novo fazer', icon: FileSignature, page: 'docs', intent: { newDoc: 'contrato' } },
  { t: 'Cardápio de divulgação', s: 'Comercial · cardápio padrão para novos clientes', k: 'cardapio divulgacao promocao padrao mandar cliente', icon: Megaphone, page: 'docs', intent: { newDoc: 'promo' } },
  { t: 'Todos os documentos', s: 'Comercial', k: 'documentos comercial modelos', icon: FileText, page: 'docs' },
  { t: 'Registrar pedido do WhatsApp', s: 'Avisos · pedido que chegou pelo WhatsApp', k: 'whatsapp pedido registrar mensagem cliente zap', icon: MessageCirclePlus, page: 'avisos', intent: { whats: true } },
  { t: 'Avisos e tarefas', s: 'O que fazer hoje', k: 'avisos tarefas fazer hoje lembretes', icon: Clock, page: 'avisos' },
  { t: 'Novo evento na agenda', s: 'Agenda', k: 'agenda evento agendar marcar data novo', icon: CalendarDays, page: 'agenda', intent: { newDate: TODAY } },
  { t: 'Agenda de eventos', s: 'Próximos eventos e calendário', k: 'agenda calendario eventos', icon: CalendarDays, page: 'agenda' },
  { t: 'Caixa: entradas e saídas', s: 'Financeiro', k: 'financeiro caixa entrada saida lancamento despesa receita', icon: Wallet, page: 'financeiro' },
  { t: 'Registrar recebimento de cliente', s: 'Financeiro · pagamentos', k: 'recebimento pagamento cliente pagou entrada saldo', icon: HandCoins, page: 'financeiro', intent: { tab: 'pag' } },
  { t: 'Contas a pagar', s: 'Financeiro', k: 'contas pagar luz agua boleto', icon: Wallet, page: 'financeiro' },
  { t: 'Arquivos por cliente', s: 'Pastas com orçamentos e faturas de cada cliente', k: 'arquivos pastas explorador documentos cliente orcamentos faturas concluidos', icon: FolderOpen, page: 'arquivos' },
  { t: 'Estoque de materiais', s: 'Pratos, talheres, taças', k: 'estoque materiais loucas pratos talheres tacas copos reserva', icon: Boxes, page: 'estoque' },
  { t: 'Registrar ponto de colaborador', s: 'Gestão RH · ponto', k: 'ponto colaborador funcionario horas entrada saida registrar', icon: Clock, page: 'rh', intent: { tab: 'ponto' } },
  { t: 'Pagar colaborador', s: 'Gestão RH · pagamentos (pode pagar várias vezes no mês)', k: 'pagar pagamento colaborador funcionario freelancer diaria adiantamento', icon: Users, page: 'rh', intent: { tab: 'fech' } },
  { t: 'Colaboradores', s: 'Gestão RH · equipe', k: 'colaboradores funcionarios equipe freelancers rh', icon: Users, page: 'rh' },
  { t: 'Lista de staff do evento', s: 'Gestão RH', k: 'lista staff portaria equipe evento', icon: Users, page: 'rh', intent: { tab: 'lista' } },
  { t: 'Clientes', s: 'Fichas e histórico', k: 'clientes cliente ficha telefone aniversario', icon: Contact, page: 'clientes' },
  { t: 'Avaliações dos clientes', s: 'Configurações · aprovar e cadastrar', k: 'avaliacoes avaliacao estrelas depoimento google comentario aprovar', icon: Star, page: 'configuracoes', intent: { tab: 'avaliacoes' } },
  { t: 'Cardápio e pratos', s: 'Configurações · trocar nome, esconder ou acrescentar pratos', k: 'cardapio pratos editar nome prato renomear categoria opcoes', icon: UtensilsCrossed, page: 'configuracoes', intent: { tab: 'cardapio' } },
  { t: 'Cores e tema (claro, escuro)', s: 'Configurações · aparência', k: 'cores tema escuro claro destaque aparencia combinacao', icon: Palette, page: 'configuracoes', intent: { tab: 'aparencia' } },
  { t: 'Dados da empresa e contas bancárias', s: 'Configurações', k: 'empresa cnpj conta banco pix dados assinatura', icon: Gear, page: 'configuracoes', intent: { tab: 'empresa' } },
  { t: 'Cores do cabeçalho e do rodapé dos documentos', s: 'Configurações · documentos', k: 'cor cabecalho rodape documentos validade', icon: Gear, page: 'configuracoes', intent: { tab: 'documentos' } },
  { t: 'Site público: WhatsApp, aviso e pausas', s: 'Configurações', k: 'site landing whatsapp aviso pausar pedidos instagram', icon: Globe, page: 'configuracoes', intent: { tab: 'site' } },
  { t: 'Backup e dados', s: 'Salvar uma cópia dos dados', k: 'backup dados copia salvar exportar restaurar', icon: DatabaseBackup, run: 'backup' },
  { t: 'Ver o site do cliente', s: 'Abre a página pública', k: 'site pagina publica landing cliente', icon: Globe, run: 'site' },
  { t: 'Painel com gráficos e relatórios', s: 'Início', k: 'painel dashboard graficos relatorios inicio', icon: Wrench, page: 'painel' },
]

/** Busca em tudo: ferramentas, clientes, eventos, documentos, pedidos, pratos e avaliações */
export default function SearchBox({ onClose, initial = '' }: { onClose: () => void; initial?: string }) {
  const { db } = useDB()
  const { go, openBackup } = useAdminNav()
  const [q, setQ] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  const groups = useMemo(() => {
    const words = norm(q.trim()).split(/\s+/).filter(Boolean)
    if (!words.length || norm(q.trim()).length < 2) return []
    const hit = (...v: (string | undefined)[]) => { const hay = norm(v.filter(Boolean).join(' ')); return words.every((w) => hay.includes(w)) }
    const dishes = [
      ...eventCatalog(db.library).flatMap((c) => c.items.map((n) => ({ n, c: `Evento · ${c.cat}` }))),
      ...frozenMenu(db.library).flatMap((c) => c.items.map((n) => ({ n, c: `Congelados · ${c.cat}` }))),
    ]
    return [
      { name: 'Ferramentas', icon: Wrench, items: TOOLS.filter((x) => hit(x.t, x.s, x.k)).slice(0, 7).map((x) => ({ id: x.t, t: x.t, s: x.s, I: x.icon, run: () => (x.run === 'backup' ? openBackup() : x.run === 'site' ? (window.location.hash = '#/') : go(x.page!, x.intent ?? {})) })) },
      { name: 'Clientes', icon: Contact, items: db.clients.filter((c) => hit(c.name, c.phone, c.email)).slice(0, 5).map((c) => ({ id: c.id, t: c.name, s: c.phone || c.origin, I: Contact, run: () => go('clientes', { clientId: c.id }) })) },
      { name: 'Eventos', icon: CalendarDays, items: db.events.filter((e) => hit(e.client, e.type, e.place)).slice(0, 5).map((e) => ({ id: e.id, t: `${e.type} — ${e.client}`, s: `${fmtDate(e.date)} · ${e.status}`, I: CalendarDays, run: () => go('agenda', { eventId: e.id }) })) },
      { name: 'Documentos', icon: FileText, items: db.docs.filter((d) => hit(d.title, d.client)).slice(0, 5).map((d) => ({ id: d.id, t: d.title, s: d.client, I: FileText, run: () => go('docs', { docId: d.id }) })) },
      { name: 'Pedidos', icon: ShoppingBag, items: db.orders.filter((o) => hit(o.name, o.phone)).slice(0, 4).map((o) => ({ id: o.id, t: o.name, s: `${o.kind === 'pratos' ? 'Congelados' : 'Evento'} · ${fmtDate(o.createdAt)}`, I: ShoppingBag, run: () => go('avisos') })) },
      { name: 'Pratos do cardápio', icon: UtensilsCrossed, items: dishes.filter((d) => hit(d.n)).slice(0, 5).map((d) => ({ id: d.c + d.n, t: d.n, s: `${d.c} · tocar para editar o nome`, I: UtensilsCrossed, run: () => go('configuracoes', { tab: 'cardapio' }) })) },
      { name: 'Avaliações', icon: Star, items: (db.reviews ?? []).filter((r) => hit(r.name, r.text, r.what)).slice(0, 4).map((r) => ({ id: r.id, t: `${r.name} · ${r.stars}★`, s: r.text.slice(0, 60) || r.what, I: Star, run: () => go('avaliacoes') })) },
    ].filter((g) => g.items.length)
  }, [q, db, go, openBackup])
  return (
    <div className="fixed inset-0 z-[75] flex items-start justify-center pt-[8vh] px-4" role="dialog" aria-modal="true" aria-label="Buscar">
      <div className="absolute inset-0 bg-rail/50" onClick={onClose} />
      <div className="pop relative w-full max-w-xl bg-[var(--surface)] rounded-3xl shadow-2xl border border-line overflow-hidden">
        <div className="flex items-center gap-3 px-5 h-14 border-b border-line">
          <SearchIcon size={18} className="text-ink-soft shrink-0" />
          <input ref={ref} className="flex-1 bg-transparent outline-none text-base min-w-0" placeholder="O que você quer fazer ou achar? Ex.: fatura congelados" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Fechar busca"><X size={16} /></button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {q.trim().length < 2 ? (
            <div className="px-3 py-4">
              <p className="text-sm text-ink-soft mb-3">Digite o que você procura: uma ferramenta (“fatura congelados”, “pagar colaborador”), um cliente, um evento, um documento ou um prato.</p>
              <div className="flex flex-wrap gap-2">{['orçamento', 'fatura congelados', 'pagar colaborador', 'estoque', 'cores', 'avaliações'].map((x) => <button key={x} className="px-3 py-1.5 rounded-full border border-line text-sm hover:bg-cream-2" onClick={() => setQ(x)}>{x}</button>)}</div>
            </div>
          ) : groups.length === 0 ? <p className="text-sm text-ink-soft px-3 py-6 text-center">Nada encontrado para “{q}”.</p>
            : groups.map((g) => (
              <div key={g.name} className="mb-2">
                <p className="eyebrow px-3 py-1.5 flex items-center gap-1.5"><g.icon size={13} /> {g.name}</p>
                {g.items.map((i) => (
                  <button key={i.id} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-cream-2 flex items-center gap-3" onClick={() => { i.run(); onClose() }}>
                    <span className="w-8 h-8 rounded-full bg-wine-50 text-wine grid place-items-center shrink-0"><i.I size={15} /></span>
                    <span className="min-w-0 flex flex-col"><span className="font-medium truncate">{i.t}</span><span className="text-xs text-ink-soft truncate">{i.s}</span></span>
                  </button>
                ))}
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}
