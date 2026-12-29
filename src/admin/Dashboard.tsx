import { useMemo, useState } from 'react'
import { useSort } from '@/lib/sort'
import { PrintAgenda } from './Agenda'
import { C, Columns, Donut, Dots, HBars, Legend, TimeArea, top5 } from '@/components/charts'
import { Printer, AlertTriangle, Download, FileEdit, Package, MessageCirclePlus, Plus } from 'lucide-react'
import { Badge, PageHead, Empty } from '@/components/ui'
import OrdersPanel from '@/components/OrdersPanel'
import WhatsOrder from '@/components/WhatsOrder'
import { useDB } from '@/lib/store'
import { ChartCard } from '@/components/ChartCard'
import { renderReport } from '@/lib/docs'
import { useWebEditor } from '@/components/WebEditor'
import { barsSvg, donutSvg } from '@/lib/svgCharts'
import { eventResult } from '@/lib/eventCost'
import { computeAlerts } from '@/lib/alerts'
import { addDays, brl, fmtDate, lastMonths, monthKey, monthLabel, printHtml, shortMonth, TODAY } from '@/lib/utils'
import { savePdf } from '@/lib/pdf'
import { useAdminNav } from './nav'
import { dues, dueTone } from './Bills'

import { PIE } from '@/components/charts'
export { PIE }

export function lowStock(db: ReturnType<typeof useDB>['db']) {
  return db.stock.filter((s) => s.total - s.inUse < s.min)
}

const pct = (n: number) => Math.max(0, Math.min(100, Math.round(n * 100)))

