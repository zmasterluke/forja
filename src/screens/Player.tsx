import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Check, ChevronLeft, ChevronRight, Info, ListOrdered, Minimize2, Plus, RefreshCw, SkipForward, Timer, Trash2, Trophy } from 'lucide-preact'
import { EX, MUSCLE_NAMES } from '../data/exercises'
import { bestSet, countSets, doneSets, historyOf, itemVolume, num, signed, TOWER, volume } from '../lib/calc'
import { ACHIEVEMENTS, sessionXp } from '../lib/game'
import { clock, fmtFull, fmtLong } from '../lib/dates'
import { active, adviceFor, buildItem, discardActive, finishSession, fresh, game, patchActive, plateOf, removeWithUndo, sessionStore, sessions, setRest, updateSession } from '../lib/store'
import type { ActiveSession, Effort, Session, SessionExercise, SetEntry } from '../lib/types'
import { Btn, Card, Empty, Head, IconBtn, NumField, Page, Ring, SheetHead, Stepper, Tick, ask } from '../ui/bits'
import { closeSheet, go, openSheet, route } from '../ui/nav'
import { cue, keepAwake, unlockAudio } from '../ui/signals'
import { Figure } from '../ui/Figure'
import { ExerciseInfo, itemOf, openPicker, openSwap, range } from './Workouts'

export const useNow = (ms = 250, on = true) => { const [n, set] = useState(Date.now()); useEffect(() => { if (!on) return; set(Date.now()); const id = setInterval(() => set(Date.now()), ms); return () => clearInterval(id) }, [ms, on]); return n }
const patchItem = (k: number, f: (i: SessionExercise) => SessionExercise) => patchActive((a) => ({ ...a, items: a.items.map((x, j) => (j === k ? f(x) : x)) }))
const patchSet = (k: number, n: number, p: Partial<SetEntry>) => patchItem(k, (i) => ({ ...i, sets: i.sets.map((s, j) => (j === n ? { ...s, ...p } : s)) }))
const setText = (kind: string, s: SetEntry) => (kind === 'carga' ? `${s.kg == null ? '–' : num(s.kg, 2)} kg × ${s.reps ?? '–'}` : kind === 'tempo' ? `${s.reps ?? '–'} s` : `${s.reps ?? '–'} repetições`)
const EFFORT: [Effort, string][] = [['facil', 'Sobrou'], ['ideal', 'No ponto'], ['dificil', 'Técnica falhou']]

const Elapsed = ({ start }: { start: number }) => <span class="el">{clock((useNow(1000) - start) / 1000)}</span>

const RestBar = ({ a }: { a: ActiveSession }) => {
  const now = useNow(200), r = a.rest!, left = (r.until - now) / 1000, tick = useRef(9)
  useEffect(() => {
    if (left <= 0) { if (left > -4) cue('fim'); patchActive((x) => ({ ...x, rest: null })); return }
    const s = Math.ceil(left); if (s <= 3 && s < tick.current) cue('tique'); tick.current = s
  }, [Math.ceil(left)])
  const shift = (d: number) => patchActive((x) => (x.rest ? { ...x, rest: { until: x.rest.until + d * 1000, total: Math.max(1, x.rest.total + d) } } : x))
  return <div class="rb"><Ring v={left / r.total} size={58} label="Descanso restante"><b>{clock(Math.ceil(left))}</b></Ring><span><b>Descanso</b><small>Respire fundo</small></span>
    <button type="button" onClick={() => shift(-15)} aria-label="Menos 15 segundos">−15</button><button type="button" onClick={() => shift(15)} aria-label="Mais 15 segundos">+15</button><IconBtn label="Pular descanso" onClick={() => patchActive((x) => ({ ...x, rest: null }))}><SkipForward /></IconBtn></div>
}

