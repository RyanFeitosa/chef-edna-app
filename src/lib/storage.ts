// Armazenamento dos dados do app (v11).
//  • 'pasta'    : pasta escolhida no computador (Chrome/Edge, File System Access API). Dados num JSON; fotos em subpasta.
//  • 'navegador': IndexedDB (celular e navegadores sem a API). Fotos em um depósito separado.
//  • 'simples'  : localStorage, só se o IndexedDB não existir (ex.: prévia dentro de outro app).
// Na memória o app continua enxergando as fotos como texto "data:image/..." (nada mais mudou); ao gravar, cada foto vai
// para fora do JSON e fica no lugar uma referência "@f:<hash>.<ext>".
import type { DB } from './store'
import { APP_VERSION } from './version'

export type StorageMode = 'pasta' | 'navegador' | 'simples'
export type BootState = 'ok' | 'precisa-permissao'

const LS_KEY = 'chef-edna-db-v2' // chave antiga (v1–v10)
const FILE = 'chef-edna-dados.json'
const REF = '@f:'

let mode: StorageMode = 'simples'
let cache: DB | null = null
let dirHandle: FileSystemDirectoryHandle | null = null
let idb: IDBDatabase | null = null
let lastError = ''
let folderName = ''
let migratedFrom = false

export const storageMode = () => mode
export const storageFolderName = () => folderName
export const storageLastError = () => lastError
export const wasMigrated = () => migratedFrom
export const bootData = () => cache
export const folderSupported = () => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'

/** Erro ao LER os dados já guardados (arquivo ilegível, falha no IndexedDB). O app não abre vazio por cima deles: mostra a tela de recuperação. */
export class StorageReadError extends Error {
  constructor(public where: string, public cause2?: unknown) { super(`Não consegui ler os dados (${where}): ${String((cause2 as Error)?.message ?? cause2 ?? '')}`) }
}

/* Estado que a barra de avisos mostra */
let degraded = false // o IndexedDB existe mas não abriu: o que aparece pode não ser o que está guardado
let stale = false // outra janela do app gravou depois que esta abriu
let foreignHash = ''
let recoveredNote = ''
let missingPhotos = 0
const subs = new Set<() => void>()
const notifyStatus = () => subs.forEach((f) => f())
export const onStorageStatus = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const storageDegraded = () => degraded
export const storageStale = () => stale
export const storageRecoveredNote = () => recoveredNote
export const missingPhotoCount = () => missingPhotos

/** Canal entre janelas do mesmo navegador: quem grava avisa as outras, para uma janela velha não apagar o trabalho da nova */
const channel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('chef-edna-storage') : null
if (channel) channel.onmessage = (e: MessageEvent) => { if (e.data?.t === 'saved') { stale = true; foreignHash = String(e.data.h ?? ''); notifyStatus() } }
const markStale = () => { stale = true; foreignHash = ''; notifyStatus() }

