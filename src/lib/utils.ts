import { saveToFolder } from './storage'
import { toast } from './toast'
/** WhatsApp que recebe os pedidos do site (Configurações > Site público) */
export const siteCfg = { whatsapp: '5511971566274' }
export const waDigits = (n: string) => { const d = n.replace(/\D/g, ''); return d.length && d.length <= 11 ? `55${d}` : d }
export const waUrl = (text: string) => `https://wa.me/${siteCfg.whatsapp}?text=${encodeURIComponent(text)}`

const now = new Date()
export const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const uid = (p = 'id') => `${p}${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`
export const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
export const monthName = (m: number) => MESES[m]
export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (iso: string, n: number) => {
  const d = parseDate(iso)
  d.setDate(d.getDate() + n)
  return toIso(d)
}
export const fmtDate = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—')
/** 27/10/2026 (terça-feira) */
export const fmtDateWd = (iso: string) => (iso ? `${fmtDate(iso)} (${fmtWeekday(iso)})` : '—')
export const fmtLong = (iso: string) => {
  if (!iso) return '—'
  const d = parseDate(iso)
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}
export const fmtWeekday = (iso: string) => DIAS[parseDate(iso).getDay()]
export const monthKey = (iso: string) => iso.slice(0, 7)
/** Últimos n meses (AAAA-MM), do mais antigo até o mês de hoje */
export const lastMonths = (n: number, from = TODAY) => {
  const [y, m] = from.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}
export const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  const n = MESES[m - 1]
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} de ${y}`
}
export const shortMonth = (key: string) => MESES[Number(key.split('-')[1]) - 1].slice(0, 3)

const U = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']
const ate999 = (n: number): string => {
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100)
  const r = n % 100
  const p: string[] = []
  if (c) p.push(C[c])
  if (r) {
    if (r < 20) p.push(U[r])
    else p.push(D[Math.floor(r / 10)] + (r % 10 ? ` e ${U[r % 10]}` : ''))
  }
  return p.join(' e ')
}
export const inteiro = (n: number): string => {
  if (n === 0) return 'zero'
  const parts: { t: string; v: number }[] = []
  const mi = Math.floor(n / 1e6)
  const mil = Math.floor((n % 1e6) / 1000)
  const r = n % 1000
  if (mi) parts.push({ t: mi === 1 ? 'um milhão' : `${ate999(mi)} milhões`, v: mi })
  if (mil) parts.push({ t: mil === 1 ? 'mil' : `${ate999(mil)} mil`, v: mil })
  if (r) parts.push({ t: ate999(r), v: r })
  return parts.reduce((acc, p, i) => {
    if (i === 0) return p.t
    const last = i === parts.length - 1
    return acc + (last && (p.v < 100 || p.v % 100 === 0) ? ' e ' : ', ') + p.t
  }, '')
}
export const extenso = (value: number) => {
  const cents = Math.round(value * 100)
  const reais = Math.floor(cents / 100)
  const cent = cents % 100
  const parts: string[] = []
  if (reais) parts.push(`${inteiro(reais)} ${reais === 1 ? 'real' : reais >= 1e6 && reais % 1e6 === 0 ? 'de reais' : 'reais'}`)
  if (cent) parts.push(`${inteiro(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`)
  return parts.length ? parts.join(' e ') : 'zero real'
}

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const hoursBetween = (a: string, b: string) => {
  let d = toMin(b) - toMin(a)
  if (d < 0) d += 1440
  return d / 60
}
export const fmtH = (h: number) => {
  const total = Math.round(h * 60)
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`
}

const AUTO_PRINT = `<script>(function w(n){if(window.__pronto||n>60){setTimeout(function(){window.print()},300)}else setTimeout(function(){w(n+1)},100)})(0)</script>`

export function printHtml(html: string): Promise<void> {
  toast('Abrindo o PDF. Em “Destino”, escolha Salvar como PDF.', 'info')
  // No celular a impressão de um iframe escondido costuma sair errada: abre o documento numa aba própria
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  if (touch) {
    try {
      const url = URL.createObjectURL(new Blob([html.replace('</body>', `${AUTO_PRINT}</body>`)], { type: 'text/html' }))
      const w = window.open(url, '_blank')
      if (w) {
        setTimeout(() => URL.revokeObjectURL(url), 60000)
        return Promise.resolve()
      }
      URL.revokeObjectURL(url)
    } catch { /* segue para o iframe */ }
  }
  return new Promise((resolve) => {
    const f = document.createElement('iframe')
    // Fora da tela, mas com tamanho real, para a paginação medir igual à prévia
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;'
    f.srcdoc = html
    f.onload = () => {
      const w = f.contentWindow as (Window & { __pronto?: boolean }) | null
      const start = Date.now()
      const go = () => {
        if (w && !w.__pronto && Date.now() - start < 4000) return void setTimeout(go, 100)
        w?.focus()
        w?.print()
        setTimeout(() => f.remove(), 2000)
        resolve()
      }
      setTimeout(go, 100)
    }
    document.body.appendChild(f)
  })
}

/** Reduz a foto escolhida para caber no armazenamento do aparelho (JPEG, lado maior `max`px) */
export function fileToPhoto(file: File, max = 480): Promise<string> {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      ok(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('foto inválida')) }
    img.src = url
  })
}

type ClaudeHost = { use?: (n: string) => Promise<{ save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null> }
/** Salva um arquivo: dentro da prévia do Claude usa a confirmação de download; fora dela, um link comum */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  // Com a pasta de dados ligada, guarda também uma cópia lá (backups/ ou pdfs/)
  void saveToFolder(/\.pdf$/i.test(filename) ? 'pdfs' : 'backups', filename, data)
  const host = (window as unknown as { claude?: ClaudeHost }).claude
  if (host?.use) {
    const dl = await host.use('downloads').catch(() => null)
    if (dl) {
      try { await dl.save({ filename, data }); toast(`Arquivo baixado: ${filename}`); return true } catch { toast('Não consegui baixar o arquivo.', 'erro'); return false }
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  toast(`Arquivo baixado: ${filename}`)
  return true
}

/** Padrões dos documentos quando o campo fica em branco (v13) */
export const DEFAULT_PLACE = 'São Paulo - SP'
export const GUESTS_TBD = 'A definir'
export const placeOf = (p?: string) => (p ?? '').trim() || DEFAULT_PLACE
export const guestsOf = (n?: number) => (n && n > 0 ? `${n} pessoas` : GUESTS_TBD)
