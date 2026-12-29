// PDF como arquivo (v22): cada página A4 do documento vira uma imagem nítida e entra num PDF baixado direto,
// sem passar pelo diálogo de impressão. Os links (WhatsApp, e-mail) continuam clicáveis.
// As bibliotecas só são baixadas na primeira vez que alguém gera um PDF, então o app abre igual de rápido.
import { toast } from './toast'
import { printHtml } from './utils'

type Frame = Window & { __pronto?: boolean }

/** Todas as fontes do app em data: URI, uma vez. A biblioteca só embute a fonte do elemento raiz, e os títulos usam outra. */
let FONTS_CSS: Promise<string> | null = null
const fontsCss = () => (FONTS_CSS ??= (async () => {
  const base = new URL('/fonts/', location.origin)
  const css = await (await fetch(new URL('fonts.css', base))).text()
  const out: string[] = []
  for (const m of css.matchAll(/@font-face\s*\{[^}]*\}/g)) {
    const rule = m[0]; const u = /url\(['"]?([^'")]+)['"]?\)/.exec(rule)?.[1]
    if (!u) continue
    const buf = new Uint8Array(await (await fetch(new URL(u, base))).arrayBuffer())
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    out.push(rule.replace(/url\([^)]*\)/, `url(data:font/woff2;base64,${btoa(bin)})`))
  }
  return out.join('\n')
})().catch((e) => { FONTS_CSS = null; throw e }))

/** Nome de arquivo seguro, a partir do título do documento */
export const fileName = (t: string) => (t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'documento').replace(/ /g, '-')

async function render(html: string): Promise<{ pdf: Blob; pages: number }> {
  const [{ toCanvas, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  const f = document.createElement('iframe')
  // Fora da tela, mas com tamanho real: a paginação do documento mede igual à prévia
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;visibility:hidden'
  f.setAttribute('aria-hidden', 'true')
  document.body.appendChild(f)
  try {
    await new Promise<void>((ok, fail) => { f.onload = () => ok(); f.onerror = () => fail(new Error('frame')); f.srcdoc = html })
    const w = f.contentWindow as Frame
    const t0 = Date.now()
    while (!w.__pronto && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 80))
    await new Promise((r) => setTimeout(r, 150))
    const doc = f.contentDocument!
    const pages = [...doc.querySelectorAll<HTMLElement>('.page, .sheet')]
    if (!pages.length) throw new Error('sem páginas')
    let pdf: InstanceType<typeof jsPDF> | null = null
    // Fontes embutidas uma vez só; a primeira imagem é só um aquecimento (sem isso, as fontes de título podem sair trocadas)
    const fontEmbedCSS = await fontsCss().catch(() => getFontEmbedCSS(pages[0]).catch(() => ''))
    await toCanvas(pages[0], { pixelRatio: 0.1, fontEmbedCSS }).catch(() => null)
    await new Promise((r) => setTimeout(r, 200))
    for (const el of pages) {
      el.style.margin = '0'; el.style.boxShadow = 'none'
      const r = el.getBoundingClientRect()
      const land = r.width > r.height
      const canvas = await toCanvas(el, { pixelRatio: 2, backgroundColor: '#ffffff', fontEmbedCSS, width: Math.ceil(r.width), height: Math.ceil(r.height) })
      const W = land ? 297 : 210, H = land ? 210 : 297
      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: land ? 'l' : 'p', compress: true }); else pdf.addPage('a4', land ? 'l' : 'p')
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H, undefined, 'FAST')
      // Links clicáveis por cima da imagem
      const k = W / r.width
      el.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || ''
        if (!/^(https?:|mailto:|tel:)/.test(href)) return
        const b = a.getBoundingClientRect()
        if (b.width && b.height) pdf!.link((b.left - r.left) * k, (b.top - r.top) * k, b.width * k, b.height * k, { url: href })
      })
    }
    return { pdf: pdf!.output('blob'), pages: pages.length }
  } finally { f.remove() }
}

/** Gera o PDF e baixa o arquivo. Se algo falhar, abre a impressão do navegador (como era antes). */
export async function savePdf(html: string, title?: string): Promise<void> {
  const name = fileName(title || /<title>([^<]*)<\/title>/i.exec(html)?.[1] || 'documento') + '.pdf'
  toast('Gerando o PDF…', 'info')
  try {
    const { pdf } = await render(html)
    const url = URL.createObjectURL(pdf)
    const a = document.createElement('a')
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    toast(`PDF salvo: ${name}`, 'ok')
  } catch (e) {
    console.warn('PDF direto falhou, usando a impressão', e)
    toast('Não consegui gerar o arquivo agora. Abrindo a impressão, escolha Salvar como PDF.', 'info')
    await printHtml(html)
  }
}

/** Só imprime (diálogo do navegador) */
export const printDoc = (html: string) => printHtml(html)
