import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ORIGINAL, PARAMS, cleanShape, cleanState, deform, measure, parseModel, solve, type Key, type Shape } from '../src/lib/avatar'

const f = readFileSync('public/avatar.bin'), m = parseModel(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer)
const mesh = (s: Shape) => { const o = new Float32Array(m.body.pos.length); deform(m.body, solve(m, s), o); return o }
const CM = PARAMS.filter(p => p.unit === 'cm' && p.key !== 'altura')
const base = mesh(ORIGINAL)

describe('avatar 3D', () => {
  it('cada medida da malha bate com o valor pedido, nos dois extremos', () => {
    for (const p of CM) for (const v of [p.min, p.max]) {
      const s = { ...ORIGINAL, [p.key]: v }, got = measure(m, solve(m, s)) as Record<string, number>
      for (const q of CM) expect(Math.abs(got[q.key]! - s[q.key]), `${p.key}=${v}: ${q.key}`).toBeLessThan(0.3)
    }
  })
  it('todas as medidas nos limites extremos ao mesmo tempo', () => {
    for (const e of ['min', 'max'] as const) {
      const s = Object.fromEntries(PARAMS.map(p => [p.key, p[e]])) as Shape, got = measure(m, solve(m, s)) as Record<string, number>
      for (const q of CM) expect(Math.abs(got[q.key]! - s[q.key]), `${e}: ${q.key}`).toBeLessThan(0.5)
      expect(mesh(s).every(Number.isFinite)).toBe(true)
    }
  })
  it('a altura vai do chão ao topo, também com membros mais longos', () => {
    for (const altura of [155, 200]) for (const membros of [90, 110]) {
      const o = mesh({ ...ORIGINAL, altura, membros }); let lo = 1e9, hi = -1e9
      for (let i = 1; i < o.length; i += 3) { lo = Math.min(lo, o[i]!); hi = Math.max(hi, o[i]!) }
      expect(hi).toBeCloseTo(altura, 0); expect(Math.abs(lo)).toBeLessThan(0.5)
    }
  })
  it('um controle só mexe na própria região', () => {
    // braços e pés podem se deslocar inteiros para abrir espaço; o que não pode é deformar outra região
    const head = (y: number) => y > 152, feet = (y: number) => y < 12, chest = (y: number, x: number) => y > 118 && y < 140 && x < 10, calf = (y: number) => y > 12 && y < 44
    const still: [Key, number, (y: number, x: number, w: number) => boolean][] = [
      ['biceps', 42, (y, _x, w) => w === 0 || y < 88], ['antebraco', 34, (_y, _x, w) => w === 0], ['torax', 118, (y) => head(y) || calf(y) || feet(y)],
      ['cintura', 105, (y, _x, w) => w === 0 && (y > 131 || y < 99)], ['coxa', 68, (y, _x, w) => y > 91 && w === 0], ['gluteos', 150, (y, x) => head(y) || chest(y, x) || calf(y)], ['panturrilha', 44, (y) => y > 91],
    ]
    for (const [k, v, zone] of still) {
      const o = mesh({ ...ORIGINAL, [k]: v }); let far = 0, any = 0
      for (let i = 0; i < m.body.arm.length; i++) {
        const j = i * 3, d = Math.hypot(o[j]! - base[j]!, o[j + 1]! - base[j + 1]!, o[j + 2]! - base[j + 2]!); any = Math.max(any, d)
        if (zone(m.body.pos[j + 1]!, Math.abs(m.body.pos[j]!), m.body.arm[i]!)) far = Math.max(far, d)
      }
      expect(any, k).toBeGreaterThan(0.6); expect(far, k).toBeLessThan(0.35)
    }
  })
  it('partir da solução anterior dá o mesmo corpo', () => {
    const near = measure(m, solve(m, { ...ORIGINAL, coxa: 55 }, solve(m, ORIGINAL), 3))
    expect(near.coxa).toBeCloseTo(55, 1); expect(near.cintura).toBeCloseTo(80, 1)
  })
  it('dados guardados inválidos voltam a valores seguros', () => {
    expect(cleanShape(null)).toEqual(ORIGINAL)
    expect(cleanShape({ altura: 9999, coxa: 'x', cintura: NaN })).toEqual({ ...ORIGINAL, altura: 215 })
    expect(cleanState({ limits: { coxa: [70, 40], biceps: [25, 40] }, saved: [null, { id: 'a', name: 'A' }] } as never)).toEqual({ current: ORIGINAL, limits: { biceps: [25, 40] }, saved: [{ id: 'a', name: 'A', at: 0, shape: ORIGINAL }] })
  })
})
