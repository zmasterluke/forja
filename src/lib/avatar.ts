/** Avatar 3D: parâmetros, solução das medidas e deformação da malha. Sem DOM e sem three.js, para poder testar. */
export type Key = 'altura' | 'ombros' | 'torax' | 'cintura' | 'abdomen' | 'quadril' | 'gluteos' | 'biceps' | 'antebraco' | 'coxa' | 'panturrilha' | 'membros'
export type Shape = Record<Key, number>
export interface Param { key: Key; name: string; hint: string; unit: 'cm' | '%'; group: 'corpo' | 'membros'; base: number; min: number; max: number; hardMin: number; hardMax: number; step: number }

const p = (key: Key, name: string, group: Param['group'], base: number, min: number, max: number, hardMin: number, hardMax: number, hint: string, unit: Param['unit'] = 'cm', step = 0.5): Param =>
  ({ key, name, group, base, min, max, hardMin, hardMax, hint, unit, step })

export const PARAMS: Param[] = [
  p('altura', 'Altura', 'corpo', 175, 155, 200, 145, 215, 'Do chão ao topo da cabeça'),
  p('ombros', 'Largura dos ombros', 'corpo', 49, 42, 59, 39, 64, 'De um deltoide ao outro, em linha reta'),
  p('torax', 'Circunferência do tórax', 'corpo', 98, 82, 125, 75, 140, 'Na altura dos mamilos, sem os braços'),
  p('cintura', 'Circunferência da cintura', 'corpo', 80, 64, 115, 58, 135, 'Na parte mais estreita, acima do umbigo'),
  p('abdomen', 'Circunferência do abdômen', 'corpo', 84, 66, 120, 60, 140, 'Logo abaixo do umbigo'),
  p('quadril', 'Largura do quadril', 'corpo', 36, 31, 44, 29, 48, 'De um lado ao outro, em linha reta'),
  p('gluteos', 'Volume dos glúteos', 'corpo', 100, 60, 150, 50, 170, '100% é o volume original', '%', 1),
  p('biceps', 'Circunferência dos bíceps', 'membros', 32, 24, 44, 22, 50, 'No meio do braço'),
  p('antebraco', 'Circunferência dos antebraços', 'membros', 27, 21, 35, 19, 39, 'Na parte mais grossa'),
  p('coxa', 'Circunferência das coxas', 'membros', 54, 43, 70, 39, 78, 'No terço de cima da coxa'),
  p('panturrilha', 'Circunferência das panturrilhas', 'membros', 36, 28, 46, 26, 52, 'Na parte mais grossa'),
  p('membros', 'Comprimento dos membros', 'membros', 100, 90, 110, 86, 114, 'Braços e pernas em relação ao tronco; a altura não muda', '%', 1),
]
export const ORIGINAL = Object.fromEntries(PARAMS.map(q => [q.key, q.base])) as Shape
export type Limits = Partial<Record<Key, [number, number]>>
export interface SavedShape { id: string; name: string; shape: Shape; at: number }
export interface AvatarState { current: Shape; limits: Limits; saved: SavedShape[] }

export const range = (q: Param, l: Limits): [number, number] => l[q.key] ?? [q.min, q.max]
export const clampTo = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v))
/** Lê o que estava guardado sem confiar no formato: valores ausentes ou absurdos voltam ao original. */
export function cleanShape(s: unknown): Shape {
  const o = (s ?? {}) as Record<string, unknown>
  return Object.fromEntries(PARAMS.map(q => { const v = o[q.key]; return [q.key, typeof v === 'number' && isFinite(v) ? clampTo(v, [q.hardMin, q.hardMax]) : q.base] })) as Shape
}
export function cleanState(s: unknown): AvatarState {
  const o = (s ?? {}) as Partial<AvatarState>, limits: Limits = {}
  for (const q of PARAMS) {
    const l = o.limits?.[q.key]
    if (Array.isArray(l) && l.length === 2 && l.every(n => typeof n === 'number' && isFinite(n)) && l[0]! < l[1]!) limits[q.key] = [clampTo(l[0]!, [q.hardMin, q.hardMax]), clampTo(l[1]!, [q.hardMin, q.hardMax])]
  }
  const saved = (Array.isArray(o.saved) ? o.saved : []).filter(x => x && typeof x.id === 'string' && typeof x.name === 'string').map(x => ({ id: x.id, name: x.name, at: Number(x.at) || 0, shape: cleanShape(x.shape) }))
  return { current: cleanShape(o.current), limits, saved }
}