/** Cronômetro das séries por tempo. Nos exercícios unilaterais, conta um lado de cada vez. */
const Hold = ({ seconds, side, onDone }: { seconds: number; side?: boolean; onDone: (s: number) => void }) => {
  const [st, setSt] = useState<{ until: number; n: number } | null>(null); const now = useNow(100, !!st), left = st ? (st.until - now) / 1000 : seconds
  const prep = !!st && left > seconds
  useEffect(() => {
    if (!st || left > 0) return
    if (side && st.n === 1) { cue('troca'); setSt({ until: Date.now() + (seconds + 5) * 1000, n: 2 }) } else { cue('fim'); setSt(null); onDone(seconds) }
  }, [st && left <= 0])
  if (!st) return <Btn wide onClick={() => { unlockAudio(); setSt({ until: Date.now() + (seconds + 3) * 1000, n: 1 }) }}><Timer />Iniciar {seconds} s{side ? ' por lado' : ''}</Btn>
  return <div class="hold" role="timer"><strong>{prep ? Math.ceil(left - seconds) : clock(Math.ceil(left))}</strong><span>{prep ? (st.n === 2 ? 'Troque de lado' : 'Prepare-se') : side ? `Lado ${st.n} de 2` : 'Segure firme'}</span>
    <div class="row2"><Btn kind="soft" onClick={() => setSt(null)}>Cancelar</Btn><Btn kind="soft" disabled={prep || (side && st.n === 1)} onClick={() => { const s = Math.max(1, Math.round(seconds - left)); setSt(null); onDone(s) }}>Parar aqui</Btn></div></div>
}

/** O texto fica no próprio campo e só vai para o treino quando a digitação para ou o campo perde o foco. */
const Note = ({ k, value }: { k: number; value: string }) => {
  const [t, setT] = useState(value), pend = useRef<string | null>(null), timer = useRef(0)
  const flush = () => { clearTimeout(timer.current); const note = pend.current; if (note === null) return; pend.current = null; patchItem(k, (i) => ({ ...i, note })) }
  useEffect(() => { document.addEventListener('visibilitychange', flush); return () => { document.removeEventListener('visibilitychange', flush); flush() } }, [])
  return <label class="fld" for={`nota-${k}`}><span>Observações</span><textarea id={`nota-${k}`} rows={2} maxLength={300} placeholder="Ajuste do banco, dor, sensação" value={t} onBlur={flush} onInput={(ev) => { setT(pend.current = ev.currentTarget.value); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 400) }} /></label>
}

