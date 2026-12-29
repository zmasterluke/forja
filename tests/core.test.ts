import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { EX, EXERCISES } from '../src/data/exercises'
import { DEFAULT_WEEK, ROUTINES } from '../src/data/routines'
import { CIRCUITS, PROGRAMS, sumSeconds } from '../src/data/cardio'
import { SUPPLEMENTS, TACO } from '../src/data/foods'
import { adaptItems, advise, estimateMinutes, fitToTime, goalProgress, historyOf, recordsTimeline, suggestGoals, volume, weeklySets } from '../src/lib/calc'
import { addDays, diffDays, iso, weekStart } from '../src/lib/dates'
import { challengeFor, levelOf, streak, summary, xpForLevel, type Data } from '../src/lib/game'
import { all, exportAll, importAll, put, validateBackup, wipe } from '../src/lib/db'
import type { Effort, Session } from '../src/lib/types'

let n = 0
const S = (date: string, ex: string, sets: [number | null, number][], effort?: Effort): Session => {
  const start = new Date(`${date}T10:00`).getTime() + n++
  return { id: `s${n}`, date, routineId: 'push', name: 'Push', start, end: start + 6e5, items: [{ ex, lo: 8, hi: 12, rest: 90, effort, sets: sets.map(([kg, reps]) => ({ kg, reps, done: true })) }] }
}
const T = '2026-03-10', sup = EX.get('supino-maquina')!
const adv = (ss: Session[], plate = 5, today = T) => advise(sup, 8, 12, historyOf(ss, 'supino-maquina'), plate, today)
const x3 = (kg: number, r: number): [number, number][] => [[kg, r], [kg, r], [kg, r]]

describe('progressão', () => {
  it('primeira vez não chuta carga', () => expect(adv([])).toMatchObject({ action: 'comecar', kg: null }))
  it('sobe um passo no topo da faixa', () => expect(adv([S('2026-03-08', 'supino-maquina', x3(40, 12))])).toMatchObject({ action: 'subir', kg: 45 }))
  it('passo grande pede confirmação em dois treinos', () => {
    const a = S('2026-03-06', 'supino-maquina', x3(20, 12)), b = S('2026-03-08', 'supino-maquina', x3(20, 12))
    expect(adv([a])).toMatchObject({ action: 'manter', kg: 20 }); expect(adv([a, b])).toMatchObject({ action: 'subir', kg: 25 })
  })
  it('mantém quando falta repetição ou a técnica falha', () => {
    expect(adv([S('2026-03-08', 'supino-maquina', [[40, 12], [40, 11]])])).toMatchObject({ action: 'manter', kg: 40 })
    expect(adv([S('2026-03-08', 'supino-maquina', x3(40, 12), 'dificil')])).toMatchObject({ action: 'manter', kg: 40 })
  })
  it('reduz após dois treinos abaixo da faixa e após pausa longa', () => {
    expect(adv([S('2026-03-06', 'supino-maquina', x3(40, 6)), S('2026-03-08', 'supino-maquina', x3(40, 6))])).toMatchObject({ action: 'reduzir', kg: 35 })
    expect(adv([S('2026-01-08', 'supino-maquina', x3(40, 12))])).toMatchObject({ action: 'reduzir', kg: 35 })
  })
  it('nunca sugere zero nem carga maior ao reduzir', () => {
    const a = adv([S('2026-01-08', 'supino-maquina', x3(5, 5))]); expect(a.kg).toBe(5); expect(a.action).not.toBe('reduzir')
  })
  it('respeita o limite da torre', () => expect(adv([S('2026-03-08', 'supino-maquina', x3(65, 12))])).toMatchObject({ action: 'manter', kg: 65 }))
  it('peso corporal sugere variação mais difícil', () => {
    const e = EX.get('flexao-inclinada')!, h = historyOf([S('2026-03-08', e.id, [[null, 15], [null, 15]])], e.id)
    expect(advise(e, 8, 15, h, 5, T)).toMatchObject({ action: 'evoluir', next: 'flexao' })
  })
})

