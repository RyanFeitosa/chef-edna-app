// Opções salvas pela Chef para reaproveitar nos próximos documentos
import { useEffect, useState } from 'react'
import { fetchCatalog, reviewsOf } from './cloud'
import { useDB, type Library, type Review } from './store'
import { EVENT_CATALOG, FROZEN_MENU } from './catalog'

type ListKey = 'drinks' | 'staff' | 'equip' | 'obs'
type DishKey = 'dishes' | 'frozen'

export const toLines = (s?: string) => (s ?? '').split('\n').map((l) => l.trim()).filter(Boolean)

export function useLibrary() {
  const { db, set } = useDB()
  const upd = (fn: (l: Library) => Library) => set((d) => ({ ...d, library: fn(d.library) }))
  return {
    lib: db.library,
    save: (k: ListKey, t: string) => upd((l) => ({ ...l, [k]: [...l[k].filter((x) => x !== t), t] })),
    forget: (k: ListKey, t: string) => upd((l) => ({ ...l, [k]: l[k].filter((x) => x !== t) })),
    saveDish: (k: DishKey, cat: string, t: string) => upd((l) => ({ ...l, [k]: { ...l[k], [cat]: [...(l[k][cat] ?? []).filter((x) => x !== t), t] } })),
    forgetDish: (k: DishKey, cat: string, t: string) => upd((l) => ({ ...l, [k]: { ...l[k], [cat]: (l[k][cat] ?? []).filter((x) => x !== t) } })),
    renameDish: (k: DishKey, cat: string, from: string, to: string) => upd((l) => {
      const mine = (l[k][cat] ?? []).includes(from)
      return mine ? { ...l, [k]: { ...l[k], [cat]: l[k][cat].map((x) => (x === from ? to : x)) } } : { ...l, renames: { ...(l.renames ?? {}), ...Object.fromEntries(Object.entries(l.renames ?? {}).filter(([, v]) => v === from).map(([o]) => [o, to])), ...(Object.values(l.renames ?? {}).includes(from) ? {} : { [from]: to }) } }
    }),
    hideDish: (name: string, hide: boolean) => upd((l) => ({ ...l, hidden: hide ? [...new Set([...(l.hidden ?? []), name])] : (l.hidden ?? []).filter((x) => x !== name) })),
    addCat: (cat: string, max: number) => upd((l) => ({ ...l, cats: [...(l.cats ?? []).filter((c) => c.cat !== cat), { cat, max }] })),
    forgetCat: (cat: string) => upd((l) => ({ ...l, cats: (l.cats ?? []).filter((c) => c.cat !== cat) })),
    saveLetter: (name: string, text: string) => upd((l) => ({ ...l, letters: [...l.letters, { id: `c${Date.now().toString(36)}`, name, text }] })),
    forgetLetter: (id: string) => upd((l) => ({ ...l, letters: l.letters.filter((x) => x.id !== id) })),
  }
}

const merge = (items: string[], extra?: string[]) => [...items, ...(extra ?? []).filter((x) => !items.includes(x))]
/** Aplica os nomes trocados e esconde os pratos que a Chef tirou das opções (v14) */
const tidy = (lib: Library, items: string[]) => items.map((x) => lib.renames?.[x] ?? x).filter((x) => !(lib.hidden ?? []).includes(x))
/** Cardápio de eventos com os pratos novos cadastrados pela Chef */
export const eventCatalog = (lib: Library) => [
  ...EVENT_CATALOG.map((c) => ({ ...c, items: tidy(lib, merge(c.items, lib.dishes[c.cat])), custom: false })),
  ...(lib.cats ?? []).filter((c) => !EVENT_CATALOG.some((e) => e.cat === c.cat)).map((c) => ({ ...c, items: tidy(lib, merge([], lib.dishes[c.cat])), custom: true })),
]
/** Cardápio de congelados com os pratos novos cadastrados pela Chef */
export const frozenMenu = (lib: Library) => FROZEN_MENU.map((c) => ({ ...c, items: tidy(lib, merge(c.items, lib.frozen[c.cat])) }))

type Catalog = Pick<Library, 'frozen' | 'dishes'>
const CATALOG_CACHE = 'chef-edna-catalogo-cache'
/** Última cópia do cardápio público que chegou do banco online: sem internet o site continua mostrando os pratos novos */
export const cachedCatalog = (): Catalog | null => { try { return JSON.parse(localStorage.getItem(CATALOG_CACHE) ?? 'null') } catch { return null } }
export async function fetchCatalogCached(): Promise<Catalog | null> {
  try {
    const c = await fetchCatalog()
    if (c) { try { localStorage.setItem(CATALOG_CACHE, JSON.stringify(c)) } catch { /* sem espaço */ } return c }
  } catch { /* sem internet */ }
  return cachedCatalog()
}

/** No site: pratos novos vêm do banco online (quando houver), somados aos deste aparelho */
export function usePublicLibrary(): Library {
  const { db } = useDB()
  const [remote, setRemote] = useState<Catalog | null>(cachedCatalog)
  useEffect(() => { fetchCatalogCached().then((c) => c && setRemote(c)).catch(() => null) }, [])
  if (!remote) return db.library
  const join = (a: Record<string, string[]>, b: Record<string, string[]>) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== '__site' && k !== '__reviews').map((k) => [k, [...new Set([...(b[k] ?? []), ...(a[k] ?? [])])]]))
  return { ...db.library, frozen: join(db.library.frozen, remote.frozen ?? {}), dishes: join(db.library.dishes, remote.dishes ?? {}) }
}

/** Avaliações aprovadas que aparecem no site: as do banco online somadas às deste aparelho */
export function usePublicReviews(): Review[] {
  const { db } = useDB()
  const [remote, setRemote] = useState<Review[]>(() => reviewsOf(cachedCatalog()?.dishes))
  useEffect(() => { fetchCatalogCached().then((c) => { if (c) setRemote(reviewsOf(c.dishes)) }).catch(() => null) }, [])
  const mine = (db.reviews ?? []).filter((r) => r.status === 'aprovada')
  const ids = new Set(mine.map((r) => r.id))
  return [...mine, ...remote.filter((r) => !ids.has(r.id))].sort((a, b) => b.date.localeCompare(a.date))
}