export const Player = () => {
  const a = active.value; const [sel, setSel] = useState<number | null>(null)
  useEffect(() => { keepAwake(true); return () => keepAwake(false) }, [])
  useEffect(() => setSel(null), [a?.index])
  const now = a?.items[Math.min(a.index, a.items.length - 1)]
  const [adv, last] = useMemo(() => now ? [adviceFor(now.ex, now.lo, now.hi), historyOf(sessions.value, now.ex).at(-1)] as const : [null!, undefined] as const, [now?.ex, now?.lo, now?.hi, sessions.value])
  if (!a) return <Page title="Nenhum treino em andamento" onBack><Empty title="Pronto para começar?" action={<Btn onClick={() => void go('treinos')}>Escolher treino</Btn>}>Seu próximo treino está na aba Treinos.</Empty></Page>
  const k = Math.min(a.index, a.items.length - 1), it = a.items[k]
  const jump = (n: number) => { patchActive((x) => ({ ...x, index: Math.min(x.items.length - 1, Math.max(0, n)) })); scrollTo(0, 0) }
  const add = () => openPicker('Adicionar exercício', (id) => { patchActive((x) => ({ ...x, items: [...x.items, buildItem(itemOf(id))], index: x.items.length })) })
  const left = a.items.reduce((n, i) => n + i.sets.filter((s) => !s.done).length, 0), done = a.items.reduce((n, i) => n + i.sets.filter((s) => s.done).length, 0)
  const end = async () => { const s = await finishSession(); if (s) await go('resumo', s.id, true) }
  const finish = () => !done ? ask('Encerrar sem registrar?', 'Nenhuma série foi concluída, então este treino não será salvo.', 'Encerrar', async () => { await discardActive(); await go('inicio', '', true) }, true)
    : left ? ask('Finalizar treino?', left === 1 ? 'Falta 1 série. Só o que você concluiu será salvo.' : `Faltam ${left} séries. Só o que você concluiu será salvo.`, 'Finalizar', end) : void end()
  const top = <header class="ptop"><IconBtn label="Minimizar treino" onClick={() => void go('inicio')}><Minimize2 /></IconBtn><div><b>{a.name}</b><Elapsed start={a.start} /></div>
    <IconBtn label="Lista de exercícios" onClick={() => openSheet(() => <Plan jump={jump} add={add} />)}><ListOrdered /></IconBtn><button type="button" class="fin" onClick={finish}>Finalizar</button></header>
  if (!it) return <main class="page ply">{top}<Empty title="Treino vazio" action={<Btn onClick={add}><Plus />Adicionar exercício</Btn>}>Adicione um exercício para continuar.</Empty></main>

  const e = EX.get(it.ex)!, cur = sel !== null && it.sets[sel] ? sel : it.sets.findIndex((s) => !s.done), s = it.sets[cur], all = it.sets.every((x) => x.done)
  const last1 = last && doneSets(last.item)
  const complete = (reps = s.reps) => {
    unlockAudio()
    const was = s.done, more = it.sets.some((x, j) => j !== cur && !x.done) || a.items.some((x, j) => j !== k && x.sets.some((y) => !y.done))
    patchActive((x) => ({ ...x, rest: was || !more || !it.rest ? x.rest ?? null : { until: Date.now() + it.rest * 1000, total: it.rest },
      items: x.items.map((i, j) => (j !== k ? i : { ...i, sets: i.sets.map((y, n) => (n === cur ? { ...y, reps, done: true } : n > cur && !y.done && !s.warm ? { ...y, kg: s.kg } : y)) })) }))
    setSel(null)
  }
  const bad = e.kind === 'carga' && (s?.kg == null || s.kg <= 0) ? 'Informe a carga para concluir' : !s?.reps ? (e.kind === 'tempo' ? 'Informe os segundos' : 'Informe as repetições') : ''
  const n = it.sets.slice(0, cur + 1).filter((x) => !x.warm).length
  return <main class="page ply">{top}
    <div class="segs" role="progressbar" aria-label="Progresso do treino" aria-valuenow={done} aria-valuemin={0} aria-valuemax={done + left}>{a.items.map((i, j) => <i class={j === k ? 'on' : ''}><u style={{ width: `${(i.sets.filter((x) => x.done).length / Math.max(1, i.sets.length)) * 100}%` }} /></i>)}</div>
    <div class="exh"><button type="button" class="exf" aria-label={`Ver instruções de ${e.name}`} onClick={() => openSheet(() => <><SheetHead title={e.name} /><div class="stage"><Figure e={e} live /></div><ExerciseInfo e={e} /></>)}><Figure e={e} /><span><Info />Como fazer</span></button><div><p class="when">Exercício {k + 1} de {a.items.length} · {MUSCLE_NAMES[e.focus ?? e.group]}</p><h1>{e.name}</h1><p>{e.station ?? 'Sem a estação'} · {range(e, it.lo, it.hi)}{e.kind === 'tempo' ? '' : ' repetições'}{e.side ? ' por lado' : ''}</p></div>
      <IconBtn label="Trocar exercício" onClick={() => openSwap(e.id, (id) => patchItem(k, (i) => { const x = buildItem(itemOf(id, i.sets.length)); return i.sets.some((y) => y.done) ? i : x }))} disabled={it.sets.some((x) => x.done)}><RefreshCw /></IconBtn></div>
    {!all && <div class={`adv ${adv.action}`}><b>{adv.title}</b><p>{adv.why}</p>{adv.next && <button type="button" onClick={() => { const id = adv.next!; patchItem(k, (i) => buildItem(itemOf(id, i.sets.length))) }} disabled={it.sets.some((x) => x.done)}>Trocar por {EX.get(adv.next)!.name}</button>}</div>}
    {last1 && <p class="lst">Último treino, {fmtFull(last!.date)}: <b>{last1.map((x) => (e.kind === 'carga' ? `${num(x.kg ?? 0, 2)}×${x.reps}` : x.reps)).join(' · ')}{e.kind === 'tempo' ? ' s' : ''}</b></p>}
    <div class="sets">{it.sets.map((x, j) => j === cur ? <div class="set cur">
      <div class="sth"><b>{x.warm ? 'Aquecimento' : `Série ${n}`}</b><button type="button" aria-pressed={!!x.warm} onClick={() => patchSet(k, j, { warm: !x.warm })}>Aquecimento</button>{it.sets.length > 1 && <IconBtn label="Remover série" onClick={() => { patchItem(k, (i) => ({ ...i, sets: i.sets.filter((_, m) => m !== j) })); setSel(null) }}><Trash2 /></IconBtn>}</div>
      <div class={e.kind === 'carga' ? 'pair' : ''}>{e.kind === 'carga' && <Stepper id={`kg-${j}`} label="Carga" unit="kg" step={plateOf(e.id)} value={x.kg} max={e.equip === 'estacao' ? TOWER : 200} onChange={(v) => patchSet(k, j, { kg: v })} />}
      <Stepper id={`rp-${j}`} label={e.kind === 'tempo' ? 'Tempo' : 'Repetições'} unit={e.kind === 'tempo' ? 's' : 'reps'} step={e.kind === 'tempo' ? 5 : 1} max={999} value={x.reps} onChange={(v) => patchSet(k, j, { reps: v == null ? null : Math.round(v) })} /></div>
      {e.kind === 'tempo' && !x.done && !!x.reps && <Hold key={`${k}-${j}`} seconds={x.reps} side={e.side} onDone={complete} />}
    </div> : <button type="button" class={`set ${x.done ? 'ok' : ''}`} onClick={() => setSel(j)} aria-label={`Editar série ${j + 1}: ${setText(e.kind, x)}${x.done ? ', concluída' : ''}`}><i>{x.warm ? 'A' : it.sets.slice(0, j + 1).filter((y) => !y.warm).length}</i><span>{setText(e.kind, x)}</span>{x.done ? <Tick /> : <em>Editar</em>}</button>)}</div>
    <div class="row2"><Btn kind="soft" onClick={() => patchItem(k, (i) => ({ ...i, sets: [...i.sets, { ...(i.sets.at(-1) ?? { kg: null, reps: i.lo }), warm: false, done: false }] }))}><Plus />Série</Btn>
      <Btn kind="soft" onClick={() => openSheet(() => <RestForm k={k} />)}><Timer />Pausa {it.rest} s</Btn></div>
    {all && <Card cls="eff"><b>Como foi a execução?</b><div class="chips" role="group" aria-label="Como foi a execução">{EFFORT.map(([v, t]) => <button type="button" aria-pressed={it.effort === v} onClick={() => patchItem(k, (i) => ({ ...i, effort: v }))}>{t}</button>)}</div><p class="fine">Isso ajusta a sugestão de carga do próximo treino.</p></Card>}
    <Note key={`${a.id}-${k}`} k={k} value={it.note ?? ''} />
    <div class="dock">{a.rest && <RestBar a={a} key={a.rest.until - a.rest.total * 1000} />}
      <div class="dk"><IconBtn label="Exercício anterior" disabled={!k} onClick={() => jump(k - 1)}><ChevronLeft /></IconBtn>
        {cur >= 0 && s ? <Btn wide disabled={!!bad} onClick={() => complete()}><Check />{bad || (s.done ? 'Salvar série' : `Concluir ${s.warm ? 'aquecimento' : `série ${n}`}`)}</Btn>
          : k < a.items.length - 1 ? <Btn wide onClick={() => jump(k + 1)}>Próximo exercício<ChevronRight /></Btn> : <Btn wide onClick={finish}><Check />Finalizar treino</Btn>}
        <IconBtn label="Próximo exercício" disabled={k === a.items.length - 1} onClick={() => jump(k + 1)}><ChevronRight /></IconBtn></div></div>
  </main>
}