// ── Malha ──
export interface Part { pos: Float32Array; arm: Float32Array; tone: Uint8Array; index: Uint16Array }
export interface Model { body: Part; shorts: Part; rings: Rings }
interface Cloud { pos: Float32Array; arm: Float32Array }
type RingKey = 'torax' | 'cintura' | 'abdomen' | 'quadril' | 'biceps' | 'antebraco' | 'coxa' | 'panturrilha'
type Rings = Record<RingKey, Cloud> & { ombros: Cloud }

export function parseModel(buf: ArrayBuffer): Model {
  const v = new DataView(buf); let o = 4
  if (v.getUint32(0) !== 0x46415631) throw new Error('modelo inválido')
  const part = (): Part => {
    const n = v.getUint32(o, true), t = v.getUint32(o + 4, true); o += 8
    const q = new Int16Array(buf, o, n * 3), pos = new Float32Array(n * 3)
    for (let i = 0; i < pos.length; i++) pos[i] = q[i]! / 100
    o += n * 6
    const a = new Uint8Array(buf, o, n), arm = new Float32Array(n)
    for (let i = 0; i < n; i++) arm[i] = a[i]! / 255
    o += n; const tone = new Uint8Array(buf, o, n); o += n; o += -(8 * n) & 3
    const index = new Uint16Array(buf, o, t * 3); o += t * 6; o += -(6 * t) & 3
    return { pos, arm, tone, index }
  }
  const body = part(), shorts = part()
  return { body, shorts, rings: makeRings(body, shorts) }
}

// Esqueleto da malha-base (igual ao de scripts/build-avatar.py)
const SH = [16.4, 140, -1.2] as const, EL = [26.4, 112.4, -1.6] as const, WR = [34.2, 89, 1.6] as const
const AL = Math.hypot(WR[0] - SH[0], WR[1] - SH[1], WR[2] - SH[2])
const D = [(WR[0] - SH[0]) / AL, (WR[1] - SH[1]) / AL, (WR[2] - SH[2]) / AL] as const
const axial = (x: number, y: number, z: number) => (x - SH[0]) * D[0] + (y - SH[1]) * D[1] + (z - SH[2]) * D[2]
const QE = axial(...EL)
const Q_BI = 17, Q_FO = 35.5, Y_TH = 72, Y_CA = 37, Y_CH = 130, Y_WA = 109, Y_AB = 100, Y_HI = 88
const HIP = 82, FOOT = 9, TOP = 176.2

const ss = (a: number, b: number, v: number) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t) }
/** Interpolação suave por nós: cada nó só influencia até os vizinhos, então uma medida não mexe na outra. */
function knots(x: number, xs: readonly number[], ys: readonly number[]): number {
  if (x <= xs[0]!) return ys[0]!
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]!) return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * ss(xs[i - 1]!, xs[i]!, x)
  return ys[ys.length - 1]!
}

export interface Rig {
  scale: number; limb: number; shoulder: number; tilt: number; glute: number
  torax: number; cintura: number; abdomen: number; quadril: number; biceps: number; antebraco: number; coxa: number; panturrilha: number
}
const TY = [Y_HI, Y_AB, Y_WA, Y_CH, 146] as const, LY = [FOOT + 2, Y_CA, 50, Y_TH, 86] as const, AQ = [5, Q_BI, QE + 1, Q_FO, 50] as const

