// Banco online (Supabase): sincroniza celular e computador, recebe pedidos do site
// e publica os pratos novos para os clientes. Sem configuração, o app segue só no aparelho.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { DB, Library, Order, Review, SitePrefs } from './store'

const CFG = 'chef-edna-supabase'
export interface CloudConfig { url: string; key: string }

/** Endereço e chave pública: primeiro os do build (.env), depois os colados no app */
export function cloudConfig(): CloudConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (url && key) return { url, key }
  try {
    const c = JSON.parse(localStorage.getItem(CFG) ?? 'null') as CloudConfig | null
    return c?.url && c?.key ? c : null
  } catch {
    return null
  }
}
export const cloudFromBuild = () => !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
export function saveCloudConfig(c: CloudConfig | null) {
  try {
    if (c) localStorage.setItem(CFG, JSON.stringify(c))
    else localStorage.removeItem(CFG)
  } catch { /* sem armazenamento */ }
  client = undefined
}

let client: SupabaseClient | null | undefined
export function cloud(): SupabaseClient | null {
  if (client !== undefined) return client
  const c = cloudConfig()
  client = c ? createClient(c.url, c.key, { auth: { persistSession: true, storageKey: 'chef-edna-sessao' } }) : null
  return client
}

// Sessão do administrador
export const getSession = async (): Promise<Session | null> => (await cloud()?.auth.getSession())?.data.session ?? null
export async function signIn(email: string, password: string) {
  const c = cloud()
  if (!c) return 'Banco online não configurado.'
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) return error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message
  const { data } = await c.rpc('is_admin')
  if (!data) {
    await c.auth.signOut()
    return 'Este usuário ainda não é administrador. Rode o último comando do passo a passo no Supabase.'
  }
  return null
}
export const signOut = async () => { await cloud()?.auth.signOut() }
export async function changePassword(password: string) {
  const c = cloud()
  if (!c) return 'O banco online não está ligado.'
  const { error } = await c.auth.updateUser({ password })
  return error ? error.message : null
}

// Dados do ERP
export async function pullState(): Promise<{ data: DB; updated_at: string } | null> {
  const c = cloud()
  if (!c) return null
  const { data, error } = await c.from('app_state').select('data, updated_at').eq('id', 'principal').maybeSingle()
  if (error) throw error
  return data as { data: DB; updated_at: string } | null
}
export async function pushState(db: DB, updated_at: string = new Date().toISOString()): Promise<string> {
  const c = cloud()!
  const { error } = await c.from('app_state').upsert({ id: 'principal', data: db, updated_at })
  if (error) throw error
  return updated_at
}
export function onRemoteState(cb: (row: { data: DB; updated_at: string }) => void) {
  const c = cloud()
  if (!c) return () => {}
  const ch = c.channel('app_state').on('postgres_changes', { event: '*', schema: 'public', table: 'app_state' }, (p) => {
    const row = p.new as { data?: DB; updated_at?: string }
    if (row?.data && row.updated_at) cb(row as { data: DB; updated_at: string })
  }).subscribe()
  return () => { c.removeChannel(ch) }
}

// Cardápio público (pratos novos)
/** Os dados do site (WhatsApp, aviso, pausas) viajam junto, na chave __site dos pratos, para não mudar as tabelas */
export async function pushCatalog(lib: Library, site?: SitePrefs, reviews?: Review[]) {
  const c = cloud()
  if (!c) return
  // Avaliações aprovadas (v14) viajam na chave __reviews, como os dados do site viajam em __site
  const extra: Record<string, string[]> = {}
  if (site) extra.__site = [JSON.stringify(site)]
  if (reviews) extra.__reviews = [JSON.stringify(reviews)]
  const { error } = await c.from('catalog').upsert({ id: 'principal', frozen: lib.frozen, dishes: { ...lib.dishes, ...extra }, updated_at: new Date().toISOString() })
  if (error) throw error
}
export async function fetchCatalog(): Promise<Pick<Library, 'frozen' | 'dishes'> | null> {
  const c = cloud()
  if (!c) return null
  const { data } = await c.from('catalog').select('frozen, dishes').eq('id', 'principal').maybeSingle()
  return (data as Pick<Library, 'frozen' | 'dishes'> | null) ?? null
}
/** Avaliações aprovadas que a Chef publicou */
export const reviewsOf = (dishes?: Record<string, string[]>): Review[] => { try { return JSON.parse(dishes?.__reviews?.[0] ?? '[]') } catch { return [] } }

// Pedidos do site
/** Envia o pedido ao banco online. O Supabase devolve `{ error }` em vez de lançar exceção, então aqui o erro é lançado de verdade
 *  (antes, falha de rede ou de permissão passava despercebida e o site dizia "Pedido enviado"). Devolve false se não há banco online ligado. */
export async function sendOrder(o: Order): Promise<boolean> {
  const c = cloud()
  if (!c) return false
  const { error } = await c.from('orders').insert({ id: o.id, data: o })
  if (error && error.code !== '23505') throw error // 23505: o mesmo pedido já tinha chegado (reenvio), tudo certo
  return true
}
/** Avaliação enviada pelo site: entra na mesma caixa dos pedidos e a Chef aprova no app */
export async function sendReview(r: Review): Promise<boolean> {
  const c = cloud()
  if (!c) return false
  const { error } = await c.from('orders').insert({ id: r.id, data: { ...r, _t: 'avaliacao' } })
  if (error && error.code !== '23505') throw error
  return true
}
/** Traz os pedidos novos e apaga do banco os que já foram trazidos (eles passam a morar nos dados do ERP) */
export async function takeOrders(): Promise<(Order & { _t?: string })[]> {
  const c = cloud()
  if (!c) return []
  const { data, error } = await c.from('orders').select('id, data').order('created_at')
  if (error) throw error
  return (data ?? []).map((r) => r.data as Order & { _t?: string })
}
export async function clearOrders(ids: string[]) {
  if (ids.length) await cloud()?.from('orders').delete().in('id', ids)
}
export function onNewOrder(cb: () => void) {
  const c = cloud()
  if (!c) return () => {}
  const ch = c.channel('orders').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, () => cb()).subscribe()
  return () => { c.removeChannel(ch) }
}
