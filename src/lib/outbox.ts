// Fila de envio de pedidos e avaliações do site para o banco online.
// Se não houver internet (ou o banco recusar), o item fica guardado neste aparelho e é reenviado sozinho quando a conexão voltar.
// O pedido em si já está salvo nos dados do aparelho; a fila só cuida de entregá-lo à Chef.
import { sendOrder, sendReview } from './cloud'
import type { Order, Review } from './store'

const KEY = 'chef-edna-fila-envio'
export type OutItem = { k: 'o'; v: Order } | { k: 'r'; v: Review }

const read = (): OutItem[] => { try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a : [] } catch { return [] } }
const write = (a: OutItem[]) => { try { if (a.length) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY) } catch { /* sem armazenamento */ } }
const deliver = (i: OutItem) => (i.k === 'o' ? sendOrder(i.v) : sendReview(i.v))

export type SubmitResult = 'enviado' | 'fila' | 'sem-banco'

/** Tenta enviar agora; se falhar, guarda na fila para tentar de novo depois */
export async function submit(i: OutItem): Promise<SubmitResult> {
  try { return (await deliver(i)) ? 'enviado' : 'sem-banco' } catch {
    const q = read()
    if (!q.some((x) => x.v.id === i.v.id)) write([...q, i])
    return 'fila'
  }
}

let busy = false
/** Reenvia o que ficou na fila. Devolve quantos foram entregues. */
export async function flushOutbox(): Promise<number> {
  if (busy) return 0
  busy = true
  let sent = 0
  try {
    for (const i of read()) {
      try { await deliver(i); write(read().filter((x) => x.v.id !== i.v.id)); sent++ } catch { break } // sem conexão: para e tenta na próxima vez
    }
  } finally { busy = false }
  return sent
}

export const pendingOutbox = () => read().length

/** Liga o reenvio automático: ao abrir, ao voltar a internet e ao voltar para a aba */
export function startOutbox(onSent?: (n: number) => void) {
  const go = () => { void flushOutbox().then((n) => { if (n) onSent?.(n) }) }
  go()
  const vis = () => { if (document.visibilityState === 'visible') go() }
  window.addEventListener('online', go)
  document.addEventListener('visibilitychange', vis)
  return () => { window.removeEventListener('online', go); document.removeEventListener('visibilitychange', vis) }
}
