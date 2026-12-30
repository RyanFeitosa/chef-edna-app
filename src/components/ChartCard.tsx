// Cartão de gráfico que se expande: ao clicar, abre uma visão maior com a tabela dos dados
// de origem e, quando faz sentido, um botão para ir à aba correspondente.
import { Fragment, useState, type ReactNode } from 'react'
import { ArrowRight, Maximize2 } from 'lucide-react'
import { Modal } from '@/components/ui'
import { useAdminNav, type Intent } from '@/admin/nav'
import { useSort } from '@/lib/sort'

/** Valor para ordenar uma célula: números e textos como "R$ 1.234,56" ou "35%" viram número; o resto fica texto */
const sortValue = (c: string | number | undefined): string | number => {
  if (typeof c === 'number') return c
  const s = String(c ?? '').trim()
  const m = /^([−-])?\s*(R\$)?\s*([−-])?\s*(\d{1,3}(?:\.\d{3})*|\d+)(,\d+)?\s*%?$/.exec(s)
  if (!m) return s
  const n = Number(`${m[4].replace(/\./g, '')}${(m[5] ?? '').replace(',', '.')}`)
  return m[1] || m[3] ? -n : n
}

export interface ChartTable { head: string[]; rows: (string | number)[][]; foot?: (string | number)[] }

export function ChartCard({ title, sub, titleClass = 'font-display text-[1.1rem] leading-snug', className = '', table, go, children }: {
  title: string
  /** Linha pequena abaixo do título (período, tipo de gráfico) */
  sub?: string
  titleClass?: string
  className?: string
  /** Dados de onde o gráfico é gerado */
  table: ChartTable
  /** Aba para onde o botão leva (omita quando o gráfico já está na própria aba) */
  go?: { label: string; page: string; intent?: Intent }
  /** `big` é verdadeiro na visão ampliada: use gráficos mais altos */
  children: (big: boolean) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const nav = useAdminNav()
  const tSort = useSort(table.rows, table.head.map((_, j) => (r: (string | number)[]) => sortValue(r[j])))
  return (
    <>
      <section className={`card p-5 sm:p-6 flex flex-col min-w-0 relative group cursor-zoom-in transition-shadow hover:shadow-md ${className}`} onClick={() => setOpen(true)}>
        <div className="flex items-start gap-3 mb-4">
          <div className="min-w-0 flex-1">
            <h2 className={titleClass}>{title}</h2>
            {sub && <p className="text-xs text-ink-soft mt-0.5">{sub}</p>}
          </div>
          <button type="button" className="shrink-0 w-8 h-8 grid place-items-center rounded-full border border-line text-ink-soft group-hover:text-ink hover:!text-wine" aria-label={`Ampliar o gráfico: ${title}`} title="Ampliar e ver os dados" onClick={(e) => { e.stopPropagation(); setOpen(true) }}>
            <Maximize2 size={14} />
          </button>
        </div>
        <div className="flex-1 flex flex-col min-h-0 min-w-0">{children(false)}</div>
      </section>
      {open && (
        <Modal wide title={title} onClose={() => setOpen(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Fechar</button>
            {go && nav && <button className="btn btn-primary" onClick={() => { setOpen(false); nav.go(go.page, go.intent) }}>{go.label} <ArrowRight size={16} /></button>}
          </>}>
          <div className="space-y-5">
            <div className="flex flex-col min-h-[22rem]">{children(true)}</div>
            <div>
              <p className="eyebrow mb-2">Dados do gráfico</p>
              {table.rows.length ? (
                <div className="overflow-x-auto rounded-2xl border border-line">
                  <table className="w-full text-sm">
                    <thead><tr>{table.head.map((h, i) => <Fragment key={h}>{tSort.th(i, h, `th !rounded-none ${i ? 'text-right' : ''}`)}</Fragment>)}</tr></thead>
                    <tbody>
                      {tSort.sorted.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-3 py-2 ${j ? 'text-right tabular-nums whitespace-nowrap' : ''}`}>{c}</td>)}</tr>)}
                    </tbody>
                    {table.foot && <tfoot><tr className="border-t border-line bg-cream-2 font-semibold">{table.foot.map((c, j) => <td key={j} className={`px-3 py-2 ${j ? 'text-right tabular-nums whitespace-nowrap' : ''}`}>{c}</td>)}</tr></tfoot>}
                  </table>
                </div>
              ) : <p className="text-sm text-ink-soft">Sem dados para mostrar.</p>}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
