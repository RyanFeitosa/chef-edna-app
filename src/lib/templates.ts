import type { Doc, EventItem, Settings } from './store'
import { brl, extenso, fmtLong, inteiro, placeOf } from './utils'

// Textos padrão da proposta exemplo (orcamentos/proposta-modelo.html). **texto** sai em negrito.
export const introText = (type?: string) => `Agradecemos pela oportunidade de apresentar nossa proposta de serviços para o seu **${(type || 'evento').toLowerCase()}**.

Experiência, sabor, qualidade, segurança, comprometimento, confiabilidade e a busca constante pela satisfação dos nossos clientes são os valores que nos sustentam naquilo que fazemos com muito amor há **mais de 25 anos**.

**Gestão e assessoria completa:** pesquisa e planejamento, execução e entrega de eventos corporativos, culturais, religiosos, casamentos, aniversários, formaturas, cafés, confraternizações, coquetéis, encontros de amigos e chás, sempre com inteligência para oferecer o melhor custo-benefício, comodidade e satisfação.

Fornecemos ou indicamos toda a mão de obra necessária, decoração, DJ, imagem e som, iluminação, brinquedos, fotografia e vídeo, além de igrejas, sítios e locais em geral.

Sabemos que a escolha gastronômica é uma das mais desafiadoras de um evento, e por isso estamos preparados para torná-la mais assertiva e agradável. Nossos cardápios requintados são preparados pela Chef Edna Francysca e seu time de profissionais.

Cada cliente é especial, e queremos que você tenha muita tranquilidade na hora de escolher e decidir.`

export const PROPOSAL_OBS = [
  '**Quebras, perdas e danos** do material usado durante o evento são de total responsabilidade do contratante.',
  'A equipe de serviço chega ao local do evento com **3 horas de antecedência** para a organização.',
  'Levamos todos os acessórios para a realização do evento: talheres, guardanapos, copos de vidro, pratos de porcelana branca, réchauds, mesa pranchão e caixas térmicas.',
  '**Este orçamento não inclui** local do evento, decoração e mobília (buffet, mesa para o café, mesas, cadeiras, bar e toalhas).',
  'O espaço precisa ter **pia, geladeira com freezer, fogão e forno**. Se não tiver, esses itens serão orçados à parte e as despesas ficam por conta do contratante.',
  'Não nos responsabilizamos pela limpeza do espaço.',
  '**Crianças:** até 6 anos não pagam, de 7 a 12 anos pagam metade e acima de 12 anos pagam o valor integral.',
  'Não fornecemos alimentação para o pessoal de apoio (babás, motoristas e outros). Se precisar, avise com antecedência para incluirmos no orçamento.',
  'O serviço tem **duração de 4 horas** a partir do horário de início informado pelo contratante, sem contar a montagem e a desmontagem.',
  'Cada hora além das 4 horas tem **acréscimo de 20%** sobre o valor total da nota fiscal.',
  'Mudanças no número de convidados devem ser avisadas com **72 horas de antecedência**.',
]

// Opções fixas que a Chef sempre usa (as novas que ela cadastrar ficam em db.library)
export const DRINK_OPTIONS = ['Água mineral natural e com gás', 'Água aromatizada com limão-siciliano e hortelã', 'Refrigerante normal e zero']
export const STAFF_OPTIONS = ['Chef Edna Francysca', 'Garçom', 'Copeira', 'Ajudante de cozinha', 'Coordenador', 'Ajudante de limpeza']
export const EQUIP_OPTIONS = ['Vidro, semicristal, porcelana e inox luxo', 'Réchauds e travessas de inox', 'Mesa pranchão e caixas térmicas', 'Toalhas e guardanapos de tecido']

/** v18: o serviço mínimo costuma ser 5 pessoas a menos que o pedido */
export const autoMinGuests = (g: number) => (g > 5 ? g - 5 : g > 0 ? g : 0)

