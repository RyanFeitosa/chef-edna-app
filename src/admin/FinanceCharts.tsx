import { useMemo, useState } from 'react'
import { C, Columns, Donut, Histogram, histBins, Legend, TimeArea, TimeLines, top5 } from '@/components/charts'
import { Empty, Field, Select } from '@/components/ui'
import { ChartCard } from '@/components/ChartCard'
import type { DB } from '@/lib/store'
import { brl, lastMonths, monthKey, shortMonth } from '@/lib/utils'

export default function FinanceCharts({ db }: { db: DB }) {
  const [n, setN] = useState(6)

  const d = useMemo(() => {
    const months = lastMonths(n)
    const first = months[0]
    // Saldo antes do período, para o saldo acumulado começar no valor certo
    let run = db.cash.filter((c) => monthKey(c.date) < first).reduce((a, c) => a + (c.type === 'in' ? c.value : -c.value), 0)
    const series = months.map((m) => {
      const cs = db.cash.filter((c) => monthKey(c.date) === m)
      const Entradas = cs.filter((c) => c.type === 'in').reduce((a, c) => a + c.value, 0)
      const Saídas = cs.filter((c) => c.type === 'out').reduce((a, c) => a + c.value, 0)
      run += Entradas - Saídas
      return { mes: shortMonth(m), Entradas, Saídas, Resultado: Entradas - Saídas, Saldo: run }
    })
    const inPeriod = db.cash.filter((c) => monthKey(c.date) >= first)
    const group = (type: 'in' | 'out') => {
      const g: Record<string, number> = {}
      inPeriod.filter((c) => c.type === type).forEach((c) => (g[c.category] = (g[c.category] || 0) + c.value))
      return Object.entries(g).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    }
    const recv = db.payments
      .map((p) => ({ p, e: db.events.find((e) => e.id === p.eventId) }))
      .filter((x) => x.e && x.e.status !== 'cancelado' && x.p.total > 0)
      .sort((a, b) => a.e!.date.localeCompare(b.e!.date))
      .map(({ p, e }) => ({ nome: e!.client.split(' ')[0], Recebido: p.paid, 'A receber': Math.max(0, p.total - p.paid) }))
    return { series, ins: group('in'), outs: group('out'), recv }
  }, [db, n])

  const evValues = db.events.filter((e) => e.status !== 'cancelado' && e.value > 0 && monthKey(e.date) >= lastMonths(n)[0]).map((e) => e.value)
  const hist = histBins(evValues, 5)
  const sumIn = d.ins.reduce((a, x) => a + x.value, 0), sumOut = d.outs.reduce((a, x) => a + x.value, 0)
  const per = `Últimos ${n} meses`
  const caixa = { label: 'Ir para Fluxo de caixa', page: 'financeiro', intent: { tab: 'caixa' } }
  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-48">
          <Field label="Período dos gráficos">
            <Select value={n} onChange={(e) => setN(+e.target.value)}>
              <option value={3}>Últimos 3 meses</option><option value={6}>Últimos 6 meses</option><option value={12}>Últimos 12 meses</option>
            </Select>
          </Field>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4 grid-flow-row-dense">
        <ChartCard className="md:col-span-6 xl:col-span-8" title="Entradas x saídas por mês" sub={`${per} · evolução no tempo`} table={{ head: ['Mês', 'Entradas', 'Saídas', 'Resultado'], rows: d.series.map((x) => [x.mes, brl(x.Entradas), brl(x.Saídas), brl(x.Resultado)]) }} go={caixa}>
          {(big) => (
            <>
              <TimeLines big={big} min={15} data={d.series} x="mes" series={[{ key: 'Entradas', color: C.wine }, { key: 'Saídas', color: C.ink }]} />
              <Legend items={[{ label: 'Entradas', color: C.wine }, { label: 'Saídas', color: C.ink }]} />
            </>
          )}
        </ChartCard>
        <ChartCard className="md:col-span-3 xl:col-span-4" title="Entradas por categoria" sub={`${per} · partes do total`} table={{ head: ['Categoria', 'Valor', '%'], rows: top5(d.ins).map((p) => [p.name, brl(p.value), `${sumIn ? Math.round((p.value / sumIn) * 100) : 0}%`]), foot: ['Total', brl(sumIn), '100%'] }} go={caixa}>
          {(big) => d.ins.length ? <Donut big={big} data={d.ins} center={<span><span className="block text-[.7rem] text-ink-soft">Total</span><b className="font-display text-base sm:text-lg whitespace-nowrap">{brl(sumIn).replace(',00', '')}</b></span>} /> : <Empty title="Sem lançamentos no período" />}
        </ChartCard>
        <ChartCard className="md:col-span-6 xl:col-span-8" title="Saldo do caixa no fim de cada mês" sub={`${per} · evolução no tempo`} table={{ head: ['Mês', 'Resultado do mês', 'Saldo do caixa'], rows: d.series.map((x) => [x.mes, brl(x.Resultado), brl(x.Saldo)]) }} go={caixa}>
          {(big) => <TimeArea big={big} min={15} data={d.series} x="mes" series={[{ key: 'Saldo', color: C.wine }]} />}
        </ChartCard>
        <ChartCard className="md:col-span-3 xl:col-span-4" title="Despesas por categoria" sub={`${per} · partes do total`} table={{ head: ['Categoria', 'Valor', '%'], rows: top5(d.outs).map((p) => [p.name, brl(p.value), `${sumOut ? Math.round((p.value / sumOut) * 100) : 0}%`]), foot: ['Total', brl(sumOut), '100%'] }} go={caixa}>
          {(big) => d.outs.length ? <Donut big={big} data={d.outs} center={<span><span className="block text-[.7rem] text-ink-soft">Total</span><b className="font-display text-base sm:text-lg whitespace-nowrap">{brl(sumOut).replace(',00', '')}</b></span>} /> : <Empty title="Sem lançamentos no período" />}
        </ChartCard>
        <ChartCard className="md:col-span-6 xl:col-span-7" title="Resultado do mês" sub={`${per} · entradas menos saídas`} table={{ head: ['Mês', 'Entradas', 'Saídas', 'Resultado'], rows: d.series.map((x) => [x.mes, brl(x.Entradas), brl(x.Saídas), brl(x.Resultado)]) }} go={caixa}>
          {(big) => <TimeLines big={big} min={12} data={d.series} x="mes" series={[{ key: 'Resultado', color: C.ink }]} />}
        </ChartCard>
        <ChartCard className="md:col-span-6 xl:col-span-5" title="Valor dos eventos" sub={`${per} · quantos eventos em cada faixa de valor`} table={{ head: ['Faixa de valor', 'Eventos'], rows: hist.map((h) => [`${brl(h.de)} a ${brl(h.ate)}`, h.qtd]) }} go={{ label: 'Ir para a Agenda', page: 'agenda' }}>
          {(big) => evValues.length ? <Histogram big={big} min={12} values={evValues} /> : <Empty title="Sem eventos no período" />}
        </ChartCard>
        <ChartCard className="md:col-span-6 xl:col-span-12" title="Pagamentos de clientes por evento" sub="Recebido e a receber de cada evento" table={{ head: ['Evento', 'Recebido', 'A receber'], rows: d.recv.map((x) => [x.nome, brl(x.Recebido), brl(x['A receber'])]), foot: ['Total', brl(d.recv.reduce((a, x) => a + x.Recebido, 0)), brl(d.recv.reduce((a, x) => a + x['A receber'], 0))] }} go={{ label: 'Ir para Pagamentos de clientes', page: 'financeiro', intent: { tab: 'pag' } }}>
          {(big) => d.recv.length ? (
            <>
              <Columns big={big} min={14} stack data={d.recv} x="nome" series={[{ key: 'Recebido', color: C.wine }, { key: 'A receber', color: C.rose }]} />
              <Legend items={[{ label: 'Recebido', color: C.wine }, { label: 'A receber', color: C.rose }]} />
            </>
          ) : <Empty title="Nenhum evento com valor" />}
        </ChartCard>
      </div>
    </div>
  )
}
