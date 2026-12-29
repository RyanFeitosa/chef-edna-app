import { useEffect, useState } from 'react'
import { cloud } from './cloud'
import { cachedCatalog, fetchCatalogCached } from './library'
import { DEFAULT_SITE, useDB, type SitePrefs } from './store'
import { siteCfg, waDigits } from './utils'

const siteOf = (c: { dishes?: Record<string, string[]> } | null): Partial<SitePrefs> | null => {
  const raw = c?.dishes?.__site?.[0]
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

/** Dados do site público: no site dos visitantes vêm do banco online (com a última cópia guardada para quando estiver sem internet); no aparelho da Chef, das Configurações */
export function useSite(): SitePrefs {
  const { db } = useDB()
  const [remote, setRemote] = useState<Partial<SitePrefs> | null>(() => (cloud() ? siteOf(cachedCatalog()) : null))
  useEffect(() => {
    if (!cloud()) return
    fetchCatalogCached().then((c) => { const s = siteOf(c); if (s) setRemote(s) }).catch(() => null)
  }, [])
  const site = { ...DEFAULT_SITE, ...(remote ?? db.settings.site) }
  siteCfg.whatsapp = waDigits(site.whatsapp) || siteCfg.whatsapp
  return site
}
export const phoneLabel = (digits: string) => {
  const d = digits.replace(/\D/g, '').replace(/^55/, '')
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : digits
}
