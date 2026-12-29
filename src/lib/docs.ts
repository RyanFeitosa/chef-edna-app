import type { Doc } from './store'
import { addDays, brl, esc, extenso, fmtDate, fmtLong, fmtWeekday, placeOf } from './utils'

import LOGO_WHITE from '@/assets/brand/logo-branca.png?inline'
import PATTERN from '@/assets/brand/pattern-uri.txt?raw'
import { DEFAULT_SETTINGS, type Settings } from './store'
import { acceptBlock, colorCss, setDocColors, FOOTER_CSS, footerHtml, renderPaged, renderSimple, unpackAssets } from './paged'
import { proposalTotal } from './templates'
import { pixPayload, qrSvg } from './pix'

export const HAT_PATHS = '<path d="M19 46h26v8a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3z"/><path d="M19 46c-7.5 0-12-5-12-11s4.8-10.5 11-10c1.2-7 7.600-11 14-11s12.800 4 14 11c6.200-.5 11 4 11 10s-4.500 11-12 11"/>'
const FONTS = `${typeof location !== 'undefined' ? location.origin : ''}/fonts/fonts.css`
const logo = (w: number) => `<img src="${LOGO_WHITE}" alt="Chef Edna Francysca" width="${Math.round(w * 0.75)}" style="display:block;height:auto">`

const READY = `<script>(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){window.__pronto=true})</script>`
let S: Settings = DEFAULT_SETTINGS

export const linesTotal = (d: Doc) => d.lines.reduce((a, l) => a + l.qty * l.unit, 0)
export const docTotal = (d: Doc) => (d.kind === 'orcamento' ? proposalTotal(d) : d.kind === 'contrato' || d.kind === 'cozinha' ? linesTotal(d) : linesTotal(d))

export function renderDoc(d: Doc, variant: 'cliente' | 'cozinha' = 'cliente', settings: Settings = DEFAULT_SETTINGS): string {
  S = settings
  setDocColors(colorCss(d.headColor || settings.headColor, d.footColor || settings.footColor))
  const manual = d.custom?.[variant]
  if (manual && !d.customOff?.[variant]) return unpackAssets(manual)
  if (d.kind === 'recibo') return renderInvoice(d)
  if (d.kind === 'orcamento' && d.service === 'congelados') return renderInvoice(d, 'orcamento')
  if (d.kind === 'cozinha') return renderPaged(d, 'cliente', settings)
  return renderPaged(d, variant, settings)
}

