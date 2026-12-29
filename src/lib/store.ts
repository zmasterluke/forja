import { cleanState, type AvatarState } from './avatar'
import { computed, signal, type Signal } from '@preact/signals'
import { EX } from '../data/exercises'
import { DEFAULT_WEEK, ROUTINES } from '../data/routines'
import { SUPPLEMENTS, TACO } from '../data/foods'
import * as D from './db'
import { adaptItems, advise, fitToTime, historyOf, inAdaptation, stepFor } from './calc'
import { summary, type Data } from './game'
import { addDays, diffDays, iso, weekday, weekStart } from './dates'
import type { ActiveSession, CardioLog, Food, Meal, Measure, Override, Photo, Profile, Routine, RoutineItem, Session, SessionExercise, SetEntry, Settings } from './types'

export const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export const DEFAULT_SETTINGS: Settings = {
  kcalGoal: 0, proteinGoal: 0, plate: 5, hasHandle: false, adapt: true, weeklyGoal: 3,
  monthly: { treinos: 12, cardio: 4, pesagens: 4 }, sound: true, vibrate: true, awake: true, lastBackup: null, cardioProgram: null,
}

// ── Estado em memória, sempre espelhado no IndexedDB ──────────────────────────
export const ready = signal(false)
export const failed = signal<string | null>(null)
export const today = signal(iso())
export const profile = signal<Profile | null>(null)
export const settings = signal<Settings>(DEFAULT_SETTINGS)
export const week = signal<(string | null)[]>(DEFAULT_WEEK)
export const sessions = signal<Session[]>([])
export const cardio = signal<CardioLog[]>([])
export const measures = signal<Measure[]>([])
export const photos = signal<Photo[]>([])
export const meals = signal<Meal[]>([])
export const customFoods = signal<Food[]>([])
export const routineList = signal<Routine[]>([])
export const overrides = signal<Override[]>([])
export const avatar = signal<AvatarState>(cleanState(null))
export const active = signal<ActiveSession | null>(null)
export const unlocked = signal<Record<string, string>>({})
export const challengePick = signal<Record<string, string>>({})
export const restPrefs = signal<Record<string, number>>({})
export const fresh = signal<string[]>([])

export const toast = signal<{ text: string; undo?: () => void; label?: string; id: number } | null>(null)
export const say = (text: string, undo?: () => void, label?: string) => { toast.value = { text, undo, label, id: Date.now() + Math.random() } }
const guard = <T>(p: Promise<T>) => p.catch((e: unknown) => { console.error(e); say('Não consegui salvar. Verifique o espaço livre do celular e tente de novo.'); throw e })

export const routines = computed(() => new Map(routineList.value.map((r) => [r.id, r])))
export const foods = computed(() => [...SUPPLEMENTS.filter((s) => !customFoods.value.some((c) => c.id === s.id)), ...customFoods.value, ...TACO])

const byDate = <T extends { date: string }>(l: T[]) => [...l].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
export const weights = computed(() => measures.value.filter((m) => m.weight))
export const currentWeight = computed(() => weights.value.at(-1)?.weight ?? profile.value?.startWeight ?? 0)
export const currentHeight = computed(() => [...measures.value].reverse().find((m) => m.height)?.height ?? profile.value?.height ?? 0)

export const game = computed(() => {
  const p = profile.value
  const d: Data = { sessions: sessions.value, cardio: cardio.value, measures: measures.value, meals: meals.value, photos: photos.value, settings: settings.value, startWeight: p?.startWeight ?? 0, startDate: p?.startDate ?? today.value, unlocked: unlocked.value, challengePick: challengePick.value }
  return summary(d, today.value)
})

/** Grava conquistas novas com a data, para que não sumam depois. */
export const checkAchievements = () => {
  if (!profile.value) return []
  const news = game.value.achievements.filter((a) => a.done && !unlocked.value[a.id])
  if (news.length) {
    const next = { ...unlocked.value }; for (const a of news) next[a.id] = today.value
    unlocked.value = next; void guard(D.setKv('unlocked', next))
    fresh.value = [...fresh.value, ...news.map((a) => a.id)]
  }
  return news
}

