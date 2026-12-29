import { EX } from '../data/exercises'
import type { Exercise, Routine, RoutineItem, Session, SessionExercise, SetEntry } from './types'
import { diffDays, iso } from './dates'

const NF: Intl.NumberFormat[] = []
/** Criar o formatador é lento, então há um por número de casas. */
export const num = (n: number, d = 1) => (NF[d] ??= new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d })).format(n)
export const signed = (n: number, d = 1) => { const t = num(Math.abs(n), d); return t === '0' ? '0' : (n > 0 ? '+' : '−') + t }

/** Epley. Só é usado até 12 repetições, onde a estimativa ainda é razoável. */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30))

export const doneSets = (i: SessionExercise): SetEntry[] => i.sets.filter((s) => s.done && !s.warm && (s.reps ?? 0) > 0)
export const isLoaded = (e?: Exercise) => e?.kind === 'carga'

/** Volume em kg. Exercícios de peso corporal e por tempo ficam de fora. */
export const itemVolume = (i: SessionExercise) =>
  isLoaded(EX.get(i.ex)) ? doneSets(i).reduce((a, s) => a + (s.kg ?? 0) * (s.reps ?? 0) * (EX.get(i.ex)!.side ? 2 : 1), 0) : 0
export const volume = (s: Pick<Session, 'items'>) => s.items.reduce((a, i) => a + itemVolume(i), 0)
export const countSets = (s: Pick<Session, 'items'>) => s.items.reduce((a, i) => a + doneSets(i).length, 0)

/** Nota única por exercício: 1RM estimada (carga), maior número de repetições ou de segundos. */
export const score = (i: SessionExercise): number => {
  const e = EX.get(i.ex); const d = doneSets(i)
  if (!e || !d.length) return 0
  return Math.max(...d.map((s) => (e.kind === 'carga' ? e1rm(s.kg ?? 0, s.reps ?? 0) : s.reps ?? 0)))
}
export const topKg = (i: SessionExercise) => Math.max(0, ...doneSets(i).map((s) => s.kg ?? 0))
export const bestSet = (i: SessionExercise) => {
  const loaded = isLoaded(EX.get(i.ex))
  return doneSets(i).reduce<SetEntry | null>((b, s) =>
    !b || (loaded ? e1rm(s.kg ?? 0, s.reps ?? 0) > e1rm(b.kg ?? 0, b.reps ?? 0) : (s.reps ?? 0) > (b.reps ?? 0)) ? s : b, null)
}

export interface HistoryEntry { date: string; start: number; item: SessionExercise; score: number; kg: number }
export const historyOf = (sessions: Session[], ex: string, before = Infinity): HistoryEntry[] =>
  sessions.filter((s) => s.start < before)
    .flatMap((s) => s.items.filter((i) => i.ex === ex && doneSets(i).length).map((item) => ({ date: s.date, start: s.start, item, score: score(item), kg: topKg(item) })))
    .sort((a, b) => a.start - b.start)

export interface Record_ { ex: string; label: string; previous: number; value: number }
/** Recordes de cada treino, em ordem. Exige marca anterior: a primeira vez só cria a referência. */
export const recordsTimeline = (all: Session[]): Map<string, Record_[]> => {
  const best = new Map<string, number>(); const out = new Map<string, Record_[]>()
  for (const s of [...all].sort((a, b) => a.start - b.start)) {
    const found: Record_[] = []
    for (const id of new Set(s.items.map((i) => i.ex))) {
      const e = EX.get(id); if (!e) continue
      const top = s.items.filter((i) => i.ex === id).sort((x, y) => score(y) - score(x))[0]
      const mine = score(top); if (mine <= 0) continue
      const prev = best.get(id)
      if (prev !== undefined && mine > prev + 1e-6) {
        const b = bestSet(top)!
        found.push({ ex: id, previous: prev, value: mine, label: e.kind === 'carga' ? `${num(b.kg ?? 0)} kg × ${b.reps}` : e.kind === 'tempo' ? `${b.reps} s` : `${b.reps} repetições` })
      }
      best.set(id, Math.max(prev ?? 0, mine))
    }
    out.set(s.id, found)
  }
  return out
}

// ── Progressão ────────────────────────────────────────────────────────────────
export type Advice = { action: 'comecar' | 'manter' | 'subir' | 'reduzir' | 'evoluir'; kg: number | null; title: string; why: string; next?: string }

