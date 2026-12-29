import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'

/** Valor usado para ordenar uma coluna. Texto, número ou vazio (vazio sempre fica no fim). */
export type SortVal = string | number | null | undefined
type Dir = 'asc' | 'desc'

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const cmp = (a: SortVal, b: SortVal) => {
  const ea = a == null || a === '', eb = b == null || b === ''
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

/**
 * Ordenação por clique no cabeçalho (v23).
 * - `getters[i]` devolve o valor da coluna i; use `null` para uma coluna que não ordena (ex.: ações).
 * - 1º clique: crescente. 2º: decrescente. 3º: volta à ordem original.
 * - `th(i, 'Nome', 'th text-right')` desenha o título clicável da coluna.
 */
export function useSort<T>(rows: T[], getters: (((r: T) => SortVal) | null)[], initial?: { col: number; dir: Dir }) {
  const [sort, setSort] = useState<{ col: number; dir: Dir } | null>(initial ?? null)
  const g = sort ? getters[sort.col] : null
  const sorted = sort && g
    ? rows.map((r, i) => ({ r, i })).sort((x, y) => (cmp(g(x.r), g(y.r)) * (sort.dir === 'asc' ? 1 : -1)) || x.i - y.i).map((x) => x.r)
    : rows
  const toggle = (i: number) => setSort((s) => (!s || s.col !== i ? { col: i, dir: 'asc' } : s.dir === 'asc' ? { col: i, dir: 'desc' } : null))
  const th = (i: number, label: ReactNode, className = 'th') => {
    if (!getters[i]) return <th className={className}>{label}</th>
    const on = sort?.col === i
    const right = /\btext-right\b/.test(className)
    const Icon = !on ? ChevronsUpDown : sort!.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th className={className} aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" onClick={() => toggle(i)} title="Clique para ordenar" className={`inline-flex items-center gap-1 cursor-pointer select-none hover:underline underline-offset-2 ${right ? 'flex-row-reverse' : ''}`}>
          <span>{label}</span><Icon size={12} className={on ? 'opacity-100' : 'opacity-40'} aria-hidden />
        </button>
      </th>
    )
  }
  return { sorted, th, sort }
}
