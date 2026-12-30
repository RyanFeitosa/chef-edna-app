// Agenda impressa para a cozinha: eventos do período, cardápio de cada um e pedidos de congelados em aberto
import type { DB } from './store'
import { agendaEntries } from './agendaData'
import { eventGrid, FONTS_URL, menuGroups, renderSimple } from './paged'
import { esc, fmtDate, fmtWeekday, monthLabel } from './utils'

export interface AgendaOpts { from: string; to: string; label: string; menus: boolean; frozen: boolean }

export function renderAgenda(db: DB, o: AgendaOpts) {
  // Mesma fonte da tela da Agenda: eventos + propostas de evento ainda sem evento criado (v23: antes só saíam os eventos)
  const entries = agendaEntries(db).filter((x) => x.e.status !== 'cancelado' && x.e.date >= o.from && x.e.date <= o.to).sort((a, b) => (a.e.date + a.e.time).localeCompare(b.e.date + b.e.time))
  const evs = entries.map((x) => x.e)
  const docOf = (id: string) => entries.find((x) => x.e.id === id)?.docId
  const blocks: string[] = [`<h1 class="ctitle" style="text-align:left;margin-bottom:2mm">${esc(o.label)}</h1>`, `<p class="para" style="color:var(--muted)">${evs.length} evento(s) de ${fmtDate(o.from)} a ${fmtDate(o.to)}.</p>`]
  if (!evs.length) blocks.push('<p class="blank">Nenhum evento no período.</p>')
  for (const e of evs) {
    const did = docOf(e.id)
    const quote = (did ? db.docs.find((d) => d.id === did) : undefined) ?? db.docs.find((d) => d.kind === 'orcamento' && d.eventId === e.id) ?? db.docs.find((d) => d.kind === 'cardapio' && d.eventId === e.id)
    blocks.push(`<h2 class="h2 keep">${fmtDate(e.date)} · ${esc(fmtWeekday(e.date))} · ${esc(e.time.replace(':', 'h'))} — ${esc(e.type)}</h2>`)
    blocks.push(eventGrid([['Cliente', e.client], ['Convidados', `${e.guests} pessoas`], ['Local', e.place || '—', true], ['Equipe', e.team || '—'], ['Situação', e.status], ...(quote?.equip ? [['Equipamentos', quote.equip.split('\n').join(', '), true] as [string, string, boolean]] : [])]))
    if (o.menus) {
      const groups = quote ? menuGroups(quote, false) : []
      const cell = (g: { cat: string; items: string[] }) => `<div><h3>${esc(g.cat)}</h3><ul class="check">${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`
      if (!groups.length) blocks.push('<p class="blank" style="margin-top:2mm">Cardápio ainda não definido.</p>')
      for (let i = 0; i < groups.length; i += 2) blocks.push(`<div class="row2"${i ? '' : ' style="margin-top:3mm"'}>${groups.slice(i, i + 2).map(cell).join('')}</div>`)
      if (quote?.kobs?.trim()) blocks.push(`<p class="para"><b>Obs. da cozinha:</b> ${esc(quote.kobs)}</p>`)
    }
  }
  const frozen = o.frozen ? db.orders.filter((x) => x.kind === 'pratos' && x.status === 'novo') : []
  if (frozen.length) {
    blocks.push('<h2 class="h2 keep">Pratos congelados em aberto</h2>')
    for (const x of frozen) blocks.push(`<div style="margin-bottom:3mm"><h3 class="kh3">${esc(x.name)} · ${esc(x.plan ?? '')} · pedido em ${fmtDate(x.createdAt)}</h3><ul class="check">${x.items.map((i) => `<li>${i.qty > 1 ? `<b>${i.qty}×</b> ` : ''}${esc(i.name)}</li>`).join('')}</ul></div>`)
  }
  return renderSimple(db.settings, o.label, 'Agenda', `${fmtDate(o.from)} a ${fmtDate(o.to)}`, blocks)
}

const WEEK = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']