export function defaultOrcamento(ev?: Partial<EventItem>, st?: Partial<Pick<Settings, 'validity' | 'greeting' | 'minGuests'>>): Partial<Doc> {
  return {
    greeting: st?.greeting || 'Prezado(a)',
    intro: introText(ev?.type),
    equip: EQUIP_OPTIONS[0],
    drinks: DRINK_OPTIONS.join('\n'),
    staff: STAFF_OPTIONS.slice(0, 4).join('\n'),
    obs: PROPOSAL_OBS.join('\n'),
    validity: st?.validity || 3,
    pricePP: ev?.value && ev?.guests ? Math.round((ev.value / ev.guests) * 100) / 100 : 0,
    minGuests: ev?.guests ? autoMinGuests(ev.guests) : st?.minGuests || 15,
    sel: {},
  }
}

/** Valor principal do orçamento: por pessoa (× convidados) ou valor total, como a Chef escolher (v14) */
export const baseValue = (d: Pick<Doc, 'priceMode' | 'totalValue' | 'pricePP' | 'guests'>) => (d.priceMode === 'total' ? d.totalValue ?? 0 : (d.pricePP ?? 0) * (d.guests || 0))
/** Valor por pessoa de fato (no modo valor total, o total dividido pelos convidados; 0 se não houver convidados) */
export const perPerson = (d: Pick<Doc, 'priceMode' | 'totalValue' | 'pricePP' | 'guests'>) => (d.priceMode === 'total' ? (d.guests ? Math.round(((d.totalValue ?? 0) / d.guests) * 100) / 100 : 0) : d.pricePP ?? 0)
export const proposalTotal = (d: Doc) => baseValue(d) + d.lines.reduce((a, l) => a + l.qty * l.unit, 0)
/** Linha principal que o orçamento vira no recibo de cobrança */
export const mainLine = (q: Doc) => (q.priceMode === 'total' ? (q.totalValue ? [{ desc: `Buffet · ${q.eventType.toLowerCase() || 'evento'}`, qty: 1, unit: q.totalValue }] : []) : q.pricePP ? [{ desc: `Buffet · ${q.eventType.toLowerCase() || 'evento'}`, qty: q.guests, unit: q.pricePP }] : [])

const hm = (t?: string) => (t ? t.replace(':', 'h') : '__h__')
const ext = (n: number) => `${n} (${inteiro(n)})`
const money = (v: number) => `${brl(v)} (${extenso(v).replace(/^./, (c) => c.toUpperCase())})`