const Plan = ({ jump, add }: { jump: (n: number) => void; add: () => void }) => {
  const a = active.value; if (!a) return null
  return <><SheetHead title="Exercícios do treino" /><div class="list">{a.items.map((i, j) => { const d = i.sets.filter((s) => s.done).length
    return <div class="lr"><button type="button" onClick={() => void closeSheet().then(() => jump(j))} aria-current={j === a.index}><div class="th"><Figure e={EX.get(i.ex)!} /></div><span><b>{EX.get(i.ex)!.name}</b><small>{d} de {i.sets.length} séries</small></span>{d === i.sets.length && d > 0 && <Tick />}</button>
      {!d && <IconBtn label={`Remover ${EX.get(i.ex)!.name}`} onClick={() => patchActive((x) => ({ ...x, items: x.items.filter((_, n) => n !== j), index: Math.max(0, x.index > j || x.index === x.items.length - 1 ? x.index - 1 : x.index) }))}><Trash2 /></IconBtn>}</div> })}</div>
    <Btn wide kind="soft" onClick={() => void closeSheet().then(add)}><Plus />Adicionar exercício</Btn>
    <Btn wide kind="ghost" onClick={() => void closeSheet().then(() => ask('Descartar treino?', 'Todas as séries deste treino serão apagadas.', 'Descartar', async () => { await discardActive(); await go('inicio', '', true) }, true))}>Descartar treino</Btn></>
}
const RestForm = ({ k }: { k: number }) => {
  const i = active.value!.items[k], [v, setV] = useState<number | null>(i.rest), ok = v !== null && !Number.isNaN(v)
  return <><SheetHead title="Descanso entre séries" /><p class="tx">Vale para {EX.get(i.ex)!.name}, também nos próximos treinos.</p><Stepper id="desc" label="Descanso" unit="s" step={15} max={600} value={v} onChange={setV} /><p class="fine">Para ganhar massa, 60 a 120 segundos funcionam bem na maioria dos exercícios.</p>
    <Btn wide disabled={!ok} onClick={() => { setRest(i.ex, v!); patchItem(k, (x) => ({ ...x, rest: v! })); void closeSheet() }}>Salvar</Btn></>
}

