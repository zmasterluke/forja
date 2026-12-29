import { EX } from '../data/exercises'
import type { CardioLog, Meal, Measure, Photo, Session, Settings } from './types'
import { countSets, recordsTimeline } from './calc'
import { addDays, diffDays, iso, monthKey, weekDays, weekStart } from './dates'

/** Todo o progresso é derivado dos registros: apagar um treino corrige o XP sozinho. */
export interface Data {
  sessions: Session[]
  cardio: CardioLog[]
  measures: Measure[]
  meals: Meal[]
  photos: Pick<Photo, 'id' | 'date'>[]
  settings: Settings
  startWeight: number
  startDate: string
  unlocked: Record<string, string>
  challengePick: Record<string, string>
}

export const LEVELS = ['Faísca', 'Brasa', 'Chama', 'Ferro', 'Ferro forjado', 'Aço', 'Aço temperado', 'Titânio', 'Forja viva', 'Lenda da forja']
export const xpForLevel = (n: number) => { let t = 0; for (let i = 1; i < n; i++) t += 300 + (i - 1) * 250; return t }
export const levelOf = (xp: number) => {
  let n = 1; while (xp >= xpForLevel(n + 1)) n++
  const from = xpForLevel(n), to = xpForLevel(n + 1)
  return { n, name: LEVELS[Math.min(n, LEVELS.length) - 1], from, to, progress: (xp - from) / (to - from), left: to - xp }
}

export const sessionXp = (s: Session, records: number) => (s.short ? 70 : 100) + Math.min(countSets(s), 30) * 5 + Math.min(records, 3) * 25
export const cardioXp = (c: CardioLog) => Math.min(100, 40 + Math.floor(c.seconds / 60) * 3)

export const activeDays = (d: Pick<Data, 'sessions' | 'cardio'>) =>
  [...new Set([...d.sessions, ...d.cardio].map((x) => x.date))].sort()

/** Dias ativos em sequência. Até dois dias de descanso entre eles não quebram nada. */
export const streak = (days: string[], today = iso()) => {
  let best = 0, run = 0; let prev: string | null = null
  for (const d of days) { run = prev && diffDays(prev, d) <= 3 ? run + 1 : 1; best = Math.max(best, run); prev = d }
  const alive = prev !== null && diffDays(prev, today) <= 3
  return { current: alive ? run : 0, best }
}

/** Semanas (segunda a domingo) em que a meta de treinos foi atingida. */
export const goalWeeks = (sessions: Session[], goal: number) => {
  const m = new Map<string, Set<string>>()
  for (const s of sessions) { const w = weekStart(s.date); m.set(w, (m.get(w) ?? new Set()).add(s.id)) }
  return [...m].filter(([, v]) => v.size >= goal).map(([k]) => k).sort()
}

const inWeek = (date: string, week: string) => weekStart(date) === week
const CORE = (s: Session) => s.items.some((i) => EX.get(i.ex)?.group === 'abdomen' && i.sets.some((x) => x.done))

export interface Challenge { id: string; title: string; target: number; unit: string; value: (d: Data, week: string) => number }
export const CHALLENGES: Challenge[] = [
  { id: 'treinos-3', title: 'Conclua 3 treinos nesta semana', target: 3, unit: 'treinos', value: (d, w) => d.sessions.filter((s) => inWeek(s.date, w)).length },
  { id: 'series-40', title: 'Some 40 séries nesta semana', target: 40, unit: 'séries', value: (d, w) => d.sessions.filter((s) => inWeek(s.date, w)).reduce((a, s) => a + countSets(s), 0) },
  { id: 'proteina-4', title: 'Bata a meta de proteína em 4 dias', target: 4, unit: 'dias', value: (d, w) => weekDays(w).filter((day) => d.meals.filter((m) => m.date === day).reduce((a, m) => a + (m.p ?? 0), 0) >= d.settings.proteinGoal).length },
  { id: 'abs-2', title: 'Treine abdômen em 2 dias', target: 2, unit: 'dias', value: (d, w) => new Set(d.sessions.filter((s) => inWeek(s.date, w) && CORE(s)).map((s) => s.date)).size },
  { id: 'misto', title: 'Fique ativo em 4 dias', target: 4, unit: 'dias', value: (d, w) => activeDays(d).filter((x) => inWeek(x, w)).length },
  { id: 'cardio-2', title: 'Faça 2 sessões curtas de cardio', target: 2, unit: 'sessões', value: (d, w) => d.cardio.filter((c) => inWeek(c.date, w)).length },
]
export const CHALLENGE_XP = 150
export const challengeFor = (week: string, pick?: string) =>
  CHALLENGES.find((c) => c.id === pick) ?? CHALLENGES[((diffDays('2024-01-01', week) / 7) % CHALLENGES.length + CHALLENGES.length) % CHALLENGES.length]

export const monthGoals = (d: Data, month = monthKey(iso())) => {
  const n = (l: { date: string }[]) => l.filter((x) => monthKey(x.date) === month).length
  return [
    { id: 'treinos' as const, name: 'Treinos', value: n(d.sessions), target: d.settings.monthly.treinos },
    { id: 'cardio' as const, name: 'Sessões de cardio', value: n(d.cardio), target: d.settings.monthly.cardio },
    { id: 'pesagens' as const, name: 'Pesagens', value: n(d.measures.filter((m) => m.weight)), target: d.settings.monthly.pesagens },
  ]
}
export const MONTH_XP = 300

