// Documentos A4 com o mesmo cabeçalho e rodapé do recibo de cobrança
// e páginas que se dividem sozinhas, sem invadir o rodapé.
// A mesma página é usada na pré-visualização e no PDF, então os dois saem iguais.
import BASE_CSS from '@/assets/proposta/proposta.css?raw'
import LOGO_WHITE from '@/assets/brand/logo-branca.png?inline'
import ICON_WHITE from '@/assets/brand/icone-branco.png?inline'
import PATTERN from '@/assets/brand/pattern-uri.txt?raw'
import SIG from '@/assets/proposta/assinatura.png?inline'
import F1 from '@/assets/proposta/foto1.jpg?inline'
import F2 from '@/assets/proposta/foto2.jpg?inline'
import F3 from '@/assets/proposta/foto3.jpg?inline'
import F4 from '@/assets/proposta/foto4.jpg?inline'
import SIGN_EDNA from '@/assets/assinatura-edna.svg?inline'
import { allCats, FROZEN_MENU } from './catalog'
import type { Doc, Settings } from './store'
import { contractClauses, perPerson, proposalTotal } from './templates'
import { waTo } from './phone'
import { brl, esc, extenso, fmtDate, fmtLong, fmtWeekday, guestsOf, placeOf } from './utils'

/** Rodapé único dos documentos: marca e slogan, contatos com ícones e número da página */
export const FOOTER_CSS = `.ft::after{content:"";position:absolute;inset:0;background:url("${PATTERN.trim()}") center/300px;opacity:.16;pointer-events:none}
.ft>*{position:relative;z-index:1}
.ft{flex:none;position:relative;margin:0;border:0;overflow:hidden;background:var(--grafite,#231A1D);color:#fff;padding:5mm 12mm 4.4mm;display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:8mm;font-size:8pt;font-weight:400;white-space:nowrap}
.ft::before{content:"";position:absolute;left:0;right:0;top:0;height:1.2mm;background:linear-gradient(90deg,var(--vinho-esc,#5C0709),var(--vinho,#780808) 55%,#F3C9CE)}
.ft .brand{display:flex;align-items:center;gap:3mm}
.ft .brand img{height:8.5mm;width:auto;opacity:.95}
.ft .brand b{display:block;font-family:var(--display,'Fraunces',serif);font-weight:600;font-size:10.5pt;letter-spacing:.02em;line-height:1.1}
.ft .slogan{display:block;font-family:var(--display,'Fraunces',serif);font-style:italic;color:#F3C9CE;font-size:8pt;margin-top:.6mm}
.ft .ct{display:grid;gap:1mm;justify-items:start}
.ft .ct span{display:flex;align-items:center;gap:2mm;color:#f1e9ea}
.ft .ct svg{width:3.4mm;height:3.4mm;flex:none;fill:none;stroke:#F3C9CE;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ft .pg{text-align:right;border-left:.3mm solid rgba(255,255,255,.22);padding-left:6mm}
.ft .pn{position:static;display:block;color:#fff;font-size:8pt;font-weight:500;letter-spacing:.04em}
.ft .pg small{display:block;color:#bfb3b6;font-size:6.2pt;letter-spacing:.14em;text-transform:uppercase;margin-bottom:.6mm}`
const IC = {
  phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  insta: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
}
export function footerHtml(S: Settings, pages = true) {
  const c = (ic: string, t: string) => (t ? `<span>${ic}${esc(t)}</span>` : '')
  return `<footer class="ft"><div class="brand"><img src="${ICON_WHITE}" alt=""><div><b>${esc(S.company || 'Chef Edna Francysca')}</b><span class="slogan">“${esc(S.slogan || 'Um sabor inesquecível para o seu evento')}”</span></div></div><div class="ct">${c(IC.phone, S.phone)}${c(IC.insta, S.instagram)}${c(IC.mail, S.email)}</div>${pages ? '<div class="pg"><small>Página</small><span class="pn"></span></div>' : '<div></div>'}</footer>`
}

/** Imagens que já vêm no app: no documento editado e salvo viram um código curto, para não pesar no armazenamento */
const ASSETS: Record<string, string> = { logo: LOGO_WHITE, icon: ICON_WHITE, sig: SIG, f1: F1, f2: F2, f3: F3, f4: F4 }
export const packAssets = (h: string) => Object.entries(ASSETS).reduce((a, [k, v]) => a.split(v).join(`{{asset:${k}}}`), h)
export const unpackAssets = (h: string) => h.replace(/\{\{asset:(\w+)\}\}/g, (_, k: string) => ASSETS[k] ?? '')

