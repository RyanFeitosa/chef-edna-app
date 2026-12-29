import type { DB } from './store'

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export const sameName = (a?: string, b?: string) => !!a && !!b && norm(a) === norm(b)

/** Link do WhatsApp para o número do cliente (com DDI 55 quando faltar) */
export function waTo(phone: string | undefined, text: string) {
  let n = (phone ?? '').replace(/\D/g, '')
  if (!n) return ''
  if (n.length <= 11) n = `55${n}`
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`
}

/** Procura o telefone do cliente na ficha, nos eventos, documentos e pedidos */
export function phoneOf(db: DB, name: string, first?: string) {
  return first
    || db.clients.find((c) => sameName(c.name, name))?.phone
    || db.events.find((e) => sameName(e.client, name) && e.phone)?.phone
    || db.docs.find((d) => sameName(d.client, name) && d.phone)?.phone
    || db.orders.find((o) => sameName(o.name, name) && o.phone)?.phone
    || ''
}