export interface Achievement { id: string; name: string; about: string; icon: string; xp: number; target: number; value: (d: Data) => number }
const recordCount = (d: Data) => [...recordsTimeline(d.sessions).values()].reduce((a, r) => a + r.length, 0)
const weighIns = (d: Data) => d.measures.filter((m) => m.weight).map((m) => m.weight!)
const spanDays = (d: Data) => { const a = activeDays(d); return a.length ? diffDays(a[0], a[a.length - 1]) : 0 }
const bestRun = (weeks: string[]) => { let b = 0, r = 0, p = ''; for (const w of weeks) { r = p && addDays(p, 7) === w ? r + 1 : 1; b = Math.max(b, r); p = w } return b }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'treino-1', name: 'Primeira faísca', about: 'Conclua o primeiro treino', icon: 'spark', xp: 50, target: 1, value: (d) => d.sessions.length },
  { id: 'semana-1', name: 'Semana completa', about: 'Bata sua meta semanal de treinos', icon: 'week', xp: 100, target: 1, value: (d) => goalWeeks(d.sessions, d.settings.weeklyGoal).length },
  { id: 'recorde-1', name: 'Marca nova', about: 'Supere uma marca anterior', icon: 'trophy', xp: 75, target: 1, value: recordCount },
  { id: 'peso-1', name: 'Na balança', about: 'Registre o primeiro aumento de peso, de 0,5 kg ou mais', icon: 'scale', xp: 100, target: 0.5, value: (d) => Math.max(0, Math.round((Math.max(d.startWeight, ...weighIns(d)) - d.startWeight) * 10) / 10) },
  { id: 'treino-10', name: 'Dez na conta', about: 'Conclua 10 treinos', icon: 'dumbbell', xp: 150, target: 10, value: (d) => d.sessions.length },
  { id: 'cardio-1', name: 'Fôlego novo', about: 'Conclua a primeira sessão de cardio', icon: 'heart', xp: 50, target: 1, value: (d) => d.cardio.length },
  { id: 'mes-1', name: 'Um mês firme', about: 'Bata a meta semanal por 4 semanas seguidas', icon: 'calendar', xp: 250, target: 4, value: (d) => bestRun(goalWeeks(d.sessions, d.settings.weeklyGoal)) },
  { id: 'dias-30', name: '30 dias de evolução', about: 'Continue ativo 30 dias depois do primeiro registro', icon: 'flame', xp: 200, target: 30, value: spanDays },
  { id: 'foto-2', name: 'Antes e depois', about: 'Registre fotos em duas datas', icon: 'camera', xp: 75, target: 2, value: (d) => new Set(d.photos.map((p) => p.date)).size },
  { id: 'proteina-7', name: 'Matéria-prima', about: 'Bata a meta de proteína em 7 dias', icon: 'food', xp: 100, target: 7, value: (d) => { const t: Record<string, number> = {}; for (const m of d.meals) t[m.date] = (t[m.date] ?? 0) + (m.p ?? 0); return Object.values(t).filter((v) => v >= d.settings.proteinGoal).length } },
  { id: 'cardio-10', name: 'Motor ligado', about: 'Conclua 10 sessões de cardio', icon: 'heart', xp: 150, target: 10, value: (d) => d.cardio.length },
  { id: 'treino-25', name: 'Hábito criado', about: 'Conclua 25 treinos', icon: 'dumbbell', xp: 250, target: 25, value: (d) => d.sessions.length },
  { id: 'recorde-10', name: 'Dez marcas', about: 'Supere 10 marcas', icon: 'trophy', xp: 200, target: 10, value: recordCount },
  { id: 'peso-3', name: 'Três quilos', about: 'Ganhe 3 kg desde o início', icon: 'scale', xp: 300, target: 3, value: (d) => Math.max(0, Math.round((Math.max(d.startWeight, ...weighIns(d)) - d.startWeight) * 10) / 10) },
  { id: 'treino-50', name: 'Metal forjado', about: 'Conclua 50 treinos', icon: 'dumbbell', xp: 400, target: 50, value: (d) => d.sessions.length },
  { id: 'treino-100', name: 'Cem treinos', about: 'Conclua 100 treinos', icon: 'spark', xp: 800, target: 100, value: (d) => d.sessions.length },
]

export const summary = (d: Data, today = iso()) => {
  const rec = recordsTimeline(d.sessions)
  let xp = 0
  for (const s of d.sessions) xp += sessionXp(s, rec.get(s.id)?.length ?? 0)
  for (const c of d.cardio) xp += cardioXp(c)
  const status = ACHIEVEMENTS.map((a) => { const value = a.value(d); return { ...a, now: value, done: !!d.unlocked[a.id] || value >= a.target, on: d.unlocked[a.id] as string | undefined } })
  for (const a of status) if (a.done) xp += a.xp
  const weeks = [...new Set([...d.sessions, ...d.cardio, ...d.meals].map((x) => weekStart(x.date)))]
  let challengesDone = 0
  for (const w of weeks) { const c = challengeFor(w, d.challengePick[w]); if (c.value(d, w) >= c.target) { xp += CHALLENGE_XP; challengesDone++ } }
  let monthsDone = 0
  for (const m of new Set(d.sessions.map((s) => monthKey(s.date)))) if (monthGoals(d, m).every((g) => g.value >= g.target)) { xp += MONTH_XP; monthsDone++ }
  const week = weekStart(today); const c = challengeFor(week, d.challengePick[week])
  return {
    xp, level: levelOf(xp), records: rec, achievements: status, challengesDone, monthsDone,
    streak: streak(activeDays(d), today),
    challenge: { ...c, week, now: Math.min(c.target, c.value(d, week)) },
    month: monthGoals(d, monthKey(today)),
  }
}