/** Cor do cabeçalho e do rodapé dos documentos (v13): CSS que vai depois do padrão. Vazio = cores da marca */
const HEX = /^#[0-9a-f]{6}$/i
export const darken = (hex: string, k = 0.28) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')
export function colorCss(head?: string, foot?: string) {
  let c = ''
  if (head && HEX.test(head)) {
    const h = head, d = darken(head)
    // A cor do cabeçalho vira também a cor de destaque do documento (títulos, linhas, marcadores, botões)
    c += `.hd,.page>header{background:linear-gradient(110deg,${d},${h})!important}.hd-band{background:linear-gradient(100deg,${d},${h})!important}`
    c += `:root,:root body.azul{--vinho:${h};--vinho-esc:${d};--rose:color-mix(in srgb,${h} 8%,#fff);--linha:color-mix(in srgb,${h} 16%,#fff);--c:${h};--c2:${d};--soft:color-mix(in srgb,${h} 8%,#fff);--lt:color-mix(in srgb,${h} 30%,#fff);--dash:color-mix(in srgb,${h} 35%,#fff)}`
  }
  if (foot && HEX.test(foot)) c += `.ft{background:${foot}!important}.ft::before{background:linear-gradient(90deg,${darken(foot, .35)},${foot} 55%,#ffffff55)!important}`
  return c
}
let COLORS = ''
export const setDocColors = (css: string) => { COLORS = css }

export const FONTS_URL = `${typeof location !== 'undefined' ? location.origin : ''}/fonts/fonts.css`