export const load = async () => {
  try {
    const kv = Object.fromEntries((await D.all<{ k: string; v: unknown }>('kv')).map((r) => [r.k, r.v]))
    const rs = await D.all<Routine>('routines')
    const known = new Set(rs.map((r) => r.id))
    // Treinos padrão que ainda não estão no banco são criados; os editados ficam como estão.
    const missing = ROUTINES.filter((r) => !known.has(r.id))
    for (const r of missing) await D.put('routines', r)
    const order = new Map(ROUTINES.map((r, i) => [r.id, i]))
    routineList.value = [...rs, ...missing].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
    sessions.value = (await D.all<Session>('sessions')).sort((a, b) => a.start - b.start)
    cardio.value = (await D.all<CardioLog>('cardio')).sort((a, b) => a.at - b.at)
    measures.value = byDate(await D.all<Measure>('measures'))
    photos.value = byDate(await D.all<Photo>('photos'))
    meals.value = (await D.all<Meal>('meals')).sort((a, b) => a.at - b.at)
    customFoods.value = await D.all<Food>('foods')
    overrides.value = await D.all<Override>('overrides')
    settings.value = { ...DEFAULT_SETTINGS, ...(kv.settings as Partial<Settings>), monthly: { ...DEFAULT_SETTINGS.monthly, ...(kv.settings as Settings | undefined)?.monthly } }
    week.value = (kv.week as (string | null)[]) ?? DEFAULT_WEEK
    unlocked.value = (kv.unlocked as Record<string, string>) ?? {}
    challengePick.value = (kv.challengePick as Record<string, string>) ?? {}
    restPrefs.value = (kv.restPrefs as Record<string, number>) ?? {}
    avatar.value = cleanState(kv.avatar)
    active.value = (kv.active as ActiveSession) ?? null
    profile.value = (kv.profile as Profile) ?? null
    ready.value = true
  } catch (e) {
    console.error(e)
    failed.value = 'O navegador bloqueou o armazenamento. Saia do modo anônimo ou libere espaço no celular e abra de novo.'
  }
}

// ── Perfil e ajustes ──────────────────────────────────────────────────────────
export const saveProfile = async (p: Profile) => { await guard(D.setKv('profile', p)); profile.value = p }
export const saveSettings = async (patch: Partial<Settings>) => {
  const next = { ...settings.value, ...patch }; await guard(D.setKv('settings', next)); settings.value = next
}
export const askPersist = async () => { try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false } catch { return false } }

// ── Programação ───────────────────────────────────────────────────────────────
export interface DayPlan { date: string; routine: Routine | null; done: Session | undefined; override?: Override }
export const planFor = (date: string): DayPlan => {
  const o = overrides.value.find((x) => x.date === date)
  const id = o ? o.routineId : week.value[weekday(date)]
  const routine = (id && routines.value.get(id)) || null
  const list = sessions.value.filter((s) => s.date === date)
  return { date, routine, done: list.find((s) => s.routineId === id) ?? list.at(-1), override: o }
}
/** Treino do dia anterior que ficou pendente (só depois que a pessoa começou a usar o app). */
export const pendingYesterday = () => {
  const y = addDays(today.value, -1); const p = planFor(y)
  return profile.value && diffDays(profile.value.startDate, y) >= 0 && p.routine && !p.done ? p : null
}
export const nextPlan = (from: string) => { for (let i = 0; i < 15; i++) { const p = planFor(addDays(from, i)); if (p.routine && !p.done) return p } return null }

