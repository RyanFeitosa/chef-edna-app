import { setExtraCats } from './catalog'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from './toast'
import { bootData, onStorageError, saveDB } from './storage'
import { addDays, hoursBetween, lastMonths, monthKey, TODAY, uid } from './utils'
import { contractClauses, defaultOrcamento, proposalTotal } from './templates'

export type EventStatus = 'confirmado' | 'pendente' | 'realizado' | 'cancelado'
export interface EventItem { id: string; client: string; type: string; date: string; time: string; place: string; guests: number; status: EventStatus; team: string; value: number; phone?: string
  /** a Chef marcou que o cliente pagou: só então o evento pode ser concluído (v13) */
  paid?: boolean }
export interface OrderItem { name: string; qty: number; price: number; /** categoria do cardápio de eventos (pedido montado no site, v14) */ cat?: string }
export interface Order {
  id: string; kind: 'pratos' | 'evento'; createdAt: string; name: string; phone?: string; plan?: string
  items: OrderItem[]; total: number
  event?: { type: string; menus: string[]; extras: string[]; date: string; place: string; guests: number }
  status: 'novo' | 'convertido' | 'descartado'
  /** 'whatsapp' quando a Chef registrou à mão um pedido que chegou pelo WhatsApp */
  source?: 'site' | 'whatsapp'; note?: string
  /** a Chef marcou que o cliente pagou: só então o pedido pode ser concluído (v13) */
  paid?: boolean
}
/** Avaliação de cliente (v14): vem do site, do WhatsApp, do Google ou é cadastrada à mão; só aparece no site depois de aprovada */
export interface Review {
  id: string; name: string; kind: 'evento' | 'congelados'; what: string; stars: number; text: string; date: string
  status: 'pendente' | 'aprovada' | 'recusada'; source?: 'site' | 'whatsapp' | 'google' | 'manual'
}
export type DocKind = 'orcamento' | 'cardapio' | 'recibo' | 'contrato' | 'cozinha'
export interface Doc {
  id: string; kind: DocKind; title: string; client: string; eventId?: string
  eventType: string; date: string; time: string; place: string; guests: number
  menu: { name: string; qty: number }[]
  equip: string
  lines: { desc: string; qty: number; unit: number }[]
  obs: string; validity: number
  receiptValue: number; receiptRef: string; receiptMethod: string
  contract: string; intro: string; updated: string
  // recibo de cobrança (fatura)
  due?: string; issued?: string; advance?: { kind: 'pct' | 'valor'; value: number }; delivery?: string; paidBefore?: number; docNo?: string
  service?: 'evento' | 'congelados' | 'simples'
  // orçamento e cardápio (cardápio de eventos)
  greeting?: string; sel?: Record<string, string[]>; drinks?: string; staff?: string; pricePP?: number; minGuests?: number
  // contrato
  clauses?: string[]; endTime?: string; party?: Party
  // conta bancária do recibo e observações só para a cozinha
  bankId?: string; kobs?: string
  // cardápio de divulgação (sem evento) e pratos do pedido de congelados
  /** fotos da carta de apresentação (4), no lugar das padrão; vazio = foto padrão */
  photos?: string[]
  promo?: boolean; dishes?: { name: string; qty: number }[]; plan?: string
  // grupos do menu unificados no documento do cliente ('entradas', 'pratos', 'quiches', 'acomp')
  merge?: string[]
  // orçamento: andamento da proposta e telefone do cliente para o WhatsApp
  status?: 'aberta' | 'fechada' | 'recusada'; phone?: string
  /** cor do cabeçalho/rodapé só deste documento; vazio = a das Configurações (v13) */
  headColor?: string; footColor?: string
  /** orçamento e recibo: valor por pessoa ou valor total (v14); o valor total do orçamento fica em totalValue */
  priceMode?: 'pessoa' | 'total'; totalValue?: number
  // documento editado à mão no editor web (HTML pronto de cada versão); vale no lugar do modelo automático
  custom?: { cliente?: string; cozinha?: string }
  /** v17: edição manual guardada mas desligada (o documento volta a usar o modelo e os campos); sem apagar a edição */
  customOff?: { cliente?: boolean; cozinha?: boolean }
  /** v29: documento concluído (sai do Comercial e fica só em Arquivos) */
  done?: boolean; doneAt?: string
  /** v29: documento antigo importado de PDF (o PDF fica guardado neste aparelho); não mexe na agenda nem nos avisos */
  legacy?: boolean; pdf?: { name: string; size: number }
  /** v29: fatura: quanto já foi recebido por ela e quando quitou */
  received?: number; receivedAt?: string
}
/** Ficha do cliente */
export interface Client { id: string; name: string; phone: string; email: string; doc: string; address: string; birthday: string; origin: string; notes: string; created: string
  /** v23: foto do cliente (imagem reduzida, guardada como texto) */
  photo?: string }
