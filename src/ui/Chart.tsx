import { useEffect, useRef, useState } from 'preact/hooks'
import { num } from '../lib/calc'
import { diffDays, fmtShort } from '../lib/dates'

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(320)
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width))); if (ref.current) ro.observe(ref.current); return () => ro.disconnect() }, [])
  return [ref, w] as const
}
const nice = (lo: number, hi: number, n = 3) => {
  const span = hi - lo || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw)!
  const a = Math.floor(lo / step) * step, out: number[] = []
  for (let v = a; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

export interface Point { date: string; v: number }
/** Linha de uma série no tempo. O eixo x respeita a distância real entre as datas. */
export const LineChart = ({ data, unit, goal, title, zero }: { data: Point[]; unit: string; goal?: { v: number; name: string }; title: string; zero?: boolean }) => {
  const [ref, w] = useWidth(); const [sel, setSel] = useState<number | null>(null)
  const h = 190, L = 38, R = 14, T = 22, B = 26
  const vs = data.map((d) => d.v).concat(goal ? [goal.v] : [])
  const pad = Math.max((Math.max(...vs) - Math.min(...vs)) * 0.12, 0.5)
  const ticks = nice(zero ? 0 : Math.max(0, Math.min(...vs) - pad), Math.max(...vs) + pad), lo = ticks[0], hi = ticks[ticks.length - 1]
  const span = Math.max(1, diffDays(data[0].date, data[data.length - 1].date))
  const x = (d: Point) => (data.length === 1 ? (L + w - R) / 2 : L + (diffDays(data[0].date, d.date) / span) * (w - L - R))
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B)
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(d.v).toFixed(1)}`).join('')
  const k = sel !== null && data[sel] ? sel : data.length - 1, cur = data[k]
  const pick = (cx: number) => { const r = ref.current!.getBoundingClientRect(); let b = 0; data.forEach((d, i) => { if (Math.abs(x(d) - (cx - r.left)) < Math.abs(x(data[b]) - (cx - r.left))) b = i }); setSel(b) }
  return <div class="chart" ref={ref}>
    <p class="crd" aria-live="polite"><b>{num(cur.v)} {unit}</b> {fmtShort(cur.date)}</p>
    <svg width={w} height={h} role="img" tabIndex={0} aria-label={`${title}. ${data.length} registros, de ${num(data[0].v)} a ${num(data[data.length - 1].v)} ${unit}. Use as setas para ver cada um.`}
      onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); setSel(Math.max(0, k - 1)) } if (e.key === 'ArrowRight') { e.preventDefault(); setSel(Math.min(data.length - 1, k + 1)) } }}>
      {ticks.map((t) => <g><path d={`M${L} ${y(t)}H${w - R}`} class="gd" /><text x={L - 8} y={y(t) + 4} text-anchor="end">{num(t)}</text></g>)}
      {goal && <g><path d={`M${L} ${y(goal.v)}H${w - R}`} class="gl" /><text x={L + 4} y={y(goal.v) - 6} class="gt">{goal.name} {num(goal.v)} {unit}</text></g>}
      {data.length > 1 && <path d={`${path}L${x(data[data.length - 1])} ${y(lo)}L${x(data[0])} ${y(lo)}Z`} class="ar" />}
      <path d={path} class="ln" />
      {data.length <= 14 && data.map((d) => <circle cx={x(d)} cy={y(d.v)} r="3" class="pt" />)}
      {sel !== null && <path d={`M${x(cur)} ${T}V${h - B}`} class="cr" />}
      <circle cx={x(cur)} cy={y(cur.v)} r="5.5" class="en" />
      <text x={L} y={h - 6}>{data.length > 1 ? fmtShort(data[0].date) : ''}</text><text x={w - R} y={h - 6} text-anchor="end">{fmtShort(data[data.length - 1].date)}</text>
    </svg>
  </div>
}

/** Colunas por período. */
export const Columns = ({ data, title, unit }: { data: { name: string; v: number }[]; title: string; unit: string }) => {
  const max = Math.max(1, ...data.map((d) => d.v))
  return <div class="cols" role="img" aria-label={`${title}: ${data.map((d) => `${d.name}, ${num(d.v, 0)} ${unit}`).join('; ')}`}>
    {data.map((d) => <div><span>{d.v ? num(d.v, 0) : ''}</span><i style={{ height: `${(d.v / max) * 84}px` }} /><small>{d.name}</small></div>)}
  </div>
}
export const Rows = ({ data, unit, target }: { data: { name: string; v: number }[]; unit: string; target?: [number, number] }) => {
  const max = Math.max(target?.[1] ?? 0, ...data.map((d) => d.v), 1)
  return <div class="rows">{data.map((d) => <div><span>{d.name}</span><div>{target && <em style={{ left: `${(target[0] / max) * 100}%`, width: `${((target[1] - target[0]) / max) * 100}%` }} />}<i style={{ width: `${(d.v / max) * 100}%` }} /></div><b>{num(d.v)}</b></div>)}<p class="fine">{unit}</p></div>
}