/* ---------------- IndexedDB ---------------- */
let idbBroken = false
function openOnce(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let done = false
    const fin = (v: IDBDatabase | null) => { if (!done) { done = true; resolve(v) } else v?.close() } // chegou tarde: fecha, para não prender outras janelas
    try {
      if (typeof indexedDB === 'undefined') return fin(null)
      const r = indexedDB.open('chef-edna', 1)
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('fotos') }
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); markStale() }; fin(r.result) }
      r.onerror = () => { idbBroken = true; fin(null) }
      r.onblocked = () => { window.setTimeout(() => { idbBroken = true; fin(null) }, 4000) } // outra janela segura a versão antiga: espera um pouco antes de desistir
    } catch { idbBroken = true; fin(null) }
  })
}
async function openIdb(): Promise<IDBDatabase | null> {
  const first = await openOnce()
  if (first || !idbBroken) return first
  idbBroken = false
  await new Promise((r) => window.setTimeout(r, 600))
  return openOnce() // uma segunda tentativa resolve a maioria das falhas passageiras
}
const idbReq = <T,>(store: string, kind: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> =>
  new Promise((ok, fail) => {
    const tx = idb!.transaction(store, kind)
    const rq = fn(tx.objectStore(store))
    tx.oncomplete = () => ok(rq.result as T)
    tx.onerror = () => fail(tx.error)
    tx.onabort = () => fail(tx.error)
  })
const kvGet = <T,>(k: string) => idbReq<T | undefined>('kv', 'readonly', (s) => s.get(k))
const kvPut = (k: string, v: unknown) => idbReq('kv', 'readwrite', (s) => s.put(v, k))
const kvDel = (k: string) => idbReq('kv', 'readwrite', (s) => s.delete(k))

/* ---------------- fotos: hash, referências ---------------- */
async function sha1(s: string): Promise<string> {
  // crypto.subtle só existe em páginas seguras (https ou localhost); fora delas usa um resumo simples, para o app não parar de salvar
  if (!globalThis.crypto?.subtle) {
    let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x9e3779b9
    for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); a = Math.imul(a ^ ch, 2654435761); b = Math.imul(b ^ ch, 1597334677); c = Math.imul(c ^ (a >>> 13) ^ ch, 2246822507) }
    return [a, b, c].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('').slice(0, 24)
  }
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24)
}
const extOf = (u: string) => (/^data:image\/png/.test(u) ? 'png' : /^data:image\/svg/.test(u) ? 'svg' : /^data:image\/webp/.test(u) ? 'webp' : /^data:image\/gif/.test(u) ? 'gif' : /^data:image\/jpe?g/.test(u) ? 'jpg' : 'bin')
const MIME: Record<string, string> = { png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', gif: 'image/gif', jpg: 'image/jpeg', bin: 'application/octet-stream' }
const isPhoto = (v: unknown): v is string => typeof v === 'string' && v.length > 1500 && v.startsWith('data:')
function dataToBlob(u: string): Blob {
  const i = u.indexOf(',')
  const head = u.slice(5, i)
  const body = u.slice(i + 1)
  const mime = head.split(';')[0] || 'application/octet-stream'
  if (!/;base64/.test(head)) return new Blob([decodeURIComponent(body)], { type: mime })
  const bin = atob(body)
  const arr = new Uint8Array(bin.length)
  for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k)
  return new Blob([arr], { type: mime })
}
const blobToData = (b: Blob) => new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => fail(r.error); r.readAsDataURL(b) })

const refCache = new Map<string, string>() // data URL -> referência (evita refazer o hash a cada gravação)
const stored = new Set<string>() // referências já gravadas no destino atual

function collect(v: unknown, out: Set<string>) {
  if (isPhoto(v)) out.add(v)
  else if (Array.isArray(v)) v.forEach((x) => collect(x, out))
  else if (v && typeof v === 'object') Object.values(v as object).forEach((x) => collect(x, out))
}
function swap(v: unknown, f: (s: string) => string | undefined): unknown {
  if (typeof v === 'string') return f(v) ?? v
  if (Array.isArray(v)) return v.map((x) => swap(x, f))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, swap(x, f)]))
  return v
}

async function dirSub(name: string, create = false) { return dirHandle!.getDirectoryHandle(name, { create }) }
async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Blob | string) {
  const fh = await dir.getFileHandle(name, { create: true })
  const w = await fh.createWritable()
  await w.write(data)
  await w.close()
}
async function fileExists(dir: FileSystemDirectoryHandle, name: string) {
  try { await dir.getFileHandle(name); return true } catch { return false }
}

async function putPhoto(ref: string, dataUrl: string) {
  if (stored.has(ref)) return
  const name = ref.slice(REF.length)
  if (mode === 'pasta') {
    const d = await dirSub('fotos', true)
    if (!(await fileExists(d, name))) await writeFile(d, name, dataToBlob(dataUrl))
  } else {
    await idbReq('fotos', 'readwrite', (s) => s.put(dataUrl, ref))
  }
  stored.add(ref)
}
async function getPhoto(ref: string): Promise<string | undefined> {
  try {
    if (mode === 'pasta') {
      const f = await (await (await dirSub('fotos')).getFileHandle(ref.slice(REF.length))).getFile()
      const ext = ref.split('.').pop() ?? 'bin'
      return await blobToData(f.type ? f : new Blob([f], { type: MIME[ext] ?? MIME.bin }))
    }
    return await idbReq<string | undefined>('fotos', 'readonly', (s) => s.get(ref))
  } catch { return undefined }
}