/** Carga máxima da torre, pela ficha da Elite X 65 kg. */
export const TOWER = 65
export const stepFor = (e: Exercise, plate: number) => (e.equip === 'estacao' ? plate : e.inc ?? 1)
const round = (v: number, step: number) => Math.max(step, Math.round(v / step) * step)

/**
 * Dupla progressão: primeiro as repetições sobem até o topo da faixa, depois a carga sobe um passo.
 * Quando um passo representa mais de 15% da carga, pede confirmação em dois treinos seguidos.
 */
export const advise = (e: Exercise, lo: number, hi: number, hist: HistoryEntry[], plate: number, today = iso()): Advice => {
  const last = hist.at(-1); const prev = hist.at(-2)
  const unit = e.kind === 'tempo' ? 'segundos' : 'repetições'
  if (!last) {
    return e.kind === 'carga'
      ? { action: 'comecar', kg: null, title: 'Encontre sua carga inicial', why: e.equip === 'estacao'
        ? `Comece na carga mais leve. Se passar fácil de ${hi} repetições, suba um passo na próxima série.`
        : `Use um peso leve com o qual sobrem 2 ou 3 repetições no fim da série.` }
      : { action: 'comecar', kg: null, title: `Mire ${lo} ${unit}`, why: 'Pare com 2 ou 3 de sobra. Hoje serve de referência.' }
  }
  const sets = doneSets(last.item)
  const reached = (h: HistoryEntry) => { const top = h.kg; const d = doneSets(h.item).filter((s) => e.kind !== 'carga' || (s.kg ?? 0) >= top); return d.length >= Math.min(2, doneSets(h.item).length) && d.every((s) => (s.reps ?? 0) >= hi) }
  const below = (h: HistoryEntry) => { const d = doneSets(h.item); return d.reduce((a, s) => a + (s.reps ?? 0), 0) / d.length < lo }
  const gap = diffDays(last.date, today)
  const effort = last.item.effort

  if (e.kind !== 'carga') {
    const best = Math.max(...sets.map((s) => s.reps ?? 0))
    if (effort !== 'dificil' && reached(last)) {
      const next = e.next ? { next: e.next } : {}
      return { action: 'evoluir', kg: null, title: e.next ? 'Pronto para uma versão mais difícil' : `Tente ${best + (e.kind === 'tempo' ? 5 : 2)} ${unit}`, why: `Você chegou a ${hi} ${unit} em todas as séries. Mudar é opcional.`, ...next }
    }
    if (effort === 'dificil' || gap > 21) return { action: 'manter', kg: null, title: `Fique em ${lo} a ${Math.max(lo, best)} ${unit}`, why: gap > 21 ? 'Faz mais de três semanas. Retome com folga.' : 'Da última vez a técnica falhou. Priorize a execução.' }
    return { action: 'manter', kg: null, title: `Tente ${Math.min(hi, best + (e.kind === 'tempo' ? 5 : 1))} ${unit}`, why: `Último treino: melhor série com ${best}.` }
  }

  const step = stepFor(e, plate); const kg = last.kg
  if (!kg) return { action: 'comecar', kg: null, title: 'Registre a carga', why: 'O último treino ficou sem carga, então não há como comparar.' }
  const minus = Math.max(step, round(kg - Math.max(step, kg * 0.1), step))
  const lighter = Math.min(kg, minus)
  if (gap > 21 && lighter < kg) return { action: 'reduzir', kg: lighter, title: `Retome com ${num(lighter)} kg`, why: `Faz ${gap} dias desde o último treino deste exercício. Volte um pouco mais leve.` }
  if (below(last) && prev && below(prev) && prev.kg >= kg && lighter < kg)
    return { action: 'reduzir', kg: lighter, title: `Reduza para ${num(lighter)} kg`, why: `Dois treinos seguidos abaixo de ${lo} repetições. Reduzir agora ajuda a evoluir com boa técnica.` }
  if (effort === 'dificil') return below(last) && lighter < kg
    ? { action: 'reduzir', kg: lighter, title: `Reduza para ${num(lighter)} kg`, why: 'A técnica falhou e as repetições ficaram abaixo da faixa.' }
    : { action: 'manter', kg, title: `Mantenha ${num(kg)} kg`, why: 'Da última vez a técnica falhou. Repita a carga com movimento limpo.' }
  if (reached(last)) {
    if (e.equip === 'estacao' && kg + step > TOWER) return { action: 'manter', kg, title: `Mantenha ${num(kg)} kg`, why: `A torre vai até ${TOWER} kg. Para evoluir, faça mais repetições ou desça em 4 segundos.` }
    const big = step / kg > 0.15
    if (big && effort !== 'facil' && !(prev && prev.kg >= kg && reached(prev)))
      return { action: 'manter', kg, title: `Repita ${num(kg)} kg mais uma vez`, why: `O próximo passo (+${num(step)} kg) é grande para esta carga. Confirme ${hi} repetições em mais um treino.` }
    return { action: 'subir', kg: kg + step, title: `Experimente ${num(kg + step)} kg`, why: `Você completou ${hi} repetições em todas as séries. Se a técnica cair, volte para ${num(kg)} kg.` }
  }
  return { action: 'manter', kg, title: `Mantenha ${num(kg)} kg`, why: `Busque chegar a ${hi} repetições em todas as séries antes de subir.` }
}