/** Opções que a Chef cadastrou para reaproveitar (pratos, bebidas, staff, equipamentos, cartas, observações) */
export interface Library {
  dishes: Record<string, string[]>; frozen: Record<string, string[]>
  drinks: string[]; staff: string[]; equip: string[]; obs: string[]
  letters: { id: string; name: string; text: string }[]
  /** Categorias de pratos criadas pela Chef (além das do cardápio) */
  cats?: { cat: string; max: number }[]
  /** v14: nomes de pratos do cardápio padrão que a Chef renomeou (nome original -> nome novo) e pratos que ela escondeu das opções */
  renames?: Record<string, string>; hidden?: string[]
}
export const EMPTY_LIBRARY: Library = { dishes: {}, frozen: {}, drinks: [], staff: [], equip: [], obs: [], letters: [], cats: [] }
export interface Party { name: string; nationality: string; civil: string; job: string; address: string; cpf: string; rg: string }
export const EMPTY_PARTY: Party = { name: '', nationality: 'brasileira', civil: '', job: '', address: '', cpf: '', rg: '' }
export interface Settings {
  company: string; tagline: string; cnpj: string; email: string; instagram: string; phone: string; city: string
  pixKey: string; bank: string; agency: string; account: string; holder: string; holderDoc: string; payDays: number
  signer: string; contractor: string
  banks: Bank[]; defaultBank: string
  // documentos
  validity: number; greeting: string; minGuests: number; slogan: string
  /** cor do cabeçalho e do rodapé dos documentos gerados (#rrggbb); vazio = cores padrão da marca (v13) */
  headColor?: string; footColor?: string
  // financeiro
  catsIn: string[]; catsOut: string[]; defaultMethod: string; goalRevenue: number; goalEvents: number
  // equipe
  otLimit: number; otRate: number
  // avisos
  alerts: AlertPrefs
  // site público (vai para os visitantes pelo cardápio online)
  site: SitePrefs
  // App fácil (versão simples para a Chef), ligada a estes mesmos dados
  easy: EasyPrefs
}
export interface EasyPrefs {
  orcamento: boolean; recibo: boolean; ponto: boolean
  hourRate: number; lunchMin: number; name: string
  /** cardápio base de cada tipo de evento (cat -> pratos). Vazio = usa o padrão do tipo */
  menus: Record<string, Record<string, string[]>>
}
export const DEFAULT_EASY: EasyPrefs = { orcamento: true, recibo: true, ponto: true, hourRate: 25, lunchMin: 60, name: '', menus: {} }
export interface AlertPrefs { off: string[]; proposalDays: number; eventDays: number; billDays: number; receiveDays: number; confirmDays: number; badge: boolean }
export interface SitePrefs { whatsapp: string; instagram: string; email: string; banner: string; pauseFrozen: boolean; pauseEvents: boolean; delivery: string }
export const DEFAULT_ALERTS: AlertPrefs = { off: [], proposalDays: 2, eventDays: 7, billDays: 7, receiveDays: 7, confirmDays: 15, badge: true }
export const DEFAULT_SITE: SitePrefs = { whatsapp: '5511971566274', instagram: '@chefednafrancysca', email: 'edna-francysca-eventos@hotmail.com', banner: '', pauseFrozen: false, pauseEvents: false, delivery: 'Entregamos em São Paulo e Grande São Paulo.' }
/** Conta para receber pagamentos. Fica só no aparelho (localStorage), nunca no código. */
export interface Bank { id: string; label: string; bank: string; agency: string; account: string; accType: string; docType: string; doc: string; holder: string; pixType: string; pixKey: string }
export const EMPTY_BANK: Omit<Bank, 'id'> = { label: '', bank: '', agency: '', account: '', accType: 'C/C', docType: 'CPF', doc: '', holder: '', pixType: 'CPF', pixKey: '' }
export const DEFAULT_SETTINGS: Settings = {
  company: 'Chef Edna Francysca', tagline: 'Eventos e Gastronomia', cnpj: '14.261.824/0001-20',
  email: 'edna-francysca-eventos@hotmail.com', instagram: '@chefednafrancysca', phone: '(11) 97156-6274', city: 'São Paulo',
  pixKey: '', bank: '', agency: '', account: '', holder: '', holderDoc: '', payDays: 2, banks: [], defaultBank: '',
  validity: 3, greeting: 'Prezado(a)', minGuests: 15, slogan: 'Um sabor inesquecível para o seu evento',
  catsIn: [], catsOut: [], defaultMethod: 'PIX', goalRevenue: 40000, goalEvents: 6, otLimit: 8, otRate: 50,
  alerts: DEFAULT_ALERTS, site: DEFAULT_SITE, easy: DEFAULT_EASY,
  signer: 'Edna Francisca Ferreira Moisés',
  contractor: 'Edna Francisca Ferreira Moisés, brasileira, casada, microempreendedora, inscrita no CNPJ 14.261.824/0001-20, portadora do CPF ___.___.___-__, com domicílio em __________',
}
export interface Payment { id: string; eventId: string; total: number; paid: number }
export interface Cash { id: string; type: 'in' | 'out'; desc: string; category: string; date: string; method: string; value: number; eventId?: string
  /** v18: conta bancária em que o valor entrou (ou saiu); vazio = não informada */
  bankId?: string
  /** v29: fatura a que este recebimento se refere */
  docId?: string }
