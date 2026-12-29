// Leitura do texto de arquivos .docx e .pdf (v16). Tudo roda no aparelho: nada é enviado para a internet.
import { unzipSync } from 'fflate'

const unent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&')

/** Parágrafos do Word, na ordem do documento (inclui o que está dentro de tabelas e caixas de texto) */
export function docxLines(data: Uint8Array): string[] {
  const files = unzipSync(data, { filter: (f) => f.name === 'word/document.xml' })
  const xml = new TextDecoder('utf-8').decode(files['word/document.xml'])
  if (!xml) throw new Error('Não é um arquivo Word válido (sem word/document.xml).')
  const out: string[] = []
  for (const p of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []) {
    let t = ''
    for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br[^>]*\/>/g)) t += m[1] !== undefined ? m[1] : ' '
    out.push(unent(t))
  }
  return out
}

/** Linhas de um PDF (melhor esforço): junta os pedaços de texto que estão na mesma altura */
export async function pdfLines(data: Uint8Array): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise
  const out: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const tc = await page.getTextContent()
    const items = tc.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number } => 'str' in i && !!i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }))
    // 1) linhas por altura; pedaços separados por um vão grande viram "segmentos"
    const rows: { y: number; it: typeof items }[] = []
    for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const r = rows.find((r) => Math.abs(r.y - it.y) < 3)
      if (r) r.it.push(it); else rows.push({ y: it.y, it: [it] })
    }
    const segs: { x: number; y: number; t: string }[] = []
    for (const r of rows.sort((a, b) => b.y - a.y)) {
      r.it.sort((a, b) => a.x - b.x)
      let line = ''
      let x0 = 0
      let end = -1e9
      for (const it of r.it) {
        if (line && it.x - end > 18) { segs.push({ x: x0, y: r.y, t: line.trim() }); line = '' }
        else if (line && it.x - end > 1.5 && !line.endsWith(' ') && !it.s.startsWith(' ')) line += ' '
        if (!line) x0 = it.x
        line += it.s
        end = it.x + it.w
      }
      if (line.trim()) segs.push({ x: x0, y: r.y, t: line.trim() })
    }
    // 2) duas colunas (coluna lateral + cardápio): se houver um vão claro no início dos segmentos, lê a coluna da esquerda e depois a da direita
    const pw = page.view[2] - page.view[0]
    const xs = [...new Set(segs.map((g) => Math.round(g.x)))].filter((x) => x > pw * 0.2 && x < pw * 0.65).sort((a, b) => a - b)
    let cut = 0
    let gap = 0
    for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; cut = (xs[i] + xs[i - 1]) / 2 }
    const left = cut ? segs.filter((g) => g.x < cut) : segs
    const right = cut ? segs.filter((g) => g.x >= cut) : []
    const two = cut && gap > 25 && left.length >= 3 && right.length >= 3
    for (const g of two ? [...left, ...right] : segs) out.push(g.t)
  }
  return out
}

export async function fileLines(file: File): Promise<string[]> {
  const data = new Uint8Array(await file.arrayBuffer())
  if (/\.pdf$/i.test(file.name)) return pdfLines(data)
  if (/\.docx$/i.test(file.name)) return docxLines(data)
  if (/\.doc$/i.test(file.name)) throw new Error('Arquivo .doc antigo: abra no Word e salve como .docx ou PDF.')
  throw new Error('Formato não reconhecido. Use arquivos .docx ou .pdf.')
}