const EXTRA_CSS = `
.hd{position:relative;height:auto;flex:none;background:linear-gradient(110deg,var(--vinho-esc),var(--vinho));color:#fff;padding:8mm 12mm;display:flex;justify-content:space-between;align-items:center;gap:6mm;overflow:hidden}
.hd::before{content:"";position:absolute;inset:0;background:url("${PATTERN.trim()}") center/300px;opacity:.16}
.hd>*{position:relative}
.hd .lg img{width:46mm;height:auto;display:block}
.ft .ic{height:5mm;width:auto;margin-right:2.4mm;vertical-align:middle;opacity:.9}
.hd .dt{text-align:right}
.hd .t{font-family:var(--display);font-weight:600;font-size:26pt;line-height:1}
.hd small{display:block;font-size:8pt;letter-spacing:.16em;text-transform:uppercase;opacity:.85;margin-top:2mm}
${FOOTER_CSS}
.body{padding:7mm 16mm 12mm}
.h2{font-family:var(--display);font-weight:600;font-size:14pt;color:var(--vinho);margin:5mm 0 2.6mm;padding-bottom:1.4mm;border-bottom:.35mm solid var(--linha);line-height:1.1}
.egrid{display:grid;grid-template-columns:1fr 1fr;gap:2mm 8mm;background:var(--rose);border-radius:3mm;padding:3.4mm 5mm}
.egrid b{display:block;font-size:7pt;letter-spacing:.14em;text-transform:uppercase;color:var(--vinho);font-weight:700}
.egrid .w{grid-column:1/-1}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:3mm 8mm;margin-bottom:2.6mm}
.row2 h3,.kh3{margin:0 0 1.2mm;font-size:7.6pt;letter-spacing:.14em;text-transform:uppercase;color:var(--vinho);font-weight:700}
.para{margin:0 0 2.4mm;text-align:justify;hyphens:auto}
.para b{color:var(--grafite)}
.sigimg{height:15mm;width:auto;display:block;margin:1mm 0 0 auto}
.check{list-style:none;margin:0 0 3mm;padding:0;display:grid;gap:0;font-size:10.5pt}
.check li{display:flex;gap:3mm;align-items:center;padding:.7mm 2mm;line-height:1.25;border-bottom:.3mm solid var(--linha)}
.check li::before{content:"";width:4.2mm;height:4.2mm;border:.45mm solid var(--grafite);border-radius:.8mm;flex:none}
.close2{display:flex;justify-content:space-between;align-items:center;gap:6mm;margin-top:4mm}
.close2 p{margin:0}
.flow{display:flex;flex-direction:column;flex:1;min-height:0;max-width:160mm;margin:0 auto;width:100%}
.flow>*{flex-shrink:0}
.obs li::before{content:attr(data-n)}
.facts-row{display:flex;flex-wrap:wrap;justify-content:center;gap:2mm 6mm;margin:-2mm 0 6mm;color:var(--grafite);font-weight:600}
.facts-row span{background:var(--rose);border-radius:10mm;padding:1mm 4mm;color:var(--vinho)}
.cmenu{display:grid;gap:5mm;text-align:center}
.cmenu h3{margin:0 0 1.6mm;font-size:8.6pt;letter-spacing:.16em;text-transform:uppercase;color:var(--vinho);font-weight:700}
.cmenu ul{list-style:none;margin:0;padding:0;display:grid;gap:.8mm;font-size:10.5pt;color:var(--grafite)}
.ktable{width:100%;border-collapse:collapse;font-size:9.6pt}
.ktable th{text-align:left;font-size:7.6pt;letter-spacing:.12em;text-transform:uppercase;color:#fff;background:var(--grafite);padding:2mm 3mm}
.ktable td{padding:2mm 3mm;border-bottom:.3mm solid var(--linha)}
.ktable td.n,.ktable th.n{text-align:right;white-space:nowrap}
.ktable .cat td{background:var(--rose);color:var(--vinho);font-weight:700;font-size:8pt;letter-spacing:.1em;text-transform:uppercase}
.notes{height:40mm;border:.4mm dashed var(--linha);border-radius:3mm;margin-top:2mm}
.ctitle{font-family:var(--display);font-weight:600;color:var(--vinho);font-size:17pt;text-align:center;margin:0 0 5mm;line-height:1.15}
.clause{margin:0 0 3mm;text-align:justify;hyphens:auto;line-height:1.6}
.clause b{color:var(--vinho)}
.csigs{display:grid;grid-template-columns:1fr 1fr;gap:16mm 12mm;margin-top:14mm}
.csigs div{border-top:.35mm solid var(--grafite);padding-top:1.6mm;text-align:center;font-size:8.4pt;color:var(--grafite)}
.csigs .sg{position:relative}.csigs .sg img{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(100% - 3mm);height:20mm;mix-blend-mode:multiply;pointer-events:none}
.csigs small{display:block;color:var(--muted);letter-spacing:.12em;text-transform:uppercase;font-size:7pt;margin-top:.6mm}
.blank{color:var(--muted)}
.k-title{font-family:var(--display);font-weight:600;color:var(--vinho);font-size:22pt;text-align:center;margin:1mm 0 2mm}
.flow>.photos{flex:1 1 0;flex-shrink:1;min-height:42mm;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:3mm;margin-top:5mm}
.photos div{position:relative;overflow:hidden;border-radius:2.5mm;min-height:0}
.photos img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.pmenu h3{margin:0 0 1.6mm;font-size:8.4pt;letter-spacing:.12em;text-transform:uppercase;color:var(--vinho);font-weight:700;border-bottom:.35mm solid var(--linha);padding-bottom:1.2mm}
.pmenu h3 span{color:var(--muted);font-weight:600}
.cols{display:grid;grid-template-columns:1fr;list-style:none;margin:0 0 4mm;padding:0;font-size:10pt}
.cols li{break-inside:avoid;padding:.25mm 0 .25mm 4mm;position:relative}
.cols li::before{content:"•";position:absolute;left:.4mm;top:.25mm;color:var(--vinho);font-weight:700;line-height:inherit}
.qty{display:inline-block;min-width:9mm;font-weight:700;color:var(--vinho)}
.menu3{font-size:11pt;display:grid;grid-template-columns:1fr 2fr;gap:0 7mm;align-items:start}
.menu3 .h2{margin-top:0}
.menu3 .side{background:var(--rose);border-radius:3mm;padding:4.5mm 4.6mm;display:grid;gap:3.2mm}
.menu3 .side>.fact:not(:last-child){border-bottom:.35mm solid var(--vinho);border-bottom-color:color-mix(in srgb,var(--vinho) 28%,transparent);padding-bottom:3.2mm}
.menu3 .fact b{display:block;font-size:7.6pt;letter-spacing:.14em;text-transform:uppercase;color:var(--vinho);font-weight:700;margin-bottom:.5mm}
.menu3 .fact span{display:block;font-size:1em;line-height:1.3}
.menu3 .fact .items{font-size:.95em;gap:.3mm}
.menu3 .mcols{column-count:1}
.menu3 .mcols>div{break-inside:avoid;margin:0 0 2.6mm}
.menu3 .mcols h3{margin:0 0 .8mm;font-size:.78em;letter-spacing:.14em;text-transform:uppercase;color:var(--vinho);font-weight:700;border-bottom:.3mm solid var(--linha);padding-bottom:1mm}
.menu3 .check{font-size:inherit;margin:0;gap:0}
.menu3 .check li{padding:.5mm 1mm}
.menu3 .check li::before{width:min(4.2mm,1.4em);height:min(4.2mm,1.4em)}
.azul{--vinho:#1F4E8C;--vinho-esc:#143766;--rose:#EDF2FA;--linha:#DCE4EF}
.accept .wbtn{display:inline-flex;align-items:center;justify-content:center;gap:2.4mm;justify-self:start;background:var(--vinho);color:#fff!important;text-decoration:none;font-weight:700;font-size:10.5pt;letter-spacing:.02em;padding:3.2mm 7mm;border-radius:10mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.accept .wbtn svg{width:5mm;height:5mm;fill:#fff;flex:none}
.accept .wmsg{margin:0;font-size:8pt;font-style:italic;color:var(--muted);line-height:1.5}
.accept .wnum{margin:0;font-size:8.4pt;color:var(--muted)}
.k-sub{text-align:center;color:var(--muted);margin:0 0 5mm;letter-spacing:.14em;text-transform:uppercase;font-size:8pt;font-weight:700}
`

