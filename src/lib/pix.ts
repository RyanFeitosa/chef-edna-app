// Pix "copia e cola" (BR Code estático) e QR Code gerado na hora, sem servidor
import qrcode from 'qrcode-generator'

const tlv = (id: string, v: string) => `${id}${String(v.length).padStart(2, '0')}${v}`
const ascii = (s: string, max: number) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-]/g, '').trim().slice(0, max)

function crc16(s: string) {
  let c = 0xffff
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff
  }
  return c.toString(16).toUpperCase().padStart(4, '0')
}

/** Chave no formato que o Pix exige (celular com +55, CPF/CNPJ só números, e-mail minúsculo) */
export function normalizeKey(key: string, type = '') {
  const k = key.trim()
  const digits = k.replace(/\D/g, '')
  const t = type.toLowerCase()
  if (t.startsWith('e-mail') || k.includes('@')) return k.toLowerCase()
  if (t.startsWith('cel') || t.startsWith('tel')) return k.startsWith('+') ? `+${digits}` : `+55${digits.replace(/^55(?=\d{10,11}$)/, '')}`
  if (t === 'cpf' || t === 'cnpj') return digits
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(k)) return k.toLowerCase()
  if (digits.length === 11 && /^[\d.\-\s]+$/.test(k)) return digits
  if (digits.length === 14 && /^[\d./\-\s]+$/.test(k)) return digits
  return k
}

export function pixPayload(o: { key: string; keyType?: string; name: string; city: string; amount?: number; txid?: string }) {
  const key = normalizeKey(o.key, o.keyType)
  if (!key) return ''
  const amount = o.amount && o.amount > 0 ? o.amount.toFixed(2) : ''
  const txid = (o.txid ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const body =
    tlv('00', '01') + tlv('01', '11') +
    tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', key)) +
    tlv('52', '0000') + tlv('53', '986') + (amount ? tlv('54', amount) : '') + tlv('58', 'BR') +
    tlv('59', ascii(o.name, 25) || 'CHEF EDNA') + tlv('60', (ascii(o.city, 15) || 'SAO PAULO').toUpperCase()) +
    tlv('62', tlv('05', txid)) + '6304'
  return body + crc16(body)
}

/** QR Code como SVG (vetor, nítido na impressão) */
export function qrSvg(text: string, px = 110) {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR Code Pix"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
}