/** Troca as fotos por referências (gravando as novas) e devolve o JSON pronto para salvar */
async function externalize(db: DB): Promise<string> {
  const set = new Set<string>()
  collect(db, set)
  for (const u of set) {
    let ref = refCache.get(u)
    if (!ref) { ref = `${REF}${await sha1(u)}.${extOf(u)}`; refCache.set(u, ref) }
    await putPhoto(ref, u)
  }
  if (refCache.size > 4000) refCache.clear()
  return JSON.stringify(swap(db, (s) => (isPhoto(s) ? refCache.get(s) : undefined)))
}
/** Caminho inverso: lê o JSON salvo e devolve o banco com as fotos de volta */
async function internalize(json: string): Promise<DB> {
  const obj = JSON.parse(json)
  const refs = new Set<string>()
  const walk = (v: unknown) => {
    if (typeof v === 'string') { if (v.startsWith(REF)) refs.add(v) }
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v as object).forEach(walk)
  }
  walk(obj)
  const map = new Map<string, string>()
  const list = [...refs]
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async (r) => { const d = await getPhoto(r); if (d) { map.set(r, d); refCache.set(d, r); stored.add(r) } else missingPhotos++ }))
  }
  return swap(obj, (s) => (s.startsWith(REF) ? map.get(s) : undefined)) as DB
}

/* ---------------- pasta ---------------- */
/** null só quando o arquivo não existe; qualquer outra falha de leitura é erro de verdade (antes virava "pasta vazia") */
async function readFolderJson(): Promise<string | null> {
  try { return await (await (await dirHandle!.getFileHandle(FILE)).getFile()).text() } catch (e) {
    if ((e as DOMException)?.name === 'NotFoundError') return null
    throw e
  }
}
async function dailyBackup(json: string) {
  try {
    const day = new Date().toISOString().slice(0, 10)
    const d = await dirSub('backups', true)
    const name = `dados-${day}.json`
    if (await fileExists(d, name)) return
    await writeFile(d, name, json)
    const names: string[] = []
    for await (const [n] of (d as unknown as { entries(): AsyncIterable<[string, unknown]> }).entries()) if (/^dados-\d{4}-\d{2}-\d{2}\.json$/.test(n)) names.push(n)
    names.sort()
    for (const n of names.slice(0, Math.max(0, names.length - 14))) await d.removeEntry(n)
  } catch { /* backup diário é um extra */ }
}

type Perm = FileSystemDirectoryHandle & { queryPermission(o: { mode: string }): Promise<string>; requestPermission(o: { mode: string }): Promise<string> }

