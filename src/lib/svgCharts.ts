// Gráficos em SVG para os relatórios impressos (o PDF não leva os gráficos da tela)
import { esc } from './utils'

const k = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k`.replace('.', ',') : String(Math.round(v)))

/** Colunas agrupadas (ex.: entradas x saídas por mês) */
export function barsSvg(rows: { label: string; values: number[] }[], series: { name: string; color: string }[], w = 640, h = 230) {
  const pad = { l: 44, r: 8, t: 26, b: 26 }
  const max = Math.max(1, ...rows.flatMap((r) => r.values))
  const step = Math.pow(10, Math.floor(Math.log10(max)))
  const top = Math.ceil(max / step) * step
  const iw = w - pad.l - pad.r
  const ih = h - pad.t - pad.b
  const gw = iw / Math.max(1, rows.length)
  const bw = Math.min(26, (gw * 0.7) / series.length)
  const y = (v: number) => pad.t + ih - (v / top) * ih
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(top * f)}" y2="${y(top * f)}" stroke="#E8DCDF" stroke-width="1"/><text x="${pad.l - 6}" y="${y(top * f) + 3}" text-anchor="end" font-size="9" fill="#6E5F64">${k(top * f)}</text>`).join('')
  const bars = rows.map((r, i) => {
    const x0 = pad.l + gw * i + (gw - bw * series.length - 2 * (series.length - 1)) / 2
    return r.values.map((v, j) => `<rect x="${x0 + j * (bw + 2)}" y="${y(Math.max(0, v))}" width="${bw}" height="${Math.max(0, pad.t + ih - y(Math.max(0, v)))}" rx="2" fill="${series[j].color}"/>`).join('')
      + `<text x="${pad.l + gw * i + gw / 2}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#231A1D">${esc(r.label)}</text>`
  }).join('')
  const legend = series.map((s, i) => `<g transform="translate(${pad.l + i * 110},8)"><rect width="10" height="10" rx="2" fill="${s.color}"/><text x="15" y="9" font-size="10" fill="#231A1D">${esc(s.name)}</text></g>`).join('')
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:68mm" font-family="Jost,Arial,sans-serif">${grid}${bars}${legend}</svg>`
}

/** Rosca com legenda (ex.: despesas por categoria) */
export function donutSvg(items: { name: string; value: number }[], colors: string[], fmt: (n: number) => string, w = 640, h = 190) {
  const total = items.reduce((a, i) => a + i.value, 0)
  if (!total) return ''
  const cx = 95, cy = h / 2, r = 78, ri = 48
  let a0 = -Math.PI / 2
  const arcs = items.map((it, i) => {
    const a1 = a0 + (it.value / total) * Math.PI * 2
    const big = a1 - a0 > Math.PI ? 1 : 0
    const p = (a: number, rr: number) => `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`
    const d = items.length === 1
      ? `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0M${cx - ri},${cy}a${ri},${ri} 0 1,1 ${2 * ri},0a${ri},${ri} 0 1,1 ${-2 * ri},0`
      : `M${p(a0, r)}A${r},${r} 0 ${big},1 ${p(a1, r)}L${p(a1, ri)}A${ri},${ri} 0 ${big},0 ${p(a0, ri)}Z`
    a0 = a1
    return `<path d="${d}" fill="${colors[i % colors.length]}" fill-rule="evenodd" stroke="#fff" stroke-width="1.5"/>`
  }).join('')
  const legend = items.slice(0, 8).map((it, i) => `<g transform="translate(220,${22 + i * 19})"><rect width="10" height="10" rx="5" fill="${colors[i % colors.length]}"/><text x="16" y="9" font-size="10.5" fill="#231A1D">${esc(it.name)}</text><text x="${w - 230}" y="9" font-size="10.5" text-anchor="end" fill="#231A1D">${esc(fmt(it.value))} · ${Math.round((it.value / total) * 100)}%</text></g>`).join('')
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:58mm" font-family="Jost,Arial,sans-serif">${arcs}<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#8A1A24">${esc(fmt(total))}</text>${legend}</svg>`
}