// ── Resumo ────────────────────────────────────────────────────────────────────
export const Summary = () => {
  const s = sessions.value.find((x) => x.id === route.value.param), [news] = useState(() => fresh.value)
  useEffect(() => { fresh.value = [] }, [])
  if (!s) return <Page title="Treino não encontrado" onBack><Empty title="Este registro foi excluído">Veja os outros em Evolução.</Empty></Page>
  const rec = game.value.records.get(s.id) ?? [], prev = sessions.value.filter((x) => x.start < s.start && (s.routineId ? x.routineId === s.routineId : x.name === s.name)).at(-1)
  const vol = volume(s), xp = sessionXp(s, rec.length), min = (x: Session) => Math.max(1, Math.round((x.end - x.start) / 6e4))
  const cmp = (name: string, a: number, b: number, u: string) => <li><span>{name}</span><b>{num(a, 0)} {u}</b><em class={a > b ? 'up' : ''}>{a === b ? 'igual' : `${signed(a - b, 0)} ${u}`}</em></li>
  return <Page title={s.name} sub={fmtLong(s.date)} onBack>
    <div class="xpb"><strong>+{xp} XP</strong><p>{s.short ? 'Treino curto conta. O hábito ficou de pé.' : 'Mais uma sessão no ferro.'}</p></div>
    <div class="st4"><div><b>{clock((s.end - s.start) / 1000)}</b><span>Duração</span></div><div><b>{s.items.length}</b><span>Exercícios</span></div><div><b>{countSets(s)}</b><span>Séries</span></div><div><b>{vol ? num(vol, 0) : '–'}</b><span>Volume, kg</span></div></div>
    <p class="fine">O volume soma carga × repetições. Exercícios de peso corporal e por tempo ficam de fora.</p>
    {news.length > 0 && <Card cls="glow"><Head title="Conquista desbloqueada" />{news.map((id) => { const c = ACHIEVEMENTS.find((x) => x.id === id)!; return <p class="acl"><Trophy /><span><b>{c.name}</b><small>{c.about} · +{c.xp} XP</small></span></p> })}</Card>}
    {rec.length > 0 && <Card><Head title="Recordes pessoais" />{rec.map((r) => <p class="acl"><Trophy /><span><b>{EX.get(r.ex)!.name}</b><small>{r.label}</small></span></p>)}</Card>}
    <Card><Head title="Comparação" />{prev ? <><p class="tx">Em relação a {fmtFull(prev.date)}</p><ul class="cmp">{cmp('Volume', vol, volume(prev), 'kg')}{cmp('Séries', countSets(s), countSets(prev), '')}{cmp('Duração', min(s), min(prev), 'min')}</ul></> : <p class="tx">Este é o primeiro {s.name}. O próximo já terá com o que comparar.</p>}</Card>
    <Head title="Exercícios" /><div class="list">{s.items.map((i, k) => { const e = EX.get(i.ex)!, b = bestSet(i); return <button type="button" onClick={() => openSheet(() => <EditItem s={s} k={k} />)}><div class="th"><Figure e={e} /></div><span><b>{e.name}</b><small>{doneSets(i).map((x) => (e.kind === 'carga' ? `${num(x.kg ?? 0, 2)}×${x.reps}` : x.reps)).join(' · ')}{e.kind === 'tempo' ? ' s' : ''}{itemVolume(i) ? ` · ${num(itemVolume(i), 0)} kg` : ''}</small>{i.note && <small>{i.note}</small>}</span>{b && <em class="ed2">Editar</em>}</button> })}</div>
    <Btn wide onClick={() => void go('inicio', '', true)}>Concluir</Btn>
    <Btn wide kind="ghost" onClick={() => ask('Excluir este treino?', 'O XP e os recordes dele também saem da conta.', 'Excluir', async () => { await go('inicio', '', true); await removeWithUndo(sessionStore, s.id, 'Treino excluído') }, true)}>Excluir treino</Btn>
  </Page>
}
const EditItem = ({ s, k }: { s: Session; k: number }) => {
  const e = EX.get(s.items[k].ex)!, [v, setV] = useState(s.items[k].sets.map((x) => ({ ...x })))
  const set = (j: number, p: Partial<SetEntry>) => setV((l) => l.map((x, n) => (n === j ? { ...x, ...p } : x)))
  const ok = v.every((x) => (e.kind !== 'carga' || (x.kg != null && !Number.isNaN(x.kg))) && x.reps != null && !Number.isNaN(x.reps))
  return <><SheetHead title={e.name} />{v.map((x, j) => <div class="g2">{e.kind === 'carga' && <NumField id={`e-k${j}`} label={`Série ${j + 1}, carga`} unit="kg" max={400} value={x.kg} onChange={(n) => set(j, { kg: n })} />}<NumField id={`e-r${j}`} label={e.kind === 'carga' ? 'Repetições' : `Série ${j + 1}`} unit={e.kind === 'tempo' ? 's' : 'reps'} int min={1} max={999} value={x.reps} onChange={(n) => set(j, { reps: n })} /></div>)}
    <Btn wide disabled={!ok} onClick={() => void updateSession({ ...s, items: s.items.map((i, n) => (n === k ? { ...i, sets: v } : i)) }).then(closeSheet)}>Salvar</Btn></>
}
