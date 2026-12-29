import { payFor, type DB } from './store'

export interface CostLine { desc: string; value: number; from: 'equipe' | 'caixa'; id?: string }

/** Receita, custos e lucro de um evento. A equipe vem do ponto; o resto, das saídas do caixa ligadas ao evento. */
export function eventResult(db: DB, eventId: string) {
  const ev = db.events.find((e) => e.id === eventId)
  const lines: CostLine[] = []
  const punches = db.punches.filter((p) => p.eventId === eventId)
  for (const p of punches) {
    const s = db.staff.find((x) => x.id === p.staffId)
    if (s) lines.push({ desc: `Equipe · ${s.name.split(' ')[0]}`, value: payFor(s, p).total, from: 'equipe' })
  }
  // Se a equipe já está no ponto, a saída "Equipe" do caixa não entra de novo
  for (const c of db.cash.filter((x) => x.type === 'out' && x.eventId === eventId && !(punches.length && x.category === 'Equipe'))) {
    lines.push({ desc: c.desc, value: c.value, from: 'caixa', id: c.id })
  }
  const revenue = ev?.value ?? 0
  const cost = lines.reduce((a, l) => a + l.value, 0)
  const profit = revenue - cost
  return { revenue, cost, profit, margin: revenue ? profit / revenue : 0, lines, perGuest: ev?.guests ? cost / ev.guests : 0 }
}
