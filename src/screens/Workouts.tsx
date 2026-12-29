import { useState } from 'preact/hooks'
import { ArrowDown, ArrowUp, ChevronRight, Pencil, Play, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-preact'
import { EQUIP_NAMES, EX, EXERCISES, GROUPS, MUSCLE_NAMES, SOURCE_NOTES } from '../data/exercises'
import { bestSet, estimateMinutes, historyOf, num, weeklySets } from '../lib/calc'
import { DAY, addDays, fmtFull, fmtLong, relative, weekDays, weekday } from '../lib/dates'
import { active, adaptOn, alternatives, available, cardio, deleteRoutine, factoryRoutine, itemsFor, plateOf, planFor, resetDay, restOf, routineList, routines, saveRoutine, saveWeek, say, sessions, setDay, setRest, settings, startSession, today, uid, week } from '../lib/store'
import type { Exercise, Group, Routine, RoutineItem } from '../lib/types'
import { Btn, Card, Chips, Empty, Head, IconBtn, NumField, Page, SearchBox, Seg, SheetHead, Tick, ask } from '../ui/bits'
import { closeSheet, go, href, openSheet, route } from '../ui/nav'
import { LineChart, Rows } from '../ui/Chart'
import { Figure } from '../ui/Figure'
import { unlockAudio } from '../ui/signals'
import { openMove } from './Home'

export const range = (e: Exercise | undefined, lo: number, hi: number) => `${lo === hi ? lo : `${lo} a ${hi}`}${e?.kind === 'tempo' ? ' s' : ''}`
const begin = async (r: Routine, items: RoutineItem[], short = false) => {
  unlockAudio()
  const run = async () => { await startSession(r.name, r.id, items, short); await go('treino') }
  if (active.value) await ask('Há um treino em andamento', `Se começar ${r.name}, o treino "${active.value.name}" será descartado.`, 'Descartar e começar', run, true)
  else await run()
}
export const openShort = (r: Routine) => openSheet(() => {
  const items = itemsFor(r.items, 10)
  return <><SheetHead title="Dia sem disposição?" /><p class="tx">Faça só o essencial. Dez minutos contam como treino e mantêm o hábito.</p><ItemList items={items} /><Btn wide onClick={() => void closeSheet().then(() => begin(r, items, true))}><Play />Começar, cerca de {estimateMinutes(items)} min</Btn></>
})

const ItemList = ({ items }: { items: RoutineItem[] }) => <ul class="il">{items.map((i) => { const e = EX.get(i.ex)!; return <li><div class="th"><Figure e={e} /></div><span><b>{e.name}</b><small>{i.sets} × {range(e, i.lo, i.hi)}{e.side ? ' por lado' : ''}</small></span></li> })}</ul>

// ── Aba Treinos ───────────────────────────────────────────────────────────────
export const Workouts = () => {
  const v = route.value.param === 'biblioteca' ? 'biblioteca' : route.value.param === 'modelos' ? 'modelos' : 'semana'
  return <Page title="Treinos" wide><Seg label="Seção" value={v} options={[['semana', 'Semana'], ['modelos', 'Meus treinos'], ['biblioteca', 'Exercícios']]} onChange={(x) => void go('treinos', x === 'semana' ? '' : x, true)} />
    {v === 'semana' ? <WeekView /> : v === 'modelos' ? <Models /> : <Library />}</Page>
}

const WeekView = () => {
  const [off, setOff] = useState(0); const days = weekDays(addDays(today.value, off * 7))
  const vol = weeklySets(week.value, routines.value)
  const data = GROUPS.filter((g) => g.id !== 'cardio').map((g) => ({ name: g.name, v: vol[g.id] ?? 0 }))
  return <><Head title={off ? 'Próxima semana' : 'Esta semana'}><button type="button" class="lnk" onClick={() => setOff(off ? 0 : 1)}>{off ? 'Ver esta semana' : 'Ver a próxima'}</button></Head>
    <div class="list days">{days.map((d) => { const p = planFor(d)
      return <a href={href('dia', d)} class={d === today.value ? 'now' : ''}><i class="dn"><b>{Number(d.slice(8))}</b>{DAY[weekday(d)].slice(0, 3)}</i><span><b>{p.done?.name ?? p.routine?.name ?? 'Descanso'}</b><small>{p.done ? 'Concluído' : p.override?.why === 'pulado' ? 'Pulado' : p.routine ? p.routine.focus : 'Livre ou atividade leve'}</small></span>{p.done ? <Tick /> : <ChevronRight />}</a> })}</div>
    <Btn wide kind="soft" onClick={() => void go('organizar')}><Pencil />Reorganizar a semana padrão</Btn>
    <Card><Head title="Volume planejado por semana" /><Rows data={data} unit="Séries por músculo. Exercício principal conta 1, secundário conta 0,5. A faixa clara vai de 8 a 16 séries." target={[8, 16]} />
      {adaptOn.value && <p class="fine">Nas duas primeiras semanas o app limita cada exercício a 2 séries, então o volume real começa menor.</p>}</Card></>
}

const Models = () => {
  const main = routineList.value.filter((r) => !r.core && !r.custom), own = routineList.value.filter((r) => r.custom), core = routineList.value.filter((r) => r.core)
  const L = ({ list }: { list: Routine[] }) => <div class="list">{list.map((r) => <a href={href('preparar', r.id)}><span><b>{r.name}</b><small>{r.focus || `${r.items.length} exercícios`} · {estimateMinutes(itemsFor(r.items, null))} min</small></span><ChevronRight /></a>)}</div>
  return <><Btn wide onClick={() => void go('editar', 'novo')}><Plus />Criar treino</Btn>
    {own.length > 0 && <><Head title="Criados por você" /><L list={own} /></>}<Head title="Programa" /><L list={main} /><Head title="Abdômen por nível" /><p class="tx">Passe para o próximo nível quando chegar ao topo das repetições em todas as séries.</p><L list={core} /></>
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const EQ: [string, string][] = [['', 'Todo equipamento'], ['estacao', 'Estação'], ['mochila', 'Mochila ou objetos'], ['casa', 'Apoio de casa'], ['corpo', 'Peso corporal']]
/** Filtros da biblioteca, mantidos ao abrir um exercício e voltar. */
let seen = { q: '', g: '', eq: '' }
const haystack = new Map(EXERCISES.map((e) => [e.id, norm(`${e.name} ${MUSCLE_NAMES[e.group]} ${e.station ?? ''}`)]))
export const Library = ({ pick, only }: { pick?: (id: string) => void; only?: Group }) => {
  const [f, setF] = useState(() => (pick ? { q: '', g: (only ?? '') as string, eq: '' } : seen)), { q, g, eq } = f
  const put = (p: Partial<typeof seen>) => setF((x) => { const n = { ...x, ...p }; if (!pick) seen = n; return n })
  const l = EXERCISES.filter((e) => (!g || e.group === g) && (!eq || e.equip === eq) && (!pick || (available(e.id) && !e.cardio)) && haystack.get(e.id)!.includes(norm(q.trim())))
  const groups = GROUPS.filter((x) => l.some((e) => e.group === x.id))
  return <><SearchBox id="busca-ex" label="Buscar exercício" placeholder="Buscar exercício" value={q} onChange={(q) => put({ q })} />
    <Chips label="Grupo muscular" value={g} options={[['', 'Todos'], ...GROUPS.filter((x) => !pick || x.id !== 'cardio').map((x) => [x.id, x.name] as [string, string])]} onChange={(g) => put({ g })} />
    <Chips label="Equipamento" value={eq} options={EQ} onChange={(eq) => put({ eq })} />
    {!l.length && <Empty title="Nenhum exercício encontrado">Tente outro nome ou tire um filtro.</Empty>}
    {groups.map((x) => <section><Head title={x.name} /><div class="exg">{l.filter((e) => e.group === x.id).map((e) => {
      const c = <><div class="th"><Figure e={e} /></div><b>{e.name}</b><small>{e.needs && !settings.value.hasHandle ? 'Precisa de alça individual' : e.station ?? EQUIP_NAMES[e.equip]}</small></>
      return pick ? <button type="button" onClick={() => pick(e.id)}>{c}</button> : <a href={href('exercicio', e.id)}>{c}</a> })}</div></section>)}</>
}
export const openPicker = (title: string, pick: (id: string) => void) => openSheet(() => <><SheetHead title={title} /><Library pick={(id) => void closeSheet().then(() => pick(id))} /></>)
export const openSwap = (id: string, pick: (id: string) => void) => openSheet(() => {
  const e = EX.get(id)!
  return <><SheetHead title="Trocar exercício" /><p class="tx">Opções para {MUSCLE_NAMES[e.focus ?? e.group].toLowerCase()} no lugar de {e.name}.</p>
    <div class="list">{alternatives(id).map((x) => <button type="button" onClick={() => void closeSheet().then(() => pick(x.id))}><div class="th"><Figure e={x} /></div><span><b>{x.name}</b><small>{x.station ?? EQUIP_NAMES[x.equip]}</small></span><ChevronRight /></button>)}</div>
    <Btn wide kind="soft" onClick={() => void closeSheet().then(() => openPicker('Todos os exercícios', pick))}>Ver todos</Btn></>
})
export const itemOf = (id: string, sets?: number): RoutineItem => { const e = EX.get(id)!; return { ex: id, sets: sets ?? e.sets, lo: e.reps[0], hi: e.reps[1], rest: e.rest } }

// ── Dia da agenda ─────────────────────────────────────────────────────────────
export const Day = () => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(route.value.param) ? route.value.param : today.value, p = planFor(d), past = d < today.value
  const list = sessions.value.filter((s) => s.date === d), cs = cardio.value.filter((c) => c.date === d)
  return <Page title={relative(d, today.value)} sub={fmtLong(d)} onBack="treinos">
    {list.map((s) => <a class="card lk" href={href('resumo', s.id)}><span><b>{s.name}</b><small>Treino concluído</small></span><Tick /></a>)}
    {cs.map((c) => <a class="card lk" href={href('cardio', 'historico')}><span><b>{c.name}</b><small>Cardio, {Math.round(c.seconds / 60)} min</small></span><Tick /></a>)}
    {p.routine && !p.done ? <Card><p class="when">{past ? 'Ficou pendente' : 'Programado'}</p><h2>{p.routine.name}</h2><p class="tx">{p.routine.focus}</p><ItemList items={itemsFor(p.routine.items, null)} />
      <Btn wide onClick={() => void go('preparar', p.routine!.id)}><Play />{d === today.value ? 'Iniciar treino' : 'Fazer agora'}</Btn>
      <Btn wide kind="soft" onClick={() => openMove(d)}>Remarcar ou pular</Btn></Card>
      : !list.length && <Card><h2>{p.override?.why === 'pulado' ? 'Treino pulado' : 'Descanso'}</h2><p class="tx">{past ? 'Nenhum treino registrado neste dia.' : 'Nada programado para este dia.'}</p></Card>}
    {!past && !p.done && <Btn wide kind="soft" onClick={() => openSheet(() => <><SheetHead title="Treino deste dia" /><div class="list">{[null, ...routineList.value].map((r) => <button type="button" onClick={() => void setDay(d, r?.id ?? null).then(closeSheet)}><span><b>{r?.name ?? 'Descanso'}</b><small>{r?.focus ?? 'Sem treino'}</small></span>{(p.routine?.id ?? null) === (r?.id ?? null) ? <Tick /> : <ChevronRight />}</button>)}</div></>)}><RefreshCw />Trocar o treino deste dia</Btn>}
    {p.override && !p.done && <Btn wide kind="ghost" onClick={() => void resetDay(d).then(() => say('Dia de volta à programação padrão'))}>Voltar à programação padrão</Btn>}
  </Page>
}

export const Organize = () => {
  const w = week.value
  const swap = (i: number, j: number) => { const n = [...w]; [n[i], n[j]] = [n[j], n[i]]; void saveWeek(n) }
  const order = [1, 2, 3, 4, 5, 6, 0]
  return <Page title="Semana padrão" sub="Vale para todas as semanas" onBack="treinos">
    <div class="list">{order.map((d, k) => <div class="org"><i class="dn">{DAY[d].slice(0, 3)}</i>
      <label class="slc"><select id={`dia-${d}`} aria-label={`Treino de ${DAY[d]}`} value={w[d] ?? ''} onChange={(e) => { const n = [...w]; n[d] = e.currentTarget.value || null; void saveWeek(n) }}><option value="">Descanso</option>{routineList.value.map((r) => <option value={r.id}>{r.name}</option>)}</select></label>
      <IconBtn label={`Mover treino de ${DAY[d]} para cima`} disabled={k === 0} onClick={() => swap(d, order[k - 1])}><ArrowUp /></IconBtn><IconBtn label={`Mover treino de ${DAY[d]} para baixo`} disabled={k === 6} onClick={() => swap(d, order[k + 1])}><ArrowDown /></IconBtn></div>)}</div>
    {w.filter(Boolean).length > 5 && <p class="note"><TriangleAlert />Seis ou mais treinos por semana deixam pouco tempo para recuperar. Para ganhar massa, reserve pelo menos dois dias.</p>}
  </Page>
}

// ── Preparar treino ───────────────────────────────────────────────────────────
export const Prepare = () => {
  const r = routines.value.get(route.value.param)
  const [min, setMin] = useState('0'); const [swaps, setSwaps] = useState<Record<number, string>>({})
  if (!r) return <Page title="Treino não encontrado" onBack="treinos"><Empty title="Este treino foi excluído">Escolha outro em Meus treinos.</Empty></Page>
  const src = r.items.map((i, k) => (swaps[k] ? { ...itemOf(swaps[k], i.sets), k } : { ...i, k })), items = itemsFor(src, Number(min) || null) as (RoutineItem & { k: number })[]
  const full = estimateMinutes(itemsFor(src, null)), miss = items.filter((i) => !available(i.ex))
  const opts: [string, string][] = [['0', `Completo, ${full} min`], ...['45', '30', '20', '10'].filter((m) => Number(m) < full).map((m) => [m, `${m} min`] as [string, string])]
  return <Page title={r.name} sub={r.focus} onBack="treinos" action={<IconBtn label="Editar treino" onClick={() => void go('editar', r.id)}><Pencil /></IconBtn>}>
    <Head title="Quanto tempo você tem?" /><Chips label="Tempo disponível" value={min} options={opts} onChange={setMin} />
    {adaptOn.value && <p class="note">Fase de adaptação: até 2 séries por exercício nas duas primeiras semanas. Aprenda o movimento antes de buscar carga.</p>}
    {miss.length > 0 && <p class="note"><TriangleAlert />{EX.get(miss[0].ex)!.name} precisa da alça individual. Troque o exercício ou marque a alça em Perfil.</p>}
    <ul class="il pr">{items.map((i) => { const e = EX.get(i.ex)!; return <li><a class="th" href={href('exercicio', e.id)} aria-label={`Ver ${e.name}`}><Figure e={e} /></a><span><b>{e.name}</b><small>{i.sets} × {range(e, i.lo, i.hi)}{e.side ? ' por lado' : ''} · descanso {restOf(e.id, i.rest)} s</small></span><IconBtn label={`Trocar ${e.name} só hoje`} onClick={() => openSwap(e.id, (id) => setSwaps((s) => ({ ...s, [i.k]: id })))}><RefreshCw /></IconBtn></li> })}</ul>
    <div class="stick"><Btn wide disabled={!items.length} onClick={() => void begin(r, items.map(({ k: _k, ...i }) => i), Number(min) > 0 && Number(min) <= 20)}><Play />Começar, cerca de {estimateMinutes(items)} min</Btn></div>
  </Page>
}

// ── Criar e editar ────────────────────────────────────────────────────────────
const openItem = (i: RoutineItem, save: (i: RoutineItem) => void) => openSheet(() => <ItemForm i={i} save={save} />)
const ItemForm = ({ i, save }: { i: RoutineItem; save: (i: RoutineItem) => void }) => {
  const e = EX.get(i.ex)!, u = e.kind === 'tempo' ? 's' : 'reps'; const [v, setV] = useState({ ...i })
  const set = (k: 'sets' | 'lo' | 'hi' | 'rest') => (n: number | null) => setV((x) => ({ ...x, [k]: n ?? NaN }))
  const ok = [v.sets, v.lo, v.hi, v.rest].every((n) => !Number.isNaN(n)) && v.lo <= v.hi
  return <><SheetHead title={e.name} /><div class="g2"><NumField id="i-s" label="Séries" int min={1} max={10} value={v.sets} onChange={set('sets')} /><NumField id="i-r" label="Descanso" unit="s" int min={0} max={600} value={v.rest} onChange={set('rest')} /><NumField id="i-lo" label="Mínimo" unit={u} int min={1} max={600} value={v.lo} onChange={set('lo')} /><NumField id="i-hi" label="Máximo" unit={u} int min={1} max={600} value={v.hi} onChange={set('hi')} /></div>
    {v.lo > v.hi && <p class="err">O mínimo não pode ser maior que o máximo.</p>}<Btn wide disabled={!ok} onClick={() => void closeSheet().then(() => { setRest(v.ex, v.rest); save(v) })}>Salvar</Btn></>
}
export const EditRoutine = () => {
  const id = route.value.param, orig = routines.value.get(id), isNew = !orig
  const [r, setR] = useState<Routine>(() => orig ? structuredClone(orig) : { id: uid(), name: '', focus: '', items: [], custom: true })
  const items = (f: (l: RoutineItem[]) => RoutineItem[]) => setR((x) => ({ ...x, items: f([...x.items]) }))
  const move = (k: number, d: number) => items((l) => { [l[k], l[k + d]] = [l[k + d], l[k]]; return l })
  const save = async () => { await saveRoutine({ ...r, name: r.name.trim() }); say('Treino salvo'); await go('preparar', r.id, true) }
  const fac = factoryRoutine(id)
  return <Page title={isNew ? 'Criar treino' : 'Editar treino'} onBack="treinos">
    <label class="fld" for="r-nome"><span>Nome do treino</span><span class="inp"><input id="r-nome" maxLength={40} value={r.name} onInput={(e) => { const name = e.currentTarget.value; setR((x) => ({ ...x, name })) }} /></span></label>
    <Head title="Exercícios"><span class="mut">{r.items.length ? `${estimateMinutes(r.items)} min` : ''}</span></Head>
    {!r.items.length && <Empty title="Nenhum exercício ainda">Adicione o primeiro. Coloque os mais importantes no começo: a versão curta corta do fim.</Empty>}
    <ul class="il pr ed">{r.items.map((i, k) => { const e = EX.get(i.ex)!; return <li><button type="button" class="ib2" onClick={() => openItem(i, (v) => items((l) => { l[k] = v; return l }))}><span class="th"><Figure e={e} /></span><span><b>{e.name}</b><small>{i.sets} × {range(e, i.lo, i.hi)} · {i.rest} s</small></span></button>
      <div class="acts"><IconBtn label={`Subir ${e.name}`} disabled={!k} onClick={() => move(k, -1)}><ArrowUp /></IconBtn><IconBtn label={`Descer ${e.name}`} disabled={k === r.items.length - 1} onClick={() => move(k, 1)}><ArrowDown /></IconBtn><IconBtn label={`Trocar ${e.name}`} onClick={() => openSwap(e.id, (n) => items((l) => { l[k] = itemOf(n, i.sets); return l }))}><RefreshCw /></IconBtn><IconBtn label={`Remover ${e.name}`} onClick={() => items((l) => l.filter((_, j) => j !== k))}><Trash2 /></IconBtn></div></li> })}</ul>
    <Btn wide kind="soft" onClick={() => openPicker('Adicionar exercício', (x) => items((l) => [...l, itemOf(x)]))}><Plus />Adicionar exercício</Btn>
    <div class="stick"><Btn wide disabled={!r.name.trim() || !r.items.length} onClick={() => void save()}>Salvar treino</Btn></div>
    {fac && <Btn wide kind="ghost" onClick={() => setR(structuredClone(fac))}>Restaurar versão original</Btn>}
    {!isNew && r.custom && <Btn wide kind="danger" onClick={() => ask('Excluir treino?', 'Os treinos já registrados continuam no histórico.', 'Excluir', async () => { await deleteRoutine(id); await go('treinos', 'modelos', true) }, true)}>Excluir treino</Btn>}
  </Page>
}

// ── Exercício ─────────────────────────────────────────────────────────────────
export const ExerciseInfo = ({ e }: { e: Exercise }) => <>
  <div class="tags"><span class="on">{MUSCLE_NAMES[e.focus ?? e.group]}</span>{e.secondary.filter((m) => m !== e.focus).map((m) => <span>{MUSCLE_NAMES[m]}</span>)}</div>
  <dl class="facts"><div><dt>Equipamento</dt><dd>{e.station ?? EQUIP_NAMES[e.equip]}</dd></div><div><dt>Recomendado</dt><dd>{e.sets} × {range(e, ...e.reps)}{e.side ? ' por lado' : ''}</dd></div><div><dt>Nível</dt><dd>{['', 'Iniciante', 'Intermediário', 'Avançado'][e.level]}</dd></div></dl>
  {e.src && <p class="note">{SOURCE_NOTES[e.src]}</p>}
  {e.needs && <p class="note"><TriangleAlert />Usa uma alça individual, que não aparece na lista de acessórios da ficha. Confira se a sua veio na caixa.</p>}
  <Head title="Como fazer" /><ol class="steps">{e.steps.map((s) => <li>{s}</li>)}</ol>
  <Head title="Postura" /><ul class="ticks">{e.tips.map((s) => <li>{s}</li>)}</ul>
  <Head title="Erros comuns" /><ul class="xs">{e.mistakes.map((s) => <li>{s}</li>)}</ul></>

export const ExercisePage = () => {
  const e = EX.get(route.value.param); const [all, setAll] = useState(false)
  if (!e) return <Page title="Exercício não encontrado" onBack="treinos"><Empty title="Este exercício não existe">Volte para a biblioteca.</Empty></Page>
  const h = historyOf(sessions.value, e.id), unit = e.kind === 'carga' ? 'kg' : e.kind === 'tempo' ? 's' : 'reps'
  const best = h.reduce<(typeof h)[number] | null>((b, x) => (!b || x.score > b.score ? x : b), null), bs = best && bestSet(best.item)
  return <Page title={e.name} onBack="treinos"><div class="stage"><Figure e={e} live /></div><ExerciseInfo e={e} />
    <Head title="Sua evolução" />{h.length ? <Card>
      {bs && <p class="big">Melhor marca: {e.kind === 'carga' ? `${num(bs.kg ?? 0)} kg × ${bs.reps}` : `${bs.reps} ${unit}`}</p>}
      <LineChart title={e.kind === 'carga' ? 'Maior carga por treino' : 'Melhor série por treino'} unit={unit} data={h.map((x) => ({ date: x.date, v: e.kind === 'carga' ? x.kg : x.score }))} />
      <p class="fine">{e.kind === 'carga' ? 'Maior carga usada em cada treino. Os recordes consideram carga e repetições juntas.' : 'Melhor série de cada treino.'}</p>
      <ul class="hist">{[...h].reverse().slice(0, all ? undefined : 4).map((x) => <li><b>{fmtFull(x.date)}</b><span>{x.item.sets.filter((s) => s.done && !s.warm).map((s) => (e.kind === 'carga' ? `${num(s.kg ?? 0)}×${s.reps}` : s.reps)).join(' · ')}{unit === 's' ? ' s' : ''}</span>{x.item.note && <small>{x.item.note}</small>}</li>)}</ul>
      {h.length > 4 && !all && <Btn wide kind="ghost" onClick={() => setAll(true)}>Ver todos</Btn>}</Card>
      : <Empty title="Sem registros ainda">O gráfico aparece depois do primeiro treino com este exercício.</Empty>}
    {e.kind === 'carga' && <p class="fine">Passo de carga usado nas sugestões: {num(plateOf(e.id))} kg.</p>}
    <Head title="Alternativas" /><div class="exg">{e.alts.map((a) => EX.get(a)!).map((x) => <a href={href('exercicio', x.id)}><div class="th"><Figure e={x} /></div><b>{x.name}</b><small>{x.station ?? EQUIP_NAMES[x.equip]}</small></a>)}</div>
  </Page>
}
