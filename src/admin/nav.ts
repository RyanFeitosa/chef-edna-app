import { createContext, useContext } from 'react'
import type { SyncStatus } from '@/lib/sync'
import type { Doc } from '@/lib/store'
export interface Intent { docId?: string; eventId?: string; tab?: string; clientId?: string; checklist?: boolean; newDate?: string
  /** v14: atalhos da busca: criar um documento já no modelo, abrir o registro de pedido do WhatsApp */
  newDoc?: 'orcamento' | 'recibo-evento' | 'recibo-congelados' | 'cozinha-evento' | 'cozinha-congelados' | 'contrato' | 'promo'; whats?: boolean }
export const NavCtx = createContext<{ go: (p: string, i?: Intent) => void; /** abre o documento numa aba (v20) */ openDoc: (d: Doc) => void; intent: Intent; clear: () => void; openBackup: () => void; logout: () => void; sync: { status: SyncStatus; lastSync: string } }>(null as never)
export const useAdminNav = () => useContext(NavCtx)