/** Aplica o rig a uma nuvem de pontos. `out` recebe cm reais. */
export function deform(c: Cloud, r: Rig, out: Float32Array): void {
  const { pos, arm } = c, n = arm.length
  const wide = (g: number) => 1 + 0.88 * (g - 1), deep = (g: number) => 1 + 1.16 * (g - 1)
  const gx = [r.quadril, wide(r.abdomen), wide(r.cintura), wide(r.torax), 1], gz = [1 + 0.35 * (r.quadril - 1), deep(r.abdomen), deep(r.cintura), deep(r.torax), 1]
  const belly = [0, Math.max(0, r.abdomen - 1) * 5, Math.max(0, r.cintura - 1) * 3, 0, 0]
  const gl = [1, r.panturrilha, 1 + 0.3 * (r.coxa - 1) + 0.12 * (r.panturrilha - 1), r.coxa, 1 + 0.35 * (r.coxa - 1)]
  const ga = [1, r.biceps, 1 + 0.15 * (r.biceps - 1) + 0.15 * (r.antebraco - 1), r.antebraco, 1]
  const hipShift = 9.2 * (r.quadril - 1), open = 5.5 * (r.coxa - 1), openLow = Math.max(open * 0.6, 4.5 * (r.panturrilha - 1), 0)
  const ct = Math.cos(r.tilt), st = Math.sin(r.tilt), dl = (r.limb - 1) * (HIP - FOOT)
  for (let i = 0; i < n; i++) {
    const X = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!, w = arm[i]!, sg = X < 0 ? -1 : 1, x = X * sg
    let px = 0, py = 0, pz = 0
    if (w < 1) {
      let tx = x, tz = z
      const leg = 1 - ss(76, 90, y); let gluteal = 0
      if (y > 76 && y < 146) {
        const cz = -0.3
        tx = x * knots(y, TY, gx); tz = cz + (z - cz) * knots(y, TY, gz) + knots(y, TY, belly) * ss(-4, 9, z)
      }
      if (y > 122) tx += r.shoulder * ss(5, 17, x) * ss(122, 139, y)
      if (r.glute && y > 66 && y < 108) {
        const k = Math.exp(-(((x - 7.6) / 6.4) ** 2) - ((y - 86.5) / 8) ** 2) * ss(1, 9, -z)
        gluteal = -r.glute * k; tz += gluteal; tx += r.glute * 0.14 * k
      }
      if (leg > 0) {
        const f = y > 48 ? (86 - y) / 38 : 1, g = y < 48 ? Math.max(0, Math.min(1, (48 - y) / 39)) : 0
        const ax = 9.2 + f * 1 + g * 0.5, az = -0.4 + f * 0.6 - g * 2.6, s = knots(y, LY, gl)
        const move = (ax + (x - ax) * s + hipShift + (openLow + (open - openLow) * ss(46, 70, y)) - x) * ss(0, 3.5, x)
        tx += (x + move - tx) * leg
        if (tx < 0) tx = 0 // coxas grandes encostam, sem se atravessar
        tz += (az + (z - az) * s + gluteal * ss(66, 76, y) - tz) * leg
      }
      px = tx; py = y; pz = tz
    }
    if (w > 0) {
      const q = axial(x, y, z), over = q > AL ? q - AL : 0, c1 = q - over
      // eixo do braço (com a dobra leve do cotovelo) neste ponto
      const t = c1 < QE ? c1 / QE : (c1 - QE) / (AL - QE), A = c1 < QE ? SH : EL, B = c1 < QE ? EL : WR
      const cx = A[0] + (B[0] - A[0]) * t + D[0] * over, cy = A[1] + (B[1] - A[1]) * t + D[1] * over, cz = A[2] + (B[2] - A[2]) * t + D[2] * over
      const s = knots(q, AQ, ga), ext = Math.max(0, c1) * (r.limb - 1)
      const ox = cx + (x - cx) * s + D[0] * ext - SH[0], oy = cy + (y - cy) * s + D[1] * ext - SH[1], oz = cz + (z - cz) * s + D[2] * ext
      const turn = r.tilt ? 1 : 0
      const rx = turn ? ox * ct - oy * st : ox, ry = turn ? ox * st + oy * ct : oy
      px += (SH[0] + rx + r.shoulder - px) * w; py = w === 1 ? SH[1] + ry : py + (SH[1] + ry - py) * w; pz = w === 1 ? oz : pz + (oz - pz) * w
    }
    // comprimento das pernas: estica entre o tornozelo e o quadril; os braços acompanham o tronco
    const lift = w === 1 ? dl : dl * (w + (1 - w) * (y >= HIP ? 1 : y <= FOOT ? 0 : (y - FOOT) / (HIP - FOOT)))
    out[i * 3] = px * sg * r.scale; out[i * 3 + 1] = (py + lift) * r.scale; out[i * 3 + 2] = pz * r.scale
  }
}