const setOverride = async (o: Override) => { await guard(D.put('overrides', o)); overrides.value = [...overrides.value.filter((x) => x.date !== o.date), o] }
const dropOverride = async (date: string) => { await guard(D.del('overrides', date)); overrides.value = overrides.value.filter((x) => x.date !== date) }
const restore = (dates: string[]) => {
  const before = dates.map((d) => [d, overrides.value.find((o) => o.date === d)] as const)
  return async () => { for (const [d, o] of before) await (o ? setOverride(o) : dropOverride(d)) }
}
export const skipDay = async (date: string) => { const undo = restore([date]); await setOverride({ date, routineId: null, why: 'pulado' }); return undo }
export const setDay = async (date: string, routineId: string | null) => { const undo = restore([date]); await setOverride({ date, routineId, why: 'trocado' }); return undo }
/** Move o treino; se o destino já tiver um treino pendente, os dois trocam de lugar. */
export const moveDay = async (from: string, to: string) => {
  const undo = restore([from, to]); const a = planFor(from), b = planFor(to)
  await setOverride({ date: to, routineId: a.routine?.id ?? null, why: 'movido' })
  await setOverride({ date: from, routineId: b.routine && !b.done && from >= today.value ? b.routine.id : null, why: 'movido' })
  return undo
}
export const resetDay = dropOverride
export const saveWeek = async (w: (string | null)[]) => { await guard(D.setKv('week', w)); week.value = w }

export const saveRoutine = async (r: Routine) => {
  await guard(D.put('routines', r))
  routineList.value = routineList.value.some((x) => x.id === r.id) ? routineList.value.map((x) => (x.id === r.id ? r : x)) : [...routineList.value, r]
}
export const deleteRoutine = async (id: string) => {
  await guard(D.del('routines', id)); routineList.value = routineList.value.filter((r) => r.id !== id)
  if (week.value.includes(id)) await saveWeek(week.value.map((x) => (x === id ? null : x)))
}
export const factoryRoutine = (id: string) => ROUTINES.find((r) => r.id === id)

/** Exercício disponível com o que a pessoa tem em casa. */
export const available = (id: string) => { const e = EX.get(id); return !!e && (!e.needs || settings.value.hasHandle) }
export const alternatives = (id: string) => {
  const e = EX.get(id); if (!e) return []
  const direct = e.alts.filter(available)
  const rest = [...EX.values()].filter((x) => x.group === e.group && x.id !== id && !direct.includes(x.id) && available(x.id)).map((x) => x.id)
  return [...direct, ...rest].map((x) => EX.get(x)!)
}

export const adaptOn = computed(() => settings.value.adapt && !!profile.value && inAdaptation(profile.value.startDate, today.value))
export const itemsFor = (items: RoutineItem[], minutes: number | null) => {
  const base = adaptOn.value ? adaptItems(items) : items
  return minutes ? fitToTime(base, minutes) : base
}

