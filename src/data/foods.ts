import type { Food } from '../lib/types'
import taco from './taco.json'

type Row = [number, string, string, number, number | null, number | null, number | null, [string, number][]]

/** TACO 4ª ed. (NEPA/UNICAMP, 2011), por 100 g. Medidas caseiras: IBGE, POF 2008-2009. */
export const TACO: Food[] = (taco as unknown as Row[]).map(([id, name, cat, kcal, p, c, f, measures]) => ({
  id: `taco-${id}`, name, cat, base: 100, kcal, p, c, f, measures, source: 'taco',
}))

/** Valores informados pelo usuário a partir do rótulo. A gordura do hipercalórico não foi informada. */
export const SUPPLEMENTS: Food[] = [
  { id: 'whey', name: 'Whey protein', cat: 'Suplemento', base: 30, kcal: 120, p: 20, c: 5.2, f: 1.8, measures: [['porção', 30]], source: 'rotulo' },
  { id: 'hipercalorico', name: 'Hipercalórico', cat: 'Suplemento', base: 170, kcal: 616, p: 37, c: 108, f: null, measures: [['porção', 170], ['meia porção', 85]], source: 'rotulo' },
]
export const SLOTS = ['Café da manhã', 'Almoço', 'Lanche', 'Pós-treino', 'Jantar', 'Ceia']
