// Editor de documentos na web, com barra de ferramentas parecida com a do Word.
// Abre o mesmo documento do PDF numa página editável: texto, formatação, posição dos blocos e fotos.
import LeaveConfirm from './LeaveConfirm'
import { useUnsavedGuard } from '@/lib/leaveGuard'
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AArrowDown, AArrowUp, AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowLeft, ArrowUp, Bold, CopyPlus, CornerLeftUp, Download, FileStack, ImagePlus, Italic, LayoutTemplate, List, ListOrdered, Minus, PaintBucket, Plus, Printer, Redo2, RotateCcw, Save, Strikethrough, Trash2, Type, Underline, Undo2, ZoomIn, ZoomOut, Image as ImageIcon } from 'lucide-react'
import { photoMax } from '@/lib/photo'
import { fileToPhoto, printHtml } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import { toast } from '@/lib/toast'
import { packAssets } from '@/lib/paged'

type Win = Window & { __pronto?: boolean }

/** Estilos só da edição: aparecem no editor e são tirados ao salvar */
const EDIT_CSS = `
html{background:#ece6e7}
body{outline:none;caret-color:#8a1a24;cursor:text}
.__sel{outline:2px solid #8a1a24!important;outline-offset:2px;border-radius:2px}
img{cursor:pointer}
img.__sel{outline-offset:-2px}
#__h{position:absolute;z-index:99999;display:none;align-items:center;gap:4px;background:#8a1a24;color:#fff;font:600 11px/1 system-ui,sans-serif;padding:5px 8px 5px 6px;border-radius:7px 7px 7px 0;cursor:grab;user-select:none;-webkit-user-select:none;box-shadow:0 2px 8px rgba(0,0,0,.25);touch-action:none}
#__h:active{cursor:grabbing}
.__drag{opacity:.55}
::selection{background:#f3c9ce}
#__r{position:absolute;z-index:99999;display:none;width:16px;height:16px;background:#8a1a24;border:2px solid #fff;border-radius:4px;cursor:nwse-resize;box-shadow:0 1px 6px rgba(0,0,0,.35);touch-action:none}
.shp{cursor:pointer}
`
const MOVABLE = 'main,.body,.bottom,.parties,.flow,.row2,.mcols,.photos,.side,.egrid,.check,.items,.obs,.steps,.iv-list,.csigs,.menu3,.cmenu,tbody,.cols,.pmenu'
/** Tamanho mínimo da letra nos documentos (pt). Menos que isso mostra aviso. */
const MIN_PT = 11
const STEPS = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48]
const SIZES = [11, 12, 14, 16, 18, 20, 24, 28, 32, 40]
const MM = 96 / 25.4
const pxToPt = (px: number) => Math.round(px * 0.75 * 10) / 10
const mm = (px: number) => `${Math.round(px / MM * 10) / 10}mm`
const ACC = 'var(--vinho,var(--c,#8A1A24))'
const H_STYLE = `font-family:Fraunces,Georgia,serif;font-weight:600;color:${ACC};margin:5mm 0 2.6mm;padding-bottom:1.4mm;border-bottom:.35mm solid #e8dcdf;line-height:1.15`
const P_STYLE = 'margin:0 0 2.4mm;font-size:11pt;line-height:1.45;text-align:justify'
/** Blocos que o botão “Inserir” cria. Estilos ficam no próprio bloco para valer em qualquer documento. */
const INSERTS: Record<string, string> = {
  secao: `<div class="ins"><h2 class="h2" data-u="1" style="${H_STYLE};font-size:14pt">Nova seção</h2><p class="para" data-u="1" style="${P_STYLE}">Escreva aqui o texto desta seção.</p></div>`,
  titulo: `<h2 class="h2 ins" data-u="1" style="${H_STYLE};font-size:18pt">Novo título</h2>`,
  texto: `<p class="para ins" data-u="1" style="${P_STYLE}">Novo texto. Clique aqui para editar.</p>`,
  retangulo: `<div class="shp ins" data-shape="rect" style="width:70mm;height:30mm;max-width:100%;margin:3mm auto;background:#f3c9ce;border:.4mm solid #8a1a24;border-radius:2mm"></div>`,
  circulo: `<div class="shp ins" data-shape="circle" style="width:35mm;height:35mm;max-width:100%;margin:3mm auto;background:#f3c9ce;border:.4mm solid #8a1a24;border-radius:50%"></div>`,
  linha: `<div class="shp ins" data-shape="line" style="width:100%;height:0;margin:4mm 0;border-top:.6mm solid #8a1a24"></div>`,
  caixa: `<div class="shp ins" data-shape="box" style="max-width:100%;margin:3mm 0;padding:4mm 5mm;background:#f6eff0;border-left:1.2mm solid #8a1a24;border-radius:2mm"><p data-u="1" style="margin:0;font-size:11pt;line-height:1.45">Texto em destaque. Clique para editar.</p></div>`,
}