// Divide o conteúdo de .flow em quantas páginas forem precisas e numera as páginas
const PAGINATE = `(function(){
function fits(page){var body=page.querySelector('.body'),flow=page.querySelector('.flow');var b=body.getBoundingClientRect();var pb=parseFloat(getComputedStyle(body).paddingBottom)||0;for(var i=0;i<flow.children.length;i++){if(flow.children[i].getBoundingClientRect().bottom>b.bottom-pb+1)return false}return true}
function run(){
document.querySelectorAll('.page[data-flow]').forEach(function(p){var m=p.querySelector('.menu3');if(!m)return;var fs=11;while(!fits(p)&&fs>9.4){fs-=.3;m.style.fontSize=fs+'pt'}if(!fits(p)){var body=p.querySelector('.body'),bb=body.getBoundingClientRect(),pb=parseFloat(getComputedStyle(body).paddingBottom)||0;while(m.getBoundingClientRect().bottom>bb.bottom-pb+1&&fs>7.4){fs-=.3;m.style.fontSize=fs+'pt'}}});
document.querySelectorAll('.page[data-flow]').forEach(function(start){var cur=start,guard=0;
while(guard++<30&&!fits(cur)){var flow=cur.querySelector('.flow');var next=cur.cloneNode(true);next.querySelectorAll('.only-first').forEach(function(e){e.remove()});var nflow=next.querySelector('.flow');nflow.innerHTML='';cur.after(next);
while(!fits(cur)&&flow.children.length){var last=flow.lastElementChild;
if((last.tagName==='OL'||last.tagName==='UL')&&last.children.length>1){if(!last.getAttribute('data-part'))last.setAttribute('data-part',String(Math.random()));var t=nflow.firstElementChild;if(!t||t.getAttribute('data-part')!==last.getAttribute('data-part')){t=last.cloneNode(false);nflow.insertBefore(t,nflow.firstChild)}t.insertBefore(last.lastElementChild,t.firstChild)}
else{if(flow.children.length===1)break;nflow.insertBefore(last,nflow.firstChild)}}
while(flow.children.length>1&&flow.lastElementChild.classList.contains('keep'))nflow.insertBefore(flow.lastElementChild,nflow.firstChild);
cur=next}});
var all=document.querySelectorAll('.page');all.forEach(function(p,i){var n=p.querySelector('.pn');if(n)n.textContent=(i+1)+' de '+all.length});
window.__pronto=true}
var ready=document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve();
ready.then(function(){var imgs=[].slice.call(document.images).filter(function(i){return !i.complete});return Promise.all(imgs.map(function(i){return new Promise(function(r){i.onload=i.onerror=r})}))}).then(function(){setTimeout(run,20)});
})();`

