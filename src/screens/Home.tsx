import { ArrowRight, CalendarClock, ChevronRight, Flame, HeartPulse, Play, RefreshCw, Utensils } from 'lucide-preact'
import { EX } from '../data/exercises'
import { countSets, estimateMinutes, goalProgress, num, signed, volume } from '../lib/calc'
import { CHALLENGES } from '../lib/game'
import { DAY3, addDays, diffDays, fmtLong, relative, weekDays, weekday } from '../lib/dates'
import { active, currentWeight, game, itemsFor, meals, moveDay, nextPlan, pendingYesterday, pickChallenge, planFor, profile, say, sessions, settings, skipDay, today, weights } from '../lib/store'
import { Bar, Btn, Card, Head, IconBtn, Ring, SheetHead, Tick } from '../ui/bits'
import { closeSheet, go, href, openSheet } from '../ui/nav'
import { Figure } from '../ui/Figure'
import { openShort } from './Workouts'
import { openWeigh } from './Progress'

const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }

const Today = () => {
  const p = planFor(today.value), a = active.value, pend = pendingYesterday()
  if (a) {
    const total = a.items.reduce((n, i) => n + i.sets.length, 0), done = a.items.reduce((n, i) => n + i.sets.filter((s) => s.done).length, 0)
    return <Card cls="hero"><p class="when">Treino em andamento</p><h2>{a.name}</h2><p class="tx">{done} de {total} séries concluídas. Tudo está salvo.</p><Bar v={done / Math.max(1, total)} label="Séries concluídas" /><Btn wide onClick={() => void go('treino')}><Play />Continuar treino</Btn></Card>
  }
  if (p.done) {
    const n = nextPlan(addDays(today.value, 1))
    return <Card cls="hero done"><p class="when">Hoje está feito</p><h2>{p.done.name}</h2><p class="tx">{countSets(p.done)} séries{volume(p.done) ? ` e ${num(volume(p.done), 0)} kg movidos` : ''}. Agora é comer e descansar.</p>
      <Btn wide kind="soft" onClick={() => void go('resumo', p.done!.id)}>Ver resumo</Btn>{n?.routine && <p class="fine">Próximo: {n.routine.name}, {relative(n.date, today.value).toLowerCase()}.</p>}</Card>
  }
  if (p.routine) {
    const r = p.routine, items = itemsFor(r.items, null), e = EX.get(items[0]?.ex)
    return <Card cls="hero">
      {e && <div class="hf"><Figure e={e} /></div>}
      <p class="when">Treino de hoje</p><h2>{r.name}</h2><p class="tx">{r.focus}</p>
      <p class="meta">{items.length} exercícios · cerca de {estimateMinutes(items)} min</p>
      <Btn wide onClick={() => void go('preparar', r.id)}><Play />Iniciar treino</Btn>
      <div class="row2"><Btn kind="soft" onClick={() => openShort(r)}>Só 10 min</Btn><Btn kind="soft" onClick={() => openMove(today.value)}>Remarcar</Btn></div>
    </Card>
  }
  const n = nextPlan(addDays(today.value, 1))
  return <Card cls="hero rest"><p class="when">{p.override?.why === 'pulado' ? 'Treino pulado, sem problema' : 'Dia de descanso'}</p><h2>Recuperar também é treino</h2>
    <p class="tx">O músculo cresce agora. Se quiser se mexer, faça uma caminhada ou um cardio leve.</p>
    {pend?.routine ? <Btn wide onClick={() => void go('preparar', pend.routine!.id)}><Play />Fazer o {pend.routine.name} de ontem</Btn> : <Btn wide onClick={() => void go('cardio')}><HeartPulse />Cardio leve</Btn>}
    <Btn wide kind="soft" onClick={() => void go('treinos')}>Escolher um treino</Btn>
    {n?.routine && <p class="fine">Próximo: {n.routine.name}, {relative(n.date, today.value).toLowerCase()}.</p>}</Card>
}

export const openMove = (date: string) => openSheet(() => {
  const p = planFor(date); if (!p.routine) return <SheetHead title="Nada para remarcar" />
  const days = Array.from({ length: 7 }, (_, i) => addDays(today.value, i)).filter((d) => d !== date)
  const act = async (f: Promise<() => Promise<void>>, text: string) => { const undo = await f; await closeSheet(); say(text, () => void undo()) }
  return <><SheetHead title={`Remarcar ${p.routine.name}`} /><p class="tx">Se o dia escolhido já tiver treino, os dois trocam de lugar.</p>
    <div class="list">{days.map((d) => { const q = planFor(d); return <button type="button" disabled={!!q.done} onClick={() => void act(moveDay(date, d), `${p.routine!.name} agora é ${relative(d, today.value).toLowerCase()}`)}><span><b>{fmtLong(d)}</b><small>{q.done ? 'Treino já feito' : q.routine ? `Troca com ${q.routine.name}` : 'Livre'}</small></span><ChevronRight /></button> })}</div>
    <Btn wide kind="soft" onClick={() => void act(skipDay(date), 'Treino pulado. Sua sequência não muda por um dia de descanso.')}>Pular este treino</Btn></>
})

