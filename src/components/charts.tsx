// Gráficos do app (v12), no estilo da referência: barras grossas e arredondadas, rosca com legenda,
// linhas e áreas suaves. Cores da logo: vinho, grafite e rosé. Regras de escolha (pedido do Ryan):
// comparar categorias = barras/colunas · evolução no tempo = linhas/área · partes de um todo = rosca/empilhadas (até 5 fatias)
// distribuição = histograma · cruzar variáveis = dispersão.
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { brl } from '@/lib/utils'

/** Cores das séries: vinho, grafite, rosé, vinho claro, cinza quente */
export const C = { wine: 'var(--accent)', ink: 'var(--ink)', rose: '#E0A0A6', wine2: '#C0525C', warm: '#B9A9AD' }
export const PIE = ['#8A1A24', '#C0525C', '#E0A0A6', '#3B2F33', '#B9A9AD']
export const TIP = { borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', fontSize: 12, boxShadow: '0 8px 24px -12px rgba(0,0,0,.25)' }
export const kfmt = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))
const tick = { fontSize: 11, fill: 'var(--ink-soft)' }

/** Ocupa todo o espaço livre do cartão (o gráfico cresce em vez de deixar sobra embaixo) */
export function Fill({ min = 12, big, children }: { min?: number; big?: boolean; children: ReactNode }) {
  return (
    <div className="relative flex-1 w-full" style={{ minHeight: `${big ? Math.max(min, 22) : min}rem` }}>
      <div className="absolute inset-0"><ResponsiveContainer width="100%" height="100%">{children as any}</ResponsiveContainer></div>
    </div>
  )
}

/** Legenda em linha: bolinha + nome (+ valor) */
export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-soft mt-3">
      {items.map((i) => <span key={i.label} className="flex items-center gap-1.5 min-w-0"><i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: i.color }} />{i.label}{i.value && <b className="text-ink font-medium tabular-nums">{i.value}</b>}</span>)}
    </p>
  )
}

/** Evolução no tempo: área (1ª série preenchida) com linhas por cima */
export function TimeArea({ data, x, series, big, min = 12, axis = true }: { data: any[]; x: string; series: { key: string; color: string; fill?: boolean }[]; big?: boolean; min?: number; axis?: boolean }) {
  const id = `g${series.map((s) => s.key).join('').replace(/\W/g, '')}`
  return (
    <Fill min={min} big={big}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: axis ? 0 : 8, bottom: 0 }}>
        <defs>{series.map((s, i) => <linearGradient key={s.key} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={0.22} /><stop offset="100%" stopColor={s.color} stopOpacity={0} /></linearGradient>)}</defs>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tick={tick} />
        {axis && <YAxis tickLine={false} axisLine={false} tick={tick} width={40} tickFormatter={kfmt} />}
        <Tooltip formatter={(v) => brl(Number(v))} contentStyle={TIP} />
        {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2.5} fill={s.fill === false ? 'none' : `url(#${id}${i})`} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />)}
      </AreaChart>
    </Fill>
  )
}

/** Evolução no tempo: só linhas */
export function TimeLines({ data, x, series, big, min = 12 }: { data: any[]; x: string; series: { key: string; color: string }[]; big?: boolean; min?: number }) {
  return (
    <Fill min={min} big={big}>
      <LineChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tick={tick} />
        <YAxis tickLine={false} axisLine={false} tick={tick} width={40} tickFormatter={kfmt} />
        <Tooltip formatter={(v) => brl(Number(v))} contentStyle={TIP} />
        {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2.5} dot={{ r: 3, fill: s.color }} activeDot={{ r: 5 }} isAnimationActive={false} />)}
      </LineChart>
    </Fill>
  )
}

/** Comparar categorias: colunas grossas e arredondadas (empilhadas quando `stack`) */
export function Columns({ data, x, series, big, min = 12, stack, money = true, axis = true }: { data: any[]; x: string; series: { key: string; color: string }[]; big?: boolean; min?: number; stack?: boolean; money?: boolean; axis?: boolean }) {
  return (
    <Fill min={min} big={big}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: axis ? 0 : 8, bottom: 0 }} barCategoryGap="22%" barGap={4}>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tick={tick} interval={0} />
        {axis && <YAxis tickLine={false} axisLine={false} tick={tick} width={money ? 40 : 24} tickFormatter={money ? kfmt : undefined} allowDecimals={false} />}
        <Tooltip formatter={(v) => (money ? brl(Number(v)) : String(v))} cursor={{ fill: 'var(--canvas-2)', radius: 8 } as any} contentStyle={TIP} />
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} stackId={stack ? 'a' : undefined} fill={s.color} maxBarSize={stack ? 34 : 26} radius={stack ? (i === series.length - 1 ? [10, 10, 0, 0] : [0, 0, 0, 0]) : [10, 10, 10, 10]} isAnimationActive={false} />)}
      </BarChart>
    </Fill>
  )
}