export interface Stock { id: string; name: string; cat: string; total: number; inUse: number; min: number; photo?: string }
export interface Move { id: string; itemId: string; kind: 'entrada' | 'baixa' | 'reserva' | 'devolução'; qty: number; eventId?: string; date: string; note: string }
export interface Staff { id: string; name: string; role: string; type: 'horista' | 'diarista'; rate: number; phone: string; active: boolean; doc?: string; eventRate?: number }
export interface Punch { id: string; staffId: string; rate?: number; eventId?: string; date: string; in: string; out: string; lunchOut?: string; lunchIn?: string; amount?: number }
/** Pagamento ou adiantamento a um colaborador. Sem `kind` e sem `punchIds` = fechamento antigo do mês inteiro. */
export interface Closure {
  month: string; staffId: string; amount: number; date?: string; method?: string
  id?: string; kind?: 'pagamento' | 'adiantamento'
  /** pagamento: pontos (dias) cobertos, valor bruto, desconto de adiantamentos e o que foi lançado no caixa */
  punchIds?: string[]; gross?: number; discount?: number; allocs?: { id: string; amount: number }[]; cashId?: string; note?: string
  /** adiantamento: quanto já foi descontado de pagamentos */
  used?: number
}
export const isLegacyClosure = (c: Closure) => c.kind !== 'adiantamento' && !c.punchIds
/** Mês fechado do jeito antigo (tudo pago de uma vez): bloqueia novos pontos */
/** v14: não bloqueia mais: dá para lançar ponto e pagar o mesmo colaborador várias vezes no mês */
export const monthLocked = (_db: Pick<DB, 'closures'>, _staffId: string, _month: string) => false
export const isPunchPaid = (db: Pick<DB, 'closures'>, p: Punch) => db.closures.some((c) => c.staffId === p.staffId && (c.punchIds ? c.punchIds.includes(p.id) : isLegacyClosure(c) && c.month === monthKey(p.date)))
/** Adiantamentos ainda não descontados de um colaborador */
export const advanceBalance = (db: Pick<DB, 'closures'>, staffId: string) => Math.round(db.closures.filter((c) => c.kind === 'adiantamento' && c.staffId === staffId).reduce((a, c) => a + c.amount - (c.used ?? 0), 0) * 100) / 100
/** Conta a pagar (luz, água, SIMPLES...). Mensal repete todo mês no dia `day`; única vence em `date`. */
export interface Bill { id: string; desc: string; category: string; value: number; recurrence: 'mensal' | 'unica'; day: number; date: string; paid: string[]; method: string }
export interface StaffList { id: string; title: string; eventId?: string; client: string; date: string; place: string; arrival: string; people: { name: string; doc: string }[]; cars: { model: string; plate: string }[]; notes: string; updated: string }

export interface DB {
  orders: Order[]; events: EventItem[]; docs: Doc[]; payments: Payment[]; cash: Cash[]
  stock: Stock[]; moves: Move[]; staff: Staff[]; punches: Punch[]; closures: Closure[]
  bills: Bill[]; staffLists: StaffList[]; clients: Client[]
  library: Library
  settings: Settings
  /** avisos marcados como feitos */
  dismissed?: string[]
  /** v29: quando cada aviso foi marcado como feito (ms); os feitos saem da tela depois de 3 horas */
  dismissedAt?: Record<string, number>
  /** avaliações dos clientes (v14) */
  reviews?: Review[]
  /** tipos de evento criados pela Chef na hora do orçamento (v14) */
  eventTypes?: string[]
}

/** Regras de hora extra da Configurações > Equipe (atualizadas pelo StoreProvider) */
export const hr = { otLimit: 8, otRate: 1.5 }
export const OT_LIMIT = 8
export const lunchHours = (p: Pick<Punch, 'lunchOut' | 'lunchIn'>) => (p.lunchOut && p.lunchIn ? hoursBetween(p.lunchOut, p.lunchIn) : 0)

export function payFor(s: Staff, p: Punch) {
  const h = Math.max(0, hoursBetween(p.in, p.out) - lunchHours(p))
  // Evento: paga o valor combinado entre as partes, não por hora
  if (p.amount != null) return { hours: h, normal: h, extra: 0, base: p.amount, extraPay: 0, total: p.amount }
  // v18: freelancers não recebem hora extra: toda hora trabalhada vale o valor da hora, e a diária é fixa
  const horista = p.rate != null || s.type === 'horista'
  const rate = p.rate ?? s.rate
  const base = horista ? h * rate : rate
  return { hours: h, normal: h, extra: 0, base, extraPay: 0, total: base }
}

const cash = (type: 'in' | 'out', date: string, desc: string, category: string, method: string, value: number): Cash => ({ id: uid('c'), type, date, desc, category, method, value })
function seedCash(): Cash[] {
  const months: [string, number, number, number, number, number, number][] = [
    ['2026-05', 21800, 7400, 4200, 1900, 600, 1800],
    ['2026-06', 26400, 9100, 5200, 2400, 700, 2300],
    ['2026-07', 19700, 6800, 3900, 1700, 500, 1600],
    ['2026-08', 31200, 10800, 6100, 2600, 900, 2900],
    ['2026-09', 38500, 12600, 7300, 3000, 800, 3500],
  ]
  const out: Cash[] = []
  for (const [m, inc, ing, eq, alu, mkt, imp] of months) {
    out.push(cash('in', `${m}-08`, 'Entradas de eventos do mês', 'Eventos', 'PIX', Math.round(inc * 0.7)))
    out.push(cash('in', `${m}-22`, 'Saldos de eventos do mês', 'Eventos', 'Transferência', Math.round(inc * 0.25)))
    out.push(cash('in', `${m}-27`, 'Venda de pratos congelados', 'Pratos congelados', 'PIX', Math.round(inc * 0.05)))
    out.push(cash('out', `${m}-05`, 'Compra de insumos (Ceagesp)', 'Ingredientes', 'Dinheiro', ing))
    out.push(cash('out', `${m}-12`, 'Equipe e freelancers', 'Equipe', 'PIX', eq))
    out.push(cash('out', `${m}-15`, 'Aluguel de equipamentos e cozinha', 'Aluguel', 'Boleto', alu))
    out.push(cash('out', `${m}-18`, 'Anúncios e materiais', 'Marketing', 'Cartão', mkt))
    out.push(cash('out', `${m}-20`, 'Impostos (DAS)', 'Impostos', 'Boleto', imp))
  }
  return out
}

function seedBills(): Bill[] {
  // Exemplo: contas de meses anteriores e as já vencidas deste mês aparecem como pagas
  const [prev, cur] = lastMonths(2)
  const today = +TODAY.slice(8)
  const b = (desc: string, category: string, value: number, day: number, method = 'Boleto'): Bill => ({ id: uid('b'), desc, category, value, recurrence: 'mensal', day, date: '', paid: day < today ? [prev, cur] : [prev], method })
  return [
    b('Internet e telefone', 'Contas de consumo', 180, 5), b('Conta de luz', 'Contas de consumo', 640, 10), b('Conta de água', 'Contas de consumo', 210, 15),
    b('SIMPLES Nacional (DAS)', 'Impostos', 3200, 20), b('Gás', 'Contas de consumo', 390, 22), b('Contador', 'Outras despesas', 450, 28, 'PIX'),
  ]
}

