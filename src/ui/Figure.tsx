import { Component, createRef } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Exercise, Pose, Pt } from '../lib/types'

/** Boneco articulado desenhado por cinemática inversa: a pose só diz onde ficam quadril, mãos e pés. */
const TORSO = 44, UPPER = 24, FORE = 23, THIGH = 32.6, SHIN = 32.6
const rad = (d: number) => (d * Math.PI) / 180
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixPt = (a: Pt, b: Pt, t: number): Pt => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  hip: mixPt(a.hip, b.hip, t), torso: mix(a.torso ?? 0, b.torso ?? 0, t), hand: mixPt(a.hand, b.hand, t), foot: mixPt(a.foot, b.foot, t),
  hand2: a.hand2 || b.hand2 ? mixPt(a.hand2 ?? a.hand, b.hand2 ?? b.hand, t) : undefined,
  foot2: a.foot2 || b.foot2 ? mixPt(a.foot2 ?? a.foot, b.foot2 ?? b.foot, t) : undefined,
  elbow: t < 0.5 ? a.elbow : b.elbow, shrug: mix(a.shrug ?? 0, b.shrug ?? 0, t), heel: mix(a.heel ?? 0, b.heel ?? 0, t), arm: mix(a.arm ?? 1, b.arm ?? 1, t),
})

export const ik = (a: Pt, b: Pt, l1: number, l2: number, sign: number): { mid: Pt; end: Pt } => {
  const dx = b[0] - a[0], dy = b[1] - a[1], raw = Math.hypot(dx, dy) || 0.01
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 0.5), l1 + l2 - 0.3)
  const ux = dx / raw, uy = dy / raw
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)) * sign
  return { mid: [a[0] + ux * x - uy * h, a[1] + uy * x + ux * h], end: [a[0] + ux * d, a[1] + uy * d] }
}

