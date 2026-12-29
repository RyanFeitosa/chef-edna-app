import { useMemo, useRef, useState } from 'react'
import { useDB, type DB } from '@/lib/store'
import { phoneOf } from '@/lib/phone'
import { Input } from './ui'

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ')

/** Distância de edição entre duas palavras (para achar nomes digitados parecidos) */
function lev(a: string, b: string) {
  if (a === b) return 0
  const m = a.length, n = b.length
  if (!m || !n) return Math.max(m, n)
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}

/** Nota de parecença (0 = não parece) entre o que a Chef digitou e um nome já cadastrado */
export function nameScore(q: string, name: string) {
  const a = norm(q), b = norm(name)
  if (!a || !b) return 0
  if (a === b) return 100
  if (b.startsWith(a)) return 90
  if (b.includes(a)) return 80
  if (a.includes(b) && b.length >= 4) return 70
  const qt = a.split(' ').filter((t) => t.length > 1), nt = b.split(' ')
  if (!qt.length) return 0
  let hit = 0
  for (const t of qt) {
    if (nt.some((w) => w.startsWith(t) || (t.length >= 3 && w.includes(t)))) hit += 1
    else if (t.length >= 4 && nt.some((w) => lev(t, w.slice(0, t.length + 1)) <= 1 || lev(t, w) <= (t.length >= 6 ? 2 : 1))) hit += 0.8
  }
  const r = hit / qt.length
  return r >= 0.99 ? 60 : r >= 0.5 && qt.length > 1 ? 40 : qt.length === 1 && hit >= 0.8 ? 50 : 0
}

/** Todos os nomes de clientes já usados no sistema (fichas, eventos, documentos e pedidos), sem repetir */
export function knownClients(db: DB) {
  const map = new Map<string, string>()
  const add = (n?: string) => { const k = n ? norm(n) : ''; if (k && !map.has(k)) map.set(k, n!.trim()) }
  db.clients.forEach((c) => add(c.name))
  db.events.forEach((e) => add(e.client))
  db.docs.forEach((d) => !d.promo && add(d.client))
  db.orders.forEach((o) => add(o.name))
  return [...map.values()]
}

/** Campo de cliente com sugestão de nomes parecidos já cadastrados (v18) */
export default function ClientInput({ value, onChange, onPick, invalid, placeholder }: { value: string; onChange: (v: string) => void; onPick?: (name: string, phone: string) => void; invalid?: boolean; placeholder?: string }) {
  const { db } = useDB()
  const [open, setOpen] = useState(false)
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  const all = useMemo(() => knownClients(db), [db.clients, db.events, db.docs, db.orders])
  const list = useMemo(() => {
    if (norm(value).length < 2) return []
    return all.map((n) => ({ n, s: nameScore(value, n) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.n.localeCompare(b.n)).slice(0, 6)
  }, [all, value])
  const exact = list.some((x) => x.s === 100)
  const show = open && list.length > 0 && !(list.length === 1 && exact)
  const pick = (n: string) => { onChange(n); onPick?.(n, phoneOf(db, n)); setOpen(false) }
  return (
    <div className="relative">
      <Input value={value} invalid={invalid} placeholder={placeholder} autoComplete="off" onChange={(e) => { onChange(e.target.value); setOpen(true) }} onFocus={() => { clearTimeout(t.current); setOpen(true) }} onBlur={() => { t.current = setTimeout(() => setOpen(false), 150) }} />
      {show && (
        <ul role="listbox" aria-label="Clientes parecidos" className="absolute z-30 left-0 right-0 mt-1 rounded-2xl border border-line bg-white shadow-lg overflow-hidden">
          <li className="px-3 py-1.5 text-[.7rem] uppercase tracking-wide text-ink-soft bg-cream-2">Já cadastrado: toque para usar</li>
          {list.map(({ n, s }) => (
            <li key={n} role="option" aria-selected={false}>
              <button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-wine-50 flex items-center justify-between gap-2" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(n)}>
                <b className="font-medium truncate">{n}</b>{s === 100 && <span className="text-xs text-ok shrink-0">igual</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