export function renderReport(title: string, kpis: [string, string][], sections: { h: string; head: string[]; rows: string[][] }[], settings: Settings = DEFAULT_SETTINGS, charts: { h: string; svg: string }[] = []) {
  return renderSimple(settings, title, 'Relatório', esc(fmtLong(new Date().toISOString().slice(0, 10))), [
    `<h1 class="ctitle" style="text-align:left">${esc(title)}</h1>`,
    `<div class="egrid" style="grid-template-columns:repeat(3,1fr)">${kpis.map(([k, v]) => `<div><b>${esc(k)}</b><span style="font-family:var(--display);font-size:13pt">${esc(v)}</span></div>`).join('')}</div>`,
    ...charts.filter((c) => c.svg).flatMap((c) => [`<h2 class="h2 keep">${esc(c.h)}</h2>`, `<div>${c.svg}</div>`]),
    ...sections.flatMap((s) => [`<h2 class="h2 keep">${esc(s.h)}</h2>`, `<table class="ktable"><thead><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${s.head.length}">Sem registros.</td></tr>`}</tbody></table>`]),
  ])
}

/* Recibo de cobrança: modelo aprovado em documentos/recibo-cobranca.html */
const INV_CSS = `
@import url('${FONTS}');
@page{size:A4;margin:0}
:root{--c:#8A1A24;--c2:#6E1219;--soft:#F6EFF0;--lt:#F3C9CE;--dash:#C9AEB4;--line:#E8DCDF}
.azul{--c:#1F4E8C;--c2:#143766;--soft:#EDF2FA;--lt:#C9DBF2;--dash:#A9BDD8;--line:#DCE4EF}
*{box-sizing:border-box}
:root{color-scheme:light}
body{margin:0;font-family:'Jost',Arial,sans-serif;color:#231A1D;font-size:14px;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:297mm;overflow:hidden;margin:0 auto;background:#fff;display:flex;flex-direction:column}
header{position:relative;background:linear-gradient(110deg,var(--c2),var(--c));color:#fff;padding:30px 44px;display:flex;justify-content:space-between;align-items:center;gap:20px;overflow:hidden}
header::before{content:"";position:absolute;inset:0;background:url("${PATTERN.trim()}") center/300px;opacity:.16}
header>*{position:relative}
.doc{text-align:right}.doc .t{font-family:'Fraunces',serif;font-weight:600;font-size:38px;line-height:1}
.doc small{display:block;font-size:12px;letter-spacing:.16em;text-transform:uppercase;opacity:.85;margin-top:8px}
.meta{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border-bottom:1px solid var(--line)}
.meta div{padding:14px 20px;border-right:1px solid var(--line);min-width:0;overflow-wrap:anywhere}.meta div:first-child{padding-left:44px}.meta div:last-child{border-right:0}
.k{display:block;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6E5F64;margin-bottom:3px}
.meta b{font-size:15px;font-weight:600}
main{padding:28px 44px 20px;flex:1}
.parties{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-bottom:26px}
h3{font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--c);margin:0 0 8px;font-weight:600}
.parties p{margin:0;line-height:1.6}.parties p b{font-size:15.5px;font-weight:600}
table{width:100%;border-collapse:collapse}
th{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:#231A1D;font-weight:600;text-align:left;padding:10px 12px}
th:first-child{border-radius:8px 0 0 8px}th:last-child{border-radius:0 8px 8px 0}
td{padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:top}
.r{text-align:right;white-space:nowrap}.inc{color:#6E5F64;font-style:italic}
.bottom{display:grid;grid-template-columns:1fr 340px;gap:28px;margin-top:20px;align-items:start}
.totals{display:grid;grid-template-columns:1fr auto;gap:7px 12px;font-size:14.5px}
.totals>span:nth-child(odd){color:#6E5F64}.pg{color:#2c7a4c!important}
.due{grid-column:1/-1;margin-top:8px;background:var(--c);color:#fff;border-radius:12px;padding:14px 18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 10px;min-width:0;overflow:hidden}
.due>div{min-width:0}.due .k{color:var(--lt);margin:0}.due small{display:block;font-size:12px;opacity:.85}
.due b{white-space:nowrap;font-family:'Fraunces',serif;font-weight:600;font-size:28px;line-height:1;margin-left:auto;max-width:100%}
.due b.m{font-size:23px}.due b.s{font-size:19px}
.ext{font-size:12.5px;color:#6E5F64;margin-top:8px}
.accept{display:grid;gap:10px}.accept h3{margin:0}.accept p{margin:0}
.accept .wbtn{display:inline-flex;align-items:center;gap:8px;justify-self:start;background:var(--c);color:#fff!important;text-decoration:none;font-weight:600;font-size:15px;padding:11px 24px;border-radius:30px}
.accept .wbtn svg{width:18px;height:18px;fill:#fff}
.accept .wmsg{font-size:11.5px;font-style:italic;color:#6E5F64;line-height:1.5}.accept .wnum{font-size:12px;color:#6E5F64}
.pay{margin-top:24px;display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center;background:var(--soft);border-radius:14px;padding:18px 22px}
.pix{width:118px;height:118px;border:1px solid var(--line);border-radius:10px;display:grid;place-items:center;text-align:center;font-size:11px;color:#6E5F64;background:#fff;line-height:1.3;overflow:hidden}.pix svg{display:block;width:100%;height:100%}
.copia{margin:8px 0 0;font-size:10px;color:#6E5F64;word-break:break-all;font-family:ui-monospace,Menlo,monospace;line-height:1.35}
.bt{display:block;font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--c);margin-bottom:8px;font-weight:600}
dl{margin:0;display:grid;grid-template-columns:auto 1fr auto 1fr;gap:6px 14px;font-size:14px}dt{color:#6E5F64}dd{margin:0;font-weight:600}
.key{white-space:nowrap;font-family:ui-monospace,Menlo,monospace;background:#fff;border:1px solid var(--line);border-radius:6px;padding:1px 8px;font-size:13.5px}
.send{margin:10px 0 0;font-size:12.5px;color:#6E5F64}
${FOOTER_CSS}
@media screen{body{background:#EDE6E7;padding:16px 0}.page{box-shadow:0 2px 14px rgba(0,0,0,.12)}}
@media print{html,body{background:#fff!important}body{padding:0}.page{break-inside:avoid;break-after:auto}}
`

export const invoiceTotals = (d: Doc) => {
  const subtotal = linesTotal(d)
  const paid = d.paidBefore ?? 0
  const remaining = Math.max(0, subtotal - paid)
  const a = d.advance
  // Adiantamento: cobra só uma parte agora (% do total do serviço ou valor), nunca mais que o saldo
  const adv = a && a.value > 0 ? Math.min(remaining, Math.round((a.kind === 'pct' ? (subtotal * a.value) / 100 : a.value) * 100) / 100) : 0
  return { subtotal, paid, remaining, adv, due: adv || remaining, balance: Math.max(0, remaining - adv) }
}

/** Valor grande no quadro do total: diminui a fonte para não sair do retângulo */
const dueSize = (v: string, long: boolean) => (v.length + (long ? 4 : 0) > 16 ? 's' : v.length + (long ? 4 : 0) > 12 ? 'm' : '')

function renderInvoice(d: Doc, mode: 'recibo' | 'orcamento' = 'recibo') {
  const quote = mode === 'orcamento'
  const { subtotal, paid, remaining, adv, due, balance } = invoiceTotals(d)
  const issued = d.issued || d.updated
  const rows = d.lines.filter((l) => l.desc.trim())
  const bank = S.banks?.find((b) => b.id === d.bankId) ?? S.banks?.find((b) => b.id === S.defaultBank) ?? S.banks?.[0]
  const pix = bank?.pixKey ? `${bank.pixType ? `${bank.pixType}: ` : ''}${bank.pixKey}` : ''
  const pixCode = bank?.pixKey ? pixPayload({ key: bank.pixKey, keyType: bank.pixType, name: bank.holder || S.company, city: S.city || 'São Paulo', amount: due > 0 ? due : undefined, txid: d.docNo }) : ''
  const bankRows: [string, string][] = (bank ? [
    ['Banco', bank.bank], ['Agência', bank.agency], [bank.accType === 'C/P' ? 'Conta poupança' : 'Conta corrente', bank.account], ['Favorecido', bank.holder], [bank.docType || 'CPF/CNPJ', bank.doc],
  ] as [string, string][] : []).filter(([, v]) => v)
  const frozen = d.service === 'congelados'
  const ev = d.service === 'congelados' ? 'Pratos congelados' : d.eventType ? `${esc(d.eventType)}${d.date ? ` em ${fmtDate(d.date)} (${fmtWeekday(d.date)})` : ''}<br>${esc(placeOf(d.place))} · ${d.guests ? `${d.guests} convidados` : 'convidados a definir'}` : ''
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>${INV_CSS}${colorCss(d.headColor || S.headColor, d.footColor || S.footColor)}</style></head><body${frozen ? ' class="azul"' : ''}><div class="page">
<header>${logo(240)}<div class="doc"><div class="t">${quote ? 'Orçamento' : 'Fatura'}</div><small>${frozen ? 'Pratos congelados' : ''}${quote ? '' : `${frozen ? ' · ' : ''}Nº ${esc(d.docNo || '—')}`}</small></div></header>
<div class="meta">
<div><span class="k">${quote ? 'Data do orçamento' : 'Data da fatura'}</span><b>${fmtDate(issued)}</b></div>
<div><span class="k">${d.service === 'congelados' || d.service === 'simples' ? 'Data de entrega' : 'Data do evento'}</span><b>${fmtDate(d.service === 'congelados' ? d.delivery || d.date : d.date)}</b></div>
${quote ? `<div><span class="k">Válido até</span><b>${fmtDate(addDays(issued, d.validity || 0))}</b></div>` : ''}
${adv ? `<div><span class="k">Total do serviço</span><b>${brl(subtotal)}</b></div>` : ''}
<div><span class="k">${adv ? 'Adiantamento a pagar' : quote ? 'Total' : 'Total a pagar'}</span><b style="color:var(--c)">${brl(due)}</b></div>
</div>
<main>
<div class="parties">
<div><h3>Cliente</h3><p><b>${esc(d.client)}</b>${ev ? `<br>${ev}` : ''}</p></div>
<div><h3>${quote ? 'Apresentado por' : 'Emitido por'}</h3><p><b>${esc(S.company)}</b><br>${esc(S.tagline)}${S.cnpj ? `<br>CNPJ ${esc(S.cnpj)}` : ''}</p></div>
</div>
<table><thead><tr><th>Descrição</th><th class="r">Preço unit.</th><th class="r">Qtd.</th><th class="r">Valor</th></tr></thead><tbody>
${rows.map((l) => `<tr><td>${esc(l.desc)}</td><td class="r ${l.qty > 1 ? '' : 'inc'}">${l.qty > 1 ? brl(l.unit) : '—'}</td><td class="r ${l.qty > 1 ? '' : 'inc'}">${l.qty > 1 ? l.qty : '—'}</td><td class="r">${brl(l.qty * l.unit)}</td></tr>`).join('') || '<tr><td colspan="4" class="inc">Nenhum item informado.</td></tr>'}
</tbody></table>
${quote && d.dishes?.length ? `<h3 style="margin-top:18px">Pratos escolhidos</h3><p style="margin:0;line-height:1.6">${d.dishes.map((x) => `${x.qty > 1 ? `${x.qty}× ` : ''}${esc(x.name)}`).join(' · ')}</p>` : ''}
<div class="bottom">
<div>${d.obs ? `<h3>Observação</h3><p style="margin:0;white-space:pre-line">${esc(d.obs)}</p>` : ''}</div>
<div class="totals">
<span>Subtotal</span><span class="r">${brl(subtotal)}</span>
${paid ? `<span>Já pago</span><span class="r pg">− ${brl(paid)}</span>` : ''}
${adv && paid ? `<span>Saldo do serviço</span><span class="r">${brl(remaining)}</span>` : ''}
<div class="due"><div><span class="k">${adv ? 'Adiantamento a pagar' : quote ? 'Total' : 'Total a pagar'}</span>${adv && d.advance?.kind === 'pct' ? `<small>${d.advance.value}% do total</small>` : ''}</div><b class="${dueSize(brl(due), !!adv)}">${brl(due)}</b></div>
<p class="ext" style="grid-column:1/-1;margin:0">${due ? `(${esc(extenso(due))})` : ''}</p>
${adv ? `<p class="ext" style="grid-column:1/-1;margin:0">Saldo restante após o adiantamento: <b>${brl(balance)}</b></p>` : ''}
</div>
</div>
${quote ? `<div class="pay" style="display:block">${acceptBlock(d, 'Aprovar o orçamento', 'este orçamento', S).replace('class="accept"', 'class="accept" style="margin:0;border:0;padding:0"')}</div>` : `<div class="pay"><div class="pix">${pixCode ? qrSvg(pixCode, 118) : 'QR Code<br>Pix'}</div><div>
<span class="bt">Dados para pagamento</span>
<dl>${pix ? `<dt>Chave Pix</dt><dd><span class="key">${esc(pix)}</span></dd>` : ''}${bankRows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${!pix && !bankRows.length ? '<p style="margin:0;color:#6E5F64">Cadastre uma conta em Dados da empresa &gt; Contas bancárias.</p>' : ''}
${pixCode ? `<p class="copia"><b>Pix copia e cola:</b> ${esc(pixCode)}</p>` : ''}<p class="send">Depois de pagar, envie o comprovante pelo WhatsApp ${esc(S.phone)}.</p></div></div>`}
</main>
${footerHtml(S, false)}
</div>${READY}</body></html>`
}