const p = (q: Pt) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`
const Limb = ({ pts, w, c, o }: { pts: Pt[]; w: number; c: string; o?: number }) => <path d={`M${pts.map(p).join('L')}`} stroke-width={w} class={c} opacity={o} />
const along = (a: Pt, b: Pt, t: number, off: number): Pt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [mix(a[0], b[0], t) - ((b[1] - a[1]) / l) * off, mix(a[1], b[1], t) + ((b[0] - a[0]) / l) * off] }

const Machine = ({ props, hand, foot }: { props: Exercise['props']; hand: Pt[]; foot: Pt }) => <>
  {props.map(([k, x = 0, y = 0, w = 0]) => {
    switch (k) {
      case 'tower': return <g><path d={`M${x - 11} 148V4H${x + 11}V148`} class="mt" stroke-width="3" />{[0, 1, 2, 3, 4, 5].map((n) => <rect x={x - 8} y={96 + n * 8} width="16" height="6" rx="1" class="pl" />)}</g>
      case 'bench': return <g><path d={`M${x + w / 2} ${y + 6}V148`} class="mt" stroke-width="4" /><rect x={x} y={y} width={w} height="7" rx="3" class="pad" /></g>
      case 'back': return <rect x={x - 6} y={y} width="7" height={w - y} rx="3" class="pad" />
      case 'box': return <rect x={x} y={y} width={w} height={148 - y} rx="3" class="bx" />
      case 'wall': return <path d={`M${x} 0V148`} class="mt" stroke-width="5" />
      case 'scott': return <path d={`M${x} ${y}L${x + 20} ${y + 24}`} class="pad" stroke-width="8" style={{ stroke: 'var(--fig-pad)' }} />
      case 'lever': return <path d={`M${x} ${y}L${p(hand[0])}`} class="mt" stroke-width="4" />
      case 'cable': return <g><path d={`M${x} ${y}L${p(hand[0])}`} class="cb" stroke-width="1.4" /><circle cx={x} cy={y} r="5" class="pu" /></g>
      case 'roller': return <g><path d={`M${x} ${y}L${p(foot)}`} class="mt" stroke-width="3" /><circle cx={foot[0] + 3} cy={foot[1] - 6} r="6" class="pad" /></g>
      default: return null
    }
  })}
</>

const Held = ({ props, hand, foot }: { props: Exercise['props']; hand: Pt[]; foot: Pt }) => <>
  {props.map(([k]) => {
    if (k === 'bar') return <circle cx={hand[0][0]} cy={hand[0][1]} r="4.5" class="hb" />
    if (k === 'pack') return <g transform={`translate(${p(hand[0])})`}><rect x="-10" y="-9" width="20" height="22" rx="6" class="pk" /><path d="M-5 -9a5 5 0 0 1 10 0M-6 3H6" class="cb" stroke-width="1.6" /></g>
    if (k === 'bottle') return hand.map((h) => <rect x={h[0] - 3} y={h[1] - 7} width="6" height="14" rx="2" class="pk" />)
    if (k === 'pads') return hand.map((h) => <rect x={h[0] - 4} y={h[1] - 4} width="8" height="26" rx="4" class="pad" />)
    if (k === 'towel') return <path d={`M${foot[0] - 9} 147H${foot[0] + 9}`} class="hb" stroke-width="3" style={{ stroke: 'var(--fig-kit)' }} />
    return null
  })}
</>

const Side = ({ q, e, hot }: { q: Pose; e: Exercise; hot: (m: string) => string }) => {
  const a = rad(q.torso ?? 0), u: Pt = [Math.sin(a), -Math.cos(a)], f: Pt = [Math.cos(a), Math.sin(a)]
  const hip = q.hip, at = (t: number, o = 0): Pt => [hip[0] + u[0] * TORSO * t + f[0] * o, hip[1] + u[1] * TORSO * t + f[1] * o]
  const neck = at(1), sh = at(0.93 + (q.shrug ?? 0) / TORSO), head = at(1.4, 2)
  const arm = ik(sh, q.hand, UPPER, FORE, q.elbow ?? 1), arm2 = ik(sh, q.hand2 ?? q.hand, UPPER, FORE, q.elbow ?? 1)
  const leg = ik(hip, q.foot, THIGH, SHIN, -1), leg2 = ik(hip, q.foot2 ?? q.foot, THIGH, SHIN, -1)
  // Em pé ou sentado o pé fica no chão; deitado ou em prancha ele acompanha a canela.
  const toe = (g: { mid: Pt; end: Pt }): Pt => {
    const dx = g.end[0] - g.mid[0], dy = g.end[1] - g.mid[1], l = Math.hypot(dx, dy) || 1
    return dx < -l * 0.55 ? [g.end[0] - 1, g.end[1] + 5] : dy > l * 0.35 ? [g.end[0] + 10, g.end[1] + 2 - (q.heel ?? 0) * -1] : [g.end[0] + (dy / l) * 9 + 1, g.end[1] - (dx / l) * 9]
  }
  const spot = (m: string, d: Pt, r: number, ry = r, rot = q.torso ?? 0) => <ellipse cx={d[0]} cy={d[1]} rx={r} ry={ry} transform={`rotate(${rot} ${p(d)})`} class={hot(m)} />
  const seg = (m: string, x: Pt, y: Pt, t0: number, t1: number, off: number, w = 5) => <path d={`M${p(along(x, y, t0, off))}L${p(along(x, y, t1, off))}`} stroke-width={w} class={hot(m)} />
  return <>
    <Machine props={e.props} hand={[arm.end]} foot={leg.end} />
    <Limb pts={[sh, arm2.mid, arm2.end]} w={7.5} c="far" /><Limb pts={[hip, leg2.mid, leg2.end, toe(leg2)]} w={9.5} c="far" />
    <path d={`M${p(at(0.02))}L${p(at(0.45))}`} class="bd" stroke-width="15" /><path d={`M${p(at(0.45))}L${p(at(0.88))}`} class="bd" stroke-width="18" />
    <path d={`M${p(neck)}L${p(head)}`} class="bd" stroke-width="7" /><circle cx={head[0]} cy={head[1]} r="9" class="hd" />
    {spot('costas', at(0.66, -5), 4, 11)}{spot('lombar', at(0.25, -5), 3, 7)}{spot('trapezio', at(0.98, -4), 4, 6)}{spot('peito', at(0.72, 5), 4.5, 8)}{spot('abdomen', at(0.28, 4.5), 3.5, 10)}
    <Limb pts={[hip, leg.mid, leg.end, toe(leg)]} w={11} c="bd" />
    {spot('gluteos', at(-0.02, -4), 6, 7)}
    {seg('quadriceps', hip, leg.mid, 0.25, 0.85, -3)}{seg('posterior', hip, leg.mid, 0.25, 0.85, 3)}{seg('panturrilha', leg.mid, leg.end, 0.15, 0.6, 3)}
    <Limb pts={[sh, arm.mid, arm.end]} w={8.5} c="bd nr" />
    {seg('biceps', sh, arm.mid, 0.3, 0.85, (q.elbow ?? 1) * -2, 4)}{seg('triceps', sh, arm.mid, 0.25, 0.85, (q.elbow ?? 1) * 2, 4)}{seg('antebraco', arm.mid, arm.end, 0.15, 0.6, 0, 4)}
    <circle cx={sh[0]} cy={sh[1]} r="5.5" class={hot('ombros')} />
    <Held props={e.props} hand={[arm.end]} foot={leg.end} />
  </>
}

const Front = ({ q, e, hot }: { q: Pose; e: Exercise; hot: (m: string) => string }) => {
  const [cx, hy] = q.hip, sy = hy - TORSO, seated = e.props.some((x) => x[0] === 'bench')
  const side = (s: 1 | -1) => {
    const sh: Pt = [cx + 16 * s, sy + 3], hp: Pt = [cx + 8 * s, hy]
    const far = s < 0
    const h = far && q.hand2 ? q.hand2 : q.hand, ft = far && q.foot2 ? q.foot2 : q.foot
    const k = far && q.hand2 ? 1 : q.arm ?? 1
    const arm = ik(sh, [cx + h[0] * s, h[1]], UPPER * k, FORE * k, (q.elbow ?? 1) * s)
    const leg = seated ? { mid: [cx + 19 * s, hy + 12] as Pt, end: [cx + ft[0] * s, ft[1]] as Pt } : ik(hp, [cx + ft[0] * s, ft[1]], THIGH, SHIN, -s)
    return { sh, hp, arm, leg, s }
  }
  const L = side(-1), R = side(1)
  return <>
    <Machine props={e.props} hand={[R.arm.end, L.arm.end]} foot={R.leg.end} />
    {[L, R].map((g) => <><Limb pts={[g.hp, g.leg.mid, g.leg.end, [g.leg.end[0] + 6 * g.s, g.leg.end[1] + 2]]} w={11} c="bd" /><path d={`M${p(along(g.hp, g.leg.mid, 0.25, 0))}L${p(along(g.hp, g.leg.mid, 0.85, 0))}`} stroke-width="5" class={hot('quadriceps')} /></>)}
    <path d={`M${cx - 15} ${sy + 4}H${cx + 15}L${cx + 9} ${hy}H${cx - 9}Z`} class="bd fl" stroke-width="8" />
    <path d={`M${cx} ${sy}V${sy - 8}`} class="bd" stroke-width="7" /><circle cx={cx} cy={sy - 18} r="9.5" class="hd" />
    {[-1, 1].map((s) => <><ellipse cx={cx + 8 * s} cy={sy + 13} rx="8" ry="6" class={hot('peito')} /><ellipse cx={cx + 8 * s} cy={sy - 1} rx="6" ry="2.5" class={hot('trapezio')} /></>)}
    <rect x={cx - 5} y={sy + 22} width="10" height="18" rx="4" class={hot('abdomen')} />
    {[L, R].map((g) => <><Limb pts={[g.sh, g.arm.mid, g.arm.end]} w={8.5} c="bd nr" /><circle cx={g.sh[0]} cy={g.sh[1]} r="5.5" class={hot('ombros')} /></>)}
    <Held props={e.props} hand={e.props.some((x) => x[0] === 'pads') && q.hand2 ? [R.arm.end] : [R.arm.end, L.arm.end]} foot={R.leg.end} />
  </>
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const Drawing = ({ e, live }: { e: Exercise; live?: boolean }) => {
  const [t, setT] = useState(live ? 0 : 1)
  useEffect(() => {
    if (!live || calm()) { setT(1); return }
    let id = 0, last = 0; const t0 = performance.now()
    const tick = (now: number) => {
      id = requestAnimationFrame(tick)
      if (now - last < 32 || document.activeElement?.matches('input,textarea')) return // digitar tem prioridade
      last = now
      // 1,1 s de ida, pausa, 1,7 s de volta, pausa.
      const c = ((now - t0) / 1000) % 3.6
      setT(ease(c < 0.4 ? 0 : c < 1.5 ? (c - 0.4) / 1.1 : c < 1.9 ? 1 : 1 - (c - 1.9) / 1.7))
    }
    id = requestAnimationFrame(tick); return () => cancelAnimationFrame(id)
  }, [live, e.id])
  const main = e.focus ?? e.group
  const hot = (m: string) => (m === main ? 'ms on' : e.secondary.includes(m) ? 'ms' : 'ms no')
  const View = e.view === 'front' ? Front : Side
  const still = !live || calm()
  return (
    <svg class="fig" viewBox="0 -16 200 170" role="img" aria-label={`Ilustração: ${e.name}`}>
      <path d="M0 148.5H200" class="fl0" />
      {still && <g opacity=".26"><View q={e.a} e={{ ...e, props: e.props.filter((x) => ['bar', 'pack', 'bottle', 'pads'].includes(x[0])) }} hot={() => 'ms no'} /></g>}
      <View q={still ? e.b : mixPose(e.a, e.b, t)} e={e} hot={hot} />
    </svg>
  )
}

const drawn = new Map<string, string>()
let watcher: IntersectionObserver | null = null
const waiting = new WeakMap<Element, () => void>()
const watch = (el: Element, f: () => void) => {
  watcher ??= new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { watcher!.unobserve(x.target); waiting.get(x.target)?.() } }, { rootMargin: '300px' })
  waiting.set(el, f); watcher.observe(el)
}
/** Figura parada: só é desenhada perto da área visível, uma única vez, e depois é reaproveitada pronta. */
class Still extends Component<{ e: Exercise }, { on: boolean }> {
  box = createRef<HTMLDivElement>()
  state = { on: typeof IntersectionObserver === 'undefined' || drawn.has(this.props.e.id) }
  shouldComponentUpdate(p: { e: Exercise }, s: { on: boolean }) { return p.e.id !== this.props.e.id || s.on !== this.state.on }
  componentDidMount() { if (this.state.on) this.keep(); else watch(this.box.current!, () => this.setState({ on: true })) }
  componentDidUpdate() { if (this.state.on) this.keep() }
  componentWillUnmount() { if (!this.state.on && this.box.current) watcher?.unobserve(this.box.current) }
  keep() { const { id } = this.props.e; if (!drawn.has(id)) drawn.set(id, this.box.current!.innerHTML) }
  render() {
    const { e } = this.props, html = drawn.get(e.id)
    if (html) return <div key={`h${e.id}`} class="figb" ref={this.box} dangerouslySetInnerHTML={{ __html: html }} />
    return <div key={`d${e.id}`} class="figb" ref={this.box}>{this.state.on ? <Drawing e={e} /> : <svg class="fig" viewBox="0 -16 200 170" role="img" aria-label={`Ilustração: ${e.name}`} />}</div>
  }
}
/** `live` anima do início ao fim do movimento; sem ele, mostra a posição inicial em sombra e a final em destaque. */
export const Figure = ({ e, live }: { e: Exercise; live?: boolean }) => (live ? <Drawing e={e} live /> : <Still e={e} />)
