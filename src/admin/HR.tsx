import { useEffect, useMemo, useState } from 'react'
import { useSort } from '@/lib/sort'
import { toast } from '@/lib/toast'
import StaffLists from './StaffLists'
import { drawPayslip, type Slip } from '@/lib/payslip'
import { Banknote, HandCoins, Undo2, Download, FileImage, LayoutGrid, List, Lock, Share2, Pencil, Phone, Plus, Trash2, UserPlus, Utensils } from 'lucide-react'
import { Badge, Empty, Field, Input, Modal, PageHead, Select, Tabs, Textarea } from '@/components/ui'
import { STAFF_OPTIONS } from '@/lib/templates'
import { advanceBalance, isLegacyClosure, isPunchPaid, lunchHours, monthLocked, payFor, useDB, type Closure, type Punch, type Staff } from '@/lib/store'
import { useAdminNav } from './nav'
import { brl, fmtDate, fmtH, hoursBetween, monthKey, monthLabel, saveFile, TODAY, uid } from '@/lib/utils'

export default function HR() {
  const { db, set } = useDB()
  const { intent, clear } = useAdminNav()
  const [tab, setTab] = useState<'colab' | 'ponto' | 'fech' | 'lista'>((['colab', 'ponto', 'fech', 'lista'] as const).find((t) => t === intent.tab) ?? 'colab')
  useEffect(() => { if (intent.tab) clear() }, [intent, clear])
  const [slip, setSlip] = useState<Slip | null>(null)
  const [staffForm, setStaffForm] = useState<Staff | null>(null)
  const [delStaff, setDelStaff] = useState<Staff | null>(null)
  const [view, setViewState] = useState<'cartoes' | 'lista'>(() => (localStorage.getItem('chef-edna-equipe-view') === 'lista' ? 'lista' : 'cartoes'))
  const setView = (v: 'cartoes' | 'lista') => { setViewState(v); try { localStorage.setItem('chef-edna-equipe-view', v) } catch { /* sem armazenamento */ } }
  const removeStaff = (st: Staff) => { set((d) => ({ ...d, staff: d.staff.filter((x) => x.id !== st.id), punches: d.punches.filter((p) => p.staffId !== st.id), closures: d.closures.filter((c) => c.staffId !== st.id) })); setDelStaff(null) }
  const [punchForm, setPunchForm] = useState(false)
  const [month, setMonth] = useState(monthKey(TODAY))
  // Confirmação dentro da página: 1º clique arma, 2º confirma
  const [armed, setArmed] = useState<string | null>(null)

  const months = useMemo(() => [...new Set([monthKey(TODAY), ...db.punches.map((p) => monthKey(p.date))])].sort().reverse(), [db.punches])
  const round2 = (n: number) => Math.round(n * 100) / 100
  const rows = useMemo(() => db.staff.map((s) => {
    const ps = db.punches.filter((p) => p.staffId === s.id && monthKey(p.date) === month)
    const calc = ps.map((p) => ({ p, c: payFor(s, p), paid: isPunchPaid(db, p) }))
    const sum = (k: 'hours' | 'extra' | 'base' | 'extraPay' | 'total') => calc.reduce((a, x) => a + x.c[k], 0)
    const total = sum('total')
    const paidGross = calc.filter((x) => x.paid).reduce((a, x) => a + x.c.total, 0)
    const unpaid = ps.filter((p) => !isPunchPaid(db, p))
    return { s, days: new Set(ps.map((p) => p.date)).size, hours: sum('hours'), extra: sum('extra'), base: sum('base'), extraPay: sum('extraPay'), total, n: ps.length, paidGross, due: round2(total - paidGross), unpaid, adv: advanceBalance(db, s.id), locked: monthLocked(db, s.id, month) }
  }), [db, month])
  const shown = rows.filter((r) => r.n > 0 || r.adv > 0)
  const open = rows.filter((r) => r.unpaid.length > 0)
  const grand = open.reduce((a, r) => a + r.due, 0)
  const history = db.closures.filter((c) => c.month === month && db.staff.some((s) => s.id === c.staffId)).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  const [payRow, setPayRow] = useState<Row | null>(null)
  const [advFor, setAdvFor] = useState<string | null>(null)
  const [undo, setUndo] = useState<string | null>(null)

  type Row = (typeof rows)[number]
  // Ordenação por clique nos cabeçalhos (v23)
  const staffSort = useSort(db.staff, [(s) => s.name, (s) => s.role, (s) => s.type, (s) => s.phone, (s) => s.rate, null])
  const punchRows = [...db.punches].sort((a, b) => b.date.localeCompare(a.date)).flatMap((p) => {
    const s = db.staff.find((x) => x.id === p.staffId)
    return s ? [{ p, s, c: payFor(s, p), ev: db.events.find((e) => e.id === p.eventId) }] : []
  })
  const punchSort = useSort(punchRows, [(x) => x.p.date, (x) => x.s.name, (x) => (x.ev ? `${x.ev.type} ${x.ev.client}` : 'Produção / sem evento'), (x) => x.p.in, (x) => x.p.lunchOut, (x) => x.p.out, (x) => x.c.hours, (x) => x.c.total, null])
  const statusOf = (r: Row) => (r.n === 0 ? null : r.unpaid.length === 0 ? 'pago' : r.paidGross > 0 ? 'parcial' : 'aberto')
  const closeSort = useSort(shown, [(r) => r.s.name, (r) => r.days, (r) => r.hours, (r) => r.total, (r) => r.paidGross, (r) => r.adv, (r) => r.due, (r) => statusOf(r) ?? 'zzz', null])
  const punchRow = (s: Staff, p: Punch) => {
    const c = payFor(s, p)
    const ev = db.events.find((e) => e.id === p.eventId)
    return {
      date: fmtDate(p.date).slice(0, 5), desc: ev ? `${ev.type} — ${ev.client}` : 'Produção / sem evento', value: c.total,
      detail: p.amount != null ? `Valor combinado · ${p.in} às ${p.out}` : `${fmtH(c.hours)} trabalhadas`,
    }
  }
  const slipForClosure = (c: Closure): Slip | null => {
    const s = db.staff.find((x) => x.id === c.staffId)
    if (!s) return null
    const base = { name: s.name, role: s.role, ref: monthLabel(c.month), paidOn: fmtDate(c.date ?? TODAY), method: c.method ?? 'PIX', closureId: c.id, note: c.kind === 'adiantamento' ? undefined : c.note }
    if (c.kind === 'adiantamento') return { ...base, total: c.amount, rows: [{ date: fmtDate(c.date ?? TODAY).slice(0, 5), desc: 'Adiantamento', detail: c.note || 'Será descontado de um próximo pagamento', value: c.amount }] }
    const ps = db.punches.filter((p) => p.staffId === s.id && (c.punchIds ? c.punchIds.includes(p.id) : monthKey(p.date) === c.month)).sort((a, b) => a.date.localeCompare(b.date))
    const rows = ps.map((p) => punchRow(s, p))
    if (c.discount) rows.push({ date: '', desc: 'Desconto de adiantamento', detail: 'Valor já recebido antes', value: -c.discount })
    return { ...base, total: c.amount, rows }
  }
  /** Paga os dias escolhidos (um grupo de dias, o mês todo ou só parte), descontando adiantamentos se pedido */
  const settle = (s: Staff, ps: Punch[], discount: number, method: string, date: string, note: string) => {
    const gross = round2(ps.reduce((a, p) => a + payFor(s, p).total, 0))
    const disc = round2(Math.min(Math.max(0, discount), gross, advanceBalance(db, s.id)))
    const net = round2(gross - disc)
    const id = uid('z')
    const cashId = uid('c')
    const allocs: { id: string; amount: number }[] = []
    let left = disc
    const advs = db.closures.filter((c) => c.kind === 'adiantamento' && c.staffId === s.id && c.id && c.amount - (c.used ?? 0) > 0.004).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    for (const a of advs) { if (left <= 0.004) break; const take = round2(Math.min(left, a.amount - (a.used ?? 0))); allocs.push({ id: a.id!, amount: take }); left = round2(left - take) }
    const days = new Set(ps.map((p) => p.date)).size
    const closure: Closure = { id, kind: 'pagamento', month, staffId: s.id, amount: net, gross, discount: disc, date, method, punchIds: ps.map((p) => p.id), allocs, cashId, note: note.trim() || undefined }
    set((d) => ({
      ...d,
      closures: [...d.closures.map((c) => { const al = allocs.find((x) => x.id === c.id); return al ? { ...c, used: round2((c.used ?? 0) + al.amount) } : c }), closure],
      cash: net > 0 ? [...d.cash, { id: cashId, type: 'out' as const, desc: `Pagamento ${s.name} (${monthLabel(month)} · ${days} ${days === 1 ? 'dia' : 'dias'})`, category: 'Equipe', date, method, value: net }] : d.cash,
    }))
    return slipForClosure(closure)
  }
  const advance = (s: Staff, value: number, method: string, date: string, note: string) => {
    const id = uid('z')
    const cashId = uid('c')
    set((d) => ({
      ...d,
      closures: [...d.closures, { id, kind: 'adiantamento', month: monthKey(date), staffId: s.id, amount: round2(value), used: 0, date, method, cashId, note: note.trim() || undefined }],
      cash: [...d.cash, { id: cashId, type: 'out' as const, desc: `Adiantamento ${s.name}`, category: 'Equipe', date, method, value: round2(value) }],
    }))
    if (monthKey(date) !== month) setMonth(monthKey(date))
  }
  const undoClosure = (c: Closure) => {
    setUndo(null)
    set((d) => ({
      ...d,
      closures: d.closures.filter((x) => x !== c && !(c.id && x.id === c.id)).map((x) => { const al = c.allocs?.find((a) => a.id === x.id); return al ? { ...x, used: Math.max(0, round2((x.used ?? 0) - al.amount)) } : x }),
      cash: c.cashId ? d.cash.filter((x) => x.id !== c.cashId) : d.cash,
    }))
  }
  /** Pagar todos: o que falta de cada colaborador, já descontando os adiantamentos */
  const payAll = (list: Row[]) => {
    setArmed(null)
    list.forEach((r) => settle(r.s, r.unpaid, r.adv, 'PIX', TODAY, ''))
  }

  return (
    <>
      <PageHead title="Gestão RH" sub="Equipe, ponto por evento e pagamentos." actions={tab === 'colab' ? <button className="btn btn-primary" onClick={() => setStaffForm({ id: uid('f'), name: '', role: '', type: 'diarista', rate: 0, phone: '', active: true, doc: '', eventRate: 0 })}><UserPlus size={18} /> Novo colaborador</button> : tab === 'ponto' ? <button className="btn btn-primary" onClick={() => setPunchForm(true)}><Plus size={18} /> Registrar ponto</button> : undefined} />
      <Tabs value={tab} onChange={setTab} items={[{ id: 'colab', label: 'Colaboradores' }, { id: 'ponto', label: 'Ponto' }, { id: 'fech', label: 'Pagamentos' }, { id: 'lista', label: 'Lista de Staff' }]} />

      {tab === 'colab' && (db.staff.length === 0 ? <div className="card mt-4"><Empty title="Nenhum colaborador" /></div> : (
        <>
          <div className="flex items-center justify-between gap-3 mt-4">
            <p className="text-sm text-ink-soft">{db.staff.length} {db.staff.length === 1 ? 'colaborador' : 'colaboradores'}</p>
            <div className="inline-flex rounded-full border border-line p-0.5 bg-[var(--surface)]" role="group" aria-label="Modo de visualização">
              <button className={`btn btn-sm !rounded-full ${view === 'cartoes' ? 'btn-primary' : 'btn-ghost border-transparent'}`} aria-pressed={view === 'cartoes'} onClick={() => setView('cartoes')}><LayoutGrid size={15} /> Cartões</button>
              <button className={`btn btn-sm !rounded-full ${view === 'lista' ? 'btn-primary' : 'btn-ghost border-transparent'}`} aria-pressed={view === 'lista'} onClick={() => setView('lista')}><List size={15} /> Lista</button>
            </div>
          </div>
          {view === 'cartoes' ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 mt-3">
              {db.staff.map((s) => (
                <div key={s.id} className={`card p-5 ${s.active ? '' : 'opacity-60'}`}>
                  <div className="flex items-start gap-3">
                    <span className="w-12 h-12 rounded-full bg-wine-100 text-wine-dark font-display text-lg grid place-items-center shrink-0">{s.name.split(' ').slice(0, 2).map((x) => x[0]).join('')}</span>
                    <div className="min-w-0 flex-1"><b className="block truncate">{s.name}</b><span className="text-sm text-ink-soft">{s.role}</span></div>
                    <button className="btn btn-ghost btn-icon" aria-label={`Editar ${s.name}`} title="Editar" onClick={() => setStaffForm(s)}><Pencil size={15} /></button>
                    <button className="btn btn-ghost btn-icon" aria-label={`Excluir ${s.name}`} title="Excluir" onClick={() => setDelStaff(s)}><Trash2 size={15} /></button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-4"><Badge tone={s.type === 'horista' ? 'info' : 'neutral'}>{s.type === 'horista' ? 'Horista' : 'Diarista'}</Badge>{!s.active && <Badge tone="bad">Inativo</Badge>}</div>
                  <div className="flex justify-between items-end mt-4 text-sm"><span className="flex items-center gap-1.5 text-ink-soft"><Phone size={14} /> {s.phone}</span><b className="font-display text-lg text-wine">{brl(s.rate)}<span className="text-xs font-sans text-ink-soft">/{s.type === 'horista' ? 'h' : 'dia'}</span></b></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="card mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-soft border-b border-line">{staffSort.th(0, 'Nome', 'font-medium p-3')}{staffSort.th(1, 'Função', 'font-medium p-3')}{staffSort.th(2, 'Tipo', 'font-medium p-3 hidden sm:table-cell')}{staffSort.th(3, 'Telefone', 'font-medium p-3 hidden md:table-cell')}{staffSort.th(4, 'Valor', 'font-medium p-3 text-right')}<th className="p-3"><span className="sr-only">Ações</span></th></tr></thead>
                <tbody>
                  {staffSort.sorted.map((s) => (
                    <tr key={s.id} className={`border-b border-line last:border-0 ${s.active ? '' : 'opacity-60'}`}>
                      <td className="p-3"><b>{s.name}</b>{!s.active && <> <Badge tone="bad">Inativo</Badge></>}</td>
                      <td className="p-3 text-ink-soft">{s.role}</td>
                      <td className="p-3 hidden sm:table-cell">{s.type === 'horista' ? 'Horista' : 'Diarista'}</td>
                      <td className="p-3 hidden md:table-cell text-ink-soft">{s.phone}</td>
                      <td className="p-3 text-right whitespace-nowrap tabular-nums">{brl(s.rate)}<span className="text-xs text-ink-soft">/{s.type === 'horista' ? 'h' : 'dia'}</span></td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <button className="btn btn-ghost btn-icon" aria-label={`Editar ${s.name}`} title="Editar" onClick={() => setStaffForm(s)}><Pencil size={15} /></button>
                        <button className="btn btn-ghost btn-icon" aria-label={`Excluir ${s.name}`} title="Excluir" onClick={() => setDelStaff(s)}><Trash2 size={15} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ))}
      {delStaff && (
        <Modal title="Excluir colaborador" onClose={() => setDelStaff(null)} footer={<><button className="btn btn-ghost" onClick={() => setDelStaff(null)}>Cancelar</button><button className="btn bg-wine text-white" onClick={() => removeStaff(delStaff)}><Trash2 size={16} /> Excluir {delStaff.name.split(' ')[0]}</button></>}>
          <p>Excluir <b>{delStaff.name}</b> da equipe?</p>
          <p className="text-sm text-ink-soft mt-2">Também serão apagados {db.punches.filter((p) => p.staffId === delStaff.id).length} registros de ponto e {db.closures.filter((c) => c.staffId === delStaff.id).length} pagamentos e adiantamentos dessa pessoa. Se só quiser parar de usar, é melhor editar e marcar como inativo.</p>
        </Modal>
      )}

      {tab === 'ponto' && (
        <div className="card mt-4 overflow-x-auto">
          {db.punches.length === 0 ? <Empty title="Nenhum ponto registrado" action={<button className="btn btn-primary btn-sm" onClick={() => setPunchForm(true)}>Registrar ponto</button>} /> : (
            <table className="rtable w-full md:min-w-[800px]">
              <thead><tr>{punchSort.th(0, 'Data')}{punchSort.th(1, 'Colaborador')}{punchSort.th(2, 'Evento')}{punchSort.th(3, 'Entrada')}{punchSort.th(4, 'Almoço')}{punchSort.th(5, 'Saída')}{punchSort.th(6, 'Horas', 'th text-right')}{punchSort.th(7, 'Valor', 'th text-right')}<th className="th" /></tr></thead>
              <tbody>
                {punchSort.sorted.map(({ p, s, c, ev }) => {
                  return (
                    <tr key={p.id}>
                      <td className="td whitespace-nowrap">{fmtDate(p.date)}</td><td className="td">{s.name}</td><td className="td text-ink-soft">{ev ? `${ev.type} — ${ev.client}` : 'Produção / sem evento'}</td>
                      <td className="td">{p.in}</td><td className="td whitespace-nowrap text-ink-soft">{p.lunchOut && p.lunchIn ? `${p.lunchOut} às ${p.lunchIn}` : '—'}</td><td className="td">{p.out}</td><td className="td text-right tabular-nums">{fmtH(c.hours)}</td>
                      <td className="td text-right tabular-nums whitespace-nowrap">{brl(c.total)}{p.amount != null && <span className="block text-xs text-ink-soft">combinado</span>}</td>
                      <td className="td"><button className="btn btn-ghost btn-icon" aria-label="Excluir ponto" disabled={isPunchPaid(db, p)} onClick={() => set((d) => ({ ...d, punches: d.punches.filter((x) => x.id !== p.id) }))}><Trash2 size={15} /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'fech' && (
        <>
          <div className="flex flex-wrap items-end gap-4 mt-4">
            <button className="btn btn-outline order-last sm:order-none sm:ml-auto sm:mb-0.5" disabled={!db.staff.length} onClick={() => setAdvFor(db.staff.find((x) => x.active)?.id ?? db.staff[0]?.id ?? '')}><HandCoins size={16} /> Lançar adiantamento</button>
            <div className="w-56"><Field label="Mês de referência"><Select value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select></Field></div>
            <p className="text-sm text-ink-soft flex-1 min-w-60"><b>Eventos:</b> paga o valor combinado com o colaborador, sem contar horas. <b>Produção / sem evento:</b> horista recebe valor × horas e diarista recebe a diária. Freelancers não recebem hora extra. Dá para pagar <b>vários pagamentos no mês</b>, <b>agrupar só alguns dias</b> e lançar <b>adiantamentos</b>, que são descontados depois.</p>
          </div>
          <div className="card mt-4 overflow-x-auto">
            <table className="rtable w-full md:min-w-[1100px]">
              <thead><tr>{closeSort.th(0, 'Colaborador')}{closeSort.th(1, 'Dias', 'th text-right')}{closeSort.th(2, 'Horas', 'th text-right')}{closeSort.th(3, 'Total do mês', 'th text-right')}{closeSort.th(4, 'Já pago', 'th text-right')}{closeSort.th(5, 'Adiantado a descontar', 'th text-right')}{closeSort.th(6, 'A pagar', 'th text-right')}{closeSort.th(7, 'Situação')}<th className="th text-right">Pagamento</th></tr></thead>
              <tbody>
                {closeSort.sorted.map((r) => {
                  const status = statusOf(r)
                  return (
                    <tr key={r.s.id}>
                      <td className="td"><b>{r.s.name}</b><span className="block text-xs text-ink-soft">{r.s.type === 'horista' ? `${brl(r.s.rate)}/h` : `${brl(r.s.rate)}/dia`}</span></td>
                      <td className="td text-right tabular-nums">{r.days}</td><td className="td text-right tabular-nums">{fmtH(r.hours)}</td><td className="td text-right tabular-nums">{brl(r.total)}</td>
                      <td className="td text-right tabular-nums">{r.paidGross ? brl(r.paidGross) : '—'}</td>
                      <td className="td text-right tabular-nums">{r.adv ? <span className="text-wine">{brl(r.adv)}</span> : '—'}</td>
                      <td className="td text-right tabular-nums font-semibold">{brl(r.due)}</td>
                      <td className="td">{status === 'pago' ? <Badge tone="ok"><Lock size={11} /> Pago</Badge> : status === 'parcial' ? <Badge tone="info">Parcial</Badge> : status === 'aberto' ? <Badge tone="warn">Em aberto</Badge> : <Badge tone="neutral">Só adiantamento</Badge>}</td>
                      <td className="td text-right">
                        <span className="inline-flex flex-wrap justify-end gap-1">
                          {r.unpaid.length > 0 && <button className="btn btn-outline btn-sm" onClick={() => setPayRow(r)}><Banknote size={15} /> Pagar</button>}
                          <button className="btn btn-ghost btn-sm" onClick={() => setAdvFor(r.s.id)}><HandCoins size={15} /> Adiantamento</button>
                        </span>
                      </td>
                    </tr>
                  )
                })}
                {!shown.length && <tr><td colSpan={12}><Empty title="Sem pontos neste mês" /></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="card mt-4 p-5 flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-sm text-ink-soft">Total a pagar em aberto</p><p className="text-xs text-ink-soft">Cada pagamento e cada adiantamento vira uma saída na categoria Equipe do Financeiro.</p><p className="font-display text-3xl text-wine">{brl(grand)}</p></div>
            {armed === '*'
              ? <span className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => payAll(open)}>Confirmar {open.length} pagamento(s) de {brl(grand)}</button><button className="btn btn-ghost" onClick={() => setArmed(null)}>Cancelar</button></span>
              : <button className="btn btn-primary" disabled={!open.length} onClick={() => setArmed('*')}><Lock size={17} /> Pagar todos e lançar no Financeiro</button>}
          </div>
          <h2 className="text-lg mt-6 mb-2">Histórico de pagamentos e adiantamentos · {monthLabel(month)}</h2>
          <div className="card divide-y divide-line">
            {history.length === 0 && <p className="p-4 text-sm text-ink-soft">Nenhum pagamento lançado neste mês.</p>}
            {history.map((c, i) => {
              const s = db.staff.find((x) => x.id === c.staffId)!
              const key = c.id ?? `${c.staffId}-${i}`
              const days = c.punchIds ? new Set(db.punches.filter((p) => c.punchIds!.includes(p.id)).map((p) => p.date)).size : null
              const blocked = c.kind === 'adiantamento' && (c.used ?? 0) > 0
              return (
                <div key={key} className="p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <b>{s.name}</b> <Badge tone={c.kind === 'adiantamento' ? 'warn' : 'ok'}>{c.kind === 'adiantamento' ? 'Adiantamento' : isLegacyClosure(c) ? 'Mês fechado' : 'Pagamento'}</Badge>
                    <span className="block text-xs text-ink-soft">{fmtDate(c.date ?? TODAY)} · {c.method ?? 'PIX'}{days ? ` · ${days} ${days === 1 ? 'dia' : 'dias'}` : ''}{c.discount ? ` · desconto de adiantamento ${brl(c.discount)} (bruto ${brl(c.gross ?? 0)})` : ''}{c.kind === 'adiantamento' ? ` · já descontado ${brl(c.used ?? 0)} de ${brl(c.amount)}` : ''}{c.note ? ` · ${c.note}` : ''}</span>
                  </div>
                  <b className="tabular-nums">{brl(c.amount)}</b>
                  <span className="inline-flex gap-1">
                    <button className="btn btn-ghost btn-sm" onClick={() => { const sl = slipForClosure(c); if (sl) setSlip(sl) }}><FileImage size={15} /> Demonstrativo</button>
                    {!isLegacyClosure(c) && (undo === key
                      ? <button className="btn btn-sm bg-wine text-white" onClick={() => undoClosure(c)}>Confirmar desfazer</button>
                      : <button className="btn btn-ghost btn-sm" disabled={blocked} title={blocked ? 'Este adiantamento já foi descontado em um pagamento' : 'Desfazer este lançamento (também sai do Financeiro)'} onClick={() => setUndo(key)}><Undo2 size={15} /> Desfazer</button>)}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      {tab === 'lista' && <StaffLists />}
      {slip && <SlipModal slip={slip} onClose={() => setSlip(null)} />}
      {payRow && <PayModal row={payRow} month={month} onClose={() => setPayRow(null)} onConfirm={(ps, disc, method, date, note) => { const sl = settle(payRow.s, ps, disc, method, date, note); setPayRow(null); if (sl) setSlip(sl) }} />}
      {advFor && <AdvanceModal staffs={db.staff.filter((x) => x.active || x.id === advFor)} initial={advFor} onClose={() => setAdvFor(null)} onConfirm={(st, v, method, date, note) => { advance(st, v, method, date, note); setAdvFor(null) }} />}
      {staffForm && <StaffForm s={staffForm} isNew={!db.staff.some((x) => x.id === staffForm.id)} onClose={() => setStaffForm(null)} onSave={(s) => { set((d) => ({ ...d, staff: d.staff.some((x) => x.id === s.id) ? d.staff.map((x) => (x.id === s.id ? s : x)) : [...d.staff, s] })); setStaffForm(null) }} />}
      {punchForm && <PunchForm onClose={() => setPunchForm(false)} onSave={(ps, keepOpen) => { set((d) => ({ ...d, punches: [...d.punches, ...ps] })); setMonth(monthKey(ps[0].date)); toast(ps.length === 1 ? `Ponto de ${db.staff.find((s) => s.id === ps[0].staffId)?.name.split(' ')[0] ?? ''} registrado.` : `${ps.length} pontos registrados.`); if (!keepOpen) setPunchForm(false) }} />}
    </>
  )
}

function StaffForm({ s, isNew, onClose, onSave }: { s: Staff; isNew: boolean; onClose: () => void; onSave: (s: Staff) => void }) {
  const [f, setF] = useState(s)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Informe o nome.'
    if (!f.role.trim()) e.role = 'Informe a função.'
    if (!(f.rate > 0)) e.rate = 'Informe o valor.'
    if (f.phone && f.phone.replace(/\D/g, '').length < 10) e.phone = 'Telefone inválido.'
    setErrs(e)
    if (!Object.keys(e).length) onSave(f)
  }
  return (
    <Modal title={isNew ? 'Novo colaborador' : 'Editar colaborador'} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={submit}>Salvar</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Nome *" error={errs.name} className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} invalid={!!errs.name} /></Field>
        <Field label="Função *" error={errs.role}><><Input list="funcoes-staff" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} invalid={!!errs.role} /><datalist id="funcoes-staff">{STAFF_OPTIONS.map((r) => <option key={r} value={r} />)}</datalist></></Field>
        <Field label="Telefone" error={errs.phone}><Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} invalid={!!errs.phone} /></Field>
        <Field label="Tipo de contratação"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Staff['type'] })}><option value="horista">Horista</option><option value="diarista">Diarista</option></Select></Field>
        <Field label={f.type === 'horista' ? 'Valor da hora, produção (R$) *' : 'Valor da diária, produção (R$) *'} error={errs.rate}><Input type="number" min={0} step="0.01" value={f.rate || ''} onChange={(e) => setF({ ...f, rate: +e.target.value })} invalid={!!errs.rate} /></Field>
        <Field label="Valor padrão por evento (R$)"><Input type="number" min={0} step="0.01" value={f.eventRate || ''} onChange={(e) => setF({ ...f, eventRate: +e.target.value })} /></Field>
        <Field label="RG ou CPF (para a Lista de Staff)"><Input value={f.doc ?? ''} onChange={(e) => setF({ ...f, doc: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Colaborador ativo</label>
      </div>
    </Modal>
  )
}

/** Registro de ponto rápido (v23): várias pessoas de uma vez com o mesmo horário; "continuar" mantém data, evento e horários para o próximo lote. */
const PONTO_KEY = 'chef-edna-ponto-ultimo'
function PunchForm({ onClose, onSave }: { onClose: () => void; onSave: (ps: Punch[], keepOpen: boolean) => void }) {
  const { db } = useDB()
  const last = (() => { try { return JSON.parse(localStorage.getItem(PONTO_KEY) || '{}') as Partial<{ in: string; out: string; lunch: boolean; lunchOut: string; lunchIn: string }> } catch { return {} } })()
  const [ids, setIds] = useState<string[]>([])
  const [f, setF] = useState({ eventId: '', date: TODAY, in: last.in ?? '09:00', out: last.out ?? '18:00', lunch: last.lunch ?? true, lunchOut: last.lunchOut ?? '12:00', lunchIn: last.lunchIn ?? '13:00', amount: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const active = db.staff.filter((s) => s.active)
  const lunch = f.lunch && f.lunchOut && f.lunchIn ? { lunchOut: f.lunchOut, lunchIn: f.lunchIn } : {}
  const total = f.in && f.out ? hoursBetween(f.in, f.out) : 0
  const h = total - lunchHours(lunch)
  const has = (sid: string) => db.punches.some((p) => p.staffId === sid && p.date === f.date)
  const toggle = (sid: string) => setIds((l) => (l.includes(sid) ? l.filter((x) => x !== sid) : [...l, sid]))
  const amountFor = (s: Staff) => (f.amount !== '' ? +f.amount : s.eventRate || null)
  const build = (s: Staff): Punch => ({ id: uid('t'), staffId: s.id, eventId: f.eventId || undefined, date: f.date, in: f.in, out: f.out, ...lunch, ...(f.eventId ? { amount: amountFor(s) ?? 0 } : {}) })
  const submit = (keepOpen: boolean) => {
    const e: Record<string, string> = {}
    const chosen = active.filter((s) => ids.includes(s.id))
    if (!chosen.length) e.staff = 'Toque no nome de quem trabalhou.'
    if (!f.date) e.date = 'Informe a data.'
    if (!f.in || !f.out) e.out = 'Informe entrada e saída.'
    else if (f.in === f.out) e.out = 'Entrada e saída não podem ser iguais.'
    else if (f.lunch && (!f.lunchOut || !f.lunchIn)) e.lunch = 'Informe a saída e a volta do almoço.'
    else if (f.lunch && (hoursBetween(f.in, f.lunchOut) >= total || hoursBetween(f.lunchIn, f.out) >= total || h <= 0)) e.lunch = 'O almoço precisa estar dentro da jornada.'
    else if (total > 16) e.out = 'Jornada maior que 16h — confira os horários.'
    const locked = chosen.filter((s) => f.date && monthLocked(db, s.id, monthKey(f.date)))
    if (locked.length) e.staff = `O mês já foi fechado para: ${locked.map((s) => s.name.split(' ')[0]).join(', ')}.`
    if (f.eventId) { const miss = chosen.filter((s) => amountFor(s) == null); if (miss.length) e.amount = `Informe o valor combinado (falta para: ${miss.map((s) => s.name.split(' ')[0]).join(', ')}).` }
    setErrs(e)
    if (Object.keys(e).length) return
    try { localStorage.setItem(PONTO_KEY, JSON.stringify({ in: f.in, out: f.out, lunch: f.lunch, lunchOut: f.lunchOut, lunchIn: f.lunchIn })) } catch { /* sem armazenamento */ }
    onSave(chosen.map(build), keepOpen)
    if (keepOpen) { setIds([]); setErrs({}) }
  }
  const chosen = active.filter((s) => ids.includes(s.id))
  const day = h > 0 ? chosen.map((s) => payFor(s, build(s))) : []
  const sumTotal = day.reduce((a, c) => a + c.total, 0)
  return (
    <Modal title="Registrar ponto" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      <button className="btn btn-outline" onClick={() => submit(false)}>Registrar e fechar</button>
      <button className="btn btn-primary" onClick={() => submit(true)}>Registrar e continuar{chosen.length > 1 ? ` (${chosen.length})` : ''}</button>
    </>}>
      <div onKeyDown={(e) => { if (e.key === 'Enter' && !/^(BUTTON|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); submit(true) } }} className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="label !mb-0">Quem trabalhou? <b className="text-ink-soft" aria-hidden>*</b></span>
            <span className="flex gap-1">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIds(active.map((s) => s.id))}>Todos</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!ids.length} onClick={() => setIds([])}>Limpar</button>
            </span>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Colaboradores">
            {active.map((s) => {
              const on = ids.includes(s.id)
              return (
                <button key={s.id} type="button" aria-pressed={on} onClick={() => toggle(s.id)} className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${on ? 'bg-wine text-white border-wine' : 'border-line hover:bg-wine-50'}`}>
                  {on && '✓ '}{s.name}{has(s.id) && <span className={`ml-1.5 text-[.68rem] ${on ? 'text-white/80' : 'text-ink-soft'}`} title="Já tem ponto neste dia">· já tem no dia</span>}
                </button>
              )
            })}
            {!active.length && <p className="text-sm text-ink-soft">Cadastre colaboradores ativos primeiro.</p>}
          </div>
          {errs.staff && <p className="text-sm text-[var(--danger)] mt-1.5" role="alert">{errs.staff}</p>}
        </div>
        <Field label="Data *" error={errs.date}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} invalid={!!errs.date} /></Field>
        <Field label="Evento"><Select value={f.eventId} onChange={(e) => setF({ ...f, eventId: e.target.value, amount: '' })}><option value="">Produção / sem evento</option>{db.events.filter((e) => e.status !== 'cancelado').map((e) => <option key={e.id} value={e.id}>{e.type} — {e.client}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2"><Field label="Entrada"><Input type="time" value={f.in} onChange={(e) => setF({ ...f, in: e.target.value })} /></Field><Field label="Saída" error={errs.out}><Input type="time" value={f.out} onChange={(e) => setF({ ...f, out: e.target.value })} invalid={!!errs.out} /></Field></div>
        {f.eventId && <Field label="Valor combinado por pessoa (R$)" error={errs.amount} className="sm:col-span-2"><Input type="number" min={0} step="0.01" placeholder="Em branco = valor padrão de evento de cada um" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} invalid={!!errs.amount} /></Field>}
        <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={f.lunch} onChange={(e) => setF({ ...f, lunch: e.target.checked })} /><Utensils size={15} /> Teve almoço (não conta como hora trabalhada)</label>
          {f.lunch && <span className="flex items-center gap-2 text-sm"><Input type="time" aria-label="Saída para almoço" className="!w-auto" value={f.lunchOut} onChange={(e) => setF({ ...f, lunchOut: e.target.value })} invalid={!!errs.lunch} /> às <Input type="time" aria-label="Volta do almoço" className="!w-auto" value={f.lunchIn} onChange={(e) => setF({ ...f, lunchIn: e.target.value })} invalid={!!errs.lunch} /></span>}
          {errs.lunch && <p className="w-full text-sm text-[var(--danger)]" role="alert">{errs.lunch}</p>}
        </div>
      </div>
      {day.length > 0 && <p className="mt-4 text-sm rounded-2xl bg-wine-50 p-4">{chosen.length === 1 ? <>Jornada de <b>{fmtH(day[0].hours)}</b>{lunchHours(lunch) > 0 && <> (já sem {fmtH(lunchHours(lunch))} de almoço)</>} · {f.eventId ? 'valor combinado' : 'valor do dia'} <b>{brl(sumTotal)}</b></> : <><b>{chosen.length} pessoas</b> · jornada de <b>{fmtH(day[0].hours)}</b> cada{lunchHours(lunch) > 0 && <> (já sem almoço)</>} · total <b>{brl(sumTotal)}</b></>}</p>}
      <p className="mt-3 text-xs text-ink-soft">Dica: marque várias pessoas com o mesmo horário e registre de uma vez. Enter registra e continua; os horários ficam guardados para a próxima vez.</p>
    </Modal>
  )
}

function SlipModal({ slip: initial, onClose }: { slip: Slip; onClose: () => void }) {
  const { db, set } = useDB()
  const [url, setUrl] = useState('')
  // v31: o demonstrativo pode ser editado antes de baixar (observação, forma de pagamento, descrições)
  const [slip, setSlipDraft] = useState<Slip>(initial)
  const ch = (p: Partial<Slip>) => setSlipDraft((x) => ({ ...x, ...p }))
  const chRow = (i: number, p: Partial<Slip['rows'][number]>) => setSlipDraft((x) => ({ ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, ...p } : r)) }))
  const saveNote = () => { if (slip.closureId) set((d) => ({ ...d, closures: d.closures.map((c) => (c.id === slip.closureId ? { ...c, note: slip.note?.trim() || undefined } : c)) })) }
  useEffect(() => { const t = setTimeout(() => { drawPayslip(slip, db.settings).then(setUrl) }, 250); return () => clearTimeout(t) }, [slip, db.settings])
  const name = `demonstrativo-${slip.name.split(' ')[0].toLowerCase()}-${slip.ref.toLowerCase().replace(/\s+/g, '-')}.png`
  const share = async () => {
    const blob = await (await fetch(url)).blob()
    const file = new File([blob], name, { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Demonstrativo de pagamento' }).catch(() => null)
  }
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare
  return (
    <Modal title="Demonstrativo de pagamento" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Fechar</button>
      {canShare && <button className="btn btn-outline" disabled={!url} onClick={share}><Share2 size={16} /> Compartilhar</button>}
      <button className="btn btn-primary" disabled={!url} onClick={async () => saveFile(name, await (await fetch(url)).blob())}><Download size={16} /> Baixar PNG</button>
    </>}>
      <p className="text-sm text-ink-soft mb-3">Pagamento lançado no Financeiro. Confira ou ajuste o texto abaixo, baixe a imagem e envie para {slip.name.split(' ')[0]} pelo WhatsApp.</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <Field label="Observação (aparece no demonstrativo)" className="sm:col-span-2"><Textarea rows={3} value={slip.note ?? ''} onChange={(e) => ch({ note: e.target.value })} onBlur={saveNote} placeholder="Ex.: Obrigada pelo trabalho no evento! Pagamento referente aos dias 10 e 11." /></Field>
        <Field label="Forma de pagamento"><Input value={slip.method} onChange={(e) => ch({ method: e.target.value })} /></Field>
        <Field label="Pago em"><Input value={slip.paidOn} onChange={(e) => ch({ paidOn: e.target.value })} /></Field>
        <Field label="Cargo"><Input value={slip.role} onChange={(e) => ch({ role: e.target.value })} /></Field>
        <Field label="Referência"><Input value={slip.ref} onChange={(e) => ch({ ref: e.target.value })} /></Field>
        {slip.rows.map((r, i) => <div key={i} className="sm:col-span-2 grid grid-cols-2 gap-3 rounded-xl border border-line p-3"><Field label={`Linha ${i + 1}: descrição`}><Input value={r.desc} onChange={(e) => chRow(i, { desc: e.target.value })} /></Field><Field label="Detalhe"><Input value={r.detail} onChange={(e) => chRow(i, { detail: e.target.value })} /></Field></div>)}
      </div>
      {url ? <img src={url} alt={`Demonstrativo de ${slip.name}`} className="w-full rounded-xl border border-line" /> : <div className="h-64 grid place-items-center text-ink-soft">Gerando imagem…</div>}
    </Modal>
  )
}

const METHODS = ['PIX', 'Dinheiro', 'Transferência', 'Cartão']

type PayRow = { s: Staff; month?: string; unpaid: Punch[]; adv: number }
/** Escolher quais dias pagar agora (um grupo de dias, vários pagamentos no mês) e descontar adiantamentos */
function PayModal({ row, month, onClose, onConfirm }: { row: PayRow; month: string; onClose: () => void; onConfirm: (ps: Punch[], discount: number, method: string, date: string, note: string) => void }) {
  const { db } = useDB()
  const list = [...row.unpaid].sort((a, b) => a.date.localeCompare(b.date))
  const [sel, setSel] = useState<string[]>(list.map((p) => p.id))
  const [useAdv, setUseAdv] = useState(row.adv > 0)
  const [advVal, setAdvVal] = useState('')
  const [method, setMethod] = useState('PIX')
  const [date, setDate] = useState(TODAY)
  const [note, setNote] = useState('')
  const chosen = list.filter((p) => sel.includes(p.id))
  const gross = Math.round(chosen.reduce((a, p) => a + payFor(row.s, p).total, 0) * 100) / 100
  const maxDisc = Math.min(row.adv, gross)
  const disc = useAdv ? Math.min(maxDisc, advVal === '' ? maxDisc : Math.max(0, +advVal || 0)) : 0
  const net = Math.round((gross - disc) * 100) / 100
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  return (
    <Modal title={`Pagar ${row.s.name} · ${monthLabel(month)}`} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={!chosen.length} onClick={() => onConfirm(chosen, disc, method, date, note)}>Confirmar {brl(net)}</button></>}>
      <p className="text-sm text-ink-soft mb-2">Marque os dias que entram neste pagamento. Os que ficarem sem marcar continuam em aberto para pagar depois.</p>
      <div className="flex gap-2 mb-2"><button className="btn btn-ghost btn-sm" onClick={() => setSel(list.map((p) => p.id))}>Marcar todos</button><button className="btn btn-ghost btn-sm" onClick={() => setSel([])}>Desmarcar todos</button></div>
      <ul className="divide-y divide-line rounded-2xl border border-line max-h-72 overflow-y-auto">
        {list.map((p) => {
          const c = payFor(row.s, p)
          const ev = db.events.find((e) => e.id === p.eventId)
          return (
            <li key={p.id}>
              <label className="flex items-center gap-3 p-2.5 cursor-pointer text-sm">
                <input type="checkbox" className="accent-[var(--accent)] w-4 h-4 shrink-0" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} />
                <span className="flex-1 min-w-0"><b>{fmtDate(p.date)}</b><span className="block text-xs text-ink-soft">{ev ? `${ev.type} — ${ev.client}` : 'Produção / sem evento'} · {p.amount != null ? 'valor combinado' : `${fmtH(c.hours)}`}</span></span>
                <b className="tabular-nums">{brl(c.total)}</b>
              </label>
            </li>
          )
        })}
      </ul>
      {row.adv > 0 && (
        <div className="mt-3 rounded-2xl bg-wine-50 p-3 space-y-2">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="accent-[var(--accent)] w-4 h-4" checked={useAdv} onChange={(e) => setUseAdv(e.target.checked)} /> Descontar adiantamento (a descontar: {brl(row.adv)})</label>
          {useAdv && <Field label="Valor a descontar (R$)"><Input type="number" min={0} max={maxDisc} step="0.01" value={advVal === '' ? String(maxDisc) : advVal} onChange={(e) => setAdvVal(e.target.value)} /></Field>}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-4 mt-3">
        <Field label="Forma de pagamento"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="Data do pagamento"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Observação (opcional)" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: semana 1, evento do dia 12" /></Field>
      </div>
      <div className="mt-3 rounded-2xl bg-wine text-white p-4 flex flex-wrap justify-between items-center gap-2">
        <span className="text-sm text-white/80">{chosen.length} {chosen.length === 1 ? 'dia' : 'dias'} · bruto {brl(gross)}{disc ? ` · desconto ${brl(disc)}` : ''}</span>
        <span>A pagar agora <b className="font-display text-xl">{brl(net)}</b></span>
      </div>
    </Modal>
  )
}

function AdvanceModal({ staffs, initial, onClose, onConfirm }: { staffs: Staff[]; initial: string; onClose: () => void; onConfirm: (s: Staff, v: number, method: string, date: string, note: string) => void }) {
  const { db } = useDB()
  const [sid, setSid] = useState(initial)
  const [v, setV] = useState('')
  const [method, setMethod] = useState('PIX')
  const [date, setDate] = useState(TODAY)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const s = staffs.find((x) => x.id === sid) ?? staffs[0]
  const bal = s ? advanceBalance(db, s.id) : 0
  if (!s) return null
  return (
    <Modal title="Adiantamento" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={() => (+v > 0 ? onConfirm(s, +v, method, date, note) : setErr('Informe o valor do adiantamento.'))}>Lançar adiantamento</button></>}>
      <p className="text-sm text-ink-soft mb-3">O valor sai agora no Financeiro (Equipe) e é descontado no próximo pagamento de {s.name.split(' ')[0]}.{bal > 0 ? ` Já há ${brl(bal)} adiantados e ainda não descontados.` : ''}</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Colaborador" className="sm:col-span-2"><Select value={s.id} onChange={(e) => setSid(e.target.value)}>{staffs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
        <Field label="Valor (R$) *" error={err}><Input type="number" min={0} step="0.01" value={v} onChange={(e) => setV(e.target.value)} invalid={!!err} /></Field>
        <Field label="Forma de pagamento"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="Data"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Observação (opcional)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
