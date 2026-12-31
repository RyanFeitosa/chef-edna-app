import { useState } from 'react'
import { Field, Input, Modal, Select } from '@/components/ui'
import { useDB } from '@/lib/store'
import { receivePayment, type PayRow } from '@/lib/receive'
import { brl } from '@/lib/utils'

export const METHODS = ['PIX', 'Transferência', 'Dinheiro', 'Cartão', 'Boleto']
const bankTitle = (b: { label: string; bank: string }) => b.label || b.bank || 'Conta'

/** Janela "Registrar pagamento" (v29: usada no Financeiro e no Comercial). Lança a entrada no caixa e marca o que foi recebido. */
export default function PayForm({ row, onClose, onDone, docId, suggest }: { row: PayRow; onClose: () => void; onDone?: () => void; /** fatura que este recebimento quita */ docId?: string; /** valor sugerido (ex.: 50% de entrada, ou o valor da fatura) */ suggest?: number }) {
  const { db, set } = useDB()
  const { e, p } = row
  const bal = Math.round((p.total - p.paid) * 100) / 100
  const [v, setV] = useState(String(suggest && suggest > 0 ? Math.min(bal, Math.round(suggest * 100) / 100) : bal))
  const [m, setM] = useState(db.settings.defaultMethod || 'PIX')
  const [bank, setBank] = useState(db.settings.defaultBank || db.settings.banks[0]?.id || '')
  const [err, setErr] = useState('')
  const submit = () => {
    if (!(+v > 0) || +v > bal + 0.001) return setErr(`Informe um valor entre R$ 0,01 e ${brl(bal)}.`)
    set((s) => receivePayment(s, row, +v, m, bank, { docId }))
    onDone?.()
    onClose()
  }
  return (
    <Modal title="Registrar pagamento" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Confirmar recebimento</button></>}>
      <p className="mb-4 text-ink-soft">{e.type} — <b className="text-ink">{e.client}</b> · saldo em aberto <b className="text-wine">{brl(bal)}</b></p>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Valor recebido (R$)" error={err}><Input type="number" step="0.01" value={v} onChange={(x) => setV(x.target.value)} invalid={!!err} /></Field>
        <Field label="Forma de pagamento"><Select value={m} onChange={(x) => setM(x.target.value)}>{METHODS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        {db.settings.banks.length > 0 && <Field label="Entrou em qual conta?" className="sm:col-span-2"><Select value={bank} onChange={(x) => setBank(x.target.value)}><option value="">Não informar</option>{db.settings.banks.map((b) => <option key={b.id} value={b.id}>{bankTitle(b)}</option>)}</Select></Field>}
      </div>
      <p className="text-sm text-ink-soft mt-4">O valor entra no fluxo de caixa e o evento ou a fatura ficam marcados como recebidos.</p>
    </Modal>
  )
}
