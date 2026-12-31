// v29: PDFs dos documentos antigos importados. Ficam guardados neste aparelho (IndexedDB), pois são grandes demais para o banco online.
const DB_NAME = 'chef-edna-pdfs'
const STORE = 'pdfs'

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    req.onsuccess = () => res(req.result)
    req.onerror = () => rej(req.error)
    tx.oncomplete = () => db.close()
  })
}

export const putPdf = (id: string, file: Blob) => run('readwrite', (s) => s.put(file, id)).then(() => undefined)
export const getPdf = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id) as IDBRequest<Blob | undefined>)
export const delPdf = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined)

/** Abre o PDF guardado numa nova aba; devolve false se ele não estiver neste aparelho */
export async function openPdf(id: string): Promise<boolean> {
  try {
    const f = await getPdf(id)
    if (!f) return false
    const url = URL.createObjectURL(f)
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return true
  } catch { return false }
}
