// Demonstrativo de pagamento do colaborador desenhado em canvas e exportado em PNG,
// para mandar pelo WhatsApp. Mesmo cabeçalho e rodapé dos documentos.
import LOGO_WHITE from '@/assets/brand/logo-branca.png?inline'
import PATTERN from '@/assets/brand/pattern-uri.txt?raw'
import type { Settings } from './store'
import { brl, extenso } from './utils'

export interface SlipRow { date: string; desc: string; detail: string; value: number }
export interface Slip { name: string; role: string; ref: string; paidOn: string; method: string; rows: SlipRow[]; total: number; note?: string; closureId?: string }

const W = 1080
const PAD = 64
const DISPLAY = 'Fraunces, Georgia, serif'
const SANS = 'Jost, Arial, sans-serif'

const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const i = new Image()
  i.onload = () => ok(i)
  i.onerror = fail
  i.src = src
})

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

/** Quebra o texto em linhas que cabem na largura (respeita as quebras de linha digitadas) */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let cur = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? `\${cur} \${w}` : w
      if (cur && ctx.measureText(t).width > max) { out.push(cur); cur = w } else cur = t
    }
    out.push(cur)
  }
  return out.length ? out : ['']
}

export async function drawPayslip(s: Slip, S: Settings): Promise<string> {
  await Promise.all([`600 40px Fraunces`, `400 20px Jost`, `600 20px Jost`, `italic 400 20px Fraunces`].map((f) => document.fonts?.load(f).catch(() => null)))
  const ROW = 78
  const NOTE_LH = 30
  const m = document.createElement('canvas').getContext('2d')!
  m.font = `400 21px ${SANS}`
  const noteLines = s.note?.trim() ? wrap(m, s.note.trim(), W - PAD * 2 - 48) : []
  const noteH = noteLines.length ? noteLines.length * NOTE_LH + 96 : 0
  const H = 200 + 210 + 60 + Math.max(1, s.rows.length) * ROW + 230 + 90 + 70 + noteH
  const c = document.createElement('canvas')
  c.width = W * 2
  c.height = H * 2
  const ctx = c.getContext('2d')!
  ctx.scale(2, 2)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)

  // Cabeçalho
  const g = ctx.createLinearGradient(0, 0, W, 200)
  g.addColorStop(0, '#6E1219')
  g.addColorStop(1, '#8A1A24')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, 200)
  try {
    const pat = await loadImg(PATTERN.trim().replace(/^url\(["']?|["']?\)$/g, ''))
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W, 200)
    ctx.clip()
    ctx.globalAlpha = 0.16
    for (let x = 0; x < W; x += 300) for (let y = -50; y < 200; y += 300) ctx.drawImage(pat, x, y, 300, 300)
    ctx.restore()
  } catch { /* sem padrão */ }
  try {
    const logo = await loadImg(LOGO_WHITE)
    const lw = 250
    ctx.drawImage(logo, PAD, 100 - (lw * logo.height) / logo.width / 2, lw, (lw * logo.height) / logo.width)
  } catch { /* sem logo */ }
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'right'
  ctx.font = `600 46px ${DISPLAY}`
  ctx.fillText('Demonstrativo', W - PAD, 104)
  ctx.font = `500 17px ${SANS}`
  ctx.fillText('DE PAGAMENTO', W - PAD, 140)

  // Colaborador e referência
  let y = 200 + 70
  ctx.textAlign = 'left'
  ctx.fillStyle = '#8A1A24'
  ctx.font = `600 16px ${SANS}`
  ctx.fillText('COLABORADOR', PAD, y)
  ctx.textAlign = 'right'
  ctx.fillText('REFERÊNCIA', W - PAD, y)
  y += 48
  ctx.fillStyle = '#231A1D'
  ctx.textAlign = 'left'
  ctx.font = `600 38px ${DISPLAY}`
  ctx.fillText(fit(ctx, s.name, 560), PAD, y)
  ctx.textAlign = 'right'
  ctx.font = `600 26px ${DISPLAY}`
  ctx.fillText(s.ref, W - PAD, y)
  y += 38
  ctx.fillStyle = '#6E5F64'
  ctx.font = `400 21px ${SANS}`
  ctx.textAlign = 'left'
  ctx.fillText(s.role, PAD, y)
  ctx.textAlign = 'right'
  ctx.fillText(`Pago em ${s.paidOn} · ${s.method}`, W - PAD, y)

  // Tabela
  y = 200 + 210
  ctx.fillStyle = '#231A1D'
  ctx.beginPath()
  ctx.roundRect(PAD, y, W - PAD * 2, 54, 10)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = `600 15px ${SANS}`
  ctx.textAlign = 'left'
  ctx.fillText('DATA', PAD + 22, y + 34)
  ctx.fillText('DESCRIÇÃO', PAD + 170, y + 34)
  ctx.textAlign = 'right'
  ctx.fillText('VALOR', W - PAD - 22, y + 34)
  y += 54
  s.rows.forEach((r) => {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#231A1D'
    ctx.font = `500 21px ${SANS}`
    ctx.fillText(r.date, PAD + 22, y + 36)
    ctx.fillText(fit(ctx, r.desc, 560), PAD + 170, y + 36)
    ctx.fillStyle = '#6E5F64'
    ctx.font = `400 17px ${SANS}`
    ctx.fillText(fit(ctx, r.detail, 560), PAD + 170, y + 62)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#231A1D'
    ctx.font = `600 22px ${SANS}`
    ctx.fillText(brl(r.value), W - PAD - 22, y + 44)
    ctx.fillStyle = '#E8DCDF'
    ctx.fillRect(PAD, y + ROW - 1, W - PAD * 2, 1)
    y += ROW
  })
  if (!s.rows.length) y += ROW

  // Total
  y += 36
  ctx.fillStyle = '#8A1A24'
  ctx.beginPath()
  ctx.roundRect(W / 2 - 40, y, W / 2 + 40 - PAD, 110, 16)
  ctx.fill()
  ctx.fillStyle = '#F6D5D9'
  ctx.textAlign = 'left'
  ctx.font = `600 16px ${SANS}`
  ctx.fillText('TOTAL RECEBIDO', W / 2 - 10, y + 48)
  ctx.font = `400 16px ${SANS}`
  ctx.fillText(s.ref, W / 2 - 10, y + 76)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'right'
  ctx.font = `600 44px ${DISPLAY}`
  ctx.fillText(brl(s.total), W - PAD - 26, y + 70)
  ctx.fillStyle = '#6E5F64'
  ctx.font = `italic 400 17px ${SANS}`
  ctx.fillText(fit(ctx, `(${extenso(s.total)})`, W - PAD * 2), W - PAD, y + 146)
  y += 190
  ctx.textAlign = 'left'
  if (noteLines.length) {
    ctx.fillStyle = '#FBF3F4'
    ctx.beginPath()
    ctx.roundRect(PAD, y - 30, W - PAD * 2, noteLines.length * NOTE_LH + 72, 14)
    ctx.fill()
    ctx.fillStyle = '#8A1A24'
    ctx.font = `600 15px ${SANS}`
    ctx.fillText('OBSERVAÇÃO', PAD + 24, y + 2)
    ctx.fillStyle = '#231A1D'
    ctx.font = `400 21px ${SANS}`
    noteLines.forEach((l, i) => ctx.fillText(l, PAD + 24, y + 38 + i * NOTE_LH))
    y += noteLines.length * NOTE_LH + 96
    ctx.fillStyle = '#6E5F64'
  }
  ctx.font = `400 19px ${SANS}`
  ctx.fillText(`Dúvidas sobre este pagamento? Fale com a Chef pelo WhatsApp ${S.phone}.`, PAD, y)

  // Rodapé
  ctx.fillStyle = '#231A1D'
  ctx.fillRect(0, H - 70, W, 70)
  ctx.fillStyle = '#F3C9CE'
  ctx.font = `italic 400 19px ${DISPLAY}`
  ctx.fillText('“Um sabor inesquecível para o seu evento”', PAD, H - 28)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'right'
  ctx.font = `400 17px ${SANS}`
  ctx.fillText(`${S.phone}   ${S.instagram}`, W - PAD, H - 28)
  return c.toDataURL('image/png')
}