// ── Treino em andamento ───────────────────────────────────────────────────────
let writing: Promise<unknown> = Promise.resolve()
export const patchActive = (fn: (a: ActiveSession) => ActiveSession) => {
  if (!active.value) return
  const next = fn(active.value); active.value = next
  writing = writing.then(() => guard(D.setKv('active', next))).catch(() => undefined)
}
export const restOf = (ex: string, fallback: number) => restPrefs.value[ex] ?? fallback
export const setRest = (ex: string, sec: number) => {
  const v = Math.min(600, Math.max(0, sec)); restPrefs.value = { ...restPrefs.value, [ex]: v }; void guard(D.setKv('restPrefs', restPrefs.value))
}
export const adviceFor = (ex: string, lo: number, hi: number, before = Infinity) => {
  const e = EX.get(ex)!; return advise(e, lo, hi, historyOf(sessions.value, ex, before), settings.value.plate, today.value)
}
export const buildItem = (r: RoutineItem): SessionExercise => {
  const e = EX.get(r.ex)!; const last = historyOf(sessions.value, r.ex).at(-1); const a = adviceFor(r.ex, r.lo, r.hi)
  const base = e.kind === 'carga' ? a.kg ?? last?.kg ?? null : null
  const target = a.action === 'subir' || a.action === 'comecar' ? r.lo : null
  const old = last ? last.item.sets.filter((s) => s.done && !s.warm) : []
  const sets: SetEntry[] = Array.from({ length: r.sets }, (_, i) => ({ kg: base, reps: target ?? old[Math.min(i, old.length - 1)]?.reps ?? r.lo, done: false }))
  return { ex: r.ex, lo: r.lo, hi: r.hi, rest: restOf(r.ex, r.rest), sets }
}
export const startSession = async (name: string, routineId: string | null, items: RoutineItem[], short = false) => {
  const a: ActiveSession = { id: uid(), date: iso(), routineId, name, start: Date.now(), items: items.map(buildItem), index: 0, rest: null, ...(short ? { short } : {}) }
  active.value = a; await guard(D.setKv('active', a))
}
export const discardActive = async () => { active.value = null; await writing; await guard(D.del('kv', 'active')) }
export const finishSession = async (): Promise<Session | null> => {
  const a = active.value; if (!a) return null
  const { index: _i, rest: _r, ...rest } = a
  const s: Session = { ...rest, end: Date.now(), items: a.items.map((i) => ({ ...i, sets: i.sets.filter((x) => x.done) })).filter((i) => i.sets.length) }
  await writing; await guard(D.put('sessions', s)); await guard(D.del('kv', 'active'))
  sessions.value = [...sessions.value, s].sort((x, y) => x.start - y.start); active.value = null
  checkAchievements(); return s
}
export const updateSession = async (s: Session) => { await guard(D.put('sessions', s)); sessions.value = sessions.value.map((x) => (x.id === s.id ? s : x)) }

// ── Registros simples ─────────────────────────────────────────────────────────
const crud = <T extends { id: string }>(store: D.Store, sig: Signal<T[]>, order: (l: T[]) => T[]) => ({
  save: async (v: T) => { await guard(D.put(store, v)); sig.value = order([...sig.value.filter((x) => x.id !== v.id), v]); checkAchievements() },
  remove: async (id: string) => {
    const old = sig.value.find((x) => x.id === id); await guard(D.del(store, id)); sig.value = sig.value.filter((x) => x.id !== id)
    return async () => { if (old) { await guard(D.put(store, old)); sig.value = order([...sig.value, old]) } }
  },
})
export const sessionStore = crud<Session>('sessions', sessions, (l) => l.sort((a, b) => a.start - b.start))
export const cardioStore = crud<CardioLog>('cardio', cardio, (l) => l.sort((a, b) => a.at - b.at))
export const measureStore = crud<Measure>('measures', measures, byDate)
export const photoStore = crud<Photo>('photos', photos, byDate)
export const mealStore = crud<Meal>('meals', meals, (l) => l.sort((a, b) => a.at - b.at))
export const foodStore = crud<Food>('foods', customFoods, (l) => l)
export const removeWithUndo = async (st: { remove: (id: string) => Promise<() => Promise<void>> }, id: string, text: string) => { const undo = await st.remove(id); say(text, () => void undo()) }

export const pickChallenge = async (id: string) => { const next = { ...challengePick.value, [weekStart(today.value)]: id }; await guard(D.setKv('challengePick', next)); challengePick.value = next }
export const plateOf = (ex: string) => stepFor(EX.get(ex)!, settings.value.plate)

setInterval(() => { const t = iso(); if (t !== today.value) today.value = t }, 20_000)

// ── Avatar 3D ── vive só em kv: nunca lê nem grava peso, medidas ou perfil.
let avatarTimer = 0
export const setAvatar = (patch: Partial<AvatarState>) => {
  avatar.value = { ...avatar.value, ...patch }
  clearTimeout(avatarTimer); avatarTimer = setTimeout(flushAvatar, 300) as unknown as number
}
export const flushAvatar = () => { if (!avatarTimer) return; clearTimeout(avatarTimer); avatarTimer = 0; void guard(D.setKv('avatar', avatar.value)) }