/** Calendário do mês em grade (segunda a domingo), em A4 deitado, com os eventos escritos em cada dia */
export function renderCalendar(db: DB, month: string) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const start = new Date(y, m - 1, 1 - ((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  const weeks = days[35].getMonth() === m - 1 ? 6 : 5
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const items = (date: string) => [
    ...db.events.filter((e) => e.date === date && e.status !== 'cancelado').sort((a, b) => a.time.localeCompare(b.time))
      .map((e) => `<li class="${e.status === 'pendente' ? 'pend' : ''}"><b>${esc(e.time.replace(':', 'h'))}</b> ${esc(e.type)} · ${esc(e.client)}${e.guests ? ` · ${e.guests}p` : ''}</li>`),
    ...db.docs.filter((d) => d.kind === 'recibo' && d.service === 'congelados' && d.delivery === date)
      .map((d) => `<li class="frz">Congelados · ${esc(d.client)}</li>`),
  ].join('')
  const title = `${monthLabel(month).replace(' de ', ' ')}`
  const cells = days.slice(0, weeks * 7).map((d) => {
    const out = d.getMonth() !== m - 1
    return `<td class="${out ? 'out' : ''}"><span class="n">${d.getDate()}</span>${out ? '' : `<ul>${items(iso(d))}</ul>`}</td>`
  })
  const rows = Array.from({ length: weeks }, (_, w) => `<tr>${cells.slice(w * 7, w * 7 + 7).join('')}</tr>`).join('')
  const S = db.settings
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Calendário ${esc(title)}</title><style>@import url('${FONTS_URL}');
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box}html,body{margin:0;background:#ece6e7}
body{font-family:Jost,Arial,sans-serif;color:#231A1D;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{width:297mm;height:210mm;margin:0 auto;background:#fff;padding:9mm 10mm 7mm;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:4mm}
h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:28pt;margin:0;color:#8A1A24;line-height:1}
.brand{text-align:right;font-size:8pt;color:#6E5F64}.brand b{font-family:Fraunces,Georgia,serif;font-size:12pt;color:#231A1D;display:block}
table{width:100%;flex:1;border-collapse:collapse;table-layout:fixed}
th{background:#231A1D;color:#fff;font-weight:500;font-size:10.5pt;padding:2.4mm 2mm;text-align:center}
td{border:.3mm solid #b9adb0;vertical-align:top;padding:1.6mm 2mm;overflow:hidden}
td.out{background:#f1eeee}td.out .n{color:#b3a8ab}
.n{font-size:15pt;color:#6E5F64;display:block;line-height:1.1}
ul{list-style:none;margin:1mm 0 0;padding:0;display:grid;gap:.8mm}
li{font-size:7.4pt;line-height:1.25;background:#F7EEEE;border-left:.8mm solid #8A1A24;padding:.6mm 1.2mm;border-radius:.6mm}
li.pend{border-left-color:#c9973a;background:#fbf3e4}li.frz{border-left-color:#1F4E8C;background:#EDF2FA}
li b{color:#8A1A24}
.foot{display:flex;justify-content:space-between;font-size:7.5pt;color:#6E5F64;margin-top:2mm}
.foot i{font-style:normal;display:inline-flex;align-items:center;gap:1.2mm;margin-left:4mm}.foot i::before{content:"";width:3mm;height:3mm;border-radius:.6mm;background:var(--c)}
@media screen{.sheet{box-shadow:0 2px 12px rgba(0,0,0,.12);margin:6mm auto}}
@media print{html,body{background:#fff}.sheet{margin:0;box-shadow:none}}
</style></head><body><div class="sheet"><div class="top"><h1>${esc(title)}</h1><div class="brand"><b>${esc(S.company)}</b>${esc(S.phone)} · ${esc(S.instagram)}</div></div>
<table><thead><tr>${WEEK.map((w) => `<th>${w}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
<div class="foot"><span>Impresso em ${fmtDate(new Date().toISOString().slice(0, 10))}</span><span><i style="--c:#8A1A24">Confirmado</i><i style="--c:#c9973a">Pendente</i><i style="--c:#1F4E8C">Entrega de congelados</i></span></div></div>
<script>(function(){var b=document.body;function fit(){var z=Math.min(1,(window.innerWidth-16)/(297*96/25.4));b.style.zoom=z<1?z:''}window.addEventListener('resize',fit);window.addEventListener('beforeprint',function(){b.style.zoom=''});window.addEventListener('afterprint',fit);fit()})();(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){window.__pronto=true})</script></body></html>`
}
