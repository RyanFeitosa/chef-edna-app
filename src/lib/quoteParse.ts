// Leitor de propostas antigas (Word/PDF) da Chef Edna. Sem dependências: recebe as linhas de texto
// e devolve os campos achados, com avisos por campo para a tela de revisão (v16).

export interface Parsed {
  client: string
  greeting: string
  eventType: string
  service: 'evento' | 'congelados'
  date: string // AAAA-MM-DD ou ''
  time: string // HH:MM ou ''
  place: string
  guests: number
  equip: string
  /** categoria do cardápio -> pratos, na ordem do documento */
  sel: Record<string, string[]>
  /** categorias que não existem no cardápio padrão (precisam ser criadas) */
  newCats: string[]
  merge: string[]
  drinks: string[]
  staff: string[]
  priceMode: 'pessoa' | 'total'
  pricePP: number
  totalValue: number
  minGuests: number
  issued: string
  validity: number
  obs: string[]
  /** pratos congelados: itens */
  dishes: string[]
  /** campo -> aviso (aparece junto do campo na revisão) */
  flags: Record<string, string>
  /** campos que não foram achados */
  missing: string[]
  /** avisos gerais do arquivo */
  notes: string[]
}

const MES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const money = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'))
const fmtMoney = (n: number) => `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const titleCase = (s: string) => { const t = clean(s).toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1) }
const stripEnd = (s: string) => s.replace(/[\s.;,]+$/, '')

/** Cabeçalho de seção: maiúsculas (ignorando o que vem em parênteses ou depois de "|") */
function headingOf(raw: string): { label: string; note: string } | null {
  const t = clean(raw)
  if (t.length < 3 || t.length > 90) return null
  const note = (t.match(/\(([^)]*)\)/) ?? [])[1] ?? ''
  const main = clean(t.replace(/\([^)]*\)/g, '').split('|')[0])
  const letters = main.replace(/[^A-Za-zÀ-ÿ]/g, '')
  if (letters.length < 3 || letters !== letters.toUpperCase()) return null
  return { label: main, note }
}

type Kind = 'menu' | 'staff' | 'equip' | 'invest' | 'obs' | 'drinks' | 'dessert' | 'starters' | 'mains' | 'sides' | 'other'
function sectionKind(label: string): Kind {
  const l = norm(label)
  if (/^menu\b/.test(l)) return 'menu'
  if (/^staff|^equipe/.test(l)) return 'staff'
  if (/^equipamento/.test(l)) return 'equip'
  if (/^investimento/.test(l)) return 'invest'
  if (/^observac/.test(l)) return 'obs'
  if (/bebida/.test(l)) return 'drinks'
  if (/sobremesa|doces/.test(l)) return 'dessert'
  if (/entrada|petisco|canape|aperitivo/.test(l)) return 'starters'
  if (/acompanhamento/.test(l)) return 'sides'
  if (/prato|carne|salgad|opcoes/.test(l)) return 'mains'
  return 'other'
}

const CAT = { starters: 'Canapés frios', mains: 'Pratos quentes', sides: 'Acompanhamentos', dessert: 'Sobremesas' } as const

function parseFileName(name: string) {
  const base = name.replace(/\.(docx?|pdf)$/i, '')
  const m = base.match(/^(.*?)\s+-\s+(.*?)\s+-\s+(\d{2})\.(\d{2})\.(\d{2})\s*$/)
  if (!m) return null
  return { type: clean(m[1]), client: clean(m[2]), date: iso(2000 + +m[5], +m[4], +m[3]) }
}

export function parseQuote(allLines: string[], fileName = ''): Parsed {
  const L = allLines.map((x) => x.replace(/ /g, ' ').trim())
  const P: Parsed = {
    client: '', greeting: '', eventType: '', service: 'evento', date: '', time: '', place: '', guests: 0, equip: '', sel: {}, newCats: [], merge: [], drinks: [], staff: [],
    priceMode: 'pessoa', pricePP: 0, totalValue: 0, minGuests: 0, issued: '', validity: 0, obs: [], dishes: [], flags: {}, missing: [], notes: [],
  }
  const fn = parseFileName(fileName)
  const flag = (k: string, msg: string) => { P.flags[k] = P.flags[k] ? `${P.flags[k]} ${msg}` : msg }

  // Saudação ("Prezado(a) Sra. Joana")
  const gl = L.find((x) => /^prezad/i.test(x))
  let greetName = ''
  if (gl) { const m = gl.match(/^(Prezad[oa]s?(?:\(a\))?(?:\s+(?:Sr\.?|Sra\.?|Srs\.?))?)\s+(.+)$/i); if (m) { P.greeting = clean(m[1]); greetName = clean(m[2]) } }
  const titleLine = L.find((x) => /^proposta de\s+\S/i.test(x))
  const titleType = titleLine ? clean(titleLine.replace(/^proposta de\s+/i, '')) : ''

  // ---- Cabeçalho: tudo até o primeiro "MENU"
  let menuStart = L.findIndex((x) => /^menu\b/i.test(x))
  if (menuStart < 0) menuStart = L.findIndex((x) => { const h = headingOf(x); return !!h && ['staff', 'invest'].includes(sectionKind(h.label)) })
  const head = menuStart < 0 ? L : L.slice(0, menuStart)
  const types: string[] = []
  const dateLines: string[] = []
  const placeLines: string[] = []
  const equipHead: string[] = []
  const timeNotes: string[] = []
  const guestsList: string[] = []
  let state: 'pre' | 'after' | 'when' | 'where' | 'equip' = 'pre'
  for (let i = 0; i < head.length; i++) {
    const x = head[i]
    if (!x) continue
    const pm = x.match(/^proposta:?\s+(.+)$/i)
    if (pm && !/^(v[aá]lida|de\s)/i.test(pm[1])) {
      if (!P.client) P.client = clean(pm[1])
      const nxt = head.slice(i + 1).find((y) => y)
      if (nxt && !/^\d/.test(nxt) && !/^quando/i.test(nxt)) types.push(clean(nxt))
      state = 'after'
      continue
    }
    if (/^quando\??$/i.test(x)) { state = 'when'; continue }
    if (/^onde\??$/i.test(x)) { state = 'where'; continue }
    if (/^equipamentos?$/i.test(x)) { state = 'equip'; continue }
    if (state === 'after') { if (/^(\d+)(?:\s*\/\s*(\d+))?\s*pessoas?/i.test(x)) guestsList.push(x); continue }
    if (state === 'when') {
      if (/\d{1,2}\/\d{1,2}/.test(x) && !dateLines.length) dateLines.push(x)
      else if (!/^(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|qui|sex|s[aá]b|seg|ter|qua|dom)\b/i.test(x)) timeNotes.push(x)
      continue
    }
    if (state === 'where') { placeLines.push(x); continue }
    if (state === 'equip') { equipHead.push(x); continue }
  }

  // Cliente / tipo / convidados
  if (!P.client) { P.client = greetName || fn?.client || ''; if (P.client) flag('client', 'Nome tirado da saudação ou do nome do arquivo.') }
  if (!P.client) P.missing.push('client')
  if (fn && P.client && !norm(fn.client).includes(norm(P.client)) && !norm(P.client).includes(norm(fn.client))) flag('client', `O nome no arquivo ("${fn.client}") é diferente do que está no documento.`)
  const uniq = [...new Set(types)]
  const type = uniq.join(' e ') || titleType || fn?.type || ''
  if (uniq.length > 1) P.notes.push(`Este documento tem ${uniq.length} propostas juntas (${uniq.join(' e ')}) com um valor só. Juntei no mesmo orçamento.`)
  if (!type) P.missing.push('eventType')
  else if (!uniq.length) flag('eventType', titleType ? 'Tipo tirado do título "Proposta de …".' : 'Tipo tirado do nome do arquivo.')
  if (/^(entrega de )?pratos?( congelados?)?$/i.test(type)) { P.service = 'congelados'; flag('service', 'Reconhecido como Pratos congelados (entrega de pratos).') }
  P.eventType = type
  if (guestsList.length) {
    const g = guestsList[0].match(/^(\d+)(?:\s*\/\s*(\d+))?/)!
    P.guests = +g[1]
    if (g[2]) flag('guests', `O documento diz "${clean(guestsList[0])}": duas faixas de convidados. Usei ${g[1]}.`)
    if (new Set(guestsList.map((x) => +x.match(/^\d+/)![0])).size > 1) flag('guests', 'Há números de convidados diferentes nas propostas juntas.')
  } else P.missing.push('guests')

  // Emissão ("São Paulo, 08 de dezembro de 2026.")
  for (const x of L) {
    const m = x.match(/^[A-Za-zÀ-ÿ ]+,\s*(\d{1,2})\s+de\s+([A-Za-zç]+)\s+de\s+(\d{4})/)
    const mi = m ? MES.indexOf(norm(m[2])) : -1
    if (m && mi >= 0) { P.issued = iso(+m[3], mi + 1, +m[1]); break }
  }
  if (!P.issued) P.missing.push('issued')

  // Data (o ano às vezes ficou desatualizado no Word)
  const dl = dateLines[0] ?? ''
  const dm = dl.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/)
  if (dm) {
    const day = +dm[1], mon = +dm[2]
    let y = dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : 0
    const fnSame = !!fn && +fn.date.slice(5, 7) === mon && +fn.date.slice(8, 10) === day
    if (fnSame && y !== +fn!.date.slice(0, 4)) {
      if (y) flag('date', `O documento diz ${dm[0]}, mas o nome do arquivo indica ${pad(day)}/${pad(mon)}/${fn!.date.slice(0, 4)}. Corrigi o ano.`)
      y = +fn!.date.slice(0, 4)
    } else if (!y) y = P.issued ? +P.issued.slice(0, 4) : new Date().getFullYear()
    else if (P.issued && iso(y, mon, day) < P.issued && iso(y + 1, mon, day) >= P.issued) {
      flag('date', `O documento diz ${dm[0]}, antes da data em que foi emitido. Ajustei o ano para ${y + 1}; confira.`)
      y += 1
    }
    P.date = iso(y, mon, day)
    const more = dl.match(/\d{1,2}\/\d{1,2}/g) ?? []
    if (more.length > 1) { flag('date', `Várias datas no documento (${clean(dl)}). Usei a primeira; todas ficaram nas observações.`); P.obs.push(`Datas do serviço: ${clean(dl)}.`) }
  } else if (fn) { P.date = fn.date; flag('date', 'Data tirada do nome do arquivo.') } else P.missing.push('date')

  // Horário
  for (const t of timeNotes) {
    const tm = t.match(/(\d{1,2})\s*h\s*(\d{2})?/i)
    if (!tm) { P.obs.push(stripEnd(clean(t))); continue }
    if (/^(\d{1,2}\s*h\s*\d{0,2}|[àa]s\s+\d.*)$/i.test(t) || /^a partir/i.test(t)) { if (!P.time) P.time = `${pad(+tm[1])}:${tm[2] ?? '00'}` }
    else { P.obs.push(stripEnd(clean(t))); flag('time', `"${clean(t)}" não é um horário exato; deixei nas observações.`) }
  }

  // Local
  P.place = [...new Set(placeLines.map((x) => stripEnd(clean(x))))].join(' · ')
  if (!P.place) P.missing.push('place')
  else if (P.place.length < 22 && !/\d/.test(P.place)) flag('place', 'Só tem a cidade ou o bairro, sem o endereço completo.')
  else if (P.place.length < 22) flag('place', 'Endereço curto: confira se está completo.')

  P.equip = equipHead.length ? stripEnd([...new Set(equipHead)].join(' ')) : ''

  // ---- Corpo: seções
  const body = menuStart < 0 ? [] : L.slice(menuStart)
  const menuNames = body.filter((x) => /^menu\b\s*\|\s*\S/i.test(x)).map((x) => norm(clean(x.split('|')[1])))
  const multi = new Set(menuNames).size > 1
  let curMenu = ''
  let cur: Kind = 'other'
  let curCat = ''
  let curLabel = ''
  let subLabel = ''
  const dayTotals: { label: string; v: number }[] = []
  const sectionEquip: string[] = []
  const invest: string[] = []
  const tiers: { pp: number; n: number }[] = []
  let payNote = ''
  let validityTxt = ''
  const catFor = (kind: Kind, label: string) => {
    if (multi || kind === 'other') {
      const base = `${curMenu ? `${titleCase(curMenu)} · ` : ''}${titleCase(label)}`
      if (!P.newCats.includes(base)) P.newCats.push(base)
      return base
    }
    return CAT[kind as keyof typeof CAT]
  }
  let lastItem: { cat: string; i: number } | null = null
  for (const x of body) {
    if (!x || /^clique aqui$/i.test(x) || /^\S+@\S+\.\S+$/.test(x) || /^@\w/.test(x) || /^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/.test(x) || /^[“"]?um sabor inesquec/i.test(x)) continue
    if (/^menu\b/i.test(x)) { const p = x.split('|'); if (p[1]) curMenu = clean(p[1]); cur = 'menu'; curCat = ''; lastItem = null; continue }
    const h = headingOf(x)
    if (h) {
      cur = sectionKind(h.label); curLabel = h.label; lastItem = null; subLabel = ''
      if (['mains', 'starters', 'sides', 'dessert', 'other'].includes(cur)) {
        curCat = catFor(cur, h.label)
        if (!multi && cur === 'starters' && /quent/i.test(h.label) && !P.merge.includes('entradas')) P.merge.push('entradas')
        if (!multi && cur === 'mains' && /fri[ao]s e quentes/i.test(norm(h.label)) && !P.merge.includes('pratos')) P.merge.push('pratos')
      }
      if (cur === 'mains' && /para\s+\d+\s+pessoas/i.test(h.note)) P.obs.push(`Pratos para ${h.note.match(/\d+/)![0]} pessoas cada.`)
      continue
    }
    if (/^proposta v[aá]lida/i.test(x)) { validityTxt = x; continue }
    if (/^s[aã]o paulo,\s*\d/i.test(x) || /^a disposi[cç][aã]o/i.test(x) || /^compartilhe conosco/i.test(x) || /^e$/i.test(x)) continue
    if (/^forma de pagamento/i.test(x)) { payNote = x; continue }

    if (cur === 'staff') { P.staff.push(stripEnd(x)); continue }
    if (cur === 'equip') { sectionEquip.push(stripEnd(x)); continue }
    if (cur === 'drinks') { P.drinks.push(stripEnd(x)); continue }
    if (cur === 'obs') { P.obs.push(x); continue }
    if (cur === 'invest') { invest.push(x); continue }
    if (cur === 'menu') { cur = 'mains'; curLabel = 'Pratos quentes'; curCat = catFor('mains', curLabel) } // itens direto sob "MENU"

    const dayHead = x.match(/^(\d{1,2}\/\d{1,2})\s*[–-]\s*(\d+)\s*pessoas/i)
    if (dayHead) { subLabel = x; lastItem = null; continue }
    const vt = x.match(/valor total:?\s*R\$\s*([\d.]+,\d{2})/i)
    if (vt) { dayTotals.push({ label: subLabel, v: money(vt[1]) }); continue }
    if (/^a partir das\s+\d/i.test(x)) {
      const tm = x.match(/(\d{1,2})\s*h\s*(\d{2})?/i)
      if (tm && !P.time) { P.time = `${pad(+tm[1])}:${tm[2] ?? '00'}`; flag('time', `Horário tirado de "${x}", que estava no meio do cardápio.`) } else P.obs.push(stripEnd(x))
      continue
    }
    if (/^acompanha:/i.test(x) && lastItem) { const arr = P.sel[lastItem.cat]; arr[lastItem.i] = `${arr[lastItem.i]} (${stripEnd(x).replace(/^acompanha:\s*/i, 'acompanha ')})`; continue }
    if (!curCat) curCat = catFor(cur, curLabel || 'Pratos')
    let item = stripEnd(x)
    const day = subLabel.match(/^\d{1,2}\/\d{1,2}/)
    if (day) item = `[${day[0]}] ${item}`
    ;(P.sel[curCat] ??= []).push(item)
    lastItem = { cat: curCat, i: P.sel[curCat].length - 1 }
  }
  if (!P.equip && sectionEquip.length) P.equip = stripEnd(sectionEquip.join(' '))
  if (!P.staff.length) P.missing.push('staff')

  // ---- Investimento
  const val = (s: string) => { const m = s.match(/R\$\s*([\d.]+,\d{2})/); return m ? money(m[1]) : 0 }
  for (const x of invest) {
    if (/^servi[cç]o m[ií]nimo/i.test(x)) { const m = x.match(/(\d+)\s*pessoas?/i); if (m) P.minGuests = +m[1]; continue }
    const v = val(x)
    if (!v) { if (/taxa de entrega|entrega inclu/i.test(x)) P.obs.unshift(`${stripEnd(x)}.`); continue }
    if (/por pessoa/i.test(x)) { const n = x.match(/\((\d+)\s*pessoas?\)/i); tiers.push({ pp: v, n: n ? +n[1] : 0 }); continue }
    if (!P.totalValue) { P.totalValue = v; P.priceMode = 'total' } else dayTotals.push({ label: 'Valor adicional', v })
  }
  if (tiers.length) {
    P.priceMode = 'pessoa'; P.pricePP = tiers[0].pp
    if (tiers.length > 1) {
      const txt = tiers.map((t) => `${fmtMoney(t.pp)} por pessoa${t.n ? ` (${t.n} pessoas)` : ''}`).join('; ')
      flag('price', `Mais de um valor por faixa de convidados: ${txt}. Usei o primeiro; todos ficaram nas observações.`)
      P.obs.unshift(`Valores por faixa: ${txt}.`)
    }
  } else if (dayTotals.length) {
    const all = [...(P.totalValue ? [{ label: '', v: P.totalValue }] : []), ...dayTotals]
    P.priceMode = 'total'
    if (all.length > 1) {
      const detail = all.map((d) => `${d.label ? clean(d.label) : 'Valor'}: ${fmtMoney(d.v)}`).join('; ')
      P.totalValue = Math.round(all.reduce((a, d) => a + d.v, 0) * 100) / 100
      P.obs.unshift(`Valores por data: ${detail}.`)
      flag('price', `O documento traz ${all.length} valores totais (${detail}). Somei: ${fmtMoney(P.totalValue)}. Os detalhes ficaram nas observações.`)
    } else P.totalValue = all[0].v
  }
  if (!P.totalValue && !P.pricePP) P.missing.push('price')

  const vm = validityTxt.match(/(\d+)\s*dias?/i)
  if (vm) P.validity = +vm[1]; else P.missing.push('validity')

  // O app calcula 50% no aceite + 50% ao término; outro combinado fica registrado
  if (/24\s*horas antes/i.test(payNote)) { P.obs.push(stripEnd(payNote)); flag('obs', 'Forma de pagamento diferente do padrão do app (restante até 24 horas antes do evento). O texto original ficou nas observações.') }

  if (P.service === 'congelados') {
    P.dishes = Object.values(P.sel).flat()
    P.sel = {}; P.newCats = []; P.merge = []
    if (!P.dishes.length) P.missing.push('dishes')
    P.obs = P.obs.filter((o) => !/^Pratos para \d+ pessoas cada\.$/.test(o))
    if (P.guests) P.obs.unshift(`Porções para ${P.guests} pessoas cada prato.`)
  } else if (!Object.keys(P.sel).length) P.missing.push('menu')

  P.obs = [...new Set(P.obs.map(clean).filter(Boolean))]
  return P
}