const bold = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const lines = (t?: string) => (t ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

let S: Settings

const LOGO = `<img src="${LOGO_WHITE}" alt="Chef Edna Francysca">`
const ICON = `<img class="ic" src="${ICON_WHITE}" alt="">`

function page(content: string, title: string, sub = '', flow = true) {
  return `<section class="page"${flow ? ' data-flow' : ''}><header class="hd"><div class="lg">${LOGO}</div><div class="dt"><div class="t">${esc(title)}</div>${sub ? `<small>${sub}</small>` : ''}</div></header><div class="body">${flow ? `<div class="flow">${content}</div>` : content}</div>${footerHtml(S)}</section>`
}

function wrap(title: string, pages: string, cls = '') {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@import url('${FONTS_URL}');\n${BASE_CSS}\n${EXTRA_CSS}\n${COLORS}</style></head><body${cls ? ` class="${cls}"` : ''}><main class="doc">${pages}</main><script>${PAGINATE}</script></body></html>`
}

/** Itens escolhidos do cardápio de eventos, na ordem do cardápio */
/** Grupos que podem ser unificados no orçamento (Doc.merge) */
export const MERGES = {
  entradas: { name: 'Entradas Frias e Quentes', cats: ['Canapés frios', 'Canapés quentes'] },
  pratos: { name: 'Pratos Frios e Quentes', cats: ['Pratos frios', 'Pratos quentes'] },
  quiches: { name: '', cats: ['Quiches'] },
  acomp: { name: '', cats: ['Acompanhamentos'] },
} as const

/** Itens escolhidos do cardápio de eventos, na ordem do cardápio. Com `merged`, junta os grupos marcados em Doc.merge */
export function menuGroups(d: Doc, merged = true) {
  const sel = d.sel ?? {}
  let groups = allCats().map((c) => ({ cat: c.cat, items: [...(sel[c.cat] ?? [])] })).filter((g) => g.items.length)
  const m = merged ? d.merge ?? [] : []
  const join = (name: string, cats: readonly string[]) => {
    const parts = groups.filter((g) => cats.includes(g.cat))
    if (!parts.length) return
    const at = groups.indexOf(parts[0])
    const one = { cat: name, items: parts.flatMap((g) => g.items) }
    groups = groups.filter((g) => !cats.includes(g.cat))
    groups.splice(at, 0, one)
  }
  if (m.includes('entradas')) join(MERGES.entradas.name, MERGES.entradas.cats)
  if (m.includes('pratos')) join(MERGES.pratos.name, [...MERGES.pratos.cats, ...(m.includes('quiches') ? MERGES.quiches.cats : []), ...(m.includes('acomp') ? MERGES.acomp.cats : [])])
  return groups
}

const pairs = <T,>(xs: T[]) => xs.reduce<T[][]>((a, x, i) => (i % 2 ? a[a.length - 1].push(x) : a.push([x]), a), [])
const grpHtml = (g: { cat: string; items: string[] }) => `<div><h3>${esc(g.cat)}</h3><ul class="items">${g.items.map((i) => `<li>${bold(i)}</li>`).join('')}</ul></div>`
const when = (d: Doc) => (d.date ? `${fmtLong(d.date)} (${fmtWeekday(d.date)})` : 'A definir')

function eventGrid(rows: [string, string, boolean?][]) {
  return `<div class="egrid">${rows.map(([k, v, w]) => `<div${w ? ' class="w"' : ''}><b>${k}</b>${k === 'Cliente' ? `<strong>${esc(v)}</strong>` : esc(v)}</div>`).join('')}</div>`
}

/** Folha do cardápio: detalhes do evento numa coluna à esquerda e o conteúdo em duas colunas no centro e à direita */
function menu3(sideTitle: string, facts: [string, string][], extra: string, mainTitle: string, main: string) {
  return `<div class="menu3"><div><h2 class="h2 keep">${sideTitle}</h2><div class="side">${facts.map(([k, v]) => `<div class="fact"><b>${k}</b><span${k === 'Cliente' ? ' style="font-weight:700"' : ''}>${esc(v)}</span></div>`).join('')}${extra}</div></div><div><h2 class="h2 keep">${mainTitle}</h2><div class="mcols">${main}</div></div></div>`
}

/** Equipamentos: um só vira a frase do modelo; vários viram lista */
function equipItems(equip: string) {
  const eq = lines(equip)
  return eq.length === 1 ? [`Todo o necessário para o perfeito atendimento, em ${eq[0].charAt(0).toLowerCase() + eq[0].slice(1)}`] : eq
}
function equipHtml(equip: string) {
  const items = equipItems(equip)
  if (!items.length) return ''
  return `<div class="row2"><div style="grid-column:1/-1"><h3>Equipamentos</h3><ul class="items">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div></div>`
}

/** 1ª página só com a carta de apresentação */
export const DEFAULT_PHOTOS = [F1, F2, F3, F4]
const photoList = (d: Doc) => [F1, F2, F3, F4].map((f, i) => d.photos?.[i] || f)

function letterBlocks(d: Doc, who: string, photos = false) {
  const paras = (d.intro || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  return [
    `<h2 class="h2 keep" style="margin-top:0">Carta de apresentação</h2>`,
    `<p class="greet">${esc(d.greeting || 'Prezado(a)')}${who ? ` <b>${esc(who)}</b>` : ''},</p>`,
    ...paras.map((p) => `<p class="para">${bold(p)}</p>`),
    `<img class="sigimg" src="${SIG}" alt="Assinatura Chef Edna Francysca">`,
    photos ? `<div class="photos">${photoList(d).map((f) => `<div><img src="${f}" alt=""></div>`).join('')}</div>` : '',
  ]
}

const WA_ICON = '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.7-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>'

/** Mensagem de aceite que o cliente manda pelo WhatsApp da empresa */
export const acceptMessage = (name: string) => `Por meio desta mensagem, confirmo que recebi, li atentamente e estou de acordo com todas as condições, prazos e valores descritos na proposta ${name.trim() ? `“${name.trim()}”` : 'enviada acima'}.\nFormalizo aqui o meu aceite e aprovação para darmos seguimento.`
export function acceptBlock(d: Doc, label = 'Aceite da proposta', what = 'esta proposta', st: Settings = S) {
  const msg = acceptMessage(d.title)
  const link = waTo(st.phone, msg)
  return `<div class="accept"><h3>${label}</h3><p>Para aprovar ${what}, toque no botão abaixo. Você será levado ao WhatsApp da ${esc(st.company || 'Chef Edna Francysca')} com a mensagem de aceite pronta: é só enviar.</p>${link ? `<a class="wbtn" href="${esc(link)}" target="_blank" rel="noopener">${WA_ICON}Aceitar pelo WhatsApp</a>` : ''}<p class="wmsg">${esc(msg).replace(/\n/g, '<br>')}</p>${st.phone ? `<p class="wnum">Se preferir, envie essa mensagem para o WhatsApp ${esc(st.phone)}.</p>` : ''}</div>`
}

function proposal(d: Doc) {
  const groups = menuGroups(d)
  const drinks = lines(d.drinks)
  const staff = lines(d.staff).map((x) => (x === 'Chef Edna Francysca' ? `**${x}**` : x))
  const pp = d.pricePP ?? 0
  const total = proposalTotal(d)
  const half = total / 2
  const extras = d.lines.filter((l) => l.desc.trim())
  const obs = lines(d.obs)
  const eqs = equipItems(d.equip)
  const menuPage = [
    menu3('Detalhes do evento', [['Cliente', d.client], ['Tipo de evento', cap(d.eventType || '—')], ['Data', when(d)], ['Horário', d.time ? d.time.replace(':', 'h') : '—'], ['Local', placeOf(d.place)], ['Convidados', guestsOf(d.guests)]],
      eqs.length ? `<div class="fact"><b>Equipamentos</b><ul class="items">${eqs.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '',
      'Menu', `${groups.length ? groups.map(grpHtml).join('') : '<p class="blank">Menu a definir.</p>'}${drinks.length ? grpHtml({ cat: 'Bebidas', items: drinks }) : ''}${staff.length ? grpHtml({ cat: 'Staff', items: staff }) : ''}`),
  ]
  const blocks = [
    `<h2 class="h2 keep" style="margin-top:0">Investimento</h2>`,
    `<div class="invest"><div class="iv-main"><span class="lbl">${d.priceMode === 'total' ? 'Valor total do buffet' : 'Valor por pessoa'}</span><span class="val">${brl(d.priceMode === 'total' ? d.totalValue ?? 0 : pp)}</span><span class="ext">${esc(extenso(d.priceMode === 'total' ? d.totalValue ?? 0 : pp))}</span></div>
<dl class="iv-list"><div><dt>Convidados</dt><dd>${guestsOf(d.guests)}</dd></div>${d.priceMode === 'total' && perPerson(d) > 0 ? `<div><dt>Equivale a</dt><dd>${brl(perPerson(d))} por pessoa</dd></div>` : ''}
${extras.map((l) => `<div><dt>${esc(l.desc)}</dt><dd>${brl(l.qty * l.unit)}</dd></div>`).join('')}
<div><dt>Total estimado</dt><dd><b>${brl(total)}</b></dd></div>
${d.minGuests ? `<div><dt>Serviço mínimo</dt><dd>${d.minGuests} pessoas</dd></div>` : ''}</dl></div>`,
    `<div class="pay"><h3>Forma de pagamento</h3><div class="steps"><div><span class="pct">50%</span><span>no aceite da proposta<br><b>${brl(half)}</b></span></div><div><span class="pct">50%</span><span>ao término do evento<br><b>${brl(half)}</b></span></div></div></div>`,
    obs.length ? `<h2 class="h2 keep">Observações</h2>` : '',
    obs.length ? `<ol class="obs">${obs.map((o, i) => `<li data-n="${String(i + 1).padStart(2, '0')}">${bold(o)}</li>`).join('')}</ol>` : '',
    `<div class="close2"><p class="valid">Proposta válida por <b>${d.validity} ${d.validity === 1 ? 'dia' : 'dias'}</b></p><p>${esc(S.city)}, ${fmtLong(d.updated)}.</p></div>`,
    acceptBlock(d),
  ]
  const sub = `${esc(cap(d.eventType || 'evento'))} · <b>${esc(d.client)}</b>`
  const letter = d.intro.trim() ? page(letterBlocks(d, d.client, true).filter(Boolean).join('\n'), 'Proposta', sub) : ''
  return wrap(d.title, letter + page(menuPage.join('\n'), 'Proposta', sub) + page(blocks.filter(Boolean).join('\n'), 'Proposta', sub))
}