const pagesOf = (d: Document) => Array.from(d.querySelectorAll<HTMLElement>('.page'))
/** Onde fica o conteúdo da folha: a coluna do texto, o miolo (recibo) ou o corpo */
const containerOf = (page: Element) => (page.querySelector('.flow') || page.querySelector('main') || page.querySelector('.body')) as HTMLElement | null
const footLimit = (page: HTMLElement) => {
  const ft = page.querySelector('footer,.ft') as HTMLElement | null
  return ft ? ft.getBoundingClientRect().top : page.getBoundingClientRect().bottom
}
function numberPages(d: Document) {
  const all = pagesOf(d)
  all.forEach((p, i) => { const n = p.querySelector('.pn'); if (n) n.textContent = `${i + 1} de ${all.length}` })
}
/** Margem de segurança até o rodapé de cada folha, medida ao abrir (no máx. 10 mm) */
function measureGaps(d: Document, gaps: WeakMap<Element, number>) {
  pagesOf(d).forEach((p) => {
    const c = containerOf(p)
    if (!c) return
    const bottoms = Array.from(c.children).map((x) => (x as HTMLElement).getBoundingClientRect().bottom)
    const slack = footLimit(p) - (bottoms.length ? Math.max(...bottoms) : 0)
    gaps.set(p, Math.max(2 * MM, Math.min(10 * MM, slack)))
  })
}
/** Auto layout: o que passar da margem do rodapé vai para a próxima página (cria uma se precisar). Devolve quantos blocos mudaram de página. */
function relayout(d: Document, gaps: WeakMap<Element, number>): number {
  let moved = 0
  for (let i = 0; i < pagesOf(d).length && i < 40; i++) {
    const page = pagesOf(d)[i]
    const c = containerOf(page)
    if (!c) continue
    const gap = gaps.get(page) ?? 10 * MM
    const over = () => Array.from(c.children).some((x) => (x as HTMLElement).getBoundingClientRect().bottom > footLimit(page) - gap + 1)
    let guard = 0
    while (c.children.length > 1 && over() && guard++ < 200) {
      let next = pagesOf(d)[i + 1]
      const hd = page.querySelector('.hd,header')?.innerHTML
      const cont = !!next && !!hd && next.querySelector('.hd,header')?.innerHTML === hd && !!containerOf(next)
      if (!cont) {
        next = page.cloneNode(true) as HTMLElement
        next.setAttribute('data-cont', '1')
        next.querySelectorAll('.only-first').forEach((e) => e.remove())
        const nc = containerOf(next)!
        nc.innerHTML = ''
        page.after(next)
        gaps.set(next, 10 * MM)
      }
      const nc = containerOf(next)!
      nc.insertBefore(c.lastElementChild!, nc.firstChild)
      moved++
      while (c.children.length > 1 && c.lastElementChild!.classList.contains('keep')) { nc.insertBefore(c.lastElementChild!, nc.firstChild); moved++ }
    }
  }
  // folhas de continuação que ficaram vazias saem
  pagesOf(d).forEach((p) => { const c = containerOf(p); if (c && !c.children.length && p.hasAttribute('data-cont') && pagesOf(d).length > 1) p.remove() })
  numberPages(d)
  return moved
}
/** Arruma o que foi mexido à mão: tira blocos vazios, larguras e margens soltas, e mantém imagens e formas dentro da folha */
function normalize(d: Document) {
  d.querySelectorAll('font').forEach((f) => { const sp = d.createElement('span'); sp.innerHTML = f.innerHTML; f.replaceWith(sp) })
  let n = 0
  pagesOf(d).forEach((p) => {
    const c = containerOf(p)
    if (!c) return
    Array.from(c.children).forEach((x) => {
      const el = x as HTMLElement
      if (el.classList.contains('shp') || el.tagName === 'IMG') { el.style.maxWidth = '100%'; if (el.tagName === 'IMG') el.style.height = 'auto'; return }
      const empty = !el.textContent?.trim() && !el.querySelector('img,svg,table,canvas,hr,input,.shp') && !el.matches('.photos,.egrid,.flow,main,header,footer') && Array.from(el.children).every((k) => k.tagName === 'BR')
      if (empty) { el.remove(); n++; return }
      ;['margin-left', 'margin-right', 'float', 'position', 'left', 'top', 'width', 'max-width'].forEach((k) => { if (el.style.getPropertyValue(k) && !el.querySelector('.shp')) { el.style.removeProperty(k); n++ } })
    })
  })
  return n
}
const blockOf = (el: Element | null, d: Document) => {
  let e = el as HTMLElement | null
  while (e && e !== d.body) { if (e.matches('p,li,h1,h2,h3,h4,td,th,blockquote,div')) return e; e = e.parentElement }
  return null
}
const FONTS: [string, string][] = [['Fraunces', 'Fraunces (títulos)'], ['Montserrat', 'Montserrat (texto)'], ['Jost', 'Jost'], ['Georgia', 'Georgia'], ['Arial', 'Arial'], ['Courier New', 'Courier New']]

/** Elemento que pode ser movido: filho direto de uma lista, coluna ou linha do documento */
function movableOf(start: Element | null, body: HTMLElement): HTMLElement | null {
  let el = start as HTMLElement | null
  while (el && el !== body && el.parentElement) {
    const p = el.parentElement
    if (el.matches?.('img')) return el
    if (el.classList?.contains('shp') && !p.closest('.shp')) return el
    if (p.matches(MOVABLE) || el.tagName === 'LI') return el
    el = p
  }
  return null
}

export interface WebEditorProps {
  html: string
  title: string
  onClose: () => void
  /** Guarda o documento editado (some o botão quando não passa) */
  onSave?: (html: string) => void
  /** Volta ao modelo automático */
  onReset?: () => void
  customized?: boolean
}

