import { useRef, useState } from 'react'
import { toast } from '@/lib/toast'
import { Pencil, Plus, Star, Trash2, Upload } from 'lucide-react'
import { Field, Input, Select } from '@/components/ui'
import { EMPTY_BANK, type Bank } from '@/lib/store'
import { uid } from '@/lib/utils'

const FIELDS: { k: keyof Bank; label: string; wide?: boolean }[] = [
  { k: 'label', label: 'Apelido da conta (ex.: Bradesco empresa)', wide: true }, { k: 'bank', label: 'Banco' }, { k: 'agency', label: 'Agência' },
  { k: 'account', label: 'Conta' }, { k: 'holder', label: 'Nome do favorecido' }, { k: 'doc', label: 'CPF ou CNPJ do favorecido' }, { k: 'pixKey', label: 'Chave Pix' },
]

/** Lista de contas para receber. Os dados ficam só neste aparelho. */
export default function Banks({ banks, def, onChange }: { banks: Bank[]; def: string; onChange: (banks: Bank[], def: string) => void }) {
  const [edit, setEdit] = useState<Bank | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [msg, setMsgRaw] = useState('')
  const setMsg = (m: string) => { setMsgRaw(m); if (m) toast(m, /^(Não|A URL|A chave|O Supabase|Conectou, mas)/.test(m) ? 'erro' : /^Testando/.test(m) ? 'info' : 'ok') }
  const file = useRef<HTMLInputElement>(null)

  const save = (b: Bank) => {
    const list = banks.some((x) => x.id === b.id) ? banks.map((x) => (x.id === b.id ? b : x)) : [...banks, b]
    onChange(list, def || b.id)
    setEdit(null)
  }
  const remove = (id: string) => {
    const list = banks.filter((x) => x.id !== id)
    onChange(list, def === id ? list[0]?.id ?? '' : def)
    setArmed(null)
  }
  // Importa um arquivo .json com uma lista de contas (mesmos campos do formulário)
  const importFile = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text())
      const arr: Partial<Bank>[] = Array.isArray(raw) ? raw : raw.banks
      const add = arr.map((b) => ({ ...EMPTY_BANK, ...b, id: uid('b') }) as Bank).filter((b) => !banks.some((x) => x.account === b.account && x.bank === b.bank))
      onChange([...banks, ...add], def || add[0]?.id || '')
      setMsg(`${add.length} conta(s) importada(s).`)
    } catch {
      setMsg('Não consegui ler o arquivo. Use o arquivo .json de contas.')
    }
  }

  return (
    <div>
      <div className="space-y-2">
        {banks.map((b) => (
          <div key={b.id} className="rounded-2xl border border-line p-3 flex items-start gap-3">
            <button className={`btn btn-ghost btn-icon shrink-0 ${def === b.id ? 'text-wine' : 'text-ink-soft'}`} aria-label={def === b.id ? 'Conta padrão' : 'Usar como padrão'} title={def === b.id ? 'Conta padrão das faturas' : 'Usar como padrão'} onClick={() => onChange(banks, b.id)}>
              <Star size={16} fill={def === b.id ? 'currentColor' : 'none'} />
            </button>
            <div className="min-w-0 flex-1 text-sm">
              <b className="block">{b.label || b.bank}</b>
              <span className="text-ink-soft block">{b.bank} · ag. {b.agency} · {b.accType} {b.account}</span>
              <span className="text-ink-soft block truncate">{b.holder}{b.pixKey ? ` · Pix ${b.pixType ? `${b.pixType}: ` : ''}${b.pixKey}` : ''}</span>
            </div>
            <button className="btn btn-ghost btn-icon" aria-label="Editar conta" onClick={() => setEdit(b)}><Pencil size={15} /></button>
            {armed === b.id
              ? <button className="btn btn-sm bg-wine text-white" onClick={() => remove(b.id)}>Excluir</button>
              : <button className="btn btn-ghost btn-icon" aria-label="Excluir conta" onClick={() => setArmed(b.id)}><Trash2 size={15} /></button>}
          </div>
        ))}
        {!banks.length && <p className="text-sm text-ink-soft">Nenhuma conta cadastrada.</p>}
      </div>

      {edit ? (
        <div className="rounded-2xl bg-cream p-4 mt-3">
          <div className="grid sm:grid-cols-2 gap-3">
            {FIELDS.map((x) => (
              <Field key={x.k} label={x.label} className={x.wide ? 'sm:col-span-2' : ''}>
                <Input value={String(edit[x.k] ?? '')} onChange={(e) => setEdit({ ...edit, [x.k]: e.target.value })} />
              </Field>
            ))}
            <Field label="Tipo de conta"><Select value={edit.accType} onChange={(e) => setEdit({ ...edit, accType: e.target.value })}><option value="C/C">Conta corrente</option><option value="C/P">Conta poupança</option><option value="Pagamento">Conta de pagamento</option></Select></Field>
            <Field label="Documento do favorecido"><Select value={edit.docType} onChange={(e) => setEdit({ ...edit, docType: e.target.value })}><option>CPF</option><option>CNPJ</option></Select></Field>
            <Field label="Tipo da chave Pix"><Select value={edit.pixType} onChange={(e) => setEdit({ ...edit, pixType: e.target.value })}>{['CPF', 'CNPJ', 'Celular', 'E-mail', 'Aleatória'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button>
            <button className="btn btn-primary btn-sm" disabled={!edit.bank.trim() || !edit.holder.trim()} onClick={() => save(edit)}>Salvar conta</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn btn-outline btn-sm" onClick={() => setEdit({ ...EMPTY_BANK, id: uid('b') })}><Plus size={15} /> Cadastrar conta</button>
          <button className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}><Upload size={15} /> Importar arquivo de contas</button>
          <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
        </div>
      )}
      {msg && <p className="text-sm text-ink-soft mt-2" role="status">{msg}</p>}
    </div>
  )
}