const Week = () => {
  const days = weekDays(today.value), done = sessions.value.filter((s) => days.includes(s.date)).length, goal = settings.value.weeklyGoal
  return <Card><Head title="Sua semana"><span class="mut">{done} de {goal} treinos</span></Head>
    <div class="wk">{days.map((d) => { const p = planFor(d); const st = p.done ? 'ok' : p.routine ? 'pl' : 'of'
      return <a href={href('dia', d)} class={`${st} ${d === today.value ? 'now' : ''}`} aria-label={`${fmtLong(d)}: ${p.done ? `${p.done.name} concluído` : p.routine?.name ?? 'descanso'}`}><small>{DAY3[weekday(d)]}</small><i>{p.done ? <Tick /> : p.routine ? p.routine.name.split(' ')[0].slice(0, 5) : '–'}</i></a> })}</div></Card>
}

const Challenge = () => {
  const c = game.value.challenge
  return <Card><Head title="Desafio da semana"><IconBtn label="Trocar desafio" onClick={() => openSheet(() => <><SheetHead title="Trocar desafio" /><div class="list">{CHALLENGES.map((x) => <button type="button" aria-current={x.id === c.id} onClick={() => void pickChallenge(x.id).then(closeSheet)}><span><b>{x.title}</b></span>{x.id === c.id ? <Tick /> : <ChevronRight />}</button>)}</div></>)}><RefreshCw /></IconBtn></Head>
    <p class="big">{c.title}</p><Bar v={c.now / c.target} label={c.title} /><p class="fine">{c.now >= c.target ? 'Concluído. +150 XP' : `${num(c.now)} de ${c.target} ${c.unit} · vale 150 XP`}</p></Card>
}

export const Home = () => {
  const p = profile.value!, g = game.value, w = currentWeight.value, d = w - p.startWeight
  const eaten = meals.value.filter((m) => m.date === today.value), kcal = eaten.reduce((a, m) => a + m.kcal, 0), prot = eaten.reduce((a, m) => a + (m.p ?? 0), 0), s = settings.value
  const lastW = weights.value.at(-1), stale = lastW ? diffDays(lastW.date, today.value) >= 7 : true
  return <main class="page wide home">
    <header class="top"><div class="tt"><h1>{hello()}, {p.name}</h1><p>{fmtLong(today.value)}</p></div>
      <a href={href('conquistas')} class="lv" aria-label={`Nível ${g.level.n}, ${g.level.name}, ${g.xp} XP`}><Ring v={g.level.progress} size={52} label={`${Math.round(g.level.progress * 100)}% do nível`}><b>{g.level.n}</b></Ring></a></header>
    <div class="cols2"><div class="col">
      <Today />
      <Week />
    </div><div class="col">
      <Card><Head title="Peso"><a class="lnk" href={href('evolucao')}>Evolução<ArrowRight /></a></Head>
        <div class="wt"><div><strong>{num(w)}</strong><span>kg</span></div><p>{d ? <><b>{signed(d)} kg</b> desde o início</> : 'Este é o seu ponto de partida'}</p></div>
        <Bar v={goalProgress(p.startWeight, w, p.goalWeight)} label="Progresso até a meta de peso" />
        <div class="ends"><span>{num(p.startWeight)} kg</span><span>Meta {num(p.goalWeight)} kg</span></div>
        <Btn wide kind="soft" onClick={() => openWeigh()}>{stale ? 'Registrar peso da semana' : 'Registrar peso'}</Btn></Card>
      <div class="duo">
        <Card><Flame class="hot" /><strong class="n">{g.streak.current}</strong><p>{g.streak.current === 1 ? 'dia ativo' : 'dias ativos'} em sequência</p><small class="fine">{g.streak.current ? 'Até 2 dias de descanso não quebram' : 'Começa no próximo treino'}</small></Card>
        <Card><a href={href('conquistas')} class="cov" aria-label="Ver nível e conquistas" /><CalendarClock class="hot" /><strong class="n">{num(g.xp)}</strong><p>XP, nível {g.level.name}</p><small class="fine">Faltam {num(g.level.left)} para o nível {g.level.n + 1}</small></Card>
      </div>
      <Challenge />
      <Card><Head title="Nutrição de hoje"><a class="lnk" href={href('nutricao')}>Abrir<ArrowRight /></a></Head>
        <div class="nut"><div><span>Calorias</span><b>{num(kcal, 0)}<em> / {num(s.kcalGoal)}</em></b><Bar v={kcal / (s.kcalGoal || 1)} label="Calorias" /></div><div><span>Proteína</span><b>{num(prot, 0)}<em> / {num(s.proteinGoal)} g</em></b><Bar v={prot / (s.proteinGoal || 1)} label="Proteína" /></div></div>
        <Btn wide kind="soft" onClick={() => void go('nutricao')}><Utensils />Registrar refeição</Btn></Card>
    </div></div>
  </main>
}
