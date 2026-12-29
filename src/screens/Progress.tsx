import { useEffect, useMemo, useState } from 'preact/hooks'
import { ArrowRight, Camera, ChevronRight, PersonStanding, Pencil, Plus, Trash2 } from 'lucide-preact'
import { EX, GROUPS } from '../data/exercises'
import { countSets, goalProgress, historyOf, num, setsDone, signed, volume } from '../lib/calc'
import { DAY3, addDays, fmtFull, fmtMonth, fmtShort, iso, monthKey, parse, weekDays, weekStart } from '../lib/dates'
import { cardio, currentHeight, currentWeight, game, measureStore, measures, photoStore, photos, profile, removeWithUndo, say, sessions, today, uid, weights } from '../lib/store'
import type { Measure, MeasureKey, Photo } from '../lib/types'
import { Bar, Btn, Card, Chips, DateField, Empty, Head, IconBtn, NumField, Page, Seg, SheetHead, Stepper } from '../ui/bits'
import { closeSheet, go, href, openSheet, route } from '../ui/nav'
import { Columns, LineChart, Rows } from '../ui/Chart'
import { Figure } from '../ui/Figure'

export const METRICS: [MeasureKey, string, string, number, number][] = [
  ['weight', 'Peso', 'kg', 30, 250], ['arm', 'Braço', 'cm', 10, 70], ['chest', 'Peito', 'cm', 50, 180], ['waist', 'Cintura', 'cm', 40, 180],
  ['abdomen', 'Abdômen', 'cm', 40, 180], ['thigh', 'Coxa', 'cm', 20, 100], ['calf', 'Panturrilha', 'cm', 15, 70],
]
const metric = (k: MeasureKey) => METRICS.find((m) => m[0] === k)!

export const Progress = () => {
  const p = route.value.param, v = p === 'forca' ? 'forca' : p === 'habito' ? 'habito' : 'corpo'
  return <Page title="Evolução" wide><Seg label="Seção" value={v} options={[['corpo', 'Corpo'], ['forca', 'Força'], ['habito', 'Hábito']]} onChange={(x) => void go('evolucao', x === 'corpo' ? '' : x, true)} />
    {v === 'corpo' ? <Body /> : v === 'forca' ? <Strength /> : <Habit />}</Page>
}

