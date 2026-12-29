// Busca de pratos: acha o nome exato e também pratos parecidos (sem acento, plural, erro de digitação)
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'ao', 'aos', 'a', 'o', 'e', 'em', 'na', 'no', 'para', 'ou', 'ao'])
const tokens = (s: string) => norm(s).split(' ').filter((t) => t && !STOP.has(t))

function lev(a: string, b: string) {
  const m = a.length, n = b.length
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}

function tokenScore(q: string, words: string[]) {
  let best = 0
  for (const w of words) {
    if (w.includes(q)) best = Math.max(best, w.startsWith(q) ? 1 : 0.9)
    else if (w.length >= 4 && q.length >= 4 && q.startsWith(w.slice(0, Math.max(4, w.length - 2)))) best = Math.max(best, 0.7)
    else if (q.length >= 4 && lev(q, w) <= (q.length >= 7 ? 2 : 1)) best = Math.max(best, 0.6)
  }
  return best
}

export interface Hit<T> { item: T; score: number; exact: boolean }
/** Devolve os pratos que contêm a busca (exact) e os parecidos, do mais ao menos próximo */
export function searchDishes<T extends { name: string }>(query: string, items: T[]): Hit<T>[] {
  const q = tokens(query)
  if (!q.length) return []
  const out: Hit<T>[] = []
  for (const item of items) {
    const words = tokens(item.name)
    const scores = q.map((t) => tokenScore(t, words))
    const exact = scores.every((s) => s >= 0.9)
    const score = scores.reduce((a, b) => a + b, 0) / q.length
    if (exact || score >= 0.5) out.push({ item, score: exact ? 1 + score : score, exact })
  }
  return out.sort((a, b) => b.score - a.score)
}