/* ---------------- início ---------------- */
async function initStorageCore(): Promise<BootState> {
  idb = await openIdb()
  if (!idb) {
    // sem IndexedDB: se ele existe no aparelho mas não abriu, o que está guardado lá não aparece. A barra de avisos explica e a nuvem não é sobrescrita.
    degraded = typeof indexedDB !== 'undefined'
    mode = 'simples'
    try { cache = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') } catch { cache = null }
    return 'ok'
  }
  mode = 'navegador'
  try { await navigator.storage?.persist?.() } catch { /* ok */ }

  // 1) pasta já escolhida antes?
  const h = await kvGet<FileSystemDirectoryHandle>('dirHandle').catch(() => undefined)
  if (h && folderSupported()) {
    dirHandle = h
    folderName = h.name
    const p = await (h as Perm).queryPermission({ mode: 'readwrite' }).catch(() => 'prompt')
    if (p !== 'granted') return 'precisa-permissao'
    mode = 'pasta'
    const atrasada = await kvGet<boolean>('pastaAtrasada').catch(() => false) // a última gravação na pasta falhou: o espelho do navegador é mais novo
    const mirror = await kvGet<string>('db').catch(() => undefined)
    try {
      if (atrasada && mirror) {
        cache = await internalize(mirror)
        recoveredNote = 'A pasta de dados estava desatualizada (a última gravação nela falhou). Abri a cópia mais nova guardada no navegador.'
        void persistNow(cache).catch(() => { /* tenta de novo na próxima gravação */ })
        return 'ok'
      }
      const json = await readFolderJson()
      if (json) { cache = await internalize(json); return 'ok' }
      // pasta vazia: começa com o que estiver no navegador
    } catch (e) {
      // arquivo da pasta ilegível: tenta o espelho do navegador e guarda o arquivo ruim ao lado, sem apagar nada
      console.warn('Arquivo da pasta ilegível', e)
      if (mirror) {
        try {
          const ruim = await readFolderJson().catch(() => null)
          if (ruim) await writeFile(await dirSub('backups', true), `dados-ilegivel-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, ruim).catch(() => null)
          cache = await internalize(mirror)
          recoveredNote = 'O arquivo da pasta de dados estava ilegível. Abri a última cópia guardada no navegador e deixei o arquivo ruim na subpasta backups.'
          return 'ok'
        } catch { /* cai no erro abaixo */ }
      }
      throw new StorageReadError('pasta', e)
    }
  }
  // 2) IndexedDB (uma falha de leitura NÃO pode virar "sem dados": o app abriria vazio e o próximo salvamento apagaria tudo)
  let saved: string | undefined
  try { saved = await kvGet<string>('db') } catch (e) { throw new StorageReadError('navegador', e) }
  if (saved) {
    try { cache = await internalize(saved); return 'ok' } catch (e) { throw new StorageReadError('navegador', e) }
  }
  // 3) migração do localStorage (versões 1–10)
  const old = (() => { try { return localStorage.getItem(LS_KEY) } catch { return null } })()
  if (old) {
    try {
      const parsed = JSON.parse(old) as DB
      cache = parsed
      await persistNow(parsed)
      // confere: lê de volta e compara com o original antes de apagar a cópia antiga
      const back = await internalize((await kvGet<string>('db')) ?? (mode === 'pasta' ? ((await readFolderJson()) ?? '') : ''))
      if (JSON.stringify(back) === JSON.stringify(parsed)) { try { localStorage.removeItem(LS_KEY) } catch { /* ok */ } migratedFrom = true }
      else console.warn('Migração: a conferência não bateu; cópia antiga mantida.')
    } catch (e) { console.warn('Migração falhou; cópia antiga mantida.', e) }
  }
  return 'ok'
}


/* ---------------- v18: cópia automática antes de atualizar o app ---------------- */
const SNAP = 'snap:'
/** Quando o app abre numa versão nova, guarda uma cópia dos dados do jeito que estavam (no navegador e, se houver, na pasta). Mantém as 3 últimas. */
async function snapshotIfUpgraded() {
  if (!idb || mode === 'simples' || !cache) return
  const prev = await kvGet<number>('appVersion').catch(() => undefined)
  if (prev === APP_VERSION) return
  const json = await externalize(cache)
  const at = new Date().toISOString()
  await kvPut(`${SNAP}${at}`, { json, from: prev ?? 0, to: APP_VERSION, at })
  if (mode === 'pasta') { try { await writeFile(await dirSub('backups', true), `dados-antes-da-v${APP_VERSION}-${at.slice(0, 10)}.json`, json) } catch { /* extra */ } }
  const keys = (await idbReq<IDBValidKey[]>('kv', 'readonly', (st) => st.getAllKeys())).map(String).filter((k) => k.startsWith(SNAP)).sort()
  for (const k of keys.slice(0, Math.max(0, keys.length - 6))) await kvDel(k)
  await kvPut('appVersion', APP_VERSION)
}
export async function initStorage(): Promise<BootState> {
  const r = await initStorageCore()
  if (r === 'ok') {
    await snapshotIfUpgraded().catch((e) => console.warn('Cópia antes de atualizar falhou', e))
    window.setTimeout(() => { void gcPhotos().catch(() => null) }, 8000)
  }
  return r
}

/** Fotos que nenhum dado nem cópia automática usa mais. Só apaga depois de ficarem 24 h seguidas sem uso (uma foto recém-adicionada nunca é apagada). */
const REF_RE = /@f:[0-9a-f]{24}\.[a-z0-9]+/g
async function gcPhotos() {
  if (!idb || mode !== 'navegador') return
  const used = new Set<string>()
  const addFrom = (s?: string) => { if (s) for (const m of s.matchAll(REF_RE)) used.add(m[0]) }
  addFrom(await kvGet<string>('db'))
  const snaps = (await idbReq<IDBValidKey[]>('kv', 'readonly', (st) => st.getAllKeys())).map(String).filter((k) => k.startsWith(SNAP))
  for (const k of snaps) addFrom((await kvGet<{ json: string }>(k))?.json)
  const all = (await idbReq<IDBValidKey[]>('fotos', 'readonly', (st) => st.getAllKeys())).map(String)
  const prev = (await kvGet<Record<string, number>>('fotosOrfas').catch(() => undefined)) ?? {}
  const now = Date.now()
  const next: Record<string, number> = {}
  for (const k of all) {
    if (used.has(k)) continue
    const since = prev[k] ?? now
    if (now - since > 24 * 3600 * 1000) { await idbReq('fotos', 'readwrite', (st) => st.delete(k)); stored.delete(k); usedCache = null } else next[k] = since
  }
  await kvPut('fotosOrfas', next)
}

/** Texto bruto do que está guardado (mesmo ilegível), para o usuário baixar antes de qualquer decisão na tela de recuperação */
export async function rawStored(): Promise<{ name: string; text: string }[]> {
  const out: { name: string; text: string }[] = []
  try { if (dirHandle && mode === 'pasta') { const t = await readFolderJson(); if (t) out.push({ name: 'chef-edna-dados-da-pasta.json', text: t }) } } catch { /* ilegível */ }
  try { if (idb) { const t = await kvGet<string>('db'); if (t) out.push({ name: 'chef-edna-dados-do-navegador.json', text: t }) } } catch { /* ilegível */ }
  return out
}
/** Volta os dados para uma das cópias automáticas (no navegador e, se a pasta estiver ligada, nela também). A página recarrega depois. */
export async function restoreSnapshot(key: string): Promise<void> {
  const v = await kvGet<{ json: string }>(key)
  if (!v?.json) throw new Error('Cópia não encontrada.')
  await internalize(v.json) // confere antes de trocar
  if (mode === 'pasta' && dirHandle) await writeFile(dirHandle, FILE, v.json)
  await kvPut('db', v.json)
  await kvDel('pastaAtrasada').catch(() => null)
}
export interface Snapshot { key: string; at: string; from: number; to: number; note?: string }
export async function listSnapshots(): Promise<Snapshot[]> {
  if (!idb) return []
  const keys = (await idbReq<IDBValidKey[]>('kv', 'readonly', (st) => st.getAllKeys())).map(String).filter((k) => k.startsWith(SNAP)).sort().reverse()
  const out: Snapshot[] = []
  for (const key of keys) { const v = await kvGet<{ at: string; from: number; to: number; note?: string }>(key).catch(() => undefined); if (v) out.push({ key, at: v.at, from: v.from, to: v.to, note: v.note }) }
  return out
}
/** Guarda o que este aparelho tinha antes de a sincronização trazer a versão do banco online (antes ia para o localStorage, que não comporta as fotos, e se perdia sem aviso) */
export async function saveConflictCopy(db: DB): Promise<boolean> {
  if (!idb || mode === 'simples') return false
  try {
    const json = await externalize(db)
    const at = new Date().toISOString()
    await kvPut(`${SNAP}${at}`, { json, from: 0, to: APP_VERSION, at, note: 'Cópia deste aparelho, guardada antes de trazer a versão do banco online' })
    const keys = (await idbReq<IDBValidKey[]>('kv', 'readonly', (st) => st.getAllKeys())).map(String).filter((k) => k.startsWith(SNAP)).sort()
    for (const k of keys.slice(0, Math.max(0, keys.length - 6))) await kvDel(k)
    return true
  } catch (e) { console.warn('Não consegui guardar a cópia de conflito', e); return false }
}
/** Texto JSON completo (com as fotos) de uma cópia automática, pronto para baixar ou restaurar */
export async function snapshotJson(key: string): Promise<string | null> {
  const v = await kvGet<{ json: string }>(key).catch(() => undefined)
  return v ? JSON.stringify(await internalize(v.json)) : null
}

/** Um clique para o navegador liberar a pasta de novo (precisa vir de um toque do usuário) */
export async function reauthorizeFolder(): Promise<boolean> {
  if (!dirHandle) return false
  return (await (dirHandle as Perm).requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted'
}
/** Desiste da pasta e volta ao armazenamento do navegador */
export async function forgetFolder() { await kvDel('dirHandle').catch(() => null); dirHandle = null; folderName = '' }

/* ---------------- gravar ---------------- */
let chain: Promise<void> = Promise.resolve()
let timer: number | undefined
let pendingDb: DB | null = null
let onError: ((m: string) => void) | null = null
export const onStorageError = (f: (m: string) => void) => { onError = f }

async function persistNow(db: DB) {
  if (mode === 'simples') {
    if (stale) return
    localStorage.setItem(LS_KEY, JSON.stringify(db))
    return
  }
  const json = await externalize(db)
  const h = channel ? await sha1(json) : ''
  if (stale) {
    // Outra janela gravou depois que esta abriu. Se o que esta janela quer gravar é igual ao que a outra gravou, está tudo certo;
    // se for diferente, NÃO grava (apagaria o trabalho da outra janela) e a barra de avisos pede para recarregar.
    if (h && h === foreignHash) { stale = false; notifyStatus() }
    return
  }
  // espelho no navegador primeiro (só o JSON): rede de segurança caso a pasta falhe, e a gravação fica a salvo mesmo se a pasta der erro
  await kvPut('db', json)
  if (mode === 'pasta') {
    await kvPut('pastaAtrasada', true).catch(() => null)
    await writeFile(dirHandle!, FILE, json)
    await kvDel('pastaAtrasada').catch(() => null)
    void dailyBackup(json)
  }
  usedCache = null
  channel?.postMessage({ t: 'saved', h })
}
function run(db: DB) {
  chain = chain.then(() => persistNow(db)).then(() => { lastError = '' }).catch((e) => {
    lastError = String(e?.message ?? e)
    onError?.(e?.name === 'QuotaExceededError' ? 'O armazenamento do aparelho está cheio. Libere espaço ou escolha uma pasta no computador.' : 'Não consegui salvar agora. ' + lastError)
  })
  return chain
}
export function saveDB(db: DB) {
  pendingDb = db
  clearTimeout(timer)
  timer = window.setTimeout(() => { if (pendingDb) { const d = pendingDb; pendingDb = null; run(d) } }, 350)
}
/** Grava já o que estiver esperando (ao sair da aba) */
export function flushDB() {
  clearTimeout(timer)
  if (pendingDb) { const d = pendingDb; pendingDb = null; return run(d) }
  return chain
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushDB() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushDB() })
}

/* ---------------- escolher a pasta ---------------- */
export interface PickResult { handle: FileSystemDirectoryHandle; hasData: boolean }
export async function pickFolder(): Promise<PickResult | null> {
  try {
    const h = await (window as unknown as { showDirectoryPicker(o: object): Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ id: 'chef-edna', mode: 'readwrite' })
    let hasData = true
    try { await h.getFileHandle(FILE) } catch { hasData = false }
    return { handle: h, hasData }
  } catch { return null }
}
/** useFolderData: true = usar o que já está na pasta; false = copiar os dados do aparelho para a pasta */
export async function adoptFolder(p: PickResult, useFolderData: boolean, current: DB) {
  await flushDB()
  await kvPut('dirHandle', p.handle)
  dirHandle = p.handle
  folderName = p.handle.name
  mode = 'pasta'
  stored.clear()
  if (!useFolderData) await persistNow(current)
  // recarrega a página para ler tudo de novo da fonte escolhida
}

/* ---------------- espaço usado ---------------- */
export interface Usage { mode: StorageMode; folder: string; jsonBytes: number; photoCount: number; photoBytes: number; usage?: number; quota?: number; persisted?: boolean }
let usedCache: Usage | null = null
export async function measureUsage(): Promise<Usage> {
  if (usedCache) return usedCache
  const u: Usage = { mode, folder: folderName, jsonBytes: 0, photoCount: 0, photoBytes: 0 }
  try {
    const est = await navigator.storage?.estimate?.()
    u.usage = est?.usage; u.quota = est?.quota
    u.persisted = await navigator.storage?.persisted?.()
  } catch { /* ok */ }
  try {
    if (mode === 'pasta') {
      u.jsonBytes = (await (await dirHandle!.getFileHandle(FILE)).getFile()).size
      const d = await dirSub('fotos', true)
      for await (const [, e] of (d as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
        if (e.kind === 'file') { u.photoCount++; u.photoBytes += (await (e as FileSystemFileHandle).getFile()).size }
      }
    } else if (mode === 'navegador') {
      u.jsonBytes = ((await kvGet<string>('db')) ?? '').length
      const keys = await idbReq<IDBValidKey[]>('fotos', 'readonly', (s) => s.getAllKeys())
      u.photoCount = keys.length
      for (let i = 0; i < keys.length; i += 50) {
        const vals = await Promise.all(keys.slice(i, i + 50).map((k) => idbReq<string>('fotos', 'readonly', (s) => s.get(k))))
        vals.forEach((v) => { u.photoBytes += Math.round(((v ?? '').length * 3) / 4) })
      }
    } else u.jsonBytes = (localStorage.getItem(LS_KEY) ?? '').length * 2
  } catch { /* ok */ }
  usedCache = u
  return u
}
export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`)

/** Copia um arquivo gerado (backup, PDF...) para uma subpasta da pasta de dados, se ela estiver ligada */
export async function saveToFolder(sub: 'backups' | 'pdfs', name: string, data: Blob): Promise<boolean> {
  if (mode !== 'pasta' || !dirHandle) return false
  try { await writeFile(await dirSub(sub, true), name, data); usedCache = null; return true } catch { return false }
}