// Cláusulas do contrato exemplo (Contrato - Jaqueline Bellintani), preenchidas com os dados do documento
export function contractClauses(d: Pick<Doc, 'eventType' | 'date' | 'place' | 'time' | 'guests' | 'pricePP' | 'endTime'>): string[] {
  const pp = d.pricePP ?? 0
  const total = pp * (d.guests || 0)
  const half = total / 2
  return [
    'A contratada tem em sua atividade a prestação de serviços de organização de festas, eventos e buffet.',
    `Nessa condição, a contratada assume o compromisso de prestar à contratante os serviços de buffet em ${d.eventType ? `um(a) ${d.eventType.toLowerCase()}` : 'um evento'} a ser realizado no dia ${d.date ? fmtLong(d.date) : '___ de ______ de ____'}, localizado em ${placeOf(d.place)}, cujo serviço será prestado das ${hm(d.time)} até as ${hm(d.endTime)}, com possibilidade de se estender por 30 (trinta) minutos sem ônus, e o que se estender a partir deste horário será acrescido de 20% do valor total do evento a cada hora adicional.`,
    `Os serviços contratados serão para ${d.guests ? `${ext(d.guests)} pessoas` : 'um número de pessoas a definir'}. A contratada está preparada para atender até 10% (dez por cento) do número excedente de convidados e, caso ocorra, será cobrado o valor por pessoa acertado em contrato ao final do evento.`,
    `A contratante pagará à contratada a quantia de ${money(total)}, referente aos serviços para ${d.guests ? `${d.guests} pessoas` : 'número de pessoas a definir'}, sendo o valor de ${money(pp)} por pessoa, conforme apresentado no orçamento e aceito pela contratante, sempre com o fornecimento de recibos.`,
    `O pagamento mencionado na Cláusula 4ª será efetuado da seguinte forma: 50% (cinquenta por cento) do valor total, equivalente a ${money(half)}, no ato do aceite da proposta; e os 50% (cinquenta por cento) restantes, equivalente a ${money(half)}, ao término do evento.`,
    'A contratada assume a responsabilidade de efetuar o serviço mencionado com toda higiene, organização e especificações constantes no cardápio em anexo.',
    'A contratada se responsabilizará, conforme proposta em anexo, pelos pagamentos do trabalho, pelo cumprimento de todas as obrigações e pela contratação da equipe, como os eventuais garçons, copeiros e cozinheiros, e outros, que se apresentarão devidamente uniformizados para o evento mencionado, ficando dessa forma expressamente excluída a responsabilidade da contratante sobre tal matéria.',
    'O presente contrato poderá ser rescindido dentro do prazo de até 7 (sete) dias corridos contados da presente data, hipótese em que haverá a cobrança de multa no valor de 10% (dez por cento) sobre o valor total do contrato. Ultrapassado esse prazo, fica estabelecido que a parte infratora a quaisquer cláusulas do presente contrato pagará à parte prejudicada a multa de 30% (trinta por cento) sobre o valor do contrato, independentemente de ação judicial específica para ressarcimento de perdas e danos, que poderá ser movida pela parte prejudicada.',
    'A contratante, por sua vez, se responsabiliza por todo e qualquer prejuízo que possa ser acarretado à contratada por perdas e danos dos materiais e equipamentos utilizados no evento, ficando a cobrança para o prazo de até 72 (setenta e duas) horas após o término do evento.',
    'A contratada não se responsabiliza por fornecer alimentação aos empregados da contratante. Caso seja necessário o fornecimento, o cardápio deverá ser pré-programado com antecedência de até 72 (setenta e duas) horas entre as partes, com os valores a serem definidos entre ambas.',
    'Sem consentimento expresso da contratante, a contratada não poderá ceder o presente contrato a terceiros, nem transferir as obrigações a outros, sob pena de rescisão.',
    'As partes elegem o foro da Comarca de São Paulo - SP para dirimirem quaisquer dúvidas oriundas do presente instrumento, com exclusão de qualquer outro, por mais privilegiado que seja.',
  ]
}

// Pratos congelados: a diária é o serviço da Chef; ingredientes (nota fiscal), entrega e embalagens são do cliente
export const FROZEN_NOTE = 'As compras dos ingredientes são feitas pela Chef e repassadas ao cliente conforme a nota fiscal. A taxa de entrega e as embalagens também ficam por conta do cliente. Aceitamos sugestões de pratos, além dos que já constam no cardápio.'
export const frozenLines = (plan = 'Diária completa', price = 1150) => [
  { desc: `${plan} · porções para 6 pessoas`, qty: 1, unit: price },
  { desc: 'Ingredientes (conforme nota fiscal)', qty: 1, unit: 0 },
  { desc: 'Taxa de entrega', qty: 1, unit: 0 },
  { desc: 'Embalagens', qty: 1, unit: 0 },
]

/** Título padrão do orçamento (v14): [Tipo de evento / cardápio] - [Cliente] - [Data do evento], com a data como 20.12.26 */
export const shortDate = (iso: string) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}` : '')
export const quoteTitle = (d: Pick<Doc, 'eventType' | 'client' | 'date'>) => [d.eventType, d.client, shortDate(d.date)].map((x) => x.trim()).filter(Boolean).join(' - ') || 'Orçamento'
