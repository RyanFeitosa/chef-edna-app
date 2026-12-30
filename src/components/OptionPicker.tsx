import { useState } from 'react'
import { Check, Plus, X } from 'lucide-react'

/**
 * Lista de opções para marcar (bebidas, staff, equipamentos, observações).
 * As opções fixas vêm do código; as que a Chef cadastra ficam salvas e aparecem nos próximos documentos.
 */
export default function OptionPicker({ options, custom, value, onChange, onSave, onForget, placeholder = 'Nova opção…', wide = false }: {
  options: string[]; custom: string[]; value: string[]
  onChange: (v: string[]) => void; onSave: (t: string) => void; onForget: (t: string) => void
  placeholder?: string; wide?: boolean
}) {
  const [text, setText] = useState('')
  const [armed, setArmed] = useState<string | null>(null)
  const all = [...new Set([...options, ...custom])]
  const loose = value.filter((v) => !all.includes(v))
  // Mantém a ordem da lista de opções, com os itens avulsos no fim
  const order = (sel: string[]) => [...all.filter((o) => sel.includes(o)), ...sel.filter((v) => !all.includes(v))]
  const toggle = (o: string) => onChange(order(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]))
  const add = () => {
    const t = text.trim()
    if (!t) return
    if (!all.includes(t)) onSave(t)
    onChange(order([...value.filter((x) => x !== t), t]))
    setText('')
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2 min-h-7">
        <span className="text-xs text-ink-soft">{value.length ? `${value.length} marcada${value.length === 1 ? '' : 's'}` : 'Nenhuma marcada'}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!value.length} onClick={() => onChange([])}><X size={14} /> Desmarcar todas</button>
      </div>
      <div className={`grid gap-2 ${wide ? '' : 'sm:grid-cols-2'}`}>
        {[...all, ...loose].map((o) => {
          const on = value.includes(o)
          const mine = custom.includes(o) && !options.includes(o)
          return (
            <div key={o} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${on ? 'border-wine bg-wine-50' : 'border-line bg-white'}`}>
              <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={on} onChange={() => toggle(o)} />
                <span className="w-[18px] h-[18px] mt-0.5 rounded-md border-2 border-wine grid place-items-center text-white shrink-0 peer-checked:bg-wine peer-focus-visible:ring-2 ring-wine ring-offset-1">{on && <Check size={12} strokeWidth={3} />}</span>
                <span className="min-w-0">{o.replace(/\*\*/g, '')}{loose.includes(o) && <span className="text-ink-soft"> (só neste documento)</span>}</span>
              </label>
              {mine && (armed === o
                ? <button className="text-xs text-white bg-wine rounded-full px-2 py-0.5 shrink-0" onClick={() => { onForget(o); setArmed(null) }}>Apagar opção</button>
                : <button className="text-ink-soft hover:text-wine shrink-0 p-0.5" aria-label={`Apagar a opção ${o}`} title="Apagar esta opção salva" onClick={() => setArmed(o)}><X size={15} /></button>)}
            </div>
          )
        })}
      </div>
      <div className="flex gap-2 mt-2">
        <input className="input" aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button className="btn btn-ghost btn-sm shrink-0" onClick={add} disabled={!text.trim()}><Plus size={15} /> Salvar opção</button>
      </div>
    </div>
  )
}