// ── Duração e adaptação ───────────────────────────────────────────────────────
export const itemSeconds = (i: RoutineItem) => {
  const e = EX.get(i.ex)
  const work = e?.kind === 'tempo' ? (i.lo + i.hi) / 2 : ((i.lo + i.hi) / 2) * 3.5
  return i.sets * (work * (e?.side ? 2 : 1) + 8) + (i.sets - 1) * i.rest + 60
}
export const estimateMinutes = (items: RoutineItem[]) => Math.round(items.reduce((a, i) => a + itemSeconds(i), 0) / 60)

/** Encaixa o treino no tempo: primeiro reduz para 2 séries a partir do fim, depois corta exercícios do fim. */
export const fitToTime = (items: RoutineItem[], minutes: number): RoutineItem[] => {
  const out = items.map((i) => ({ ...i }))
  for (let k = out.length - 1; k >= 0 && estimateMinutes(out) > minutes; k--) out[k].sets = Math.min(out[k].sets, 2)
  while (out.length > 2 && estimateMinutes(out) > minutes) out.pop()
  return out
}
/** Nas duas primeiras semanas, no máximo 2 séries por exercício. */
export const adaptItems = (items: RoutineItem[]) => items.map((i) => ({ ...i, sets: Math.min(i.sets, 2) }))
export const inAdaptation = (startDate: string, today = iso()) => diffDays(startDate, today) < 14

/** Séries semanais por músculo: principal vale 1, secundário vale 0,5. */
export const weeklySets = (week: (string | null)[], routines: Map<string, Routine>) => {
  const out: Record<string, number> = {}
  for (const id of week) for (const i of (id && routines.get(id)?.items) || []) {
    const e = EX.get(i.ex); if (!e) continue
    out[e.group] = (out[e.group] ?? 0) + i.sets
    for (const m of e.secondary) if (m !== e.group) out[m] = (out[m] ?? 0) + i.sets * 0.5
  }
  return out
}
export const setsDone = (sessions: Session[]) => {
  const out: Record<string, number> = {}
  for (const s of sessions) for (const i of s.items) {
    const e = EX.get(i.ex); const n = doneSets(i).length; if (!e || !n) continue
    out[e.group] = (out[e.group] ?? 0) + n
    for (const m of e.secondary) if (m !== e.group) out[m] = (out[m] ?? 0) + n * 0.5
  }
  return out
}

// ── Corpo e nutrição ──────────────────────────────────────────────────────────
/** Mifflin-St Jeor (homens) x fator de atividade 1,55, mais 350 kcal para ganho gradual. Estimativa. */
export const suggestGoals = (kg: number, cm: number, age: number) => {
  const bmr = 10 * kg + 6.25 * cm - 5 * age + 5
  return { kcal: Math.round((bmr * 1.55 + 350) / 50) * 50, protein: Math.round((kg * 2) / 5) * 5 }
}
export const kcalFromMet = (met: number, kg: number, seconds: number) => Math.round((met * kg * seconds) / 3600)
export const goalProgress = (start: number, now: number, goal: number) =>
  goal === start ? (now === goal ? 1 : 0) : Math.min(1, Math.max(0, (now - start) / (goal - start)))
