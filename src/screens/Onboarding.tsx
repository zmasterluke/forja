import { useState } from 'preact/hooks'
import { Flame } from 'lucide-preact'
import { num, suggestGoals } from '../lib/calc'
import { iso } from '../lib/dates'
import { askPersist, measureStore, saveProfile, saveSettings, saveWeek, uid } from '../lib/store'
import { DEFAULT_WEEK, LIGHT_WEEK } from '../data/routines'
import { Btn, NumField, TextField } from '../ui/bits'
import { pickBackup } from './Profile'

/** Permite abrir o app com os campos preenchidos: #inicio--<base64url de {n,a,h,w,g}>. O hash não sai do aparelho. */
const prefill = (): { n?: string; a?: number; h?: number; w?: number; g?: number } => {
  try { const at = location.hash.indexOf('--'), p = at < 0 ? '' : location.hash.slice(at + 2); if (!p) return {}; const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/_/g, '/').replace(/-/g, '+')), (c) => c.charCodeAt(0)))); return typeof o === 'object' && o ? o : {} } catch { return {} }
}
const N = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export const Onboarding = () => {
  const [d] = useState(prefill)
  const [name, setName] = useState(typeof d.n === 'string' ? d.n.slice(0, 40) : ''); const [age, setAge] = useState<number | null>(N(d.a)); const [height, setHeight] = useState<number | null>(N(d.h))
  const [weight, setWeight] = useState<number | null>(N(d.w)); const [goal, setGoal] = useState<number | null>(N(d.g)); const [light, setLight] = useState(false); const [busy, setBusy] = useState(false)
  const ok = !!name.trim() && [age, height, weight, goal].every((v) => v !== null && !Number.isNaN(v))
  const start = async () => {
    if (!ok || busy) return
    setBusy(true)
    try {
      const today = iso(), g = suggestGoals(weight!, height!, age!)
      await saveSettings({ kcalGoal: g.kcal, proteinGoal: g.protein, weeklyGoal: 3 })
      await saveWeek(light ? LIGHT_WEEK : DEFAULT_WEEK)
      await measureStore.save({ id: uid(), date: today, weight: weight!, height: height! })
      history.replaceState(null, '', '#inicio')
      await saveProfile({ name: name.trim(), age: age!, height: height!, startWeight: weight!, startDate: today, goalWeight: goal! })
      void askPersist()
    } finally { setBusy(false) }
  }
  const s = ok ? suggestGoals(weight!, height!, age!) : null
  return <main class="onb">
    <div class="brand"><Flame /><b>Forja</b></div>
    <h1>Ferro frio não muda de forma.</h1>
    <p class="tx">Conte de onde você está saindo. Tudo fica guardado só neste aparelho.</p>
    <div class="card form">
      <TextField id="o-nome" label="Como quer ser chamado" value={name} onChange={setName} max={40} />
      <div class="g2">
        <NumField id="o-idade" label="Idade" unit="anos" int min={14} max={99} value={age} onChange={setAge} />
        <NumField id="o-altura" label="Altura" unit="cm" min={120} max={230} value={height} onChange={setHeight} />
        <NumField id="o-peso" label="Peso atual" unit="kg" min={30} max={250} value={weight} onChange={setWeight} />
        <NumField id="o-meta" label="Meta de peso" unit="kg" min={30} max={250} value={goal} onChange={setGoal} />
      </div>
    </div>
    <h2>Ritmo inicial</h2>
    <div class="opts" role="radiogroup" aria-label="Ritmo inicial">
      <button type="button" role="radio" aria-checked={!light} onClick={() => setLight(false)}><b>5 dias por semana</b><span>Push, Pull, Legs, Upper e Lower. Nas duas primeiras semanas, só 2 séries por exercício.</span></button>
      <button type="button" role="radio" aria-checked={light} onClick={() => setLight(true)}><b>3 dias por semana</b><span>Corpo inteiro em dias alternados. Mais fácil de manter no começo.</span></button>
    </div>
    {s && <p class="fine">Ponto de partida estimado: {num(s.kcal)} kcal e {s.protein} g de proteína por dia. Você ajusta quando quiser.</p>}
    <Btn wide onClick={() => void start()} disabled={!ok || busy}>Acender a forja</Btn>
    <Btn kind="ghost" wide onClick={() => pickBackup()}>Já tenho um backup</Btn>
  </main>
}
