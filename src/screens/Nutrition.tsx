import { useMemo, useState } from 'preact/hooks'
import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, X } from 'lucide-preact'
import { SLOTS } from '../data/foods'
import { num } from '../lib/calc'
import { addDays, fmtLong, relative } from '../lib/dates'
import { customFoods, foodStore, foods, mealStore, meals, removeWithUndo, say, settings, today, uid } from '../lib/store'
import type { Food, Meal } from '../lib/types'
import { Btn, Card, Chips, Empty, Head, IconBtn, NumField, Page, Ring, SearchBox, SheetHead, Bar, Switch, TextField } from '../ui/bits'
import { closeSheet, go, href, openSheet } from '../ui/nav'
import { Columns } from '../ui/Chart'

const r1 = (n: number) => Math.round(n * 10) / 10
export const portion = (f: Food, g: number) => { const k = g / f.base, m = (v: number | null) => (v == null ? null : r1(v * k)); return { kcal: Math.round(f.kcal * k), p: m(f.p), c: m(f.c), f: m(f.f) } }
const sum = (l: Meal[], k: 'kcal' | 'p' | 'c' | 'f') => l.reduce((a, m) => a + (m[k] ?? 0), 0)
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const names = new WeakMap<Food, string>(), plain = (f: Food) => { let n = names.get(f); if (n === undefined) names.set(f, (n = norm(f.name))); return n }
const slotNow = () => { const h = new Date().getHours(); return h < 10 ? SLOTS[0] : h < 15 ? SLOTS[1] : h < 18 ? SLOTS[2] : h < 22 ? SLOTS[4] : SLOTS[5] }
const at = (date: string) => new Date(`${date}T12:00`).getTime() + (Date.now() % 1e6)

export const Nutrition = () => {
  const [d, setD] = useState(today.value), l = meals.value.filter((m) => m.date === d), s = settings.value, kcal = sum(l, 'kcal'), p = sum(l, 'p')
  const y = meals.value.filter((m) => m.date === addDays(d, -1)), week = Array.from({ length: 7 }, (_, i) => addDays(d, i - 6)), miss = l.some((m) => m.f == null || m.p == null || m.c == null)
  const logged = week.filter((x) => meals.value.some((m) => m.date === x)), avg = (k: 'kcal' | 'p') => (logged.length ? logged.reduce((a, x) => a + sum(meals.value.filter((m) => m.date === x), k), 0) / logged.length : 0)
  const quick = foods.value.filter((f) => f.cat === 'Suplemento').slice(0, 4)
  const copy = async () => { for (const m of y) await mealStore.save({ ...m, id: uid(), date: d, at: at(d) }); say(`${y.length} registros copiados`) }
  return <Page title="Nutrição" onBack action={<IconBtn label="Editar metas" onClick={() => void go('metas')}><Pencil /></IconBtn>}>
    <div class="dnav"><IconBtn label="Dia anterior" onClick={() => setD(addDays(d, -1))}><ChevronLeft /></IconBtn><b>{relative(d, today.value)}<small>{fmtLong(d)}</small></b><IconBtn label="Próximo dia" disabled={d >= today.value} onClick={() => setD(addDays(d, 1))}><ChevronRight /></IconBtn></div>
    <Card cls="nt"><Ring v={kcal / (s.kcalGoal || 1)} size={124} label="Calorias do dia"><b class="lg">{num(kcal, 0)}</b><small>de {num(s.kcalGoal)} kcal</small></Ring>
      <div><p><span>Proteína</span><b>{num(p, 0)} / {num(s.proteinGoal)} g</b></p><Bar v={p / (s.proteinGoal || 1)} label="Proteína" /><p><span>Carboidratos</span><b>{num(sum(l, 'c'), 0)} g</b></p><p><span>Gorduras</span><b>{num(sum(l, 'f'), 0)} g</b></p></div></Card>
    <p class="fine">{kcal >= s.kcalGoal ? 'Meta de calorias alcançada.' : `Faltam ${num(s.kcalGoal - kcal, 0)} kcal`}{kcal < s.kcalGoal && p < s.proteinGoal ? ` e ${num(s.proteinGoal - p, 0)} g de proteína.` : kcal < s.kcalGoal ? '. Proteína do dia completa.' : ''}{miss ? ' Alguns itens não informam todos os nutrientes, então os totais podem estar abaixo do real.' : ''}{l.some((m) => m.estimated) ? ' Inclui valores estimados por você.' : ''}</p>
    <Btn wide onClick={() => openAdd(d)}><Plus />Adicionar alimento</Btn>
    <Head title="Suplementos" /><div class="qk">{quick.map((f) => <button type="button" onClick={() => openPortion(f, d)}><b>{f.name}</b><small>{num(f.kcal)} kcal · {f.p == null ? '–' : num(f.p)} g prot.</small></button>)}</div>
    {l.length ? [...SLOTS, ...new Set(l.map((m) => m.slot).filter((x) => !SLOTS.includes(x)))].filter((x) => l.some((m) => m.slot === x)).map((x) => { const g = l.filter((m) => m.slot === x); return <section><Head title={x}><span class="mut">{num(sum(g, 'kcal'), 0)} kcal</span></Head><div class="list">{g.map((m) => <div class="lr"><button type="button" onClick={() => openMeal(m)}><span><b>{m.name}</b><small>{m.grams ? `${num(m.grams)} g · ` : ''}{num(m.kcal)} kcal · {m.p == null ? 'proteína não informada' : `${num(m.p)} g prot.`}{m.estimated ? ' · estimado' : ''}</small></span></button><IconBtn label={`Excluir ${m.name}`} onClick={() => void removeWithUndo(mealStore, m.id, 'Registro excluído')}><X /></IconBtn></div>)}</div></section> })
      : <Empty title="Nada registrado neste dia" action={y.length ? <Btn kind="soft" onClick={() => void copy()}><Copy />Copiar o dia anterior</Btn> : undefined}>Comece pela refeição mais recente.</Empty>}
    <Card><Head title="Últimos 7 dias" /><Columns title="Calorias por dia" unit="kcal" data={week.map((x) => ({ name: x.slice(8), v: sum(meals.value.filter((m) => m.date === x), 'kcal') }))} />{logged.length > 0 && <ul class="cmp"><li><span>Média de calorias</span><b>{num(avg('kcal'), 0)} kcal</b><em>{num((avg('kcal') / (s.kcalGoal || 1)) * 100, 0)}% da meta</em></li><li><span>Média de proteína</span><b>{num(avg('p'), 0)} g</b><em>{num((avg('p') / (s.proteinGoal || 1)) * 100, 0)}% da meta</em></li></ul>}<p class="fine">A média considera só os dias com registro.</p></Card>
    <a class="card lk" href={href('alimentos')}><span><b>Meus alimentos</b><small>Cadastre ou edite alimentos e suplementos</small></span><ChevronRight /></a>
    <p class="fine">Alimentos: TACO, 4ª edição (NEPA/UNICAMP, 2011), por 100 g. Medidas caseiras: IBGE, POF 2008-2009.</p>
  </Page>
}

