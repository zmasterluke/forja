export interface Interval { ex: string; work: number; rest: number }
export interface Circuit {
  id: string; name: string; about: string; level: 1 | 2 | 3; intensity: 'Leve' | 'Moderada' | 'Alta'
  steps: Interval[]
}

const rep = (n: number, s: Interval[]): Interval[] => Array.from({ length: n }, () => s).flat()
const s = (ex: string, work: number, rest: number): Interval => ({ ex, work, rest })

export const CIRCUITS: Circuit[] = [
  { id: 'c-leve', name: 'Circuito de baixo impacto', about: 'Sem saltos e sem barulho. Bom para o primeiro dia.', level: 1, intensity: 'Leve',
    steps: rep(3, [s('marcha', 40, 20), s('polichinelo-sem-salto', 30, 30), s('passo-lateral', 40, 20)]) },
  { id: 'c-moderado', name: 'Circuito de fôlego', about: 'Alterna ritmo moderado e recuperação.', level: 2, intensity: 'Moderada',
    steps: rep(3, [s('corrida-estacionaria', 40, 20), s('agachamento-ritmo', 30, 30), s('polichinelo-sem-salto', 40, 20), s('marcha', 40, 20)]) },
  { id: 'c-forte', name: 'Circuito intenso curto', about: 'Curto de propósito. No máximo uma vez por semana.', level: 3, intensity: 'Alta',
    steps: rep(3, [s('polichinelo', 30, 30), s('climber-lento', 30, 30), s('corrida-estacionaria', 40, 20), s('marcha', 60, 0)]) },
]

export interface ProgramSession { id: string; week: number; name: string; steps: Interval[] }
export interface Program { id: string; name: string; about: string; sessions: ProgramSession[] }

const week = (w: number, make: (n: number) => [string, Interval[]], n = 2): ProgramSession[] =>
  Array.from({ length: n }, (_, k) => { const [name, steps] = make(k); return { id: `s${w}-${k + 1}`, week: w, name, steps } })

export const PROGRAMS: Program[] = [
  { id: 'folego', name: 'Primeiro fôlego', about: 'Seis semanas, duas sessões por semana. Começa com 6 minutos e chega a 16.',
    sessions: [
      ...week(1, (k) => ['Marcha com pausas', rep(6, [s(k ? 'passo-lateral' : 'marcha', 40, 20)])]),
      ...week(2, () => ['Marcha e polichinelo sem salto', rep(4, [s('marcha', 45, 15), s('polichinelo-sem-salto', 30, 30)])]),
      ...week(3, () => ['Primeiras corridas', rep(5, [s('corrida-estacionaria', 30, 0), s('marcha', 60, 30)])]),
      ...week(4, () => ['Ritmo constante', rep(6, [s('corrida-estacionaria', 40, 0), s('marcha', 60, 20)])]),
      ...week(5, () => ['Fôlego em blocos', rep(4, [s('corrida-estacionaria', 60, 0), s('marcha', 45, 15), s('agachamento-ritmo', 30, 30), s('marcha', 30, 0)])]),
      ...week(6, () => ['Dezesseis minutos', rep(4, [s('corrida-estacionaria', 90, 0), s('marcha', 60, 0), s('polichinelo-sem-salto', 45, 15), s('marcha', 30, 0)])]),
    ] },
  { id: 'degrau', name: 'Pernas e fôlego', about: 'Quatro semanas para depois do primeiro programa. Precisa de um degrau firme.',
    sessions: [
      ...week(1, () => ['Degrau leve', rep(5, [s('subida-cardio', 45, 15), s('marcha', 60, 0)])]),
      ...week(2, () => ['Degrau e passo', rep(5, [s('subida-cardio', 60, 0), s('passo-lateral', 60, 15)])]),
      ...week(3, () => ['Degrau e corrida', rep(4, [s('subida-cardio', 60, 0), s('corrida-estacionaria', 45, 15), s('marcha', 60, 0)])]),
      ...week(4, () => ['Bloco completo', rep(4, [s('subida-cardio', 75, 0), s('corrida-estacionaria', 60, 0), s('marcha', 60, 30)])]),
    ] },
]
export const sumSeconds = (st: Interval[]) => st.reduce((a, x) => a + x.work + x.rest, 0)