// ── Medir ──
/** Perímetro do contorno convexo, que é o que uma fita métrica esticada mede. */
export function tape(pts: [number, number][]): number {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), h: [number, number][] = []
  const cross = (a: [number, number], b: [number, number], c: [number, number]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (const pass of [s, [...s].reverse()]) {
    const from = h.length
    for (const q of pass) { while (h.length >= from + 2 && cross(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop(); h.push(q) }
    h.pop()
  }
  return h.reduce((a, q, i) => { const m = h[(i + 1) % h.length]!; return a + Math.hypot(q[0] - m[0], q[1] - m[1]) }, 0)
}
type Side = (x: number, y: number, z: number, w: number) => boolean
/** Pontos onde o plano f = 0 corta a malha. */
function cut(m: Part, f: (x: number, y: number, z: number) => number, keep: Side): Cloud {
  const pos: number[] = [], arm: number[] = [], n = m.arm.length, d = new Float32Array(n)
  for (let i = 0; i < n; i++) d[i] = f(m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!)
  for (let i = 0; i < m.index.length; i += 3) for (let e = 0; e < 3; e++) {
    const a = m.index[i + e]!, b = m.index[i + (e + 1) % 3]!
    if (a > b || d[a]! > 0 === d[b]! > 0) continue
    const t = d[a]! / (d[a]! - d[b]!), g = (k: number) => m.pos[a * 3 + k]! + (m.pos[b * 3 + k]! - m.pos[a * 3 + k]!) * t
    const x = g(0), y = g(1), z = g(2), w = m.arm[a]! + (m.arm[b]! - m.arm[a]!) * t
    if (keep(x, y, z, w)) { pos.push(x, y, z); arm.push(w) }
  }
  return { pos: new Float32Array(pos), arm: new Float32Array(arm) }
}
function makeRings(body: Part, shorts: Part): Rings {
  const level = (h: number) => (_: number, y: number) => y - h, trunk: Side = (_x, _y, _z, w) => w < 0.5
  const along = (h: number) => (x: number, y: number, z: number) => axial(x, y, z) - h, limb: Side = (x, _y, _z, w) => x > 0 && w > 0.5
  const leg: Side = (x, _y, _z, w) => x > 0 && w < 0.5
  const idx: number[] = []
  for (let i = 0; i < body.arm.length; i++) if (body.pos[i * 3 + 1]! > 135 && body.pos[i * 3 + 1]! < 144 && Math.abs(body.pos[i * 3]!) > 17) idx.push(i)
  const ombros = { pos: new Float32Array(idx.flatMap(i => [body.pos[i * 3]!, body.pos[i * 3 + 1]!, body.pos[i * 3 + 2]!])), arm: new Float32Array(idx.map(i => body.arm[i]!)) }
  return {
    torax: cut(body, level(Y_CH), trunk), cintura: cut(body, level(Y_WA), trunk), abdomen: cut(body, level(Y_AB), trunk), quadril: cut(shorts, level(Y_HI), trunk),
    biceps: cut(body, along(Q_BI), limb), antebraco: cut(body, along(Q_FO), limb), coxa: cut(body, level(64.5), leg), panturrilha: cut(body, level(Y_CA), leg), ombros,
  }
}
const scratch = new Float32Array(4096 * 3)
/** Folga do tecido, descontada das medidas tiradas por cima do short. */
const CLOTH = 0.75
export function measure(m: Model, r: Rig): Omit<Shape, 'altura' | 'gluteos' | 'membros'> {
  const run = (c: Cloud) => { const o = c.arm.length * 3 <= scratch.length ? scratch : new Float32Array(c.arm.length * 3); deform(c, r, o); return o }
  const flat = (k: RingKey) => { const c = m.rings[k], o = run(c); return tape(Array.from({ length: c.arm.length }, (_, i) => [o[i * 3]!, o[i * 3 + 2]!])) }
  const co = Math.cos(r.tilt), si = Math.sin(r.tilt), dx = D[0] * co - D[1] * si, dy = D[0] * si + D[1] * co, h = Math.hypot(dx, dy)
  const round = (k: RingKey) => {
    const c = m.rings[k], o = run(c), u = [dy / h, -dx / h], v = [-u[1]! * D[2], u[0]! * D[2], dx * u[1]! - dy * u[0]!]
    return tape(Array.from({ length: c.arm.length }, (_, i) => { const x = o[i * 3]!, y = o[i * 3 + 1]!, z = o[i * 3 + 2]!; return [x * u[0]! + y * u[1]!, x * v[0]! + y * v[1]! + z * v[2]!] }))
  }
  const width = (c: Cloud) => { const o = run(c); let a = 0; for (let i = 0; i < c.arm.length; i++) a = Math.max(a, Math.abs(o[i * 3]!)); return a * 2 }
  return {
    ombros: width(m.rings.ombros), torax: flat('torax'), cintura: flat('cintura'), abdomen: flat('abdomen'), quadril: width(m.rings.quadril) - CLOTH * 2 * r.scale,
    biceps: round('biceps'), antebraco: round('antebraco'), coxa: flat('coxa'), panturrilha: flat('panturrilha'),
  }
}

/** Encontra o rig cujas medidas, tiradas da própria malha, batem com as pedidas. Com `from`, parte da solução anterior e precisa de menos voltas. */
export function solve(m: Model, s: Shape, from?: Rig, passes = 7): Rig {
  const limb = s.membros / 100, scale = s.altura / (TOP + (limb - 1) * (HIP - FOOT))
  const r: Rig = { shoulder: 0, tilt: 0, torax: 1, cintura: 1, abdomen: 1, quadril: 1, biceps: 1, antebraco: 1, coxa: 1, panturrilha: 1, ...from, scale, limb, glute: (s.gluteos / 100 - 1) * 7 }
  const keys = ['torax', 'cintura', 'abdomen', 'quadril', 'biceps', 'antebraco', 'coxa', 'panturrilha'] as const
  for (let pass = 0; pass < passes; pass++) {
    const now = measure(m, r)
    for (const k of keys) r[k] = clampTo(r[k] * (1 + (s[k] / now[k] - 1) * 1.05), [0.4, 2.4])
    r.shoulder += (s.ombros - now.ombros) / 2 / scale
    r.tilt = clearance(r)
  }
  return r
}
/** Abre os braços só o necessário para não atravessarem o tronco e o quadril. */
function clearance(r: Rig): number {
  let a = 0
  for (const [y, half, g] of [[118, 15.4, (r.torax + r.cintura) / 2], [109, 13.8, r.cintura], [100, 15, r.abdomen], [88, 17.6, r.quadril], [76, 18.2, r.quadril + 0.45 * (r.coxa - 1)]] as const) {
    const drop = SH[1] - y, x = SH[0] + drop * 0.349 + r.shoulder, arm = y > 105 ? 4 * r.biceps : 3.6 * r.antebraco
    const need = half * (1 + 0.88 * (g - 1)) + arm + 0.8 - x
    if (need > 0) a = Math.max(a, Math.atan(need / drop))
  }
  return Math.min(a, 0.6)
}