const openAdd = (d: string) => openSheet(() => <Finder d={d} />)
const Finder = ({ d }: { d: string }) => {
  const [q, setQ] = useState(''), [max, setMax] = useState(20), words = norm(q).split(/\s+/).filter(Boolean)
  const recent = useMemo(() => [...new Map([...meals.value].reverse().filter((m) => m.foodId).map((m) => [m.foodId!, m])).keys()].slice(0, 8).map((id) => foods.value.find((f) => f.id === id)).filter((f): f is Food => !!f), [meals.value, foods.value])
  const found = useMemo(() => foods.value.filter((f) => { const n = plain(f); return words.every((w) => n.includes(w)) }).sort((a, b) => Number(plain(b).startsWith(words[0])) - Number(plain(a).startsWith(words[0]))), [q, foods.value])
  const res = words.length ? found.slice(0, max) : recent.length ? recent : foods.value.slice(0, 2)
  return <><SheetHead title="Adicionar alimento" /><SearchBox id="busca-al" label="Buscar alimento" placeholder="Arroz, frango, banana" auto onChange={(x) => { setQ(x); setMax(20) }} />
    <p class="mut">{words.length ? found.length === 1 ? '1 resultado' : `${found.length} resultados` : recent.length ? 'Recentes' : 'Seus suplementos'}</p>
    <div class="list">{res.map((f) => <button type="button" onClick={() => void openSheet(() => <Portion f={f} d={d} />)}><span><b>{f.name}</b><small>{num(f.kcal)} kcal e {f.p == null ? '–' : num(f.p)} g de proteína em {num(f.base)} g{f.estimated ? ' · estimado' : ''}</small></span><ChevronRight /></button>)}</div>
    {words.length > 0 && found.length > max && <Btn wide kind="ghost" onClick={() => setMax(max + 40)}>Mostrar mais</Btn>}
    {words.length > 0 && !res.length && <Empty title="Não está na tabela">Cadastre com os dados do rótulo ou registre só as calorias.</Empty>}
    <div class="row2"><Btn kind="soft" onClick={() => void openSheet(() => <FoodForm name={q} after={(f) => void openSheet(() => <Portion f={f} d={d} />)} />)}>Cadastrar</Btn><Btn kind="soft" onClick={() => void openSheet(() => <Quick d={d} />)}>Só calorias</Btn></div></>
}
const openPortion = (f: Food, d: string) => openSheet(() => <Portion f={f} d={d} />)
const Slot = ({ v, on }: { v: string; on: (s: string) => void }) => <Chips label="Refeição" value={v} options={SLOTS.map((s) => [s, s])} onChange={on} />
const Portion = ({ f, d, m }: { f: Food; d: string; m?: Meal }) => {
  const units: [string, number][] = [...f.measures, ['g', 1]], [u, setU] = useState(m ? units.length - 1 : 0), [n, setN] = useState<number | null>(m?.grams ?? (units[0][1] === 1 ? 100 : 1)), [slot, setSlot] = useState(m?.slot ?? slotNow())
  const ok = n !== null && n > 0, g = ok ? r1(n! * units[u][1]) : 0, x = portion(f, g)
  const save = async () => { await mealStore.save({ id: m?.id ?? uid(), date: d, at: m?.at ?? at(d), slot, foodId: f.id, name: f.name, grams: g, ...x, ...(f.cat === 'Suplemento' ? { supplement: true } : {}), ...(f.estimated ? { estimated: true } : {}) }); await closeSheet(); say(`${f.name}: ${num(x.kcal)} kcal`) }
  return <><SheetHead title={f.name} /><div class="g2"><NumField id="p-qtd" label="Quantidade" min={0.1} max={5000} value={n} onChange={setN} />
      <label class="fld" for="p-un"><span>Medida</span><span class="slc"><select id="p-un" value={u} onChange={(e) => { const k = Number(e.currentTarget.value); setU(k); setN(units[k][1] === 1 ? Math.round(g) || 100 : 1) }}>{units.map(([a, b], i) => <option value={i}>{b === 1 ? 'gramas' : `${a} (${num(b)} g)`}</option>)}</select></span></label></div>
    <Slot v={slot} on={setSlot} />
    <dl class="mac"><div><dt>Calorias</dt><dd>{num(x.kcal)}</dd></div>{([['Proteína', x.p], ['Carbo', x.c], ['Gordura', x.f]] as const).map(([a, b]) => <div><dt>{a}</dt><dd>{b == null ? 'n/i' : `${num(b)} g`}</dd></div>)}</dl>
    <p class="fine">{f.source === 'taco' ? 'Fonte: TACO, 4ª edição. Medidas caseiras do IBGE são aproximadas.' : f.source === 'rotulo' ? 'Fonte: rótulo que você informou.' : f.estimated ? 'Valor estimado por você.' : 'Cadastrado por você.'}{[x.p, x.c, x.f].includes(null) ? ' "n/i" significa não informado.' : ''}</p>
    <Btn wide disabled={!ok} onClick={() => void save()}>{m ? 'Salvar' : 'Adicionar'}</Btn></>
}
const openMeal = (m: Meal) => { const f = foods.value.find((x) => x.id === m.foodId); return openSheet(() => (f && m.grams ? <Portion f={f} d={m.date} m={m} /> : <Quick d={m.date} m={m} />)) }
const Quick = ({ d, m }: { d: string; m?: Meal }) => {
  const [name, setName] = useState(m?.name ?? ''), [k, setK] = useState<number | null>(m?.kcal ?? null), [p, setP] = useState<number | null>(m?.p ?? null), [slot, setSlot] = useState(m?.slot ?? slotNow()), [est, setEst] = useState(m ? !!m.estimated : true)
  const ok = !!name.trim() && k !== null && !Number.isNaN(k) && !Number.isNaN(p)
  return <><SheetHead title={m ? 'Editar registro' : 'Registrar só calorias'} /><TextField id="q-nome" label="O que você comeu" value={name} onChange={setName} /><div class="g2"><NumField id="q-k" label="Calorias" unit="kcal" max={6000} value={k} onChange={setK} /><NumField id="q-p" label="Proteína" unit="g" max={400} optional value={p} onChange={setP} /></div><Slot v={slot} on={setSlot} />
    <Switch label="Valor estimado" hint="Fica marcado no diário" on={est} onChange={setEst} />
    <Btn wide disabled={!ok} onClick={() => void mealStore.save({ id: m?.id ?? uid(), date: d, at: m?.at ?? at(d), slot, foodId: m?.foodId ?? null, name: name.trim(), grams: m?.grams ?? null, kcal: k!, p, c: m?.c ?? null, f: m?.f ?? null, estimated: est }).then(closeSheet)}>Salvar</Btn></>
}
const FoodForm = ({ f, name = '', after }: { f?: Food; name?: string; after?: (f: Food) => void }) => {
  const [v, setV] = useState<Food>(f ?? { id: uid(), name, cat: 'Meus alimentos', base: 100, kcal: NaN, p: null, c: null, f: null, measures: [], source: 'manual' })
  const num1 = (k: 'base' | 'kcal') => (n: number | null) => setV((x) => ({ ...x, [k]: n ?? NaN })), mac = (k: 'p' | 'c' | 'f') => (n: number | null) => setV((x) => ({ ...x, [k]: n }))
  const ok = !!v.name.trim() && v.base > 0 && !Number.isNaN(v.kcal) && ![v.p, v.c, v.f].some((x) => Number.isNaN(x)), from = 4 * (v.p ?? 0) + 4 * (v.c ?? 0) + 9 * (v.f ?? 0), odd = ok && v.p != null && v.c != null && v.f != null && Math.abs(from - v.kcal) > Math.max(40, v.kcal * 0.25)
  const save = async () => { const x: Food = { ...v, name: v.name.trim(), measures: [['porção', v.base]] }; await foodStore.save(x); if (after) after(x); else await closeSheet() }
  return <><SheetHead title={f ? 'Editar alimento' : 'Cadastrar alimento'} /><p class="tx">Copie os valores do rótulo. Deixe em branco o que não souber.</p><TextField id="f-nome" label="Nome" value={v.name} onChange={(n) => setV((x) => ({ ...x, name: n }))} />
    <div class="g2"><NumField id="f-b" label="Porção" unit="g" min={1} max={2000} value={v.base} onChange={num1('base')} /><NumField id="f-k" label="Calorias" unit="kcal" max={6000} value={Number.isNaN(v.kcal) ? null : v.kcal} onChange={num1('kcal')} /><NumField id="f-p" label="Proteína" unit="g" max={500} optional value={v.p} onChange={mac('p')} /><NumField id="f-c" label="Carboidratos" unit="g" max={500} optional value={v.c} onChange={mac('c')} /><NumField id="f-f" label="Gorduras" unit="g" max={500} optional value={v.f} onChange={mac('f')} /></div>
    {odd && <p class="note">Os macronutrientes somam cerca de {num(from, 0)} kcal, diferente do valor informado. Confira o rótulo.</p>}
    <Switch label="É um suplemento" hint="Aparece nos atalhos da nutrição" on={v.cat === 'Suplemento'} onChange={(b) => setV((x) => ({ ...x, cat: b ? 'Suplemento' : 'Meus alimentos' }))} /><Switch label="Valores estimados" on={!!v.estimated} onChange={(b) => setV((x) => ({ ...x, estimated: b }))} />
    <Btn wide disabled={!ok} onClick={() => void save()}>Salvar</Btn></>
}
export const Foods = () => {
  const own = foods.value.filter((f) => f.source !== 'taco'), isOwn = (id: string) => customFoods.value.some((c) => c.id === id)
  return <Page title="Meus alimentos" onBack="nutricao"><Btn wide onClick={() => openSheet(() => <FoodForm />)}><Plus />Cadastrar alimento</Btn>
    <div class="list">{own.map((f) => <div class="lr"><button type="button" onClick={() => openSheet(() => <FoodForm f={f} />)}><span><b>{f.name}</b><small>{num(f.base)} g: {num(f.kcal)} kcal · P {f.p == null ? 'n/i' : num(f.p)} · C {f.c == null ? 'n/i' : num(f.c)} · G {f.f == null ? 'n/i' : num(f.f)}</small></span><Pencil /></button>{isOwn(f.id) && <IconBtn label={`Excluir ${f.name}`} onClick={() => void removeWithUndo(foodStore, f.id, f.source === 'rotulo' ? 'Valores originais restaurados' : 'Alimento excluído')}><X /></IconBtn>}</div>)}</div>
    <p class="fine">Editar um alimento não muda o que já foi registrado. "n/i" significa não informado.</p></Page>
}