function seedClients(events: EventItem[]): Client[] {
  const phones: Record<string, string> = { 'Marina e Lucas': '(11) 98765-4321', 'Dona Neide Albuquerque': '(11) 99654-1122', 'Família Barbosa': '(11) 97412-8890' }
  return events.filter((e) => phones[e.client]).map((e) => ({ id: uid('k'), name: e.client, phone: phones[e.client], email: '', doc: '', address: '', birthday: '', origin: 'Indicação', notes: '', created: '2026-09-01' }))
}

function seed(): DB {
  const ev = (id: string, client: string, type: string, date: string, time: string, place: string, guests: number, status: EventStatus, team: string, value: number): EventItem => ({ id, client, type, date, time, place, guests, status, team, value })
  const events: EventItem[] = [
    ev('e1', 'Marina e Lucas', 'Casamento', '2026-10-31', '18:00', 'Espaço Villa Aurora, Vila Madalena', 120, 'confirmado', 'Ana Paula, Carlos, Fernanda, Joana, Marcos', 28500),
    ev('e2', 'Dona Neide Albuquerque', 'Aniversário', '2026-10-27', '12:30', 'Salão Bela Vista, Bela Vista', 45, 'confirmado', 'Ana Paula, Rodrigo, Carlos', 7200),
    ev('e3', 'Tech Bloom Studio', 'Evento corporativo', '2026-11-06', '19:30', 'Rua dos Pinheiros, 1200', 80, 'pendente', 'Marcos, Fernanda', 14800),
    ev('e4', 'Família Barbosa', 'Batizado / Chá de bebê', '2026-11-14', '11:00', 'Chácara Santo Amaro, Interlagos', 60, 'confirmado', 'Ana Paula, Joana, Carlos', 8900),
    ev('e5', 'Banco Aurum', 'Evento corporativo', '2026-11-20', '20:00', 'Av. Brigadeiro Faria Lima, 3477', 40, 'pendente', 'Marcos, Fernanda, Carlos', 11200),
    ev('e6', 'Júlia e Rafael', 'Casamento', '2026-12-05', '17:00', 'Granja Viana, Cotia', 150, 'confirmado', 'Equipe completa', 36000),
    ev('e7', 'Beatriz Nakamura', 'Aniversário', '2026-10-10', '19:00', 'Casa de festas Jardim América', 70, 'realizado', 'Ana Paula, Rodrigo, Fernanda', 5400),
    ev('e8', 'Alice (chá de bebê)', 'Batizado / Chá de bebê', '2026-10-03', '15:00', 'Residência, Moema', 35, 'realizado', 'Joana, Carlos', 3800),
  ]
  const pay = (eventId: string, total: number, paid: number): Payment => ({ id: uid('p'), eventId, total, paid })
  const payments = [pay('e1', 28500, 14250), pay('e2', 7200, 3600), pay('e3', 14800, 0), pay('e4', 8900, 4450), pay('e5', 11200, 0), pay('e6', 36000, 18000), pay('e7', 5400, 5400), pay('e8', 3800, 3800)]
  const cashAll = [
    ...seedCash(),
    cash('in', '2026-10-02', 'Entrada 50% — Casamento Marina e Lucas', 'Eventos', 'PIX', 14250),
    cash('in', '2026-10-03', 'Quitação — Chá de bebê Alice', 'Eventos', 'PIX', 3800),
    cash('in', '2026-10-08', 'Entrada 50% — Aniversário Dona Neide', 'Eventos', 'Transferência', 3600),
    cash('in', '2026-10-10', 'Quitação — Aniversário Beatriz', 'Eventos', 'PIX', 5400),
    cash('in', '2026-10-12', 'Pratos congelados — pedidos da semana', 'Pratos congelados', 'PIX', 1860),
    cash('in', '2026-10-15', 'Entrada 50% — Batizado Família Barbosa', 'Eventos', 'PIX', 4450),
    cash('in', '2026-10-18', 'Entrada 50% — Casamento Júlia e Rafael', 'Eventos', 'Transferência', 18000),
    cash('in', '2026-10-20', 'Pratos congelados — pedidos da semana', 'Pratos congelados', 'PIX', 2240),
    cash('out', '2026-10-04', 'Compra de insumos (Ceagesp)', 'Ingredientes', 'Dinheiro', 5200),
    cash('out', '2026-10-11', 'Carnes e queijos — Casa de Carnes Paulista', 'Ingredientes', 'PIX', 4600),
    cash('out', '2026-10-12', 'Pagamento de freelancers (parcial)', 'Equipe', 'PIX', 3850),
    cash('out', '2026-10-15', 'Aluguel de mesas e cadeiras', 'Aluguel', 'Boleto', 2100),
    cash('out', '2026-10-16', 'Combustível e frete', 'Transporte', 'Cartão', 980),
    cash('out', '2026-10-18', 'Anúncios Instagram', 'Marketing', 'Cartão', 750),
    cash('out', '2026-10-20', 'Impostos (DAS)', 'Impostos', 'Boleto', 3200),
    { ...cash('out', '2026-10-09', 'Insumos — aniversário Beatriz', 'Ingredientes', 'PIX', 1380), eventId: 'e7' },
    { ...cash('out', '2026-10-10', 'Gelo, frete e descartáveis — aniversário Beatriz', 'Transporte', 'Dinheiro', 260), eventId: 'e7' },
    { ...cash('out', '2026-10-02', 'Insumos — chá de bebê Alice', 'Ingredientes', 'PIX', 940), eventId: 'e8' },
  ]
  const st = (name: string, cat: string, total: number, inUse: number, min: number): Stock => ({ id: uid('s'), name, cat, total, inUse, min })
  const stock = [
    st('Pratos rasos brancos', 'Louças', 400, 180, 100), st('Pratos de sobremesa', 'Louças', 300, 90, 80),
    st('Jogos de talheres (garfo + faca)', 'Talheres', 350, 120, 100), st('Colheres de sobremesa', 'Talheres', 300, 60, 80),
    st('Taças de vinho', 'Taças e copos', 260, 120, 80), st('Taças de água', 'Taças e copos', 260, 120, 80),
    st('Copos long drink', 'Taças e copos', 200, 0, 60), st('Guardanapos de tecido', 'Enxoval', 500, 380, 150),
    st('Toalhas de mesa redondas', 'Enxoval', 40, 12, 10), st('Rechauds com cuba', 'Equipamentos', 24, 20, 6),
    st('Travessas de inox', 'Equipamentos', 60, 20, 15), st('Descartáveis para marmita', 'Insumos', 600, 0, 200),
  ]
  const byName = (n: string) => stock.find((s) => s.name === n)!.id
  const mv = (itemId: string, kind: Move['kind'], qty: number, date: string, note: string, eventId?: string): Move => ({ id: uid('m'), itemId, kind, qty, date, note, eventId })
  const moves = [
    mv(byName('Rechauds com cuba'), 'reserva', 12, '2026-10-22', 'Reserva para o casamento', 'e1'),
    mv(byName('Rechauds com cuba'), 'reserva', 8, '2026-10-22', 'Reserva para o aniversário', 'e2'),
    mv(byName('Pratos rasos brancos'), 'reserva', 140, '2026-10-21', 'Reserva para o casamento', 'e1'),
    mv(byName('Guardanapos de tecido'), 'reserva', 380, '2026-10-21', 'Casamento e aniversário', 'e1'),
    mv(byName('Taças de vinho'), 'entrada', 40, '2026-10-14', 'Reposição — compra Casa Pratik'),
    mv(byName('Taças de vinho'), 'baixa', 6, '2026-10-11', 'Quebra no evento de Beatriz', 'e7'),
    mv(byName('Descartáveis para marmita'), 'entrada', 600, '2026-10-09', 'Compra mensal'),
    mv(byName('Jogos de talheres (garfo + faca)'), 'devolução', 70, '2026-10-11', 'Retorno do evento de Beatriz', 'e7'),
  ]
  const sf = (name: string, role: string, type: Staff['type'], rate: number, phone: string, eventRate: number): Staff => ({ id: uid('f'), name, role, type, rate, phone, active: true, eventRate, doc: '' })
  const staff = [
    sf('Ana Paula Souza', 'Cozinheira', 'diarista', 180, '(11) 98877-1020', 250), sf('Carlos Henrique Lima', 'Garçom', 'horista', 22, '(11) 97711-4455', 180),
    sf('Fernanda Oliveira', 'Garçonete', 'horista', 22, '(11) 96655-8821', 180), sf('Rodrigo Alves', 'Auxiliar de cozinha', 'diarista', 160, '(11) 95544-3109', 160),
    sf('Joana Martins', 'Copeira', 'horista', 20, '(11) 94433-7782', 150), sf('Marcos Vinícius Reis', 'Maître e coordenação', 'diarista', 220, '(11) 99123-6604', 300),
  ]
  const pk = (si: number, date: string, i: string, o: string, eventId?: string): Punch => ({ id: uid('t'), staffId: staff[si].id, date, in: i, out: o, eventId, amount: eventId ? staff[si].eventRate : undefined })
  const punches = [
    { ...pk(0, '2026-10-03', '09:00', '18:00', 'e8'), lunchOut: '12:00', lunchIn: '13:00' }, pk(1, '2026-10-03', '13:00', '20:30', 'e8'), pk(4, '2026-10-03', '13:30', '21:00', 'e8'),
    pk(0, '2026-10-10', '08:00', '23:30', 'e7'), pk(1, '2026-10-10', '16:00', '01:30', 'e7'), pk(2, '2026-10-10', '16:30', '00:30', 'e7'),
    { ...pk(3, '2026-10-10', '09:00', '22:00', 'e7'), lunchOut: '12:30', lunchIn: '13:30' }, pk(5, '2026-10-10', '14:00', '23:00', 'e7'),
    { ...pk(0, '2026-10-17', '07:00', '15:00'), lunchOut: '11:00', lunchIn: '12:00' }, { ...pk(3, '2026-10-17', '07:00', '15:00'), lunchOut: '11:00', lunchIn: '12:00' }, pk(2, '2026-10-17', '10:00', '14:00'),
  ]
  const o = (id: string, kind: Order['kind'], createdAt: string, name: string, status: Order['status'], items: OrderItem[], event?: Order['event'], phone?: string): Order => ({
    id, kind, createdAt, name, status, items, event, phone, total: items.reduce((a, i) => a + i.qty * i.price, 0),
  })
  const pr = (names: string[]) => names.map((name) => ({ name, qty: 1, price: 0 }))
  const orders = [
    { ...o('o1', 'pratos', '2026-10-24', 'Patrícia Mendes', 'novo', pr(['Lasanha à bolonhesa', 'Escondidinho de carne seca com mandioquinha', 'Frango ao curry com cubos de maçã', 'Bobó de camarão', 'Panqueca de ricota com espinafre']), undefined, '(11) 99812-3344'), plan: 'Meia diária', total: 850 },
    o('o2', 'evento', '2026-10-23', 'Rafael Duarte', 'novo', [], { type: 'Aniversário', menus: ['Aniversário'], extras: ['Louças'], date: '2026-12-12', place: 'Clube Pinheiros, Pinheiros', guests: 50 }, '(11) 98123-4567'),
    { ...o('o3', 'pratos', '2026-10-22', 'Tiago Nogueira', 'novo', pr(['Feijoada light', 'Rosbife de filet mignon', 'Lagarto ao molho madeira', 'Salmão fresco ao molho de alho poró', 'Galinhada', 'Fricassê de frango', 'Pernil suíno ao molho de tangerina', 'Quiche de alho poró com queijo', 'Panqueca de carne', 'Sopa de legumes', 'Canja de galinha com cenoura'])), plan: 'Diária completa', total: 1150 },
    o('o4', 'evento', '2026-10-21', 'Camila Prado', 'novo', [], { type: 'Jantar', menus: ['Jantar'], extras: ['Louças', 'Bar'], date: '2027-01-23', place: 'Espaço Jardins, Jardins', guests: 90 }),
    { ...o('o5', 'pratos', '2026-10-19', 'Sônia Ribeiro', 'convertido', pr(['Frango assado ao molho de laranja', 'Bife à rolê', 'Lasanha à bolonhesa', 'Kibe de forno (com ou sem recheio de ricota)', 'Torta de frango com legumes'])), plan: 'Meia diária', total: 850 },
  ]
  const lines = (n: string, q: number, u: number) => ({ desc: n, qty: q, unit: u })
  const base = (k: DocKind, title: string, client: string, ev?: EventItem): Doc => ({
    id: uid('d'), kind: k, title, client, eventId: ev?.id, eventType: ev?.type ?? '', date: ev?.date ?? '', time: ev?.time ?? '', place: ev?.place ?? '', guests: ev?.guests ?? 0,
    menu: [], equip: '', lines: [], obs: '', validity: 15, receiptValue: 0, receiptRef: '', receiptMethod: 'PIX', contract: '', intro: '', updated: TODAY,
  })
  events[0].phone = '(11) 98765-4321'
  events[1].phone = '(11) 99654-1122'
  const d1 = base('orcamento', 'Proposta — Casamento Marina e Lucas', 'Marina e Lucas', events[0])
  Object.assign(d1, defaultOrcamento(events[0]), {
    greeting: 'Prezados', pricePP: 237.5, minGuests: 100,
    sel: {
      'Canapés frios': ['Rolê de aspargos, philadelphia e parma', 'Burrata ao pesto e tomate-cereja confitado com ervas', 'Mix de amendoins, castanhas e frutas secas'],
      'Canapés quentes': ['Canapé de banana com gorgonzola', 'Dadinho de tapioca com geleia de pimenta'],
      'Pratos frios': ['Salada de folhas variadas, tomate-cereja, manga e parmesão em lascas'],
      'Pratos quentes': ['Filé ao molho poivre', 'Salmão ao molho de maracujá'],
      Acompanhamentos: ['Arroz branco com amêndoas', 'Mini batatas com alecrim', 'Farofa rica'],
      Sobremesas: ['Mousse de chocolate com amêndoas', 'Mini doces variados'],
    },
  })
  const d2 = base('recibo', 'Fatura — Saldo casamento Marina e Lucas', 'Marina e Lucas', events[0])
  Object.assign(d2, {
    docNo: '0001/2026', service: 'evento', due: '2026-10-31', paidBefore: 14250,
    lines: [lines('Buffet completo · casamento', 120, 237.5)],
    obs: 'O saldo deve ser pago até o dia do evento.',
  })
  const d3 = base('cardapio', 'Cardápio — Aniversário Dona Neide', 'Dona Neide Albuquerque', events[1])
  d3.sel = {
    'Canapés quentes': ['Mini pastéis variados', 'Queijo coalho com melado de cana'],
    'Pratos frios': ['Salada de folhas variadas, tomate-cereja e búfala'],
    'Pratos quentes': ['Picadinho à brasileira', 'Frango ao curry com maçã verde'],
    Acompanhamentos: ['Arroz branco com amêndoas', 'Farofa de banana-da-terra'],
    Sobremesas: ['Brigadeiro de colher com flor de sal', 'Torta de limão'],
  }
  const d4 = base('contrato', 'Contrato — Casamento Marina e Lucas', 'Marina e Lucas', events[0])
  Object.assign(d4, { endTime: '23:00', pricePP: 237.5, party: { ...EMPTY_PARTY, name: 'Marina Albuquerque Santos', civil: 'solteira', job: 'arquiteta', address: 'Rua Harmonia, 410, Vila Madalena, São Paulo - SP' } })
  d4.clauses = contractClauses(d4)
  d1.status = 'fechada'
  const d5 = base('orcamento', 'Proposta — Jantar Tech Bloom', 'Tech Bloom Studio', events[2])
  Object.assign(d5, defaultOrcamento(events[2]), { pricePP: 185, minGuests: 60, status: 'aberta', validity: 3, updated: addDays(TODAY, -2), phone: '(11) 93322-1100' })
  const docs = [d1, d2, d3, d4, d5]
  return { orders, events, docs, payments, cash: cashAll, stock, moves, staff, punches, closures: [], bills: seedBills(), staffLists: [], clients: seedClients(events), library: { ...EMPTY_LIBRARY }, settings: { ...DEFAULT_SETTINGS }, reviews: [], eventTypes: [] }
}