/** Observações da cozinha na coluna de detalhes (v14): a ordem de cozinha cabe numa folha só; sem observações, ficam linhas para escrever */
const kobsSide = (notes: string[]) => `<div class="fact"><b>Observações</b>${notes.length ? `<ul class="items">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<div class="notes" style="height:${notes.length ? 14 : 38}mm"></div></div>`

function kitchen(d: Doc) {
  const groups = menuGroups(d)
  const drinks = lines(d.drinks)
  const notes = lines(d.kobs)
  const eqk = lines(d.equip)
  const blocks = [
    menu3('Detalhes do evento', [['Tipo de evento', cap(d.eventType || '—')], ['Nº de pessoas', guestsOf(d.guests)], ['Data', when(d)], ['Horário', d.time ? d.time.replace(':', 'h') : '—'], ['Local', placeOf(d.place)]],
      (eqk.length ? `<div class="fact"><b>Equipamentos</b><ul class="items">${eqk.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '') + kobsSide(notes),
      'Pratos <span style="font-family:var(--sans,inherit);font-size:8pt;color:var(--muted);font-weight:400">· marque com X quando concluir</span>',
      `${groups.length ? groups.map((g) => `<div><h3>${esc(g.cat)}</h3><ul class="check">${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('') : '<p class="blank">Nenhum prato escolhido.</p>'}${drinks.length ? `<div><h3>Bebidas</h3><ul class="check">${drinks.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}`),
  ]
  return wrap(`Ordem de cozinha — ${d.client}`, page(blocks.filter(Boolean).join('\n'), 'Ordem de cozinha', `<b>${esc(d.client)}</b> · uso interno`))
}

