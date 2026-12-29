export type Group =
  | 'peito' | 'costas' | 'ombros' | 'biceps' | 'triceps' | 'quadriceps'
  | 'posterior' | 'gluteos' | 'panturrilha' | 'abdomen' | 'cardio'

export type Pt = [number, number]

/** Pose do boneco. Na vista frontal, x de mãos e pés é a distância a partir do centro. */
export interface Pose {
  hip: Pt
  torso?: number
  hand: Pt
  hand2?: Pt
  foot: Pt
  foot2?: Pt
  elbow?: 1 | -1
  shrug?: number
  heel?: number
  /** Escala do braço na vista frontal, para sugerir profundidade. */
  arm?: number
}

export type Prop = [string, ...number[]]

export interface Exercise {
  id: string
  name: string
  group: Group
  focus?: string
  secondary: string[]
  equip: 'estacao' | 'mochila' | 'casa' | 'corpo'
  station?: string
  src?: 'guia' | 'loja' | 'polia'
  needs?: 'alca'
  /** carga: kg x repetições; corpo: só repetições; tempo: segundos. */
  kind: 'carga' | 'corpo' | 'tempo'
  level: 1 | 2 | 3
  side?: boolean
  sets: number
  reps: [number, number]
  rest: number
  /** Menor aumento de carga possível, em kg. Na estação vem do perfil. */
  inc?: number
  next?: string
  cardio?: { met: number; minutes: number; intensity: 'Leve' | 'Moderada' | 'Alta'; approx?: boolean }
  steps: string[]
  tips: string[]
  mistakes: string[]
  alts: string[]
  view?: 'front'
  a: Pose
  b: Pose
  props: Prop[]
}

export interface RoutineItem {
  ex: string
  sets: number
  lo: number
  hi: number
  rest: number
}

export interface Routine {
  id: string
  name: string
  focus: string
  items: RoutineItem[]
  custom?: boolean
  core?: number
}

export interface SetEntry {
  kg: number | null
  reps: number | null
  done: boolean
  warm?: boolean
}

export type Effort = 'facil' | 'ideal' | 'dificil'

export interface SessionExercise {
  ex: string
  lo: number
  hi: number
  rest: number
  sets: SetEntry[]
  note?: string
  /** Como a pessoa avaliou a execução. "dificil" = técnica falhou. */
  effort?: Effort
}

export interface Session {
  id: string
  date: string
  routineId: string | null
  name: string
  start: number
  end: number
  items: SessionExercise[]
  short?: boolean
}

export interface ActiveSession extends Omit<Session, 'end'> {
  index: number
  rest?: { until: number; total: number } | null
}

export interface CardioLog {
  id: string
  date: string
  at: number
  name: string
  ref: string
  seconds: number
  kcal: number
  intensity: string
  programStep?: string
}

export type MeasureKey = 'weight' | 'arm' | 'chest' | 'waist' | 'abdomen' | 'thigh' | 'calf'

export type Measure = { id: string; date: string } & Partial<Record<MeasureKey | 'height', number>>

export interface Photo {
  id: string
  date: string
  pose: 'frente' | 'lado' | 'costas'
  blob: Blob
}

export interface Food {
  id: string
  name: string
  cat: string
  /** Valores por `base` gramas (ou ml). null = não informado. */
  base: number
  kcal: number
  p: number | null
  c: number | null
  f: number | null
  measures: [string, number][]
  source: 'taco' | 'rotulo' | 'manual'
  estimated?: boolean
}

export interface Meal {
  id: string
  date: string
  at: number
  slot: string
  foodId: string | null
  name: string
  grams: number | null
  kcal: number
  p: number | null
  c: number | null
  f: number | null
  supplement?: boolean
  estimated?: boolean
}

export interface Override {
  /** Data (YYYY-MM-DD). */
  date: string
  routineId: string | null
  why: 'pulado' | 'movido' | 'trocado'
}

export interface Profile {
  name: string
  birth?: string
  age: number
  height: number
  startWeight: number
  startDate: string
  goalWeight: number
}

export interface Settings {
  kcalGoal: number
  proteinGoal: number
  plate: number
  hasHandle: boolean
  adapt: boolean
  weeklyGoal: number
  monthly: { treinos: number; cardio: number; pesagens: number }
  sound: boolean
  vibrate: boolean
  awake: boolean
  lastBackup: number | null
  cardioProgram: string | null
}

export interface Backup {
  app: 'forja'
  version: 1
  exportedAt: string
  data: Record<string, unknown[]>
}