export { defaultOrcamento, contractClauses } from './templates'

/** Começar do zero: apaga os exemplos e mantém os dados da empresa, as contas e as opções salvas */
export const blankDB = (d: DB): DB => ({ orders: [], events: [], docs: [], payments: [], cash: [], stock: [], moves: [], staff: [], punches: [], closures: [], bills: [], staffLists: [], clients: [], library: d.library, settings: d.settings, reviews: [], eventTypes: d.eventTypes ?? [] })

interface Ctx { db: DB; set: (fn: (d: DB) => DB, quiet?: boolean) => void; reset: () => void; clearAll: () => void }
const StoreCtx = createContext<Ctx>(null as never)
export const nextDocNo = (db: DB) => {
  const y = new Date().getFullYear()
  const n = db.docs.filter((d) => d.kind === 'recibo' && d.docNo?.endsWith(`/${y}`)).length + 1
  return `${String(n).padStart(4, '0')}/${y}`
}
/** Completa um banco salvo em versão antiga com os campos novos */
export function migrate(d: DB): DB {
  const st = { ...DEFAULT_SETTINGS, ...d.settings, alerts: { ...DEFAULT_ALERTS, ...d.settings?.alerts }, site: { ...DEFAULT_SITE, ...d.settings?.site }, easy: { ...DEFAULT_EASY, ...d.settings?.easy } }
  // Conta preenchida no formato antigo vira a primeira conta da lista
  if (!st.banks.length && (st.pixKey || st.bank)) {
    st.banks = [{ ...EMPTY_BANK, id: 'b-old', label: 'Conta principal', bank: st.bank, agency: st.agency, account: st.account, holder: st.holder, doc: st.holderDoc, pixType: 'Chave', pixKey: st.pixKey }]
    st.defaultBank = 'b-old'
  }
  // v14: fechamento antigo do mês inteiro vira pagamento dos dias que já existiam, para poder pagar o mesmo colaborador várias vezes no mês
  const closures = (d.closures ?? []).map((c) => (c.kind !== 'adiantamento' && !c.punchIds ? { ...c, kind: 'pagamento' as const, punchIds: (d.punches ?? []).filter((p) => p.staffId === c.staffId && monthKey(p.date) === c.month).map((p) => p.id) } : c))
  return { ...d, closures, reviews: d.reviews ?? [], eventTypes: d.eventTypes ?? [], bills: d.bills ?? seedBills(), staffLists: d.staffLists ?? [], clients: d.clients ?? [], library: { ...EMPTY_LIBRARY, ...d.library }, settings: st }
}
const load = (): DB => {
  try {
    const d = bootData() // já lido do armazenamento (pasta, IndexedDB ou localStorage) antes de abrir o app
    if (d) return migrate(d)
  } catch {}
  return seed()
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(load)
  setExtraCats(db.library.cats)
  hr.otLimit = db.settings.otLimit > 0 ? db.settings.otLimit : 8
  hr.otRate = 1 + (db.settings.otRate ?? 50) / 100
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; if (bootData()) return }
    saveDB(db)
  }, [db])
  useEffect(() => { onStorageError((m) => toast(m, 'erro')) }, [])
  const ref = useRef(db)
  ref.current = db
  const set = (fn: (d: DB) => DB, quiet = false) => {
    const prev = ref.current
    const next = closeToEvent(prev, closeOnInvoice(prev, approveOnPayment(prev, fn(prev))))
    ref.current = next
    setDb(next)
    if (!quiet) announce(prev, next)
  }
  return <StoreCtx.Provider value={{ db, set, reset: () => setDb((d) => ({ ...seed(), settings: d.settings, library: d.library })), clearAll: () => setDb((d) => blankDB(d)) }}>{children}</StoreCtx.Provider>
}
export const useDB = () => useContext(StoreCtx)