/** Cardápio de divulgação: todas as opções e quantas o cliente escolhe em cada grupo */
function promoMenu(d: Doc) {
  const sel = d.sel ?? {}
  const groups = allCats().map((c) => ({ ...c, items: sel[c.cat] ?? [] })).filter((g) => g.items.length)
  const drinks = lines(d.drinks)
  const staff = lines(d.staff).map((x) => (x === 'Chef Edna Francysca' ? `**${x}**` : x))
  const sub = `Cardápio ${esc((d.eventType || 'de eventos').toLowerCase())}`
  const letter = d.intro.trim() ? page(letterBlocks(d, '', true).filter(Boolean).join('\n'), 'Proposta', sub) : ''
  const blocks = [
    `<h1 class="ctitle">${esc(d.title)}</h1>`,
    `<h2 class="h2 keep" style="margin-top:0">Menu</h2>`,
    ...groups.flatMap((g) => [`<div class="pmenu keep"><h3>${esc(g.cat)} <span>– escolher até ${g.max} ${g.max === 1 ? 'opção' : 'opções'}</span></h3></div>`, `<ul class="cols">${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`]),
    `<div class="row2">${drinks.length ? grpHtml({ cat: 'Bebidas', items: drinks }) : ''}${staff.length ? grpHtml({ cat: 'Staff', items: staff }) : ''}</div>`,
    equipHtml(d.equip),
    d.obs.trim() ? `<p class="para" style="white-space:pre-line">${bold(d.obs)}</p>` : '',
    `<p style="text-align:center;margin-top:6mm;color:var(--muted)">Cardápio atualizado em ${fmtLong(d.updated)}.<br><b style="color:var(--vinho)">À disposição,</b><br><span style="font-family:var(--display);font-size:13pt;color:var(--grafite)">Chef Edna Francysca</span></p>`,
  ]
  return wrap(d.title, letter + page(blocks.filter(Boolean).join('\n'), 'Cardápio', sub))
}

/** Ordem de produção dos pratos congelados: pratos e quantidades, sem valores */
function frozenKitchen(d: Doc) {
  const dishes = d.dishes ?? []
  const order = FROZEN_MENU.flatMap((c) => c.items)
  const byCat = FROZEN_MENU.map((c) => ({ cat: c.cat, items: dishes.filter((x) => c.items.includes(x.name)) }))
  const other = dishes.filter((x) => !order.includes(x.name))
  if (other.length) byCat.push({ cat: 'Outros pratos', items: other })
  const total = dishes.reduce((a, x) => a + x.qty, 0)
  const notes = lines(d.kobs)
  // Mesma disposição da ordem de cozinha de eventos (detalhes e observações à esquerda, pratos à direita), só em azul e com os nomes de pratos congelados
  const blocks = [
    menu3('Detalhes do pedido', [['Cliente', d.client || '—'], ['Entrega', d.delivery ? `${fmtDate(d.delivery)} (${fmtWeekday(d.delivery)})` : '—'], ['Diária', d.plan || '—'], ['Porções', 'para 6 pessoas cada prato'], ['Total de pratos', `${total}`]],
      kobsSide(notes),
      'Pratos congelados <span style="font-family:var(--sans,inherit);font-size:8pt;color:var(--muted);font-weight:400">· marque com X quando concluir</span>',
      dishes.length ? byCat.filter((g) => g.items.length).map((g) => `<div><h3>${esc(g.cat)}</h3><ul class="check">${g.items.map((x) => `<li><span class="qty">${x.qty}×</span>${esc(x.name)}</li>`).join('')}</ul></div>`).join('') : '<p class="blank">Nenhum prato escolhido na fatura.</p>'),
  ]
  return wrap(`Ordem de cozinha — ${d.client}`, page(blocks.filter(Boolean).join('\n'), 'Ordem de cozinha', `Pratos congelados · <b>${esc(d.client)}</b>`), 'azul')
}

