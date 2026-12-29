// Checklist de louças e materiais do evento: conferência na saída e na volta
import type { EventItem, Settings } from './store'
import { eventGrid, renderSimple } from './paged'
import { esc, fmtDate, fmtWeekday } from './utils'

export interface CheckItem { name: string; cat: string; qty: number }

export function renderChecklist(s: Settings, e: EventItem, items: CheckItem[], note = '') {
  const cats = [...new Set(items.map((i) => i.cat))]
  const box = '<span style="display:inline-block;width:4.2mm;height:4.2mm;border:.35mm solid var(--grafite);border-radius:1mm"></span>'
  const line = '<span style="display:inline-block;width:14mm;border-bottom:.3mm solid var(--grafite)">&nbsp;</span>'
  const rows = cats.map((c) => `<tr class="cat"><td colspan="5">${esc(c)}</td></tr>${items.filter((i) => i.cat === c).map((i) => `<tr><td>${esc(i.name)}</td><td class="n"><b>${i.qty}</b></td><td style="text-align:center">${box}</td><td style="text-align:center">${line}</td><td style="text-align:center">${line}</td></tr>`).join('')}`).join('')
  const total = items.reduce((a, i) => a + i.qty, 0)
  return renderSimple(s, `Checklist — ${e.client}`, 'Checklist de louças', `${esc(e.type)} · ${fmtDate(e.date)}`, [
    eventGrid([['Cliente', e.client], ['Evento', e.type], ['Data', `${fmtDate(e.date)} (${fmtWeekday(e.date)}) · ${e.time.replace(':', 'h')}`], ['Convidados', `${e.guests} pessoas`], ['Local', e.place || '—', true], ['Equipe', e.team || '—', true]]),
    `<h2 class="h2 keep">Materiais (${total} peças)</h2>`,
    `<table class="ktable"><thead><tr><th>Item</th><th class="n">Qtd.</th><th style="text-align:center">Saída</th><th style="text-align:center">Voltou</th><th style="text-align:center">Quebra / falta</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Nenhum item marcado.</td></tr>'}</tbody></table>`,
    note.trim() ? `<p class="para"><b>Observações:</b> ${esc(note)}</p>` : '',
    `<div class="csigs" style="grid-template-columns:1fr 1fr;margin-top:12mm"><div>&nbsp;<small>Conferido na saída por</small></div><div>&nbsp;<small>Conferido na volta por</small></div></div>`,
  ])
}