// ── Corpo ─────────────────────────────────────────────────────────────────────
const PERIODS: [string, string][] = [['30', '30 dias'], ['90', '3 meses'], ['365', '1 ano'], ['0', 'Tudo']]
const Body = () => {
  const p = profile.value!, [k, setK] = useState<MeasureKey>('weight'), [per, setPer] = useState('90')
  const [, name, unit] = metric(k), all = measures.value.filter((m) => m[k]), from = per === '0' ? '' : addDays(today.value, -Number(per)), pts = all.filter((m) => m.date >= from)
  const w = currentWeight.value, bmi = w / (currentHeight.value / 100) ** 2
  return <><Card cls="wtop"><div class="wt"><div><strong>{num(w)}</strong><span>kg</span></div><p><b>{signed(w - p.startWeight) || '0'} kg</b> desde {fmtShort(p.startDate)}</p></div>
      <Bar v={goalProgress(p.startWeight, w, p.goalWeight)} label="Progresso até a meta" /><div class="ends"><span>Início {num(p.startWeight)} kg</span><span>Meta {num(p.goalWeight)} kg</span></div>
      <p class="fine">IMC {num(bmi)}. O IMC não separa músculo de gordura: use junto com medidas e fotos.</p>
      <div class="row2"><Btn onClick={() => openWeigh()}>Registrar peso</Btn><Btn kind="soft" onClick={() => openMeasure()}>Medidas</Btn></div></Card>
    <Chips label="Medida" value={k} options={METRICS.map((m) => [m[0], m[1]])} onChange={setK} />
    <Card><Head title={name}><Seg label="Período" value={per} options={PERIODS.map(([a, b]) => [a, b.replace(' dias', ' d').replace(' meses', ' m').replace('1 ano', '1 a')])} onChange={setPer} /></Head>
      {pts.length ? <LineChart title={name} unit={unit} data={pts.map((m) => ({ date: m.date, v: m[k]! }))} goal={k === 'weight' ? { v: p.goalWeight, name: 'Meta' } : undefined} /> : <Empty title={all.length ? 'Nada neste período' : `Sem registros de ${name.toLowerCase()}`}>{all.length ? 'Escolha um período maior.' : 'Registre a primeira medida para começar o gráfico.'}</Empty>}
      {pts.length > 1 && <p class="fine">{signed(pts.at(-1)![k]! - pts[0][k]!)} {unit} no período.</p>}</Card>
    <a class="card avk" href={href('avatar')}><PersonStanding /><span><b>Avatar 3D</b><small>Experimente proporções sem mexer nos seus registros</small></span><ChevronRight /></a>
    <Compare /><Photos /><MeasureList /></>
}
const Compare = () => {
  const dates = [...new Set(measures.value.map((m) => m.date))], [a, setA] = useState(''), [b, setB] = useState('')
  if (dates.length < 2) return null
  const A = a && dates.includes(a) ? a : dates[0], B = b && dates.includes(b) ? b : dates[dates.length - 1]
  const at = (d: string, k: MeasureKey) => measures.value.filter((m) => m.date <= d && m[k]).at(-1)?.[k]
  const rows = METRICS.map(([k, n, u]) => ({ n, u, x: at(A, k), y: at(B, k) })).filter((r) => r.x && r.y)
  const Sel = ({ v, on, label, id }: { v: string; on: (s: string) => void; label: string; id: string }) => <label class="slc"><select id={id} aria-label={label} value={v} onChange={(e) => on(e.currentTarget.value)}>{dates.map((d) => <option value={d}>{fmtFull(d)}</option>)}</select></label>
  return <Card><Head title="Comparar períodos" /><div class="g2"><Sel id="cmp-a" v={A} on={setA} label="De" /><Sel id="cmp-b" v={B} on={setB} label="Até" /></div>
    <ul class="cmp">{rows.map((r) => <li><span>{r.n}</span><b>{num(r.x!)} → {num(r.y!)}</b><em>{r.x === r.y ? 'igual' : `${signed(r.y! - r.x!)} ${r.u}`}</em></li>)}</ul><p class="fine">Usa a última medida registrada até cada data.</p></Card>
}
const MeasureList = () => {
  const [all, setAll] = useState(false), l = [...measures.value].reverse()
  if (!l.length) return null
  return <><Head title="Histórico de medidas" /><div class="list">{l.slice(0, all ? undefined : 6).map((m) => <div class="lr"><button type="button" onClick={() => openMeasure(m)}><span><b>{fmtFull(m.date)}</b><small>{[...METRICS.filter(([k]) => m[k]).map(([k, n, u]) => `${n} ${num(m[k]!)} ${u}`), ...(m.height ? [`Altura ${num(m.height)} cm`] : [])].join(' · ')}</small></span><Pencil /></button><IconBtn label={`Excluir medida de ${fmtFull(m.date)}`} onClick={() => void removeWithUndo(measureStore, m.id, 'Medida excluída')}><Trash2 /></IconBtn></div>)}</div>
    {l.length > 6 && !all && <Btn wide kind="ghost" onClick={() => setAll(true)}>Ver todos</Btn>}</>
}
export const openWeigh = () => openSheet(() => <Weigh />)
const Weigh = () => {
  const [v, setV] = useState<number | null>(currentWeight.value), ok = v !== null && v >= 30 && v <= 250
  const save = async () => {
    const same = measures.value.find((m) => m.date === today.value), before = weights.value.filter((m) => m.date < today.value).at(-1)?.weight
    await measureStore.save({ ...(same ?? { id: uid(), date: today.value }), weight: v! }); await closeSheet(); say(before ? `Peso salvo: ${signed(v! - before) || 'sem mudança'}${v === before ? '' : ' kg'} desde o último` : 'Peso salvo')
  }
  return <><SheetHead title="Peso de hoje" /><Stepper id="peso" label="Peso" unit="kg" step={0.1} min={0} max={250} value={v} onChange={setV} /><p class="fine">Pese pela manhã, em jejum, uma vez por semana. O peso oscila de um dia para o outro.</p><Btn wide disabled={!ok} onClick={() => void save()}>Salvar</Btn></>
}
const openMeasure = (m?: Measure) => openSheet(() => <MeasureForm m={m} />)
const MeasureForm = ({ m }: { m?: Measure }) => {
  const [v, setV] = useState<Measure>(m ?? { id: uid(), date: today.value }), any = [...METRICS.map((x) => v[x[0]]), v.height].some((x) => x != null), bad = [...METRICS.map((x) => v[x[0]]), v.height].some((x) => Number.isNaN(x))
  const set = (k: MeasureKey | 'height', n: number | null) => setV((x) => { const y = { ...x }; if (n === null) delete y[k]; else y[k] = n; return y })
  return <><SheetHead title={m ? 'Editar medidas' : 'Registrar medidas'} /><p class="tx">Preencha só o que mediu. Use a fita sempre no mesmo ponto, sem apertar.</p>
    <DateField id="m-data" label="Data" value={v.date} max={today.value} onChange={(date) => setV((x) => ({ ...x, date }))} />
    <div class="g2">{METRICS.map(([k, n, u, lo, hi]) => <NumField id={`m-${k}`} label={n} unit={u} min={lo} max={hi} optional value={v[k]} onChange={(x) => set(k, x)} />)}<NumField id="m-height" label="Altura" unit="cm" min={120} max={230} optional value={v.height} onChange={(x) => set('height', x)} /></div>
    <Btn wide disabled={!any || bad} onClick={() => void measureStore.save(v).then(closeSheet).then(() => say('Medidas salvas'))}>Salvar</Btn></>
}