/** Cliente pagou entrada (ou qualquer valor) de um evento: a proposta dele conta como aprovada ("fechada") */
function approveOnPayment(a: DB, b: DB): DB {
  if (a.payments === b.payments && a.cash === b.cash) return b
  const evIds = new Set<string>()
  for (const p of b.payments) {
    const before = a.payments.find((x) => x.eventId === p.eventId)?.paid ?? 0
    if (p.paid > before) evIds.add(p.eventId)
  }
  const had = new Set(a.cash.map((c) => c.id))
  for (const c of b.cash) if (c.type === 'in' && c.eventId && !had.has(c.id) && c.value > 0) evIds.add(c.eventId)
  if (!evIds.size) return b
  const norm = (t: string) => t.trim().toLowerCase()
  const ids = new Set<string>()
  for (const id of evIds) {
    const ev = b.events.find((e) => e.id === id)
    if (!ev) continue
    const mine = b.docs.filter((d) => d.kind === 'orcamento' && !d.promo)
    const linked = mine.filter((d) => d.eventId === id)
    const byClient = mine.filter((d) => !d.eventId && norm(d.client) === norm(ev.client))
    const sameDay = byClient.filter((d) => d.date && d.date === ev.date)
    const pick = linked.length ? linked : sameDay.length ? sameDay : byClient.length === 1 ? byClient : []
    pick.forEach((d) => ids.add(d.id))
  }
  if (!ids.size) return b
  let changed = false
  const docs = b.docs.map((d) => { if (ids.has(d.id) && d.status !== 'fechada') { changed = true; return { ...d, status: 'fechada' as const } } return d })
  if (changed) toast('Proposta aprovada: o cliente pagou a entrada', 'info')
  return changed ? { ...b, docs } : b
}

