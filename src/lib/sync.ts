// Sincronização da área administrativa com o banco online.
// Regra simples: a última gravação vale. Se os dois aparelhos mudaram ao mesmo tempo sem internet,
// fica a versão do banco e a deste aparelho é guardada como cópia (chef-edna-db-conflito).
import { useEffect, useRef, useState } from 'react'
import { clearOrders, cloud, onNewOrder, onRemoteState, pullState, pushCatalog, pushState, takeOrders } from './cloud'
import { migrate, useDB, type DB, type Review } from './store'
import { flushDB, saveConflictCopy, storageDegraded, storageLastError, storageStale } from './storage'
import { toast } from './toast'

export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'error'
const AT = 'chef-edna-sync-at'
const DIRTY = 'chef-edna-sync-pendente'
const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const put = (k: string, v: string): boolean => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true } catch { return false /* sem armazenamento */ } }

const approved = (d: DB) => (d.reviews ?? []).filter((r) => r.status === 'aprovada')

export function useCloudSync() {
  const { db, set } = useDB()
  const [status, setStatus] = useState<SyncStatus>(cloud() ? 'syncing' : 'off')
  const [lastSync, setLastSync] = useState(get(AT))
  const dbRef = useRef(db)
  dbRef.current = db
  const ready = useRef(false)
  const skip = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const catalogRef = useRef('')

  const apply = (data: DB, at: string) => {
    skip.current = true
    set(() => migrate(data), true)
    put(AT, at)
    setLastSync(at)
  }
  // Carimbo do envio em andamento: o banco devolve o próprio envio pelo canal em tempo real, e isso não pode ser tratado como mudança de outro aparelho
  const inflight = useRef('')
  const push = async () => {
    // Se o armazenamento do aparelho não abriu, o que está na tela pode não ser o que está guardado: nunca enviar isso por cima do banco online
    if (storageDegraded()) { setStatus('error'); return }
    const sent = dbRef.current
    try {
      setStatus('syncing')
      const at = new Date().toISOString()
      inflight.current = at
      await pushState(sent, at)
      put(AT, at)
      // só zera o "pendente" se nada mudou durante o envio (senão a mudança nova ficaria sem aviso de que falta enviar)
      if (dbRef.current === sent) put(DIRTY, '')
      setLastSync(at)
      setStatus('ok')
    } catch {
      setStatus(navigator.onLine ? 'error' : 'offline')
    } finally {
      inflight.current = ''
    }
  }
  const importOrders = async () => {
    let list: Awaited<ReturnType<typeof takeOrders>> = []
    try { list = await takeOrders() } catch { toast('Não consegui buscar os pedidos novos do site agora. Vou tentar de novo.', 'info'); return }
    if (!list.length) return
    const isRev = (o: { _t?: string }) => o._t === 'avaliacao'
    const revs = list.filter(isRev).map((o) => { const { _t, ...r } = o as unknown as Review & { _t: string }; return { ...r, status: 'pendente' as const, source: 'site' as const } })
    set((d) => ({
      ...d,
      orders: [...list.filter((o) => !isRev(o) && !d.orders.some((x) => x.id === o.id)), ...d.orders],
      reviews: [...revs.filter((r) => !(d.reviews ?? []).some((x) => x.id === r.id)), ...(d.reviews ?? [])],
    }), true)
    // Só apaga os pedidos do banco online depois de confirmar que ficaram gravados neste aparelho (antes ficavam só na memória por alguns instantes)
    await new Promise((r) => window.setTimeout(r, 150))
    await flushDB()
    if (storageStale()) return // esta janela está desatualizada e não grava: os pedidos continuam no banco online até recarregar
    if (storageLastError()) { toast('Recebi pedidos novos, mas não consegui gravá-los neste aparelho. Eles continuam guardados no banco online.', 'erro'); return }
    await clearOrders(list.map((o) => o.id)).catch(() => null)
  }

  // Ao abrir: traz a versão do banco (ou envia a deste aparelho, se o banco estiver vazio)
  useEffect(() => {
    if (!cloud()) return
    if (storageDegraded()) { setStatus('error'); return } // o armazenamento do aparelho não abriu: não troca nem envia nada (a barra de avisos explica)
    let stop = false
    ;(async () => {
      try {
        const remote = await pullState()
        if (stop) return
        const pending = get(DIRTY) === '1'
        if (!remote) await push()
        else if (remote.updated_at !== get(AT)) {
          if (pending || !get(AT)) {
            // Há mudanças deste aparelho que o banco não viu: guarda uma cópia (restaurável em Dados e backup) antes de trazer a versão do banco.
            // Se não der para guardar a cópia, NÃO troca os dados: perder o trabalho sem aviso é pior que ficar sem sincronizar.
            const ok = (await saveConflictCopy(dbRef.current)) || put('chef-edna-db-conflito', JSON.stringify(dbRef.current))
            if (!ok && pending) {
              toast('Este aparelho tem mudanças que não subiram e não consegui guardar uma cópia delas. Não troquei os dados. Faça um backup em Dados e backup e sincronize de novo.', 'erro')
              setStatus('error') // ready continua falso: nada é enviado por cima do banco até recarregar e resolver
              return
            }
          }
          apply(remote.data, remote.updated_at)
          put(DIRTY, '')
        } else if (pending) await push()
        ready.current = true
        setStatus('ok')
        if (!catalogRef.current) {
          catalogRef.current = JSON.stringify([dbRef.current.library.frozen, dbRef.current.library.dishes, dbRef.current.settings.site, approved(dbRef.current)])
          pushCatalog(dbRef.current.library, dbRef.current.settings.site, approved(dbRef.current)).catch(() => null)
        }
        await importOrders()
      } catch {
        ready.current = true
        setStatus(navigator.onLine ? 'error' : 'offline')
      }
    })()
    const offState = onRemoteState((row) => { if (row.updated_at !== get(AT) && row.updated_at !== inflight.current) apply(row.data, row.updated_at) })
    const offOrders = onNewOrder(() => { importOrders() })
    const online = () => { if (get(DIRTY) === '1') push() }
    window.addEventListener('online', online)
    return () => { stop = true; offState(); offOrders(); window.removeEventListener('online', online) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cada mudança vai para o banco 1,5 s depois da última edição
  useEffect(() => {
    if (!cloud() || !ready.current) return
    // Pratos novos vão para o cardápio público do site
    const cat = JSON.stringify([db.library.frozen, db.library.dishes, db.settings.site, approved(db)])
    if (cat !== catalogRef.current) {
      catalogRef.current = cat
      pushCatalog(db.library, db.settings.site, approved(db)).catch(() => null)
    }
    if (skip.current) { skip.current = false; return }
    put(DIRTY, '1')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(push, 1500)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db])

  return { status, lastSync, syncNow: push }
}
