import type { Routine, RoutineItem } from '../lib/types'

const i = (ex: string, sets: number, lo: number, hi: number, rest: number): RoutineItem => ({ ex, sets, lo, hi, rest })

/** Os exercícios de cada treino estão em ordem de prioridade: a versão curta corta do fim. */
export const ROUTINES: Routine[] = [
  { id: 'push', name: 'Push', focus: 'Peito, ombros e tríceps', items: [
    i('supino-maquina', 3, 8, 12, 90), i('desenvolvimento-mochila', 3, 8, 12, 90), i('peck-deck', 3, 10, 15, 75),
    i('triceps-pulley', 3, 10, 15, 60) ] },
  { id: 'pull', name: 'Pull', focus: 'Costas, bíceps e trapézio', items: [
    i('puxada-alta', 3, 8, 12, 90), i('remada-curvada-polia', 3, 8, 12, 90), i('rosca-scott', 3, 8, 12, 75),
    i('face-pull', 3, 12, 15, 60), i('encolhimento-polia', 2, 12, 15, 60) ] },
  { id: 'legs', name: 'Legs + Abs', focus: 'Pernas, panturrilhas e abdômen', items: [
    i('agachamento-mochila', 3, 8, 12, 90), i('romeno-mochila', 3, 8, 12, 90), i('extensora', 3, 10, 15, 75),
    i('panturrilha-pe', 3, 12, 20, 45), i('abdominal-reverso', 2, 8, 15, 45), i('prancha', 2, 20, 45, 45) ] },
  { id: 'upper', name: 'Upper', focus: 'Peito, costas, ombros e braços', items: [
    i('supino-maquina', 3, 10, 12, 90), i('remada-baixa', 3, 10, 12, 90), i('puxada-supinada', 2, 8, 12, 90),
    i('elevacao-lateral', 2, 12, 15, 60), i('rosca-direta-polia', 2, 10, 12, 60), i('triceps-inverso', 2, 10, 15, 60) ] },
  { id: 'lower', name: 'Lower + Arms + Abs', focus: 'Pernas, braços e abdômen', items: [
    i('afundo', 3, 8, 12, 75), i('hip-thrust', 3, 10, 15, 75), i('rosca-scott', 2, 10, 12, 60),
    i('triceps-pulley', 2, 10, 15, 60), i('panturrilha-pe', 3, 12, 20, 45), i('dead-bug', 2, 6, 12, 45), i('abdominal', 2, 10, 20, 45) ] },
  { id: 'full', name: 'Corpo inteiro', focus: 'Todos os grupos em um treino', items: [
    i('supino-maquina', 3, 8, 12, 90), i('puxada-alta', 3, 8, 12, 90), i('agachamento-mochila', 3, 8, 12, 90),
    i('romeno-mochila', 2, 8, 12, 75), i('elevacao-lateral', 2, 12, 15, 60), i('prancha', 2, 20, 45, 45) ] },
  { id: 'abs-1', name: 'Abdômen 1: base', focus: 'Aprender a firmar o tronco', core: 1, items: [
    i('dead-bug', 2, 6, 10, 40), i('prancha-joelhos', 2, 15, 30, 40), i('abdominal', 2, 8, 15, 40) ] },
  { id: 'abs-2', name: 'Abdômen 2: controle', focus: 'Mais tempo e mais controle', core: 2, items: [
    i('prancha', 3, 20, 40, 45), i('abdominal-reverso', 3, 8, 15, 45), i('toque-calcanhar', 2, 12, 24, 40), i('bird-dog', 2, 8, 12, 40) ] },
  { id: 'abs-3', name: 'Abdômen 3: força', focus: 'Alavancas mais longas', core: 3, items: [
    i('elevacao-pernas', 3, 8, 15, 60), i('prancha-lateral', 2, 20, 40, 45), i('bicicleta', 3, 12, 24, 60), i('mountain-climber', 2, 20, 40, 60) ] },
  { id: 'abs-4', name: 'Abdômen 4: definição', focus: 'Carga e posições difíceis', core: 4, items: [
    i('hollow', 3, 15, 30, 60), i('abdominal-polia', 3, 10, 15, 60), i('elevacao-pernas', 3, 10, 15, 60), i('prancha-lateral', 3, 30, 45, 45) ] },
]

/** Índice = dia da semana (0 = domingo). */
export const DEFAULT_WEEK: (string | null)[] = [null, 'push', 'pull', 'legs', 'upper', 'lower', null]
/** Alternativa mais leve, com um dia de descanso entre os treinos. */
export const LIGHT_WEEK: (string | null)[] = [null, 'full', null, 'full', null, 'full', null]