/** Regra (v29): proposta marcada como "fechada" = o evento vai acontecer. Ele entra na agenda (confirmado) e no financeiro (a receber). */
function closeToEvent(a: DB, b: DB): DB {
  if (a.docs === b.docs) return b
  const prev = new Map(a.docs.map((d) => [d.id, d]))
  const norm = (t: string) => t.trim().toLowerCase()
  const fresh = b.docs.filter((d) => d.kind === 'orcamento' && !d.promo && !d.legacy && d.service !== 'congelados' && d.status === 'fechada' && !d.eventId && prev.get(d.id)?.status !== 'fechada')
  if (!fresh.length) return b
  const events = [...b.events]
  const payments = [...b.payments]
  const link = new Map<string, string>()
  let created = 0, noDate = 0
  for (const d of fresh) {
    if (!d.date || !d.client.trim()) { noDate++; continue }
    const same = events.find((e) => norm(e.client) === norm(d.client) && e.date === d.date && e.status !== 'cancelado')
    if (same) { link.set(d.id, same.id); continue }
    const total = proposalTotal(d)
    const id = uid('e')
    events.push({ id, client: d.client, type: d.eventType || 'Evento', date: d.date, time: d.time || '', place: d.place || '', guests: d.guests || 0, status: 'confirmado', team: '', value: total, phone: d.phone })
    payments.push({ id: uid('p'), eventId: id, total, paid: 0 })
    link.set(d.id, id)
    created++
  }
  if (noDate) toast('Proposta fechada sem data do evento: informe a data e o cliente para ela entrar na agenda', 'info')
  if (!link.size) return b
  if (created) toast('Proposta fechada: o evento entrou na Agenda e no Financeiro', 'info')
  return { ...b, docs: b.docs.map((d) => (link.has(d.id) ? { ...d, eventId: link.get(d.id) } : d)), events, payments }
}