/** Comparar categorias com nomes longos: barras deitadas, com o valor na ponta */
export function HBars({ data, big, min = 12, color = C.wine, money = true }: { data: { name: string; value: number }[]; big?: boolean; min?: number; color?: string; money?: boolean }) {
  const fmt = (v: number) => (money ? brl(v).replace(',00', '') : String(v))
  return (
    <Fill min={min} big={big}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 78, left: 0, bottom: 0 }} barCategoryGap="28%">
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} tick={{ ...tick, fill: 'var(--ink)' }} width={96} />
        <Tooltip formatter={(v) => fmt(Number(v))} cursor={{ fill: 'var(--canvas-2)' }} contentStyle={TIP} />
        <Bar dataKey="value" fill={color} radius={[10, 10, 10, 10]} maxBarSize={22} isAnimationActive={false}>
          <LabelList dataKey="value" position="right" formatter={(v: any) => fmt(Number(v))} style={{ fontSize: 11, fill: 'var(--ink)', fontWeight: 500 }} />
        </Bar>
      </BarChart>
    </Fill>
  )
}

/** Até 5 fatias: as 4 maiores e "Outros" (regra da pizza/rosca) */
export function top5(data: { name: string; value: number }[]) {
  const s = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
  if (s.length <= 5) return s
  return [...s.slice(0, 4), { name: 'Outros', value: s.slice(4).reduce((a, d) => a + d.value, 0) }]
}

/** Partes de um todo: rosca com o total no meio e a legenda com valor e % */
export function Donut({ data, big, center, colors = PIE, money = true, legend = true, size, keepOrder }: { data: { name: string; value: number }[]; big?: boolean; center?: ReactNode; colors?: string[]; money?: boolean; legend?: boolean; size?: number; keepOrder?: boolean }) {
  const d = keepOrder ? data.filter((x) => x.value > 0) : top5(data)
  const total = d.reduce((a, x) => a + x.value, 0)
  const h = size ?? (big ? 280 : 190)
  return (
    <div className="flex-1 flex flex-col justify-center min-w-0">
      <div className="relative mx-auto w-full" style={{ height: h, maxWidth: h + 40 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={d} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="96%" paddingAngle={d.length > 1 ? 3 : 0} cornerRadius={8} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>
              {d.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
            </Pie>
            <Tooltip formatter={(v) => (money ? brl(Number(v)) : String(v))} contentStyle={TIP} />
          </PieChart>
        </ResponsiveContainer>
        {center && <div className="absolute inset-0 grid place-items-center pointer-events-none text-center px-8">{center}</div>}
      </div>
      {legend && (
        <ul className="mt-4 space-y-2 text-sm">
          {d.map((p, i) => (
            <li key={p.name} className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colors[i % colors.length] }} />
              <span className="truncate min-w-0 flex-1">{p.name}</span>
              <span className="tabular-nums text-ink whitespace-nowrap">{money ? brl(p.value) : p.value}</span>
              <span className="w-10 text-right text-xs text-ink-soft tabular-nums">{total ? Math.round((p.value / total) * 100) : 0}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Distribuição: histograma (faixas de valor x quantidade) */
export function Histogram({ values, bins = 5, big, min = 12, money = true, color = C.wine }: { values: number[]; bins?: number; big?: boolean; min?: number; money?: boolean; color?: string }) {
  const data = histBins(values, bins, money)
  return (
    <Fill min={min} big={big}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
        <XAxis dataKey="faixa" tickLine={false} axisLine={false} tick={tick} interval={0} />
        <YAxis tickLine={false} axisLine={false} tick={tick} width={24} allowDecimals={false} />
        <Tooltip formatter={(v) => [`${v}`, 'Quantidade']} labelFormatter={(l) => `Faixa ${l}`} cursor={{ fill: 'var(--canvas-2)' }} contentStyle={TIP} />
        <Bar dataKey="qtd" fill={color} radius={[8, 8, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </Fill>
  )
}
export function histBins(values: number[], bins = 5, money = true) {
  const v = values.filter((x) => x > 0)
  if (!v.length) return []
  const lo = Math.min(...v), hi = Math.max(...v)
  const step = Math.max(1, Math.ceil((hi - lo + 1) / bins))
  const f = (n: number) => (money ? kfmt(n) : String(Math.round(n)))
  return Array.from({ length: bins }, (_, i) => {
    const a = lo + i * step, b = i === bins - 1 ? hi : a + step - (money ? 0.01 : 1)
    return { faixa: `${f(a)}–${f(b)}`, de: a, ate: b, qtd: v.filter((x) => x >= a && (i === bins - 1 ? x <= hi : x < a + step)).length }
  })
}

/** Cruzar variáveis: dispersão (cada ponto é um item) */
export function Dots({ groups, xKey, yKey, xLabel, yLabel, big, min = 12, yMoney = true }: { groups: { name: string; color: string; data: any[] }[]; xKey: string; yKey: string; xLabel: string; yLabel: string; big?: boolean; min?: number; yMoney?: boolean }) {
  return (
    <Fill min={min} big={big}>
      <ScatterChart margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" />
        <XAxis type="number" dataKey={xKey} name={xLabel} tickLine={false} axisLine={false} tick={tick} />
        <YAxis type="number" dataKey={yKey} name={yLabel} tickLine={false} axisLine={false} tick={tick} width={40} tickFormatter={yMoney ? kfmt : undefined} />
        <ZAxis range={[90, 90]} />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={TIP} formatter={(v, n) => (n === yLabel && yMoney ? brl(Number(v)) : String(v))} labelFormatter={() => ''} />
        {groups.map((g) => <Scatter key={g.name} name={g.name} data={g.data} fill={g.color} fillOpacity={0.85} isAnimationActive={false} />)}
      </ScatterChart>
    </Fill>
  )
}