describe('cálculos', () => {
  it('volume soma só carga, dobra unilateral e ignora aquecimento', () => {
    const s = S(T, 'supino-maquina', [[20, 10], [20, 10], [25, 8]]); expect(volume(s)).toBe(600)
    s.items[0].sets[0].warm = true; expect(volume(s)).toBe(400)
    expect(volume(S(T, 'flexao', [[null, 10]]))).toBe(0); expect(volume(S(T, 'rosca-scott-unilateral', [[10, 10]]))).toBe(200)
  })
  it('recorde exige marca anterior', () => {
    const a = S('2026-03-01', 'supino-maquina', [[20, 10]]), b = S('2026-03-03', 'supino-maquina', [[25, 10]]), c = S('2026-03-05', 'supino-maquina', [[25, 10]]), r = recordsTimeline([c, b, a])
    expect([a, b, c].map((s) => r.get(s.id)!.length)).toEqual([0, 1, 0])
  })
  it('encaixa no tempo e preserva os primeiros exercícios', () => {
    for (const r of ROUTINES) for (const m of [10, 20, 30, 45]) {
      const f = fitToTime(r.items, m); expect(f.length).toBeGreaterThanOrEqual(2); expect(f[0].ex).toBe(r.items[0].ex)
      if (f.length > 2) expect(estimateMinutes(f)).toBeLessThanOrEqual(m)
      expect(estimateMinutes(fitToTime(r.items, 10))).toBeLessThanOrEqual(12)
    }
    expect(adaptItems(ROUTINES[0].items).every((i) => i.sets <= 2)).toBe(true)
  })
  it('volume semanal padrão fica em faixa razoável', () => {
    const v = weeklySets(DEFAULT_WEEK, new Map(ROUTINES.map((r) => [r.id, r])))
    for (const g of ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'quadriceps', 'posterior', 'gluteos', 'panturrilha', 'abdomen']) { expect(v[g], g).toBeGreaterThanOrEqual(6); expect(v[g], g).toBeLessThanOrEqual(18) }
  })
  it('metas estimadas e progresso', () => {
    expect(suggestGoals(60, 175, 30)).toEqual({ kcal: 2750, protein: 120 })
    expect(goalProgress(60, 63, 66)).toBe(0.5); expect(goalProgress(60, 58, 66)).toBe(0); expect(goalProgress(80, 75, 70)).toBe(0.5)
  })
  it('datas atravessam mês, ano e bissexto', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(diffDays('2026-02-28', '2026-03-01')).toBe(1)
    expect(weekStart('2026-03-08')).toBe('2026-03-02'); expect(iso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('dados de referência', () => {
  it('exercícios completos e referências válidas', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
    for (const e of EXERCISES) {
      expect(e.steps.length, e.id).toBeGreaterThan(2); expect(e.tips.length && e.mistakes.length, e.id).toBeTruthy(); expect(e.alts.length, e.id).toBeGreaterThan(1)
      for (const a of [...e.alts, ...(e.next ? [e.next] : [])]) { expect(EX.has(a), `${e.id} -> ${a}`).toBe(true); expect(a).not.toBe(e.id) }
      expect(e.reps[0]).toBeLessThan(e.reps[1]); expect(!!e.src && !!e.station, e.id).toBe(e.equip === 'estacao')
    }
    for (const r of ROUTINES) for (const i of r.items) { expect(EX.has(i.ex)).toBe(true); expect(EX.get(i.ex)!.needs).toBeUndefined() }
  })
  it('cardio progride e usa só atividades cadastradas', () => {
    for (const s of [...CIRCUITS.flatMap((c) => c.steps), ...PROGRAMS.flatMap((p) => p.sessions.flatMap((x) => x.steps))]) expect(EX.get(s.ex)?.cardio, s.ex).toBeTruthy()
    const w = [1, 2, 3, 4, 5, 6].map((k) => sumSeconds(PROGRAMS[0].sessions.find((s) => s.week === k)!.steps) / 60)
    expect(w[0]).toBe(6); expect(w[5]).toBe(16); expect([...w].sort((a, b) => a - b)).toEqual(w)
  })
  it('alimentos conferem com o PDF da TACO e com os rótulos informados', () => {
    const f = (name: string) => { const x = TACO.find((t) => t.name === name)!; return [x.kcal, x.p, x.f, x.c] }
    expect(f('Arroz, tipo 1, cozido')).toEqual([128, 2.5, 0.2, 28.1]); expect(f('Frango, peito, sem pele, grelhado')).toEqual([159, 32, 2.5, 0]); expect(f('Aveia, flocos, crua')).toEqual([394, 13.9, 8.5, 66.6])
    expect(SUPPLEMENTS[0]).toMatchObject({ base: 30, kcal: 120, p: 20, c: 5.2, f: 1.8 }); expect(SUPPLEMENTS[1]).toMatchObject({ base: 170, kcal: 616, p: 37, c: 108, f: null })
  })
})

describe('gamificação', () => {
  const base: Data = { sessions: [], cardio: [], measures: [], meals: [], photos: [], startWeight: 60, startDate: '2026-03-01', unlocked: {}, challengePick: {}, settings: { kcalGoal: 2700, proteinGoal: 120, weeklyGoal: 3, monthly: { treinos: 12, cardio: 4, pesagens: 4 } } as Data['settings'] }
  it('fim de semana não quebra a sequência', () => {
    expect(streak(['2026-03-06', '2026-03-09'], '2026-03-10')).toEqual({ current: 2, best: 2 }); expect(streak(['2026-03-06'], '2026-03-09').current).toBe(1); expect(streak(['2026-03-06'], '2026-03-10')).toEqual({ current: 0, best: 1 })
  })
  it('níveis e desafio são estáveis', () => {
    expect(levelOf(0).n).toBe(1); expect(levelOf(xpForLevel(5)).n).toBe(5); expect(levelOf(xpForLevel(5) - 1).n).toBe(4)
    expect(challengeFor('2026-03-02').id).toBe(challengeFor('2026-03-02').id); expect(challengeFor('2026-03-02').id).not.toBe(challengeFor('2026-03-09').id)
  })
  it('semana completa, desafio e conquistas somam XP', () => {
    const sessions = ['2026-03-02', '2026-03-03', '2026-03-05'].map((d) => S(d, 'supino-maquina', x3(20, 10))), r = summary({ ...base, sessions, challengePick: { '2026-03-02': 'treinos-3' } }, '2026-03-05')
    expect(r.achievements.filter((a) => a.done).map((a) => a.id)).toEqual(['treino-1', 'semana-1']); expect(r.xp).toBe(3 * 115 + 50 + 100 + 150)
  })
  it('sem registros não há conquistas nem XP', () => { const r = summary(base, T); expect(r.xp).toBe(0); expect(r.achievements.some((a) => a.done)).toBe(false) })
  it('ganho de peso com ponto flutuante', () => { const r = summary({ ...base, measures: [{ id: 'a', date: T, weight: 60.5 }] }, T); expect(r.achievements.find((a) => a.id === 'peso-1')!.done).toBe(true) })
})

describe('backup', () => {
  beforeEach(wipe)
  it('exporta e restaura tudo', async () => {
    await put('sessions', S(T, 'supino-maquina', x3(20, 10))); await put('kv', { k: 'profile', v: { name: 'X' } }); await put('kv', { k: 'active', v: {} })
    const b = validateBackup(JSON.parse(JSON.stringify(await exportAll(true)))); await wipe(); expect(await all('sessions')).toHaveLength(0)
    await importAll(b, 'substituir'); expect(await all('sessions')).toHaveLength(1); expect(await all('kv')).toEqual([{ k: 'profile', v: { name: 'X' } }])
  })
  it('juntar mantém perfil e registros', async () => {
    await put('kv', { k: 'profile', v: { name: 'A' } }); await put('meals', { id: 'm1', date: T })
    await importAll(validateBackup({ app: 'forja', version: 1, data: { kv: [{ k: 'profile', v: { name: 'B' } }], meals: [{ id: 'm2', date: T }] } }), 'juntar')
    expect(await all('meals')).toHaveLength(2); expect(await all('kv')).toEqual([{ k: 'profile', v: { name: 'A' } }])
  })
  it('recusa arquivo inválido sem tocar nos dados', () => {
    for (const x of [null, {}, { app: 'forja', version: 2, data: {} }, { app: 'forja', version: 1, data: { sessions: [{ id: 'a' }] } }, { app: 'forja', version: 1, data: { x: [] } }, { app: 'forja', version: 1, data: { photos: [{ id: 'p', date: T, blob: { type: 'text/html', data: '' } }] } }]) expect(() => validateBackup(x)).toThrow()
  })
})