// ── Fotos ─────────────────────────────────────────────────────────────────────
const shrink = async (f: File): Promise<Blob> => {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1440 / Math.max(img.width, img.height)), c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); img.close()
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), 'image/jpeg', 0.85))
}
export const Img = ({ p }: { p: Photo }) => { const [u, setU] = useState(''); useEffect(() => { const x = URL.createObjectURL(p.blob); setU(x); return () => URL.revokeObjectURL(x) }, [p.blob]); return u ? <img src={u} alt={`Foto de ${p.pose}, ${fmtFull(p.date)}`} /> : null }
const POSES: [Photo['pose'], string][] = [['frente', 'Frente'], ['lado', 'Lado'], ['costas', 'Costas']]
const Photos = () => {
  const [pose, setPose] = useState<Photo['pose']>('frente'), [busy, setBusy] = useState(false), l = photos.value.filter((x) => x.pose === pose)
  const add = async (f?: File) => { if (!f) return; setBusy(true); try { await photoStore.save({ id: uid(), date: today.value, pose, blob: await shrink(f) }); say('Foto salva neste aparelho') } catch { say('Não consegui abrir esta imagem. Tente outra foto.') } finally { setBusy(false) } }
  return <Card><Head title="Fotos de progresso" /><Seg label="Posição" value={pose} options={POSES} onChange={setPose} />
    {l.length ? <><div class="ph2"><figure><Img p={l[0]} /><figcaption>{fmtFull(l[0].date)}</figcaption></figure>{l.length > 1 && <figure><Img p={l.at(-1)!} /><figcaption>{fmtFull(l.at(-1)!.date)}</figcaption></figure>}</div>
      <div class="phs">{[...l].reverse().map((x) => <button type="button" aria-label={`Abrir foto de ${fmtFull(x.date)}`} onClick={() => openSheet(() => <><SheetHead title={fmtFull(x.date)} /><div class="full"><Img p={x} /></div><Btn wide kind="danger" onClick={() => void closeSheet().then(() => removeWithUndo(photoStore, x.id, 'Foto excluída'))}>Excluir foto</Btn></>)}><Img p={x} /></button>)}</div></>
      : <Empty title="Nenhuma foto desta posição">Tire uma por mês, no mesmo lugar e com a mesma luz.</Empty>}
    <label class={`btn soft wide ${busy ? 'off' : ''}`}><Camera />{busy ? 'Salvando' : 'Adicionar foto'}<input type="file" accept="image/*" class="vh" disabled={busy} onChange={(e) => { const i = e.currentTarget, f = i.files?.[0]; void add(f).then(() => { i.value = '' }) }} /></label>
    <p class="fine">As fotos ficam só neste aparelho. Inclua-as no backup se quiser guardar uma cópia.</p></Card>
}

// ── Força ─────────────────────────────────────────────────────────────────────
const Strength = () => {
  const ids = [...new Set(sessions.value.flatMap((s) => s.items.map((i) => i.ex)))].filter((i) => EX.has(i)), weeks = Array.from({ length: 6 }, (_, i) => addDays(weekStart(today.value), -7 * (5 - i)))
  const now = setsDone(sessions.value.filter((s) => weekStart(s.date) === weekStart(today.value)))
  const rec = useMemo(() => [...sessions.value].reverse().flatMap((s) => (game.value.records.get(s.id) ?? []).map((r) => ({ ...r, date: s.date }))).slice(0, 5), [sessions.value])
  if (!ids.length) return <Empty title="Sua força aparece aqui" action={<Btn onClick={() => void go('treinos')}>Ver treinos</Btn>}>Conclua o primeiro treino para ver cargas, recordes e volume.</Empty>
  return <><Card><Head title="Volume por semana" /><Columns title="Volume por semana" unit="kg" data={weeks.map((w) => ({ name: `${w.slice(8)}/${w.slice(5, 7)}`, v: sessions.value.filter((s) => weekStart(s.date) === w).reduce((a, s) => a + volume(s), 0) }))} /><p class="fine">Carga × repetições, em kg.</p></Card>
    {rec.length > 0 && <Card><Head title="Últimos recordes" /><ul class="cmp">{rec.map((r) => <li><span>{EX.get(r.ex)!.name}</span><b>{r.label}</b><em>{fmtShort(r.date)}</em></li>)}</ul></Card>}
    <Card><Head title="Séries nesta semana" /><Rows data={GROUPS.filter((g) => g.id !== 'cardio').map((g) => ({ name: g.name, v: now[g.id] ?? 0 }))} unit="Séries por músculo. Secundários contam 0,5. A faixa clara vai de 8 a 16." target={[8, 16]} /></Card>
    <Head title="Por exercício" /><div class="list">{ids.map((id) => { const e = EX.get(id)!, h = historyOf(sessions.value, id), a = h[0], b = h.at(-1); if (!a || !b) return null; const load = e.kind === 'carga', x = load ? a.kg : a.score, y = load ? b.kg : b.score, u = load ? 'kg' : e.kind === 'tempo' ? 's' : 'reps'
      return <a href={href('exercicio', id)}><div class="th"><Figure e={e} /></div><span><b>{e.name}</b><small>{num(y)} {u} · {h.length} {h.length === 1 ? 'treino' : 'treinos'}{x !== y ? ` · ${signed(y - x)} ${u}` : ''}</small></span><ChevronRight /></a> })}</div></>
}