export function WebEditor({ html, title, onClose, onSave, onReset, customized }: WebEditorProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const sel = useRef<HTMLElement | null>(null)
  const hist = useRef<{ stack: string[]; at: number }>({ stack: [], at: -1 })
  const duplicateRef = useRef<() => void>(() => {})
  const idle = useRef<number | undefined>(undefined)
  const [ready, setReady] = useState(false)
  const [w, setW] = useState(860)
  const [h, setH] = useState(1200)
  const [hasSel, setHasSel] = useState(false)
  const [isImg, setIsImg] = useState(false)
  const [inPhotos, setInPhotos] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [arm, setArm] = useState<'close' | 'reset' | null>(null)
  const [, tick] = useState(0)
  const [auto, setAuto] = useState(true)
  const autoRef = useRef(true)
  const gaps = useRef(new WeakMap<Element, number>())
  const saved = useRef<Range | null>(null)
  const [pt, setPt] = useState<number | ''>('')
  const lastPt = useRef<number | ''>('')
  const [small, setSmall] = useState(0)
  const [resizable, setResizable] = useState(false)
  // Folha deitada (calendário do mês) é mais larga: 297 mm ≈ 1123 px
  const FW = /size:\s*A4\s+landscape/i.test(html) ? 1130 : 860
  const [zoom, setZoom] = useState(1)
  const scale = Math.min(1.25, w / FW) * zoom

  const win = () => frame.current?.contentWindow as Win | null
  const doc = () => frame.current?.contentDocument ?? null

  const measure = useCallback(() => {
    const d = doc()
    if (d?.documentElement) setH(Math.max(400, d.documentElement.scrollHeight))
  }, [])

  const snapshot = () => (doc()?.body.innerHTML ?? '').replace(/ ?__sel/g, '').replace(/ class=""/g, '')
  const pushHist = useCallback(() => {
    const s = snapshot()
    const hh = hist.current
    if (hh.stack[hh.at] === s) return
    hh.stack = [...hh.stack.slice(0, hh.at + 1), s].slice(-40)
    hh.at = hh.stack.length - 1
    setDirty(true)
    tick((n) => n + 1)
  }, [])
  const restore = (i: number) => {
    const d = doc()
    const hh = hist.current
    if (!d || i < 0 || i >= hh.stack.length) return
    hh.at = i
    d.body.innerHTML = hh.stack[i]
    select(null)
    measure()
    setDirty(true)
    tick((n) => n + 1)
  }
  const undo = () => { window.clearTimeout(idle.current); pushHist(); restore(hist.current.at - 1) }
  const redo = () => restore(hist.current.at + 1)

  const handle = () => doc()?.getElementById('__h') as HTMLElement | null
  const place = () => {
    const d = doc()
    const hd = handle()
    if (!d || !hd) return
    const el = sel.current
    const rh = d.getElementById('__r') as HTMLElement | null
    if (!el || !el.isConnected) { hd.style.display = 'none'; if (rh) rh.style.display = 'none'; return }
    const r = el.getBoundingClientRect()
    if (rh) {
      if (canResize(el)) { rh.style.display = 'block'; rh.style.left = `${r.right + d.defaultView!.scrollX - 9}px`; rh.style.top = `${r.bottom + d.defaultView!.scrollY - 9}px` } else rh.style.display = 'none'
    }
    hd.style.display = 'flex'
    hd.style.left = `${Math.max(2, r.left + d.defaultView!.scrollX)}px`
    hd.style.top = `${Math.max(2, r.top + d.defaultView!.scrollY - 22)}px`
  }
  const canResize = (el: HTMLElement) => !el.closest('.photos') && !el.matches('li,tr,tbody,thead,td,th,.page,main,.body,.flow')
  const select = (el: HTMLElement | null) => {
    const d = doc()
    d?.querySelectorAll('.__sel').forEach((x) => { x.classList.remove('__sel'); if (!x.getAttribute('class')) x.removeAttribute('class') })
    sel.current = el
    el?.classList.add('__sel')
    setHasSel(!!el)
    setIsImg(!!el && el.tagName === 'IMG')
    setInPhotos(!!el && !!el.closest('.photos'))
    setResizable(!!el && canResize(el))
    syncPt()
    place()
  }

  const syncPt = () => {
    const d = doc()
    const wn = win()
    if (!d || !wn) return
    const s0 = d.getSelection()
    const n = sel.current ?? s0?.anchorNode ?? null
    const el = n ? (n.nodeType === 1 ? (n as Element) : n.parentElement) : null
    if (!el || el === d.body) { setPt(''); return }
    const v = Math.round(pxToPt(parseFloat(wn.getComputedStyle(el).fontSize)) * 10) / 10
    lastPt.current = v
    setPt(v)
  }
  /** Conta trechos que o usuário deixou com letra menor que o mínimo */
  const scanSmall = () => {
    const d = doc()
    const wn = win()
    if (!d || !wn) return 0
    let n = 0
    d.querySelectorAll<HTMLElement>('[data-u]').forEach((e) => {
      if (e.closest('#__h,#__r') || !e.textContent?.trim()) return
      if (pxToPt(parseFloat(wn.getComputedStyle(e).fontSize)) < MIN_PT - 0.05) n++
    })
    setSmall(n)
    return n
  }
  /** Auto layout: manda para a próxima página o que chegou perto do rodapé */
  const layout = (quiet = true) => {
    const d = doc()
    if (!d) return 0
    const s0 = d.getSelection()
    const an = s0?.anchorNode
    const ao = s0?.anchorOffset ?? 0
    const n = relayout(d, gaps.current)
    if (n && an && an.isConnected && s0) { try { const r = d.createRange(); r.setStart(an, ao); r.collapse(true); s0.removeAllRanges(); s0.addRange(r) } catch { /* ignora */ } }
    if (n && !quiet) toast(`${n} bloco${n > 1 ? 's foram' : ' foi'} para a próxima página, para não encostar no rodapé`, 'info')
    measure(); place()
    return n
  }
  const autoLayout = () => {
    const d = doc()
    if (!d) return
    pushHist()
    const cleaned = normalize(d)
    const n = layout(true)
    pushHist(); scanSmall()
    toast(n || cleaned ? `Auto layout aplicado${cleaned ? ` (${cleaned} ajuste${cleaned > 1 ? 's' : ''} de espaçamento)` : ''}${n ? `, ${n} bloco${n > 1 ? 's' : ''} para a próxima página` : ''}` : 'Tudo já está no padrão e longe do rodapé', 'info')
  }

  /** Liga os eventos dentro da página editável */
  const setup = () => {
    const d = doc()
    const wn = win()
    if (!d || !wn) return
    const st = d.createElement('style')
    st.id = '__ed'
    st.textContent = EDIT_CSS
    d.head.appendChild(st)
    d.body.contentEditable = 'true'
    d.body.spellcheck = true
    try { d.execCommand('styleWithCSS', false, 'true') } catch { /* ignora */ }
    const hd = d.createElement('div')
    hd.id = '__h'
    hd.contentEditable = 'false'
    hd.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="2"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/><circle cx="15" cy="18" r="2"/></svg>Arrastar'
    d.documentElement.appendChild(hd)
    const rh = d.createElement('div')
    rh.id = '__r'
    rh.contentEditable = 'false'
    rh.title = 'Arraste para mudar o tamanho'
    d.documentElement.appendChild(rh)
    measureGaps(d, gaps.current)

    d.addEventListener('click', (e) => {
      const t = e.target as Element
      if (t.id === '__h' || t.closest?.('#__h')) return
      select(movableOf(t, d.body))
    })
    d.addEventListener('input', () => { window.clearTimeout(idle.current); idle.current = window.setTimeout(() => { if (autoRef.current) layout(false); pushHist(); measure(); place(); scanSmall() }, 600); setDirty(true) })
    d.addEventListener('selectionchange', () => {
      const s0 = d.getSelection()
      if (s0 && s0.rangeCount && s0.anchorNode && d.body.contains(s0.anchorNode)) { saved.current = s0.getRangeAt(0).cloneRange(); syncPt() }
    })
    // Arrastar o canto para mudar o tamanho da forma, imagem ou bloco selecionado
    rh.addEventListener('pointerdown', (e) => {
      const el = sel.current
      if (!el) return
      e.preventDefault()
      pushHist()
      const x0 = e.clientX
      const y0 = e.clientY
      const r0 = el.getBoundingClientRect()
      const maxW = (el.parentElement?.clientWidth ?? r0.width) || r0.width
      const shape = el.classList.contains('shp') && el.getAttribute('data-shape') !== 'line'
      const move = (ev: PointerEvent) => {
        const nw = Math.max(5 * MM, Math.min(maxW, r0.width + (ev.clientX - x0)))
        el.style.maxWidth = '100%'
        el.style.width = mm(nw)
        if (shape) el.style.height = mm(Math.max(5 * MM, r0.height + (ev.clientY - y0)))
        else if (el.tagName === 'IMG') el.style.height = 'auto'
        place()
      }
      const up = () => {
        d.removeEventListener('pointermove', move); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up)
        pushHist(); if (autoRef.current) layout(false); measure(); place()
      }
      d.addEventListener('pointermove', move)
      d.addEventListener('pointerup', up)
      d.addEventListener('pointercancel', up)
    })
    // Zoom do documento: Ctrl + roda do mouse e Ctrl + / Ctrl - / Ctrl 0
    const stepZoom = (dir: number) => setZoom((z) => Math.min(3, Math.max(0.5, +(z + dir * 0.1).toFixed(2))))
    d.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); stepZoom(e.deltaY < 0 ? 1 : -1) } }, { passive: false })
    d.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (k === '+' || k === '=')) { e.preventDefault(); stepZoom(1) }
      else if ((e.ctrlKey || e.metaKey) && (k === '-' || k === '_')) { e.preventDefault(); stepZoom(-1) }
      else if ((e.ctrlKey || e.metaKey) && k === '0') { e.preventDefault(); setZoom(1) }
      else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo() }
      else if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateRef.current() }
      else if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); document.getElementById('__save')?.click() }
    })
    d.addEventListener('paste', (e) => {
      // Cola só o texto, sem trazer cores e fontes de outros sites
      const t = e.clipboardData?.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      d.execCommand('insertText', false, t)
    })
    wn.addEventListener('resize', place)
    new ResizeObserver(() => { measure(); place() }).observe(d.body)

    // Arrastar o bloco selecionado para outro lugar da mesma lista ou coluna
    hd.addEventListener('pointerdown', (e) => {
      const el = sel.current
      if (!el) return
      e.preventDefault()
      pushHist()
      el.classList.add('__drag')
      hd.style.pointerEvents = 'none'
      const move = (ev: PointerEvent) => {
        const over = d.elementFromPoint(ev.clientX, ev.clientY)
        let t = over as HTMLElement | null
        while (t && t.parentElement !== el.parentElement) t = t.parentElement
        if (!t || t === el) return
        const r = t.getBoundingClientRect()
        const side = t.offsetWidth < (el.parentElement?.clientWidth ?? 0) * 0.7
        const before = side ? ev.clientX < r.left + r.width / 2 : ev.clientY < r.top + r.height / 2
        const prevTop = el.getBoundingClientRect().top
        if (before) t.before(el); else t.after(el)
        void prevTop
        place()
      }
      const up = () => {
        d.removeEventListener('pointermove', move)
        d.removeEventListener('pointerup', up)
        d.removeEventListener('pointercancel', up)
        el.classList.remove('__drag')
        if (!el.getAttribute('class')) el.removeAttribute('class')
        hd.style.pointerEvents = ''
        pushHist(); if (autoRef.current) layout(false); measure(); place()
      }
      d.addEventListener('pointermove', move)
      d.addEventListener('pointerup', up)
      d.addEventListener('pointercancel', up)
    })

    pushHist()
    setDirty(false)
    setReady(true)
    measure()
  }

  const onLoad = () => {
    let n = 0
    const wait = () => {
      const wn = win()
      if (!wn) return
      if (wn.__pronto || n++ > 80) setup()
      else setTimeout(wait, 60)
    }
    wait()
  }

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => { setW(el.clientWidth); place() })
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const run = (cmd: string, val?: string) => {
    const wn = win()
    const d = doc()
    if (!wn || !d) return
    wn.focus()
    d.execCommand(cmd, false, val)
    pushHist(); measure(); place()
  }
  /** Muda o tamanho da letra: do texto selecionado, do bloco selecionado ou do parágrafo onde está o cursor */
  const applyPt = (v: number) => {
    const d = doc()
    const wn = win()
    if (!d || !wn || !(v > 0)) return
    const n = Math.max(4, Math.min(120, Math.round(v * 10) / 10))
    lastPt.current = n
    wn.focus()
    const s0 = d.getSelection()
    if (saved.current && (!s0 || !s0.rangeCount || !d.body.contains(s0.anchorNode))) { s0?.removeAllRanges(); s0?.addRange(saved.current) }
    const s1 = d.getSelection()
    pushHist()
    if (s1 && s1.rangeCount && !s1.isCollapsed && d.body.contains(s1.anchorNode)) {
      // texto marcado: o navegador marca com <font size=7>, que trocamos pelo tamanho exato
      d.execCommand('styleWithCSS', false, 'false')
      d.execCommand('fontSize', false, '7')
      d.execCommand('styleWithCSS', false, 'true')
      d.querySelectorAll('font[size="7"]').forEach((f) => {
        const sp = d.createElement('span')
        sp.style.fontSize = `${n}pt`
        sp.setAttribute('data-u', '1')
        sp.innerHTML = (f as HTMLElement).innerHTML
        sp.querySelectorAll<HTMLElement>('[style*="font-size"]').forEach((x) => { x.style.fontSize = '' })
        f.replaceWith(sp)
      })
    } else {
      const el = sel.current && sel.current.tagName !== 'IMG' ? sel.current : blockOf(s1?.anchorNode?.nodeType === 1 ? (s1.anchorNode as Element) : s1?.anchorNode?.parentElement ?? null, d)
      if (!el) { toast('Clique no texto ou marque as palavras que quer mudar.', 'info'); return }
      const own = parseFloat(wn.getComputedStyle(el).fontSize) * 0.75 || n
      const ratio = n / own
      // blocos com vários textos (quadros, tabelas) mudam juntos, na mesma proporção
      const all = [el, ...Array.from(el.querySelectorAll<HTMLElement>('*'))].filter((x) => Array.from(x.childNodes).some((c) => c.nodeType === 3 && c.textContent?.trim()))
      const sizes = all.map((x) => parseFloat(wn.getComputedStyle(x).fontSize) * 0.75 * ratio)
      all.forEach((x, i) => { x.style.fontSize = `${Math.round(sizes[i] * 10) / 10}pt`; x.setAttribute('data-u', '1') })
      el.style.fontSize = `${n}pt`
      el.setAttribute('data-u', '1')
    }
    pushHist(); if (autoRef.current) layout(false)
    measure(); place(); syncPt()
    if (scanSmall() && n < MIN_PT) toast(`Atenção: o tamanho mínimo das letras nos documentos é ${MIN_PT} pt.`, 'erro')
  }
  const stepPt = (dir: -1 | 1) => {
    const cur = typeof pt === 'number' ? pt : 12
    const nx = dir > 0 ? STEPS.find((x) => x > cur + 0.05) : [...STEPS].reverse().find((x) => x < cur - 0.05)
    if (nx) applyPt(nx)
  }
  const fixSmall = () => {
    const d = doc()
    const wn = win()
    if (!d || !wn) return
    pushHist()
    d.querySelectorAll<HTMLElement>('[data-u]').forEach((e) => { if (e.textContent?.trim() && pxToPt(parseFloat(wn.getComputedStyle(e).fontSize)) < MIN_PT - 0.05) e.style.fontSize = `${MIN_PT}pt` })
    pushHist(); if (autoRef.current) layout(false)
    measure(); place(); syncPt(); scanSmall()
    toast(`Letras ajustadas para ${MIN_PT} pt`)
  }
  const step = (dir: -1 | 1) => {
    const el = sel.current
    if (!el) return
    const sib = dir < 0 ? el.previousElementSibling : el.nextElementSibling
    if (!sib) return toast(dir < 0 ? 'Já é o primeiro desta lista' : 'Já é o último desta lista', 'info')
    pushHist()
    if (dir < 0) sib.before(el); else sib.after(el)
    pushHist(); measure(); place()
    el.scrollIntoView({ block: 'nearest' })
  }
  const parent = () => {
    const d = doc()
    const el = sel.current
    if (!d || !el?.parentElement) return
    const up = movableOf(el.parentElement, d.body)
    if (up) select(up); else toast('Não há um grupo acima', 'info')
  }
  const caretBlock = () => {
    const d = doc()
    const a = d?.getSelection()?.anchorNode
    if (!d || !a) return null
    return movableOf(a.nodeType === 1 ? (a as Element) : a.parentElement, d.body)
  }
  /** Duplica o bloco selecionado (ou o do cursor): texto, título, imagem, forma… */
  const duplicate = () => {
    const el = sel.current ?? caretBlock()
    if (!el) return toast('Clique no bloco que quer duplicar.', 'info')
    if (el.closest('.photos')) return toast('As fotos da primeira folha têm lugar fixo. Duplique uma foto inserindo outra no meio do texto.', 'info')
    pushHist()
    const c = el.cloneNode(true) as HTMLElement
    c.classList.remove('__sel')
    el.after(c)
    select(c)
    if (autoRef.current) layout(false)
    pushHist(); measure(); place()
    toast('Bloco duplicado')
  }
  duplicateRef.current = duplicate
  /** Duplica o título e tudo o que vem abaixo dele até o próximo título */
  const duplicateSection = () => {
    const el = sel.current ?? caretBlock()
    if (!el) return toast('Clique no título da seção.', 'info')
    let head: Element | null = el
    while (head && !head.matches('.h2,h2,h3')) head = head.previousElementSibling
    if (!head) return toast('Não achei o título desta seção. Selecione o título e tente de novo.', 'info')
    pushHist()
    const group: HTMLElement[] = [head as HTMLElement]
    let n = head.nextElementSibling
    while (n && !n.matches('.h2,h2,h3')) { group.push(n as HTMLElement); n = n.nextElementSibling }
    let after: Element = group[group.length - 1]
    let first: HTMLElement | null = null
    group.forEach((g) => { const c = g.cloneNode(true) as HTMLElement; c.classList.remove('__sel'); after.after(c); after = c; first = first ?? c })
    select(first)
    if (autoRef.current) layout(false)
    pushHist(); measure(); place()
    toast('Seção duplicada')
  }
  const duplicatePage = () => {
    const d = doc()
    if (!d) return
    const el = sel.current ?? caretBlock()
    const page = (el?.closest('.page') ?? pagesOf(d)[0]) as HTMLElement | undefined
    if (!page) return toast('Este documento não tem folhas para duplicar.', 'info')
    pushHist()
    const c = page.cloneNode(true) as HTMLElement
    c.querySelectorAll('.__sel').forEach((x) => x.classList.remove('__sel'))
    c.removeAttribute('data-cont')
    page.after(c)
    gaps.current.set(c, gaps.current.get(page) ?? 10 * MM)
    numberPages(d)
    pushHist(); measure(); place()
    toast('Folha duplicada')
  }
  /** Coloca um bloco novo logo depois do bloco selecionado (ou do cursor), ou no fim da última folha */
  const insertBlock = (html: string) => {
    const d = doc()
    if (!d) return
    pushHist()
    const tmp = d.createElement('div')
    tmp.innerHTML = html
    const el = tmp.firstElementChild as HTMLElement
    let ref: Element | null = sel.current ?? caretBlock()
    while (ref && ref.parentElement && !ref.parentElement.matches('.flow,main,.body')) ref = ref.parentElement
    if (ref && ref.parentElement && ref.parentElement.matches('.flow,main,.body') && ref.parentElement !== d.body) ref.after(el)
    else {
      const pgs = pagesOf(d)
      const c = pgs.length ? containerOf(pgs[pgs.length - 1]) : null
      ;(c ?? d.body).appendChild(el)
    }
    select(el)
    if (autoRef.current) layout(false)
    pushHist(); measure(); place(); scanSmall()
    el.scrollIntoView({ block: 'nearest' })
  }
  const onInsert = (v: string) => {
    if (v === 'imagem') { file.current?.setAttribute('data-insert', '1'); file.current?.click(); return }
    if (INSERTS[v]) insertBlock(INSERTS[v])
  }
  const paint = (color: string) => {
    const el = sel.current
    if (!el) return
    pushHist()
    el.style.background = color
    pushHist()
  }
  const remove = () => {
    const el = sel.current
    if (!el) return
    pushHist()
    const next = (el.nextElementSibling ?? el.previousElementSibling) as HTMLElement | null
    el.remove()
    select(null)
    void next
    pushHist(); measure()
    toast('Bloco removido. Use Desfazer para trazer de volta.', 'info')
  }
  const size = (k: number) => {
    const el = sel.current
    if (!el) return
    if (el.closest('.photos')) return toast('As 4 fotos da primeira folha têm tamanho fixo. Para trocar, use “Trocar a foto selecionada”.', 'info')
    pushHist()
    const r = el.getBoundingClientRect()
    const parentW = el.parentElement?.getBoundingClientRect().width || r.width
    const f = (r.width + (k / 100) * parentW) / r.width
    const nw = Math.max(5 * MM, Math.min(parentW, r.width * f))
    el.style.maxWidth = '100%'
    el.style.width = mm(nw)
    if (el.tagName === 'IMG') el.style.height = 'auto'
    else if (el.classList.contains('shp') && el.getAttribute('data-shape') !== 'line') el.style.height = mm(Math.max(5 * MM, r.height * (nw / r.width)))
    pushHist(); if (autoRef.current) layout(false); measure(); place()
  }
  const pickPhoto = async (f: File | undefined, insert: boolean) => {
    if (!f) return
    try {
      const url = await fileToPhoto(f, photoMax(1200))
      const d = doc()
      if (!d) return
      pushHist()
      if (insert || !sel.current || sel.current.tagName !== 'IMG') {
        insertBlock(`<img class="ins" src="${url}" alt="" style="max-width:100%;width:60%;height:auto;display:block;margin:3mm auto">`)
        toast('Foto inserida')
        return
      } else {
        ;(sel.current as HTMLImageElement).src = url
        toast('Foto trocada')
      }
      pushHist(); measure(); place()
    } catch { toast('Não consegui abrir essa foto.', 'erro') }
  }
  const serialize = () => {
    const d = doc()
    if (!d) return html
    const c = d.documentElement.cloneNode(true) as HTMLElement
    c.querySelector('#__h')?.remove()
    c.querySelector('#__r')?.remove()
    c.querySelector('#__ed')?.remove()
    c.querySelectorAll('.__sel,.__drag').forEach((x) => { x.classList.remove('__sel', '__drag'); if (!x.getAttribute('class')) x.removeAttribute('class') })
    c.querySelector('body')?.removeAttribute('contenteditable')
    c.querySelector('body')?.removeAttribute('spellcheck')
    return '<!doctype html>' + c.outerHTML
  }
  const save = () => {
    if (scanSmall()) toast(`Há letras menores que ${MIN_PT} pt neste documento. Use “Corrigir” no aviso vermelho para ajustar.`, 'erro')
    onSave?.(packAssets(serialize())); setDirty(false); toast('Documento salvo')
  }
  const pdf = async () => { await savePdf(serialize(), title) }
  const printIt = async () => { await printHtml(serialize()) }
  useUnsavedGuard(dirty && !!onSave, () => { save(); return true })

  const Btn = ({ onClick, children, label, active, disabled }: { onClick: () => void; children: ReactNode; label: string; active?: boolean; disabled?: boolean }) => (
    <button type="button" title={label} aria-label={label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`h-9 min-w-9 px-2 grid place-items-center rounded-lg text-ink hover:bg-wine-50 disabled:opacity-35 disabled:hover:bg-transparent ${active ? 'bg-wine-50 text-wine' : ''}`}>{children}</button>
  )
  const Sep = () => <span className="w-px h-6 bg-line mx-1 shrink-0" aria-hidden />
  const hh = hist.current
  const canUndo = ready && hh.at > 0
  const canRedo = ready && hh.at < hh.stack.length - 1
  const src = useMemo(() => html, [html])
  autoRef.current = auto

  return createPortal(
    <div className="fixed inset-0 z-[300] bg-cream flex flex-col" role="dialog" aria-label={`Editor: ${title}`}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-line bg-white">
        <button className="btn btn-ghost btn-sm" onClick={() => (dirty && onSave ? setArm('close') : onClose())}><ArrowLeft size={16} /> Voltar</button>
        {arm === 'close' && <LeaveConfirm onStay={() => setArm(null)} onLeave={onClose} onSave={() => { save(); onClose() }} />}
        <span className="font-display text-lg truncate min-w-0 flex-1">{title}{dirty && onSave ? <span className="text-xs text-ink-soft font-sans"> · não salvo</span> : null}</span>
        {onReset && customized && (arm === 'reset'
          ? <button className="btn btn-danger btn-sm" onClick={() => { onReset(); onClose() }}>Confirmar: voltar ao modelo</button>
          : <button className="btn btn-ghost btn-sm" onClick={() => setArm('reset')}><RotateCcw size={15} /> Voltar ao modelo</button>)}
        <span className="inline-flex items-center gap-0.5" role="group" aria-label="Zoom">
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))} disabled={zoom <= 0.5} aria-label="Diminuir o zoom" title="Diminuir o zoom (Ctrl -)"><ZoomOut size={16} /></button>
          <button className="btn btn-ghost btn-sm min-w-16 tabular-nums" onClick={() => setZoom(1)} title="Voltar a ajustar à largura (Ctrl 0)">{zoom === 1 ? "Ajustado" : `${Math.round(zoom * 100)}%`}</button>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))} disabled={zoom >= 3} aria-label="Aumentar o zoom" title="Aumentar o zoom (Ctrl + ou Ctrl e roda do mouse)"><ZoomIn size={16} /></button>
        </span>
        <span className="hidden sm:block w-px h-6 bg-line" aria-hidden />
        <button className="btn btn-ghost btn-sm" onClick={printIt} title="Abre a impressão do navegador"><Printer size={15} /> Imprimir</button>
        <button className="btn btn-outline btn-sm" onClick={pdf}><Download size={15} /> Baixar PDF</button>
        {onSave && <button id="__save" className="btn btn-primary btn-sm" onClick={save}><Save size={15} /> Salvar</button>}
      </div>

      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-line bg-white overflow-x-auto" role="toolbar" aria-label="Formatação">
        <Btn label="Desfazer (Ctrl+Z)" onClick={undo} disabled={!canUndo}><Undo2 size={17} /></Btn>
        <Btn label="Refazer (Ctrl+Y)" onClick={redo} disabled={!canRedo}><Redo2 size={17} /></Btn>
        <Sep />
        <select aria-label="Fonte" className="h-9 rounded-lg border border-line bg-white text-sm px-2 max-w-[9.5rem]" defaultValue="" onChange={(e) => { if (e.target.value) run('fontName', e.target.value); e.target.value = '' }}>
          <option value="" disabled>Fonte</option>
          {FONTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Btn label="Diminuir a letra" onClick={() => stepPt(-1)}><AArrowDown size={18} /></Btn>
        <input aria-label="Tamanho da letra em pt" title={`Tamanho da letra (pt). Mínimo ${MIN_PT}`} type="number" min={4} max={120} step={0.5} list="__sizes" value={pt} placeholder="pt"
          onChange={(e) => setPt(e.target.value === '' ? '' : +e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (typeof pt === 'number' && pt !== lastPt.current) applyPt(pt) } }} onBlur={() => { if (typeof pt === 'number' && pt !== lastPt.current) applyPt(pt) }}
          className={`h-9 w-[4.6rem] rounded-lg border bg-white text-sm px-2 text-center ${typeof pt === 'number' && pt < MIN_PT ? 'border-[var(--danger)] text-[var(--danger)]' : 'border-line'}`} />
        <datalist id="__sizes">{SIZES.map((n) => <option key={n} value={n} />)}</datalist>
        <Btn label="Aumentar a letra" onClick={() => stepPt(1)}><AArrowUp size={18} /></Btn>
        <Sep />
        <Btn label="Negrito (Ctrl+B)" onClick={() => run('bold')}><Bold size={17} /></Btn>
        <Btn label="Itálico (Ctrl+I)" onClick={() => run('italic')}><Italic size={17} /></Btn>
        <Btn label="Sublinhado (Ctrl+U)" onClick={() => run('underline')}><Underline size={17} /></Btn>
        <Btn label="Tachado" onClick={() => run('strikeThrough')}><Strikethrough size={17} /></Btn>
        <label className="h-9 px-2 grid place-items-center rounded-lg hover:bg-wine-50 cursor-pointer relative" title="Cor da letra">
          <Type size={17} /><input type="color" aria-label="Cor da letra" defaultValue="#8a1a24" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => run('foreColor', e.target.value)} />
          <span className="absolute left-2 right-2 bottom-1 h-[3px] rounded bg-wine" />
        </label>
        <label className="h-9 px-2 grid place-items-center rounded-lg hover:bg-wine-50 cursor-pointer relative text-xs font-bold" title="Cor de destaque (marca-texto)">
          <span className="px-1 rounded bg-[#f3c9ce]">ab</span><input type="color" aria-label="Cor de destaque" defaultValue="#f3c9ce" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => run('hiliteColor', e.target.value)} />
        </label>
        <Sep />
        <Btn label="Alinhar à esquerda" onClick={() => run('justifyLeft')}><AlignLeft size={17} /></Btn>
        <Btn label="Centralizar" onClick={() => run('justifyCenter')}><AlignCenter size={17} /></Btn>
        <Btn label="Alinhar à direita" onClick={() => run('justifyRight')}><AlignRight size={17} /></Btn>
        <Btn label="Justificar" onClick={() => run('justifyFull')}><AlignJustify size={17} /></Btn>
        <Btn label="Lista com marcadores" onClick={() => run('insertUnorderedList')}><List size={17} /></Btn>
        <Btn label="Lista numerada" onClick={() => run('insertOrderedList')}><ListOrdered size={17} /></Btn>
        <Sep />
        <select aria-label="Inserir" className="h-9 rounded-lg border border-line bg-white text-sm px-2 max-w-[8.5rem]" defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = ''; if (v) onInsert(v) }}>
          <option value="" disabled>+ Inserir…</option>
          <option value="secao">Seção (título + texto)</option>
          <option value="titulo">Título</option>
          <option value="texto">Texto</option>
          <option value="imagem">Imagem…</option>
          <option value="retangulo">Forma: retângulo</option>
          <option value="circulo">Forma: círculo</option>
          <option value="linha">Forma: linha</option>
          <option value="caixa">Caixa de destaque</option>
        </select>
        <Btn label="Inserir imagem" onClick={() => { file.current?.setAttribute('data-insert', '1'); file.current?.click() }}><ImagePlus size={17} /></Btn>
        <Btn label="Trocar a foto selecionada" onClick={() => { file.current?.removeAttribute('data-insert'); file.current?.click() }} disabled={!isImg}><ImageIcon size={17} /></Btn>
        <Btn label="Reduzir o tamanho do bloco, imagem ou forma" onClick={() => size(-10)} disabled={!resizable}><Minus size={17} /></Btn>
        <Btn label="Aumentar o tamanho do bloco, imagem ou forma" onClick={() => size(10)} disabled={!resizable}><Plus size={17} /></Btn>
        <label className={`h-9 px-2 grid place-items-center rounded-lg cursor-pointer relative ${hasSel ? 'hover:bg-wine-50' : 'opacity-35 pointer-events-none'}`} title="Cor de fundo do bloco ou forma selecionada">
          <PaintBucket size={17} /><input type="color" aria-label="Cor de fundo do bloco" defaultValue="#f3c9ce" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => paint(e.target.value)} />
        </label>
        <Sep />
        <span className="text-xs text-ink-soft px-1 hidden md:inline">Bloco:</span>
        <Btn label="Subir o bloco selecionado" onClick={() => step(-1)} disabled={!hasSel}><ArrowUp size={17} /></Btn>
        <Btn label="Descer o bloco selecionado" onClick={() => step(1)} disabled={!hasSel}><ArrowDown size={17} /></Btn>
        <Btn label="Selecionar o grupo (bloco acima)" onClick={parent} disabled={!hasSel}><CornerLeftUp size={17} /></Btn>
        <Btn label="Duplicar o bloco (Ctrl+D)" onClick={duplicate}><CopyPlus size={17} /></Btn>
        <Btn label="Duplicar a seção inteira (título e o que vem abaixo)" onClick={duplicateSection}><FileStack size={17} /></Btn>
        <Btn label="Duplicar a folha inteira" onClick={duplicatePage}><span className="text-[11px] font-bold leading-none">2×</span></Btn>
        <Btn label="Excluir o bloco" onClick={remove} disabled={!hasSel}><Trash2 size={17} /></Btn>
        <Sep />
        <Btn label="Auto layout: arruma o espaçamento e leva para a próxima página o que encosta no rodapé" onClick={autoLayout}><LayoutTemplate size={17} /></Btn>
        <label className="flex items-center gap-1 text-xs text-ink-soft px-1 cursor-pointer whitespace-nowrap" title="Quando ligado, tudo que chegar perto do rodapé vai sozinho para a próxima página">
          <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); autoRef.current = e.target.checked; if (e.target.checked) { layout(false); pushHist() } }} /> Auto layout
        </label>
      </div>
      {small > 0 && (
        <p role="alert" className="px-3 py-1.5 text-sm bg-[var(--danger-bg)] text-[var(--danger)] border-b border-[var(--danger-line)] flex flex-wrap items-center gap-2">
          <b>Atenção:</b> {small === 1 ? 'há 1 trecho' : `há ${small} trechos`} com letra menor que {MIN_PT} pt. O tamanho mínimo nos documentos é {MIN_PT} pt.
          <button type="button" className="btn btn-sm bg-wine text-white" onClick={fixSmall}>Corrigir para {MIN_PT} pt</button>
        </p>
      )}
      <p className="px-3 py-1 text-xs text-ink-soft bg-cream-2 border-b border-line">Clique no texto para editar. Clique num bloco, foto ou forma para selecioná-lo: arraste pela etiqueta <b>⠿ Arrastar</b> para mudar de lugar e pelo <b>quadrado do canto</b> para mudar o tamanho. Use <b>+ Inserir</b> para criar seção, título, texto, imagem e formas, e <b>Ctrl+D</b> para duplicar.</p>

      <div className="flex-1 overflow-auto bg-[var(--desk)]" ref={box}>
        <div style={{ width: FW * scale, height: h * scale, margin: '0 auto' }}>
          <iframe ref={frame} title="Editor do documento" srcDoc={src} onLoad={onLoad} scrolling="no" style={{ width: FW, height: h, border: 0, transform: `scale(${scale})`, transformOrigin: 'top left', background: 'transparent' }} />
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; const ins = e.target.getAttribute('data-insert') === '1'; e.target.value = ''; pickPhoto(f, ins) }} />
    </div>,
    document.body,
  )
}