function menuDoc(d: Doc) {
  if (d.promo) return promoMenu(d)
  const groups = menuGroups(d)
  return wrap(d.title, page(`<div class="facts-row" style="margin-top:2mm"><span>${esc(cap(d.eventType || 'Evento'))}</span>${d.date ? `<span>${fmtDate(d.date)} (${fmtWeekday(d.date)})</span>` : ''}<span>${guestsOf(d.guests)}</span></div>
${groups.map((g) => `<div class="cmenu" style="margin-bottom:5mm"><div><h3>${esc(g.cat)}</h3><ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div></div>`).join('') || '<p class="blank">Menu a definir.</p>'}
${lines(d.drinks).length ? `<div class="cmenu"><div><h3>Bebidas</h3><ul>${lines(d.drinks).map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div></div>` : ''}
${d.obs ? `<p style="text-align:center;margin-top:6mm;color:var(--muted)">${esc(d.obs)}</p>` : ''}`, 'Cardápio', esc(d.client)))
}

const blank = (v: string | undefined, w = '______________') => (v && v.trim() ? esc(v.trim()) : `<span class="blank">${w}</span>`)

function contract(d: Doc) {
  const p = d.party ?? { name: d.client, nationality: '', civil: '', job: '', address: '', cpf: '', rg: '' }
  const clauses = d.clauses ?? contractClauses(d)
  const qual = [p.nationality, p.civil, p.job].filter((x) => x && x.trim()).map((x) => esc(x.trim())).join(', ')
  const intro = `Por este instrumento particular, de um lado ${esc(S.contractor)}, neste ato como <b>CONTRATADA</b>.</p><p class="clause">E de outro lado, <b>${blank(p.name || d.client)}</b>${qual ? `, ${qual}` : ''}, neste ato como <b>CONTRATANTE</b>, residente em ${blank(p.address)}, portador(a) do CPF nº ${blank(p.cpf, '___.___.___-__')}${p.rg ? ` e RG ${esc(p.rg)}` : ''}, têm entre si, justo e contratado uma prestação de serviços de buffet, mediante as condições a seguir elencadas:`
  return wrap(d.title, page(`<h1 class="ctitle">Contrato de Prestação de Serviços de Buffet</h1>
<p class="clause">${intro}</p>
${clauses.map((c, i) => `<p class="clause"><b>CLÁUSULA ${i + 1}ª –</b> ${esc(c)}</p>`).join('')}
<p class="clause">E por estarem assim justos e contratados, as partes assinam o presente instrumento em duas (2) vias de igual teor e forma, na presença de duas (2) testemunhas, para que surta seus legais e jurídicos efeitos.</p>
<p class="clause">${esc(S.city)}, ${fmtLong(d.updated)}.</p>
<div class="csigs"><div class="sg"><img src="${SIGN_EDNA}" alt="">${esc(S.signer)}<small>Contratada</small></div><div>${esc(p.name || d.client)}<small>Contratante</small></div><div>&nbsp;<small>Testemunha 1</small></div><div>&nbsp;<small>Testemunha 2</small></div></div>`, 'Contrato', 'Prestação de serviços de buffet'))
}

/** Documento simples com o cabeçalho padrão (agenda, lista de staff, relatórios) */
export function renderSimple(settings: Settings, docTitle: string, headTitle: string, headSub: string, blocks: string[]) {
  S = settings
  COLORS = colorCss(settings.headColor, settings.footColor)
  return wrap(docTitle, page(blocks.filter(Boolean).join('\n'), headTitle, headSub))
}
export { eventGrid }

export function renderPaged(d: Doc, variant: 'cliente' | 'cozinha', settings: Settings) {
  S = settings
  if (d.kind === 'orcamento') return variant === 'cozinha' ? kitchen(d) : proposal(d)
  if (d.kind === 'cozinha') return d.service === 'evento' ? kitchen(d) : frozenKitchen(d)
  if (d.kind === 'cardapio') return menuDoc(d)
  return contract(d)
}
