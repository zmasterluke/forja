import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ChevronRight, Pause, Play, SkipForward, TriangleAlert, X } from 'lucide-preact'
import { EX, EXERCISES } from '../data/exercises'
import { CIRCUITS, PROGRAMS, sumSeconds, type Interval } from '../data/cardio'
import { kcalFromMet, num } from '../lib/calc'
import { cardioXp } from '../lib/game'
import { clock, fmtFull, weekStart } from '../lib/dates'
import { cardio, cardioStore, currentWeight, removeWithUndo, saveSettings, say, settings, today, uid } from '../lib/store'
import { Btn, Card, Chips, Empty, Head, IconBtn, Page, Ring, Seg, Tick, ask } from '../ui/bits'
import { go, href, route } from '../ui/nav'
import { cue, keepAwake, unlockAudio } from '../ui/signals'
import { Figure } from '../ui/Figure'

const LEVEL = ['', 'Iniciante', 'Intermediário', 'Avançado']
/** Nas pausas considera 1,5 MET, próximo do repouso em pé. */
export const kcalOf = (st: { met: number; seconds: number }[], kg: number) => Math.round(st.reduce((a, x) => a + (x.met * kg * x.seconds) / 3600, 0))
const planKcal = (st: Interval[]) => kcalOf(st.flatMap((x) => [{ met: EX.get(x.ex)!.cardio!.met, seconds: x.work }, { met: 1.5, seconds: x.rest }]), currentWeight.value)
const rate = (st: Interval[]) => { const m = st.reduce((a, x) => a + EX.get(x.ex)!.cardio!.met * x.work, 0) / st.reduce((a, x) => a + x.work, 0); return m >= 6 ? 'Alta' : m >= 4 ? 'Moderada' : 'Leve' }

