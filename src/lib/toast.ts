// Avisos rápidos (toasts) de sucesso, erro e informação, usados em todo o app.
export type ToastTone = 'ok' | 'erro' | 'info'
export interface ToastMsg { id: number; text: string; tone: ToastTone }
type Fn = (t: ToastMsg) => void
const subs = new Set<Fn>()
let n = 0
export const onToast = (f: Fn) => { subs.add(f); return () => { subs.delete(f) } }
export function toast(text: string, tone: ToastTone = 'ok') {
  const t = { id: ++n, text, tone }
  subs.forEach((f) => f(t))
}