/** Regra (v27): fatura de evento criada = evento fechado e será realizado.
 *  A proposta do evento passa a "fechada" e o evento pendente passa a "confirmado". Pratos congelados e faturas simples ficam de fora. */
function closeOnInvoice(a: DB, b: DB): DB {
  if (a.docs === b.docs) return b
  const had = new Set(a.docs.map((d) => d.id))
  const fresh = b.docs.filter((d) => d.kind === 'recibo' && !d.legacy && d.service !== 'congelados' && d.service !== 'simples' && (!had.has(d.id) || ((o) => o?.eventId !== d.eventId || o?.client !== d.client)(a.docs.find((x) => x.id === d.id))))
  if (!fresh.length) return b
  const norm = (t: string) => t.trim().toLowerCase()
  const evIds = new Set<string>()
  const propIds = new Set<string>()
  const proposals = b.docs.filter((d) => d.kind === 'orcamento' && !d.promo)
  for (const inv of fresh) {
    const byName = b.events.filter((e) => inv.client && norm(e.client) === norm(inv.client))
    const sameDay = byName.filter((e) => inv.date && e.date === inv.date)
    const ev = (inv.eventId && b.events.find((e) => e.id === inv.eventId)) || (sameDay.length === 1 ? sameDay[0] : byName.length === 1 ? byName[0] : undefined)
    if (ev) evIds.add(ev.id)
    const linked = proposals.filter((d) => (ev && d.eventId === ev.id) || (inv.eventId && d.eventId === inv.eventId))
    const byClient = proposals.filter((d) => !d.eventId && inv.client && norm(d.client) === norm(inv.client))
    const sameDate = byClient.filter((d) => d.date && d.date === inv.date)
    const pick = linked.length ? linked : sameDate.length ? sameDate : byClient.length === 1 ? byClient : []
    pick.forEach((d) => propIds.add(d.id))
  }
  let changed = false
  const docs = propIds.size ? b.docs.map((d) => { if (propIds.has(d.id) && d.status !== 'fechada') { changed = true; return { ...d, status: 'fechada' as const } } return d }) : b.docs
  const events = evIds.size ? b.events.map((e) => { if (evIds.has(e.id) && e.status === 'pendente') { changed = true; return { ...e, status: 'confirmado' as const } } return e }) : b.events
  if (!changed) return b
  toast('Fatura criada: o evento foi fechado e será realizado', 'info')
  return { ...b, docs, events }
}

/** Aviso automático depois de salvar, criar ou excluir: compara as listas antes e depois */
const LISTS: [keyof DB, string, boolean][] = [
  ['docs', 'Documento', false], ['events', 'Evento', false], ['clients', 'Cliente', false], ['stock', 'Item do estoque', false],
  ['moves', 'Movimentação', true], ['staff', 'Funcionário', false], ['punches', 'Ponto', false], ['bills', 'Conta', true],
  ['cash', 'Lançamento', false], ['staffLists', 'Lista de equipe', true], ['orders', 'Pedido', false], ['closures', 'Fechamento', false],
]
function announce(a: DB, b: DB) {
  const word = (name: string, f: boolean, v: 'a' | 'e' | 'u') => name + ' ' + (v === 'a' ? (f ? 'adicionada' : 'adicionado') : v === 'e' ? (f ? 'excluída' : 'excluído') : (f ? 'salva' : 'salvo'))
  let changed: [string, boolean] | null = null
  for (const [k, name, f] of LISTS) {
    const x = a[k] as unknown[]
    const y = b[k] as unknown[]
    if (x === y) continue
    if (y.length > x.length) return toast(word(name, f, 'a'))
    if (y.length < x.length) return toast(word(name, f, 'e'), 'info')
    if (JSON.stringify(x) !== JSON.stringify(y) && !changed) changed = [name, f]
  }
  if (changed) return toast(word(changed[0], changed[1], 'u'))
  if ((b.dismissed?.length ?? 0) > (a.dismissed?.length ?? 0)) return toast('Aviso marcado como feito')
  if (a.library !== b.library && JSON.stringify(a.library) !== JSON.stringify(b.library)) toast('Biblioteca salva')
}

export const eventName = (db: DB, id?: string) => {
  const e = db.events.find((x) => x.id === id)
  return e ? `${e.type} — ${e.client}` : '—'
}
export const inMonth = (iso: string, key: string) => monthKey(iso) === key