/** Abre o editor a partir de qualquer botão: `open(html, título, opções)` e mostre `node` na tela */
export function useWebEditor() {
  const [st, setSt] = useState<(Omit<WebEditorProps, 'onClose'> & { key: number }) | null>(null)
  const open = useCallback((html: string, title: string, opts: Pick<WebEditorProps, 'onSave' | 'onReset' | 'customized'> = {}) => setSt({ html, title, key: Date.now(), ...opts }), [])
  const node = st ? <WebEditor {...st} key={st.key} onClose={() => setSt(null)} /> : null
  return { open, node }
}

/** Opções do editor para um documento salvo: guarda a edição no próprio documento (`custom`) */
export function docEditorOpts(
  d: { id: string; custom?: { cliente?: string; cozinha?: string }; customOff?: { cliente?: boolean; cozinha?: boolean } },
  variant: 'cliente' | 'cozinha',
  set: (fn: (db: import('@/lib/store').DB) => import('@/lib/store').DB, quiet?: boolean) => void,
) {
  const patch = (html?: string) => set((db) => ({ ...db, docs: db.docs.map((x) => (x.id === d.id ? { ...x, custom: { ...x.custom, [variant]: html }, customOff: { ...x.customOff, [variant]: false } } : x)) }), true)
  return { onSave: (html: string) => patch(html), onReset: () => { patch(undefined); toast('Documento voltou ao modelo automático', 'info') }, customized: !!d.custom?.[variant] }
}