// ── Hábito ────────────────────────────────────────────────────────────────────
const Habit = () => {
  const [off, setOff] = useState(0), base = parse(`${monthKey(today.value)}-01`); base.setMonth(base.getMonth() + off)
  const first = iso(base), key = monthKey(first), days = [...Array.from({ length: (base.getDay() + 6) % 7 }, () => ''), ...Array.from({ length: new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate() }, (_, i) => addDays(first, i))]
  const st = new Set(sessions.value.map((s) => s.date)), ct = new Set(cardio.value.map((c) => c.date)), g = game.value
  const list = [...sessions.value].reverse(), [all, setAll] = useState(false), wk = weekDays(today.value)
  return <><div class="st4"><div><b>{sessions.value.length}</b><span>Treinos</span></div><div><b>{g.streak.current}</b><span>Sequência</span></div><div><b>{g.streak.best}</b><span>Melhor</span></div><div><b>{sessions.value.filter((s) => wk.includes(s.date)).length}</b><span>Na semana</span></div></div>
    <Card><Head title={fmtMonth(first)}><div class="mv2"><IconBtn label="Mês anterior" onClick={() => setOff(off - 1)}><ArrowRight style={{ transform: 'rotate(180deg)' }} /></IconBtn><IconBtn label="Próximo mês" disabled={off >= 0} onClick={() => setOff(off + 1)}><ArrowRight /></IconBtn></div></Head>
      <div class="cal">{[1, 2, 3, 4, 5, 6, 0].map((d) => <small>{DAY3[d].slice(0, 1)}</small>)}{days.map((d) => d ? <a href={href('dia', d)} class={`${st.has(d) ? 't' : ct.has(d) ? 'c' : ''} ${d === today.value ? 'now' : ''}`} aria-label={`${fmtFull(d)}${st.has(d) ? ', treino' : ct.has(d) ? ', cardio' : ''}`}>{Number(d.slice(8))}</a> : <span />)}</div>
      <div class="lgd"><span><i class="t" />Treino</span><span><i class="c" />Só cardio</span></div>
      <p class="fine">Dias ativos em {fmtMonth(`${key}-01`)}: {days.filter((d) => st.has(d) || ct.has(d)).length}.</p></Card>
    <Card><Head title="Metas do mês"><a class="lnk" href={href('metas')}>Editar</a></Head>{g.month.map((m) => <div class="mg"><span>{m.name}</span><b>{m.value} de {m.target}</b><Bar v={m.value / Math.max(1, m.target)} label={m.name} /></div>)}<p class="fine">Completar as três vale 300 XP.</p></Card>
    <a class="card lk" href={href('conquistas')}><span><b>Conquistas</b><small>{g.achievements.filter((a) => a.done).length} de {g.achievements.length} desbloqueadas</small></span><ChevronRight /></a>
    <Head title="Histórico de treinos" />{list.length ? <div class="list">{list.slice(0, all ? undefined : 8).map((s) => <a href={href('resumo', s.id)}><span><b>{s.name}</b><small>{fmtFull(s.date)} · {countSets(s)} séries{volume(s) ? ` · ${num(volume(s), 0)} kg` : ''}</small></span><ChevronRight /></a>)}</div> : <Empty title="Nenhum treino ainda" action={<Btn onClick={() => void go('treinos')}><Plus />Começar</Btn>}>O primeiro dá a partida na sua sequência.</Empty>}
    {list.length > 8 && !all && <Btn wide kind="ghost" onClick={() => setAll(true)}>Ver todos</Btn>}</>
}