export const Cardio = () => {
  const v = route.value.param === 'atividades' ? 'atividades' : route.value.param === 'historico' ? 'historico' : 'programa'
  const wk = cardio.value.filter((c) => weekStart(c.date) === weekStart(today.value)), min = Math.round(wk.reduce((a, c) => a + c.seconds, 0) / 60)
  return <Page title="Cardio" sub={`${min} min nesta semana`} wide>
    <Seg label="Seção" value={v} options={[['programa', 'Programa'], ['atividades', 'Atividades'], ['historico', 'Histórico']]} onChange={(x) => void go('cardio', x === 'programa' ? '' : x, true)} />
    {min > 90 && <p class="note"><TriangleAlert />Já são {min} minutos nesta semana. Para seguir ganhando peso, coma o que gastou ou pare por aqui.</p>}
    {v === 'programa' ? <Programs /> : v === 'atividades' ? <Activities /> : <History />}</Page>
}
const Programs = () => {
  const pid = settings.value.cardioProgram ?? PROGRAMS[0].id, p = PROGRAMS.find((x) => x.id === pid) ?? PROGRAMS[0]
  const done = new Set(cardio.value.map((c) => c.programStep).filter(Boolean)), next = p.sessions.find((s) => !done.has(`${p.id}/${s.id}`))
  const weeks = [...new Set(p.sessions.map((s) => s.week))], [all, setAll] = useState(false), now = next?.week ?? 0
  return <><Chips label="Programa" value={p.id} options={PROGRAMS.map((x) => [x.id, x.name])} onChange={(x) => void saveSettings({ cardioProgram: x })} />
    <Card cls="hero sm"><p class="when">{next ? `Semana ${next.week} de ${weeks.length}` : 'Programa concluído'}</p><h2>{next?.name ?? p.name}</h2><p class="tx">{p.about}</p>
      {next ? <><p class="meta">{Math.round(sumSeconds(next.steps) / 60)} min · intensidade {rate(next.steps).toLowerCase()} · cerca de {planKcal(next.steps)} kcal (estimativa)</p><Btn wide onClick={() => void go('mover', `p-${p.id}-${next.id}`)}><Play />Iniciar sessão</Btn></> : <Btn wide kind="soft" onClick={() => void saveSettings({ cardioProgram: PROGRAMS.find((x) => x.id !== p.id)!.id })}>Ir para o próximo programa</Btn>}</Card>
    <p class="note">Duas sessões curtas por semana melhoram o fôlego sem atrapalhar o ganho de massa. Faça depois da musculação ou em dia de descanso.</p>
    {weeks.filter((w) => all || w === now).map((w) => <section><Head title={`Semana ${w}`} /><div class="list">{p.sessions.filter((s) => s.week === w).map((s) => <a href={href('mover', `p-${p.id}-${s.id}`)}><span><b>{s.name}</b><small>{Math.round(sumSeconds(s.steps) / 60)} min · {rate(s.steps)}</small></span>{done.has(`${p.id}/${s.id}`) ? <Tick /> : <ChevronRight />}</a>)}</div></section>)}
    <Btn wide kind="ghost" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver as ${weeks.length} semanas`}</Btn></>
}
const Activities = () => <><Head title="Circuitos" /><div class="list">{CIRCUITS.map((c) => <a href={href('mover', `c-${c.id}`)}><span><b>{c.name}</b><small>{c.about}</small><small>{Math.round(sumSeconds(c.steps) / 60)} min · {c.intensity} · {LEVEL[c.level]} · ~{planKcal(c.steps)} kcal</small></span><ChevronRight /></a>)}</div>
  <Head title="Atividades livres" /><div class="exg">{EXERCISES.filter((e) => e.cardio).map((e) => <a href={href('mover', `a-${e.id}`)}><div class="th"><Figure e={e} /></div><b>{e.name}</b><small>{e.cardio!.minutes} min · {e.cardio!.intensity} · {LEVEL[e.level]}</small><small>~{kcalFromMet(e.cardio!.met, currentWeight.value, e.cardio!.minutes * 60)} kcal</small></a>)}</div>
  <p class="fine">Calorias são estimativas, calculadas com seu peso e os valores de MET do Compendium of Physical Activities 2024. Marcha, passo lateral, polichinelo sem salto e mountain climber lento usam atividades parecidas como referência.</p></>
const History = () => {
  const l = [...cardio.value].reverse()
  return l.length ? <div class="list">{l.map((c) => <div class="lr"><div class="cell"><span><b>{c.name}</b><small>{fmtFull(c.date)} · {clock(c.seconds)} · {c.intensity} · ~{c.kcal} kcal · +{cardioXp(c)} XP</small></span></div><IconBtn label={`Excluir ${c.name} de ${fmtFull(c.date)}`} onClick={() => void removeWithUndo(cardioStore, c.id, 'Sessão excluída')}><X /></IconBtn></div>)}</div>
    : <Empty title="Nenhuma sessão ainda" action={<Btn onClick={() => void go('cardio', '', true)}>Ver programa</Btn>}>A primeira dura só 6 minutos.</Empty>
}

interface Phase { ex: string; secs: number; rest: boolean; next?: string }
/** O relógio guarda o instante de início, então continua certo mesmo se a tela apagar. */
export const Mover = () => {
  const param = route.value.param, kind = param[0], ref = param.slice(2)
  const plan = useMemo(() => {
    if (kind === 'c') { const c = CIRCUITS.find((x) => x.id === ref); return c && { name: c.name, steps: c.steps } }
    if (kind === 'p') { const [pid, ...r] = ref.split('-'), sid = r.join('-'), p = PROGRAMS.find((x) => x.id === pid), s = p?.sessions.find((x) => x.id === sid); return s && { name: s.name, steps: s.steps, step: `${pid}/${sid}` } }
    const e = EX.get(ref); return e?.cardio ? { name: e.name, steps: [{ ex: e.id, work: e.cardio.minutes * 60, rest: 0 }], free: true } : undefined
  }, [param])
  const [mins, setMins] = useState(plan ? Math.round(plan.steps[0].work / 60) : 5)
  const phases: Phase[] = useMemo(() => {
    const st = plan ? ('free' in plan && plan.free ? [{ ...plan.steps[0], work: mins * 60 }] : plan.steps) : []
    return st.flatMap((x, i) => [{ ex: x.ex, secs: x.work, rest: false }, ...(x.rest && i < st.length - 1 ? [{ ex: x.ex, secs: x.rest, rest: true, next: st[i + 1].ex }] : [])])
  }, [plan, mins])
  const [run, setRun] = useState<{ base: number; at: number | null } | null>(null), [now, setNow] = useState(Date.now()), [skipped, setSkipped] = useState<Record<number, number>>({}); const lastPhase = useRef(-1), saving = useRef(false)
  const secs = phases.map((p, i) => skipped[i] ?? p.secs), total = secs.reduce((a, b) => a + b, 0)
  const t = run ? Math.min(total, run.base + (run.at ? (now - run.at) / 1000 : 0)) : 0
  let i = 0, acc = 0; while (i < phases.length - 1 && t >= acc + secs[i]) acc += secs[i++]
  const going = !!run?.at
  useEffect(() => { if (!going) return; keepAwake(true); setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 200); return () => { clearInterval(id); keepAwake(false) } }, [going])
  const save = async () => {
    if (saving.current || !plan) return
    saving.current = true
    let left = t; const used = secs.map((x) => { const u = Math.min(x, Math.max(0, left)); left -= x; return u })
    const parts = phases.map((p, n) => ({ met: p.rest ? 1.5 : EX.get(p.ex)!.cardio!.met, seconds: used[n] }))
    const c = { id: uid(), date: today.value, at: Date.now(), name: plan.name, ref: param, seconds: Math.round(t), kcal: kcalOf(parts, currentWeight.value), intensity: rate(plan.steps), ...('step' in plan && plan.step && t >= total * 0.8 ? { programStep: plan.step } : {}) }
    try { await cardioStore.save(c); say(`Cardio salvo. +${cardioXp(c)} XP`); await go('cardio', 'historico', true) } catch { saving.current = false }
  }
  useEffect(() => { if (going && lastPhase.current !== i) { if (lastPhase.current >= 0) cue('troca'); lastPhase.current = i } }, [i, going])
  useEffect(() => { if (run && t >= total) { cue('fim'); void save() } }, [run && t >= total])
  if (!plan) return <Page title="Atividade não encontrada" onBack="cardio"><Empty title="Esta atividade não existe">Volte e escolha outra.</Empty></Page>
  const ph = phases[i], e = EX.get(ph.rest ? ph.next! : ph.ex)!, left = acc + secs[i] - t
  const stop = () => t < 60 ? ask('Encerrar agora?', 'Com menos de 1 minuto, a sessão não é registrada.', 'Encerrar', () => go('cardio', '', true), true) : ask('Encerrar e salvar?', `Você fez ${clock(t)}. Esse tempo será registrado.`, 'Salvar', save)
  return <Page title={plan.name} sub={run ? `${clock(t)} de ${clock(total)}` : `${Math.round(total / 60)} min · cerca de ${kcalOf(phases.map((p) => ({ met: p.rest ? 1.5 : EX.get(p.ex)!.cardio!.met, seconds: p.secs })), currentWeight.value)} kcal (estimativa)`} onBack={run ? undefined : 'cardio'}>
    <div class="stage"><Figure e={e} live key={e.id} /></div>
    {run ? <div class="mv"><p class="when">{ph.rest ? 'Recupere' : `Bloco ${phases.slice(0, i + 1).filter((x) => !x.rest).length} de ${phases.filter((x) => !x.rest).length}`}</p><h2>{ph.rest ? `A seguir: ${e.name}` : e.name}</h2>
      <Ring v={left / secs[i]} size={176} label="Tempo restante do bloco"><b class="xl">{clock(Math.ceil(left))}</b></Ring>
      <div class="mvb"><IconBtn label="Encerrar" onClick={() => { setRun({ base: t, at: null }); void stop() }}><X /></IconBtn><button type="button" class="pp" aria-label={going ? 'Pausar' : 'Continuar'} onClick={() => { unlockAudio(); setNow(Date.now()); setRun(going ? { base: t, at: null } : { base: t, at: Date.now() }) }}>{going ? <Pause /> : <Play />}</button>
        <IconBtn label="Pular bloco" disabled={i === phases.length - 1} onClick={() => { setSkipped((s) => ({ ...s, [i]: t - acc })); setNow(Date.now()) }}><SkipForward /></IconBtn></div></div>
      : <>{'free' in plan && plan.free ? <Card><Head title="Duração" /><Chips label="Duração" value={String(mins)} options={[...new Set([3, 5, 8, 10, 15, 20, mins])].sort((a, b) => a - b).map((m) => [String(m), `${m} min`])} onChange={(m) => setMins(Number(m))} /></Card>
        : <Card><Head title="Blocos" /><ul class="blk">{phases.map((p) => <li class={p.rest ? 'r' : ''}><span>{p.rest ? 'Recuperação' : EX.get(p.ex)!.name}</span><b>{clock(p.secs)}</b></li>)}</ul></Card>}
        <Card><Head title={e.name} /><ol class="steps">{e.steps.map((s) => <li>{s}</li>)}</ol><p class="tx"><b>{e.cardio!.intensity}</b>, {LEVEL[e.level].toLowerCase()}. {e.tips[0]}</p></Card>
        <p class="fine">Pare se sentir dor no peito, tontura ou falta de ar fora do normal.</p>
        <div class="stick"><Btn wide onClick={() => { unlockAudio(); setNow(Date.now()); setRun({ base: 0, at: Date.now() }) }}><Play />Iniciar {num(Math.round(total / 60))} min</Btn></div></>}
  </Page>
}