/** Anel de progresso, como no modelo: trilha clara e arco colorido com pontas arredondadas */
function Ring({ value, size = 44, stroke = 5, color = 'var(--accent)', track = 'var(--canvas-2)', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * Math.min(100, Math.max(0, value))) / 100} ${c}`} />}
      </svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </span>
  )
}

export default function Dashboard() {
  const { db } = useDB()
  const { go } = useAdminNav()
  const cur = monthKey(TODAY)
  const [print, setPrint] = useState(false)
  const [whats, setWhats] = useState(false)
  const [paste, setPaste] = useState('')
  const goals = db.settings

  const m = useMemo(() => {
    const inc = db.cash.filter((c) => c.type === 'in' && monthKey(c.date) === cur).reduce((a, c) => a + c.value, 0)
    const out = db.cash.filter((c) => c.type === 'out' && monthKey(c.date) === cur).reduce((a, c) => a + c.value, 0)
    const evs = db.events.filter((e) => monthKey(e.date) === cur && e.status !== 'cancelado')
    const fat = evs.reduce((a, e) => a + e.value, 0) + db.orders.filter((o) => o.kind === 'pratos' && o.status === 'convertido').reduce((a, o) => a + o.total, 0)
    const series = lastMonths(6).map((k) => ({
      mes: shortMonth(k),
      Entradas: db.cash.filter((c) => c.type === 'in' && monthKey(c.date) === k).reduce((a, c) => a + c.value, 0),
      Saídas: db.cash.filter((c) => c.type === 'out' && monthKey(c.date) === k).reduce((a, c) => a + c.value, 0),
    }))
    const cats: Record<string, number> = {}
    db.cash.filter((c) => c.type === 'out' && monthKey(c.date) === cur).forEach((c) => (cats[c.category] = (cats[c.category] || 0) + c.value))
    const pie = Object.entries(cats).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    const balance = db.cash.reduce((a, c) => a + (c.type === 'in' ? c.value : -c.value), 0)
    return { inc, out, evs, fat, series, pie, balance }
  }, [db, cur])

  const live = db.events.filter((e) => e.status !== 'cancelado')
  const upcoming = live.filter((e) => e.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  const upSort = useSort(upcoming.slice(0, 6), [(e) => `${e.date} ${e.time}`, (e) => e.client, (e) => e.type, (e) => e.guests, (e) => e.value, (e) => e.status])
  const low = lowStock(db)
  const billsDue = dues(db).filter((d) => !d.paid && d.date <= addDays(TODAY, 7))
  const pending = db.payments.filter((p) => p.total - p.paid > 0 && db.events.find((e) => e.id === p.eventId && e.status !== 'cancelado'))
  const alerts = useMemo(() => computeAlerts(db), [db])
  const urgent = alerts.filter((a) => a.date <= TODAY).length
  const newOrders = db.orders.filter((o) => o.status === 'novo').length

  // Quanto do contratado já foi recebido
  const payOk = db.payments.filter((p) => live.some((e) => e.id === p.eventId))
  const payTotal = payOk.reduce((a, p) => a + p.total, 0)
  const payPaid = payOk.reduce((a, p) => a + Math.min(p.paid, p.total), 0)
  const received = payTotal ? payPaid / payTotal : 0
  // Próximas 6 semanas: eventos confirmados e pendentes
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const a = addDays(TODAY, i * 7), b = addDays(a, 6)
    const list = upcoming.filter((e) => e.date >= a && e.date <= b)
    return { a, conf: list.filter((e) => e.status === 'confirmado').length, pend: list.filter((e) => e.status === 'pendente').length }
  })
  const wmax = Math.max(3, ...weeks.map((w) => w.conf + w.pend))
  const next30 = upcoming.filter((e) => e.date <= addDays(TODAY, 30))
  const forecast = next30.reduce((a, e) => a + e.value, 0)
  // Anéis da central de pedidos
  const proposals = db.docs.filter((d) => d.kind === 'orcamento' && !d.promo)
  const monthBills = dues(db).filter((d) => monthKey(d.date) === cur)
  const rings: { t: string; s: string; v: number; c: string }[] = [
    { t: 'Propostas fechadas', s: `${proposals.filter((d) => d.status === 'fechada').length} de ${proposals.length}`, v: pct(proposals.length ? proposals.filter((d) => d.status === 'fechada').length / proposals.length : 0), c: 'var(--accent)' },
    { t: 'Recebido dos eventos', s: `${brl(payPaid)} de ${brl(payTotal)}`, v: pct(received), c: 'var(--ink)' },
    { t: 'Contas do mês pagas', s: `${monthBills.filter((d) => d.paid).length} de ${monthBills.length}`, v: pct(monthBills.length ? monthBills.filter((d) => d.paid).length / monthBills.length : 0), c: 'var(--ok)' },
    { t: 'Estoque em dia', s: `${db.stock.length - low.length} de ${db.stock.length} itens`, v: pct(db.stock.length ? (db.stock.length - low.length) / db.stock.length : 0), c: 'var(--accent)' },
    { t: 'Pedidos atendidos', s: `${db.orders.filter((o) => o.status !== 'novo').length} de ${db.orders.length}`, v: pct(db.orders.length ? db.orders.filter((o) => o.status !== 'novo').length / db.orders.length : 0), c: 'var(--ink)' },
  ]

  const metrics: { l: string; v: string; sub: string; bar: number; c: string }[] = [
    { l: 'Faturamento', v: brl(m.fat), sub: `meta ${brl(goals.goalRevenue)}`, bar: goals.goalRevenue ? m.fat / goals.goalRevenue : 0, c: 'var(--accent)' },
    { l: 'Entradas', v: brl(m.inc), sub: 'recebido no caixa', bar: m.fat ? m.inc / m.fat : 0, c: 'var(--ok)' },
    { l: 'Saídas', v: brl(m.out), sub: 'despesas pagas', bar: m.inc ? m.out / m.inc : 0, c: 'var(--gold)' },
    { l: 'Saldo do mês', v: brl(m.inc - m.out), sub: `caixa total ${brl(m.balance)}`, bar: m.inc ? (m.inc - m.out) / m.inc : 0, c: 'var(--accent)' },
    { l: 'Eventos do mês', v: String(m.evs.length), sub: `meta ${goals.goalEvents} · ${m.evs.filter((e) => e.date >= TODAY).length} por vir`, bar: goals.goalEvents ? m.evs.length / goals.goalEvents : 0, c: 'var(--ok)' },
  ]

  const reportHtml = () =>
    renderReport(`Resumo de ${monthLabel(cur)}`,
      [['Faturamento', brl(m.fat)], ['Entradas', brl(m.inc)], ['Saídas', brl(m.out)], ['Saldo do mês', brl(m.inc - m.out)], ['Eventos no mês', String(m.evs.length)], ['Pedidos novos', String(newOrders)]],
      [
        { h: 'Entradas x saídas por mês', head: ['Mês', 'Entradas', 'Saídas', 'Resultado'], rows: m.series.map((s) => [s.mes, brl(s.Entradas), brl(s.Saídas), brl(s.Entradas - s.Saídas)]) },
        { h: 'Despesas por categoria', head: ['Categoria', 'Valor'], rows: m.pie.map((p) => [p.name, brl(p.value)]) },
        { h: 'Próximos eventos', head: ['Data', 'Evento', 'Convidados', 'Status'], rows: upcoming.slice(0, 5).map((e) => [fmtDate(e.date), `${e.type} — ${e.client}`, String(e.guests), e.status]) },
        { h: 'Pagamentos pendentes', head: ['Evento', 'Saldo a receber'], rows: pending.map((p) => { const e = db.events.find((x) => x.id === p.eventId)!; return [`${e.type} — ${e.client}`, brl(p.total - p.paid)] }) },
        { h: 'Estoque abaixo do mínimo', head: ['Item', 'Disponível', 'Mínimo'], rows: low.map((s) => [s.name, String(s.total - s.inUse), String(s.min)]) },
        { h: 'Lucro dos eventos do mês', head: ['Evento', 'Receita', 'Custos', 'Lucro'], rows: m.evs.map((e) => { const r = eventResult(db, e.id); return [`${fmtDate(e.date).slice(0, 5)} · ${e.type} — ${e.client}`, brl(r.revenue), brl(r.cost), brl(r.profit)] }) },
      ], db.settings, [
        { h: 'Entradas x saídas (6 meses)', svg: barsSvg(m.series.map((x) => ({ label: x.mes, values: [x.Entradas, x.Saídas] })), [{ name: 'Entradas', color: '#8A1A24' }, { name: 'Saídas', color: '#E0A0A6' }]) },
        { h: 'Despesas do mês por categoria', svg: donutSvg(m.pie, PIE, brl) },
      ])
  const ed = useWebEditor()
  const exportPdf = () => savePdf(reportHtml(), 'Relatorio')
  const exportDocx = () => ed.open(reportHtml(), `Resumo de ${monthLabel(cur)}`)

  // Comparação com o mês passado (selos +x% / -x%)
  const prev = monthKey(addDays(`${cur}-01`, -1))
  const sumCash = (type: 'in' | 'out', k: string) => db.cash.filter((c) => c.type === type && monthKey(c.date) === k).reduce((a, c) => a + c.value, 0)
  const pIn = sumCash('in', prev), pOut = sumCash('out', prev)
  const pFat = db.events.filter((e) => monthKey(e.date) === prev && e.status !== 'cancelado').reduce((a, e) => a + e.value, 0)
  const delta = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null)
  const evMonth = m.evs.length
  // Faturamento por tipo de evento (comparar categorias) e convidados x valor (cruzar variáveis), últimos 12 meses
  const since = addDays(TODAY, -365)
  const recent = live.filter((e) => e.date >= since)
  const byType = Object.entries(recent.reduce<Record<string, number>>((a, e) => ((a[e.type || 'Outro'] = (a[e.type || 'Outro'] || 0) + e.value), a), {})).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6)
  const dotsConf = recent.filter((e) => e.guests > 0 && e.value > 0 && e.status === 'confirmado').map((e) => ({ x: e.guests, y: e.value, nome: e.client }))
  const dotsPend = recent.filter((e) => e.guests > 0 && e.value > 0 && e.status !== 'confirmado').map((e) => ({ x: e.guests, y: e.value, nome: e.client }))
  // Despesas por categoria nos últimos 6 meses (rosca: até 5 fatias)
  const six = lastMonths(6)
  const outCats = Object.entries(db.cash.filter((c) => c.type === 'out' && six.includes(monthKey(c.date))).reduce<Record<string, number>>((a, c) => ((a[c.category] = (a[c.category] || 0) + c.value), a), {})).map(([name, value]) => ({ name, value }))
  const outTotal = outCats.reduce((a, c) => a + c.value, 0)

  const kpi = (label: string, value: string, d: number | null, sub: string, good: 'up' | 'down' = 'up', to?: () => void) => (
    <button type="button" onClick={to} className="card cq p-4 sm:p-5 text-left flex flex-col gap-2.5 sm:gap-3 md:col-span-3 xl:col-span-3 hover:shadow-md transition-shadow">
      <span className="flex items-start justify-between gap-2 w-full">
        <span className="text-sm text-ink-soft leading-snug">{label}</span>
        {d !== null && <span title="Comparado com o mês passado" className={`delta ${(d >= 0) === (good === 'up') ? 'delta-up' : 'delta-down'}`}>{d >= 0 ? '+' : ''}{d}%</span>}
      </span>
      <span className="kpi-value block w-full">{value}</span>
      <span className="text-xs text-ink-soft leading-snug">{sub}{d !== null ? ' · vs. mês passado' : ''}</span>
    </button>
  )
  const legendWeeks = [{ label: 'Confirmados', color: C.wine }, { label: 'Pendentes', color: C.rose }]
  const weekData = weeks.map((w) => ({ semana: fmtDate(w.a).slice(0, 5), Confirmados: w.conf, Pendentes: w.pend }))

  return (
    <>
      {ed.node}
      <PageHead title="Painel" sub={`Resumo de ${monthLabel(cur).toLowerCase()}.`} actions={<><button className="btn btn-outline" onClick={exportDocx}><FileEdit size={18} /> Editar relatório</button><button className="btn btn-primary" onClick={exportPdf}><Download size={18} /> Exportar relatório em PDF</button></>} />

      {/* Mosaico: cada bloco ocupa 3, 4, 6 ou 8 das 12 colunas; no celular fica um embaixo do outro */}
      <div className="grid grid-cols-2 md:grid-cols-6 xl:grid-cols-12 gap-3 sm:gap-4 grid-flow-row-dense">
        {kpi('Faturamento do mês', brl(m.fat), delta(m.fat, pFat), goals.goalRevenue ? `${pct(goals.goalRevenue ? m.fat / goals.goalRevenue : 0)}% da meta de ${brl(goals.goalRevenue)}` : 'eventos e congelados', 'up', () => go('agenda'))}
        {kpi('Entradas no caixa', brl(m.inc), delta(m.inc, pIn), 'recebido no mês', 'up', () => go('financeiro', { tab: 'caixa' }))}
        {kpi('Saídas do caixa', brl(m.out), delta(m.out, pOut), 'despesas pagas', 'down', () => go('financeiro', { tab: 'caixa' }))}
        <button type="button" onClick={() => go('financeiro', { tab: 'caixa' })} className="card-hero cq p-4 sm:p-5 text-left flex flex-col gap-2.5 sm:gap-3 md:col-span-3 xl:col-span-3 hover:brightness-110 transition">
          <span className="text-sm text-white/80">Saldo do mês</span>
          <span className="kpi-value block w-full">{brl(m.inc - m.out)}</span>
          <span className="text-xs text-white/80">Caixa total <b className="text-[#F3C9CE] font-semibold whitespace-nowrap">{brl(m.balance)}</b>{m.inc > 0 && <> · sobra de <b className="text-[#F3C9CE] font-semibold">{pct((m.inc - m.out) / m.inc)}%</b> das entradas</>}</span>
        </button>

        <ChartCard className="col-span-2 md:col-span-6 xl:col-span-8" title="Entradas e saídas" sub="Últimos 6 meses · evolução no tempo" table={{ head: ['Mês', 'Entradas', 'Saídas', 'Resultado'], rows: m.series.map((x) => [x.mes, brl(x.Entradas), brl(x.Saídas), brl(x.Entradas - x.Saídas)]) }} go={{ label: 'Ir para o Financeiro', page: 'financeiro', intent: { tab: 'caixa' } }}>
          {(big) => (
            <>
              <TimeArea big={big} min={15} data={m.series} x="mes" series={[{ key: 'Entradas', color: C.wine }, { key: 'Saídas', color: C.ink, fill: false }]} />
              <Legend items={[{ label: 'Entradas', color: C.wine, value: brl(m.inc) }, { label: 'Saídas', color: C.ink, value: brl(m.out) }]} />
            </>
          )}
        </ChartCard>

        <ChartCard className="col-span-2 md:col-span-3 xl:col-span-4" title="Despesas por categoria" sub="Últimos 6 meses · partes do total" table={{ head: ['Categoria', 'Valor', '%'], rows: top5(outCats).map((p) => [p.name, brl(p.value), `${outTotal ? Math.round((p.value / outTotal) * 100) : 0}%`]), foot: ['Total', brl(outTotal), '100%'] }} go={{ label: 'Ir para o Financeiro', page: 'financeiro', intent: { tab: 'caixa' } }}>
          {(big) => outCats.length ? <Donut big={big} data={outCats} center={<span><span className="block text-[.7rem] text-ink-soft">Total</span><b className="font-display text-base sm:text-lg leading-tight whitespace-nowrap">{brl(outTotal).replace(',00', '')}</b></span>} /> : <Empty title="Sem despesas no período" text="As saídas do caixa aparecem aqui por categoria." />}
        </ChartCard>

        <section className="card p-5 sm:p-6 min-w-0 col-span-2 md:col-span-6 xl:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-[1.1rem]">Próximos eventos</h2>
            <span className="flex gap-2">
              <button className="btn btn-ghost btn-sm" onClick={() => setPrint(true)}><Printer size={15} /> Imprimir</button>
              <button className="btn btn-primary btn-sm" onClick={() => go('agenda', { newDate: TODAY })}><Plus size={15} /> Novo evento</button>
            </span>
          </div>
          {print && <PrintAgenda month={cur} initial="30" onClose={() => setPrint(false)} />}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-2xl bg-cream-2 p-3 sm:p-4 cq min-w-0"><p className="text-xs text-ink-soft">Eventos no mês</p><p className="kpi-value mt-1.5">{evMonth}<span className="text-[.6em] text-ink-soft font-sans font-normal"> / {goals.goalEvents}</span></p></div>
            <div className="rounded-2xl bg-cream-2 p-3 sm:p-4 cq min-w-0"><p className="text-xs text-ink-soft">Próximos 30 dias</p><p className="kpi-value mt-1.5">{next30.length}</p></div>
            <div className="rounded-2xl bg-cream-2 p-3 sm:p-4 cq min-w-0"><p className="text-xs text-ink-soft">Contratado (30 dias)</p><p className="kpi-value mt-1.5">{brl(forecast)}</p></div>
          </div>
          {upcoming.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{upSort.th(0, 'Data')}{upSort.th(1, 'Cliente')}{upSort.th(2, 'Evento', 'th hidden sm:table-cell')}{upSort.th(3, 'Convidados', 'th hidden md:table-cell text-right')}{upSort.th(4, 'Valor', 'th text-right')}{upSort.th(5, 'Situação', 'th text-right')}</tr></thead>
                <tbody>
                  {upSort.sorted.map((e) => (
                    <tr key={e.id} className="cursor-pointer hover:bg-cream-2" onClick={() => go('agenda', { eventId: e.id })}>
                      <td className="td whitespace-nowrap"><b>{fmtDate(e.date).slice(0, 5)}</b> <span className="text-xs text-ink-soft">{e.time}</span></td>
                      <td className="td truncate max-w-[10rem]">{e.client}</td>
                      <td className="td hidden sm:table-cell text-ink-soft">{e.type}</td>
                      <td className="td hidden md:table-cell text-ink-soft text-right tabular-nums">{e.guests}</td>
                      <td className="td text-right tabular-nums whitespace-nowrap">{brl(e.value)}</td>
                      <td className="td text-right"><Badge tone={e.status === 'confirmado' ? 'ok' : 'warn'}>{e.status === 'confirmado' ? 'Confirmado' : 'Pendente'}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {upcoming.length > 6 && <button className="btn btn-ghost btn-sm mt-3" onClick={() => go('agenda')}>Ver todos na Agenda ({upcoming.length})</button>}
            </div>
          ) : <div className="flex-1 grid place-items-center"><Empty title="Nenhum evento agendado" text="Quando você marcar um evento na Agenda, ele aparece aqui com data, cliente e valor." /></div>}
        </section>

        <section className="card p-5 sm:p-6 min-w-0 col-span-2 md:col-span-3 xl:col-span-4 xl:row-span-2 flex flex-col">
          <h2 className="font-display text-[1.1rem] mb-4">Central de pedidos</h2>
          <div className="rounded-2xl bg-cream-2 p-3">
            <textarea aria-label="Cole a mensagem do cliente" className="w-full bg-transparent outline-none resize-none text-sm min-h-[4.5rem] placeholder:text-ink-soft/70" placeholder="Cole aqui a mensagem do cliente no WhatsApp…" value={paste} onChange={(e) => setPaste(e.target.value)} />
            <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
              <span className="text-[.7rem] text-ink-soft">{paste.length} caracteres</span>
              <button className="btn btn-primary btn-sm" onClick={() => setWhats(true)}><MessageCirclePlus size={15} /> Registrar pedido</button>
            </div>
          </div>
          {whats && <WhatsOrder initial={paste} onClose={() => { setWhats(false); setPaste('') }} />}
          <div className="grid grid-cols-3 text-center my-4 py-3 border-y border-line">
            {[[newOrders, 'Pedidos novos', 'avisos'], [urgent, 'Avisos hoje', 'avisos'], [pending.length, 'A receber', 'financeiro']].map(([n, l, to], i) => (
              <button key={l as string} className={`min-w-0 px-1 ${i ? 'border-l border-line' : ''}`} onClick={() => go(to as string, to === 'financeiro' ? { tab: 'pag' } : {})}><b className="block font-display text-2xl">{n as number}</b><span className="block text-xs text-ink-soft leading-tight">{l as string}</span></button>
            ))}
          </div>
          <ul className="space-y-3.5">
            {rings.map((r) => (
              <li key={r.t} className="flex items-center gap-3 min-w-0">
                <span className="min-w-0 flex-1"><b className="block text-sm font-medium truncate">{r.t}</b><span className="block text-xs text-ink-soft truncate">{r.s}</span></span>
                <Ring value={r.v} color={r.c} size={46} stroke={5}><span className="text-[.68rem] font-semibold">{r.v}%</span></Ring>
              </li>
            ))}
          </ul>
          <div className="mt-5 pt-4 border-t border-line flex-1">
            <p className="eyebrow mb-2">Para fazer hoje</p>
            {alerts.filter((a) => a.date <= TODAY).length === 0 ? <p className="text-sm text-ink-soft">Nada urgente. 🎉</p> : (
              <ul className="space-y-1.5">
                {alerts.filter((a) => a.date <= TODAY).slice(0, 4).map((a) => <li key={a.id}><button className="w-full text-left text-sm rounded-xl px-3 py-2 bg-cream-2 hover:brightness-95 truncate" onClick={() => go('avisos')}>{a.title}</button></li>)}
              </ul>
            )}
          </div>
          <button className="btn btn-dark w-full mt-5" onClick={() => go('avisos')}>Ver todos os avisos</button>
        </section>

        <ChartCard className="col-span-2 md:col-span-3 xl:col-span-4" title="Eventos nas próximas semanas" sub="Próximas 6 semanas · confirmados e pendentes" table={{ head: ['Semana (início)', 'Confirmados', 'Pendentes', 'Total'], rows: weeks.map((w) => [fmtDate(w.a), w.conf, w.pend, w.conf + w.pend]), foot: ['Total', weeks.reduce((a, w) => a + w.conf, 0), weeks.reduce((a, w) => a + w.pend, 0), weeks.reduce((a, w) => a + w.conf + w.pend, 0)] }} go={{ label: 'Ir para a Agenda', page: 'agenda' }}>
          {(big) => (
            <>
              <Columns big={big} min={11} stack money={false} data={weekData} x="semana" series={[{ key: 'Confirmados', color: C.wine }, { key: 'Pendentes', color: C.rose }]} />
              <Legend items={legendWeeks} />
            </>
          )}
        </ChartCard>

        <ChartCard className="col-span-2 md:col-span-3 xl:col-span-4" title="Recebido dos eventos" sub="Contratado x já recebido" table={{ head: ['Evento', 'Contratado', 'Recebido', 'Saldo'], rows: payOk.map((p) => { const e = db.events.find((x) => x.id === p.eventId)!; return [`${e.client} · ${fmtDate(e.date)}`, brl(p.total), brl(Math.min(p.paid, p.total)), brl(Math.max(0, p.total - p.paid))] }), foot: ['Total', brl(payTotal), brl(payPaid), brl(Math.max(0, payTotal - payPaid))] }} go={{ label: 'Ir para Pagamentos de clientes', page: 'financeiro', intent: { tab: 'pag' } }}>
          {(big) => payTotal ? <Donut big={big} size={big ? 260 : 170} keepOrder colors={[C.wine, '#F3D5D8']} data={[{ name: 'Recebido', value: payPaid }, { name: 'A receber', value: Math.max(0, payTotal - payPaid) }]} center={<b className="font-display text-3xl">{pct(received)}%</b>} /> : <Empty title="Nenhum pagamento" text="Os valores contratados dos eventos aparecem aqui." />}
        </ChartCard>

        <ChartCard className="col-span-2 md:col-span-3 xl:col-span-6" title="Faturamento por tipo de evento" sub="Últimos 12 meses · comparação entre tipos" table={{ head: ['Tipo de evento', 'Valor'], rows: byType.map((t) => [t.name, brl(t.value)]) }} go={{ label: 'Ir para a Agenda', page: 'agenda' }}>
          {(big) => byType.length ? <HBars big={big} min={Math.max(9, byType.length * 2.4)} data={byType} /> : <Empty title="Sem eventos no período" />}
        </ChartCard>

        <ChartCard className="col-span-2 md:col-span-3 xl:col-span-6" title="Convidados x valor do evento" sub="Últimos 12 meses · cada ponto é um evento" table={{ head: ['Cliente', 'Convidados', 'Valor'], rows: [...dotsConf, ...dotsPend].map((d) => [d.nome, d.x, brl(d.y)]) }} go={{ label: 'Ir para a Agenda', page: 'agenda' }}>
          {(big) => dotsConf.length + dotsPend.length ? (
            <>
              <Dots big={big} min={11} xKey="x" yKey="y" xLabel="Convidados" yLabel="Valor" groups={[{ name: 'Confirmados', color: C.wine, data: dotsConf }, { name: 'Pendentes', color: C.rose, data: dotsPend }]} />
              <Legend items={legendWeeks} />
            </>
          ) : <Empty title="Sem eventos no período" />}
        </ChartCard>

        <section className="card p-5 sm:p-6 min-w-0 col-span-2 md:col-span-6 xl:col-span-12">
          <h2 className="font-display text-[1.1rem] mb-4 flex items-center gap-2"><AlertTriangle size={18} className="text-wine" /> Atenção</h2>
          {low.length + pending.length + billsDue.length === 0 ? <Empty title="Tudo em dia" text="Sem alertas de estoque ou pagamentos." /> : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 [&>*]:min-w-0">
              <div>
                <p className="eyebrow mb-2">Contas a pagar em 7 dias</p>
                <ul className="space-y-2 text-sm">
                  {billsDue.map((d) => { const [tone, label] = dueTone(d); return <li key={d.bill.id + d.key}><button className="w-full flex flex-wrap justify-between items-center gap-x-2 gap-y-1 bg-cream-2 rounded-xl px-3 py-2 text-left" onClick={() => go('financeiro')}><span className="truncate flex-1 min-w-0">{d.bill.desc} · {fmtDate(d.date).slice(0, 5)}</span><span className="shrink-0 whitespace-nowrap"><Badge tone={tone}>{label}</Badge></span><b className="whitespace-nowrap">{brl(d.bill.value)}</b></button></li> })}
                  {!billsDue.length && <li className="text-ink-soft">Nenhuma conta vencendo.</li>}
                </ul>
              </div>
              <div>
                <p className="eyebrow mb-2 flex items-center gap-1.5"><Package size={13} /> Estoque baixo</p>
                <ul className="space-y-2 text-sm">
                  {low.map((s) => <li key={s.id} className="flex justify-between gap-2 bg-wine-50 rounded-xl px-3 py-2"><span className="min-w-0 truncate">{s.name}</span><b className="text-wine whitespace-nowrap">{s.total - s.inUse} / mín. {s.min}</b></li>)}
                  {!low.length && <li className="text-ink-soft">Nenhum item abaixo do mínimo.</li>}
                </ul>
              </div>
              <div>
                <p className="eyebrow mb-2">Pagamentos pendentes</p>
                <ul className="space-y-2 text-sm">
                  {pending.map((p) => { const e = db.events.find((x) => x.id === p.eventId)!; return <li key={p.id}><button className="w-full flex justify-between gap-2 bg-cream-2 rounded-xl px-3 py-2 text-left" onClick={() => go('financeiro', { tab: 'pag' })}><span className="truncate min-w-0">{e.client} · {fmtDate(e.date)}</span><b className="whitespace-nowrap">{brl(p.total - p.paid)}</b></button></li> })}
                  {!pending.length && <li className="text-ink-soft">Nenhum pagamento pendente.</li>}
                </ul>
              </div>
            </div>
          )}
        </section>

        <section className="card p-5 sm:p-6 min-w-0 col-span-2 md:col-span-6 xl:col-span-12">
          <h2 className="font-display text-[1.1rem] mb-3">Pedidos recentes</h2>
          <OrdersPanel limit={8} />
        </section>
      </div>
    </>
  )
}
