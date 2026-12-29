import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, FileEdit, Printer, Trash2 } from 'lucide-react'
import { renderSimple } from '@/lib/paged'
import { sameName } from '@/lib/phone'
import { lunchHours, monthLocked, payFor, useDB, type Punch, type Staff } from '@/lib/store'
import { useWebEditor } from '@/components/WebEditor'
import { addDays, brl, esc, fmtDate, fmtH, fmtWeekday, hoursBetween, monthKey, monthLabel, printHtml, TODAY, uid } from '@/lib/utils'
import { Big, Box, cap, Choice, inputCls, num, Q } from './ui'

const lunchTimes = (min: number) => {
  const end = 12 * 60 + min
  const f = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return { lunchOut: '12:00', lunchIn: f(end) }
}

export default function Clock({ onBack }: { onBack: () => void }) {
  const { db, set } = useDB()
  const easy = db.settings.easy
  const [name, setName] = useState('')
  const [f, setF] = useState({ date: TODAY, in: '08:00', out: '17:00', lunch: true, rate: String(easy.hourRate) })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  const [month, setMonth] = useState(monthKey(TODAY))
  const up = (p: Partial<typeof f>) => { setSaved(''); setF((x) => ({ ...x, ...p })) }
  const staff = db.staff.find((s) => sameName(s.name, name))

  const lunch = f.lunch ? lunchTimes(easy.lunchMin || 60) : {}
  const draft: Punch = { id: '', staffId: staff?.id ?? '', date: f.date, rate: num(f.rate), in: f.in, out: f.out, ...lunch }
  const dummy: Staff = staff ?? { id: '', name, role: '', type: 'horista', rate: num(f.rate), phone: '', active: true }
  const calc = f.in && f.out && f.in !== f.out ? payFor(dummy, draft) : null

  const pickName = (n: string) => {
    setName(n); setSaved('')
    const s = db.staff.find((x) => sameName(x.name, n))
    if (s && s.type === 'horista' && s.rate) setF((x) => ({ ...x, rate: String(s.rate) }))
  }
  const save = () => {
    const e: Record<string, string> = {}
    if (!name.trim()) e.name = 'Escreva o nome do funcionário.'
    if (!f.in || !f.out) e.time = 'Escolha a hora que entrou e a que saiu.'
    else if (f.in === f.out) e.time = 'A entrada e a saída estão iguais.'
    else if (calc && calc.hours > 16) e.time = 'Mais de 16 horas. Confira os horários.'
    if (!(num(f.rate) > 0)) e.rate = 'Escreva o valor da hora.'
    if (staff && monthLocked(db, staff.id, monthKey(f.date))) e.name = 'O mês deste funcionário já foi fechado no sistema completo.'
    setErrs(e)
    if (Object.keys(e).length) return
    const id = staff?.id ?? uid('s')
    const punch: Punch = { ...draft, id: uid('t'), staffId: id }
    set((s) => ({
      ...s,
      staff: staff ? s.staff : [...s.staff, { id, name: name.trim(), role: 'Auxiliar', type: 'horista', rate: num(f.rate), phone: '', active: true }],
      punches: [punch, ...s.punches],
    }))
    setSaved(`${name.trim()}: ${fmtH(calc?.hours ?? 0)} no dia ${fmtDate(f.date)}, ${brl(calc?.total ?? 0)}.`)
    setMonth(monthKey(f.date))
  }

  const rows = useMemo(() => {
    const ps = db.punches.filter((p) => monthKey(p.date) === month && p.amount == null)
    return db.staff.map((s) => {
      const mine = ps.filter((p) => p.staffId === s.id).sort((a, b) => a.date.localeCompare(b.date))
      const calcs = mine.map((p) => ({ p, c: payFor(s, p) }))
      return { s, calcs, hours: calcs.reduce((a, x) => a + x.c.hours, 0), total: calcs.reduce((a, x) => a + x.c.total, 0) }
    }).filter((r) => r.calcs.length)
  }, [db.punches, db.staff, month])
  const shift = (n: number) => setMonth(monthKey(addDays(`${month}-15`, n * 30)))

  const monthHtml = () => {
    const blocks = rows.flatMap((r) => [
      `<h2 class="h2 keep">${esc(r.s.name)} · ${fmtH(r.hours)} · ${brl(r.total)}</h2>`,
      `<table style="width:100%;border-collapse:collapse;font-size:10pt;margin-bottom:5mm"><thead><tr>${['Dia', 'Entrada', 'Saída', 'Almoço', 'Horas', 'Valor'].map((h) => `<th style="text-align:left;border-bottom:1px solid #999;padding:2mm">${h}</th>`).join('')}</tr></thead><tbody>${r.calcs.map(({ p, c }) => `<tr><td style="padding:1.5mm 2mm">${fmtDate(p.date)} ${esc(fmtWeekday(p.date))}</td><td style="padding:1.5mm 2mm">${p.in}</td><td style="padding:1.5mm 2mm">${p.out}</td><td style="padding:1.5mm 2mm">${lunchHours(p) ? 'Sim' : 'Não'}</td><td style="padding:1.5mm 2mm">${fmtH(c.hours)}</td><td style="padding:1.5mm 2mm">${brl(c.total)}</td></tr>`).join('')}</tbody></table>`,
    ])
    const total = rows.reduce((a, r) => a + r.total, 0)
    return renderSimple(db.settings, `Ponto ${monthLabel(month)}`, 'Ponto dos funcionários', monthLabel(month), [...blocks, `<p class="para"><b>Total do mês: ${brl(total)}</b></p>`])
  }
  const printMonth = () => printHtml(monthHtml())
  const ed = useWebEditor()
  const wordMonth = () => ed.open(monthHtml(), `Ponto ${monthLabel(month)}`)

  return (
    <div className="space-y-7">
      {ed.node}
      <Q label="1. Nome do funcionário" error={errs.name}>
        <input className={inputCls} list="easy-staff" value={name} onChange={(e) => pickName(e.target.value)} placeholder="Escreva ou escolha" autoComplete="off" />
        <datalist id="easy-staff">{db.staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.name} />)}</datalist>
      </Q>
      <Q label="2. Dia" hint={f.date ? <b >{cap(fmtWeekday(f.date))}</b> : undefined}><input type="date" className={inputCls} value={f.date} onChange={(e) => up({ date: e.target.value })} /></Q>
      <div className="grid grid-cols-2 gap-4">
        <Q label="3. Entrou às"><input type="time" className={`${inputCls} text-center`} value={f.in} onChange={(e) => up({ in: e.target.value })} /></Q>
        <Q label="4. Saiu às"><input type="time" className={`${inputCls} text-center`} value={f.out} onChange={(e) => up({ out: e.target.value })} /></Q>
      </div>
      {errs.time && <p role="alert" className="text-lg font-medium text-[var(--danger)] -mt-4">{errs.time}</p>}
      <Q group label="5. Almoçou?" hint={f.lunch ? `Desconta ${easy.lunchMin || 60} minutos do almoço.` : 'Não desconta nada.'}>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Almoçou">
          <Choice on={f.lunch} onClick={() => up({ lunch: true })}>Sim</Choice>
          <Choice on={!f.lunch} onClick={() => up({ lunch: false })}>Não</Choice>
        </div>
      </Q>
      <Q label="6. Valor da hora" error={errs.rate}>
        <div className="relative"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink-soft">R$</span><input className={`${inputCls} pl-14`} inputMode="decimal" value={f.rate} onChange={(e) => up({ rate: e.target.value })} /></div>
      </Q>
      <Box className="text-center bg-cream-2">
        <p className="text-lg text-ink-soft">{calc ? `Trabalhou ${fmtH(calc.hours)}` : 'Preencha os horários'}</p>
        <p className="text-4xl font-display text-wine">{brl(calc?.total ?? 0)}</p>
        <p className="text-lg text-ink-soft">a receber neste dia</p>
      </Box>
      {saved && <p role="status" className="rounded-2xl bg-[var(--ok-bg)] text-ok text-xl font-semibold p-4 flex gap-2 items-start"><Check size={26} className="shrink-0" />Salvo! {saved}</p>}
      <div className="space-y-3">
        <Big onClick={save} icon={<Check size={26} />}>Salvar ponto</Big>
        <Big kind="ghost" onClick={onBack}>Voltar ao início</Big>
      </div>

      <section className="pt-4 border-t border-line space-y-4">
        <h2 className="text-2xl font-display">Quanto pagar no mês</h2>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Mês anterior" className="w-14 h-14 rounded-2xl border-2 border-line bg-white grid place-items-center" onClick={() => shift(-1)}><ChevronLeft size={26} /></button>
          <p className="flex-1 text-center text-2xl font-semibold">{cap(monthLabel(month))}</p>
          <button type="button" aria-label="Próximo mês" className="w-14 h-14 rounded-2xl border-2 border-line bg-white grid place-items-center" onClick={() => shift(1)}><ChevronRight size={26} /></button>
        </div>
        {rows.length === 0 && <Box className="text-lg text-ink-soft text-center">Nenhum ponto neste mês.</Box>}
        {rows.map((r) => (
          <Box key={r.s.id}>
            <div className="flex justify-between items-baseline gap-3"><p className="text-2xl font-semibold">{r.s.name}</p><p className="text-2xl font-display text-wine">{brl(r.total)}</p></div>
            <p className="text-lg text-ink-soft">{r.calcs.length} dia(s) · {fmtH(r.hours)}</p>
            <ul className="mt-3 divide-y divide-line">
              {r.calcs.map(({ p, c }) => (
                <li key={p.id} className="py-3 flex items-center gap-3 text-lg">
                  <span className="flex-1"><b>{fmtDate(p.date).slice(0, 5)}</b> <span >{cap(fmtWeekday(p.date).slice(0, 3))}</span> · {p.in} às {p.out}{lunchHours(p) ? ' · almoço' : ''}<span className="block text-ink-soft">{fmtH(c.hours)} · {brl(c.total)}</span></span>
                  <button type="button" aria-label="Apagar este ponto" className="w-12 h-12 rounded-xl border-2 border-line grid place-items-center text-wine" onClick={() => { if (window.confirm('Apagar este ponto?')) set((s) => ({ ...s, punches: s.punches.filter((x) => x.id !== p.id) })) }}><Trash2 size={20} /></button>
                </li>
              ))}
            </ul>
          </Box>
        ))}
        {rows.length > 0 && <Big kind="outline" onClick={printMonth} icon={<Printer size={24} />}>Imprimir resumo do mês</Big>}
        {rows.length > 0 && <Big kind="outline" onClick={wordMonth} icon={<FileEdit size={24} />}>Editar resumo do mês</Big>}
      </section>
    </div>
  )
}
