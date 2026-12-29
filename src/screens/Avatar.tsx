import { useEffect, useRef, useState } from 'preact/hooks'
import { Pencil, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-preact'
import { ORIGINAL, PARAMS, clampTo, range, type Limits, type Param, type SavedShape, type Shape } from '../lib/avatar'
import { num, signed } from '../lib/calc'
import { avatar, flushAvatar, say, setAvatar, uid } from '../lib/store'
import type { Viewer } from '../ui/avatar3d'
import { Btn, Card, Empty, Head, IconBtn, NumField, Page, Seg, SheetHead, TextField, parseNum } from '../ui/bits'
import { closeSheet, openSheet } from '../ui/nav'

type Tab = 'corpo' | 'membros' | 'salvos' | 'comparar'
const same = (a: Shape, b: Shape) => PARAMS.every(p => a[p.key] === b[p.key])
const VIEWS = [['Frente', 0], ['Lado', Math.PI / 2], ['Costas', Math.PI]] as const

export const Avatar = () => {
  const { current, saved, limits } = avatar.value
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<Viewer | null>(null)
  const [tab, setTab] = useState<Tab>('corpo'), [state, setState] = useState<'abrindo' | 'ok' | 'erro'>('abrindo'), [try_, setTry] = useState(0)
  const [deg, setDeg] = useState(0), [spin, setSpin] = useState(false), [a, setA] = useState('atual'), [b, setB] = useState('original')
  const pick = (id: string): [string, Shape] => { const s = saved.find(x => x.id === id); return s ? [s.name, s.shape] : id === 'original' ? ['Original', ORIGINAL] : ['Atual', current] }
  const [nameA, shapeA] = tab === 'comparar' ? pick(a) : ['', current], [nameB, shapeB] = pick(b), two = tab === 'comparar'

  useEffect(() => {
    let gone = false; setState('abrindo')
    import('../ui/avatar3d').then(m => gone ? null : m.createViewer(canvas.current!, setDeg, () => setSpin(false)))
      .then(v => { if (!v) return; if (gone) { v.dispose(); return } view.current = v; setState('ok') }).catch(e => { console.error(e); if (!gone) setState('erro') })
    return () => { gone = true; view.current?.dispose(); view.current = null }
  }, [try_])
  useEffect(() => { view.current?.show(shapeA, two ? shapeB : null) }, [state, shapeA, shapeB, two])
  useEffect(() => { addEventListener('pagehide', flushAvatar); return () => { removeEventListener('pagehide', flushAvatar); flushAvatar() } }, [])

  const set = (p: Param, v: number) => setAvatar({ current: { ...avatar.value.current, [p.key]: v } })
  const reset = () => { const old = avatar.value.current; setAvatar({ current: { ...ORIGINAL } }); say('Proporções originais de volta', () => setAvatar({ current: old })) }
  const facing = VIEWS.findIndex(([, r]) => Math.abs(((deg - (r * 180) / Math.PI + 540) % 360) - 180) < 4)

  return <Page title="Avatar 3D" sub="Experimente à vontade: seus registros não mudam." onBack="evolucao" wide action={<IconBtn label="Ajustar limites dos controles" onClick={() => openSheet(() => <LimitsForm />)}><SlidersHorizontal /></IconBtn>}>
    <div class="av">
      <div class={`avs ${two ? 'two' : ''}`}>
        <canvas ref={canvas} key={try_} tabIndex={0} role="img" aria-label="Avatar em 3D. Arraste para girar, ou use as setas do teclado." />
        {state === 'abrindo' && <p class="avm">Carregando o modelo…</p>}
        {state === 'erro' && <div class="avm"><p>Não foi possível abrir o 3D neste aparelho. Suas configurações continuam salvas.</p><Btn kind="soft" onClick={() => setTry(n => n + 1)}>Tentar de novo</Btn></div>}
        {two && <div class="avn"><b>{nameA}</b><b>{nameB}</b></div>}
        <div class="avv" role="group" aria-label="Vista">{VIEWS.map(([n, r], i) => <button type="button" aria-pressed={!spin && facing === i} onClick={() => { setSpin(false); view.current?.face(r) }}>{n}</button>)}
          <button type="button" aria-pressed={spin} onClick={() => { setSpin(!spin); view.current?.spin(!spin) }}>Girar</button></div>
      </div>
      <div class="avc">
        <Seg label="Seção do avatar" value={tab} options={[['corpo', 'Corpo'], ['membros', 'Membros'], ['salvos', 'Salvos'], ['comparar', 'Comparar']]} onChange={setTab} />
        {(tab === 'corpo' || tab === 'membros') && <><Card cls="avl">{PARAMS.filter(p => p.group === tab).map(p => <Slider key={p.key} p={p} v={current[p.key]} r={range(p, limits)} on={v => set(p, v)} />)}</Card>
          <div class="row2"><Btn kind="soft" disabled={same(current, ORIGINAL)} onClick={reset}>Restaurar original</Btn><Btn onClick={() => openSheet(() => <NameForm />)}>Salvar</Btn></div></>}
        {tab === 'salvos' && <Saved onLoad={() => setTab('corpo')} />}
        {two && <CompareShapes a={a} b={b} setA={setA} setB={setB} A={shapeA} B={shapeB} />}
      </div>
    </div>
  </Page>
}

const Slider = ({ p, v, r: [lo, hi], on }: { p: Param; v: number; r: [number, number]; on: (v: number) => void }) => {
  const [txt, setTxt] = useState<string | null>(null), [err, setErr] = useState('')
  // uma configuração salva pode estar fora dos limites atuais: o controle se estende até ela
  const min = Math.min(lo, v), max = Math.max(hi, v), at = (x: number) => `${((clampTo(x, [min, max]) - min) / (max - min)) * 100}%`
  const type = (s: string) => {
    setTxt(s); const n = parseNum(s), bad = n === null || Number.isNaN(n) || n < min || n > max
    setErr(bad ? `Use um valor entre ${num(min)} e ${num(max)}` : ''); if (!bad) on(Math.round(n! * 10) / 10)
  }
  return <div class="sl">
    <label for={`av-${p.key}`}><b>{p.name}</b><small class={err ? 'err' : ''}>{err || p.hint}</small></label>
    <IconBtn label={`Voltar ${p.name.toLowerCase()} ao original`} disabled={v === p.base} onClick={() => { setTxt(null); setErr(''); on(p.base) }}><RotateCcw /></IconBtn>
    <span class={`inp ${err ? 'bad' : ''}`}><input id={`av-${p.key}`} inputMode="decimal" autocomplete="off" aria-invalid={!!err} value={txt ?? num(v, 1).replace(/\./g, '')} onFocus={e => e.currentTarget.select()} onInput={e => type(e.currentTarget.value)} onBlur={() => { setTxt(null); setErr('') }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /><em>{p.unit}</em></span>
    <div class="rg" style={{ '--at': at(v), '--or': at(p.base) }}><i /><input type="range" aria-label={p.name} aria-valuetext={`${num(v, 1)} ${p.unit}`} min={min} max={max} step={p.step} value={v} onInput={e => { setTxt(null); setErr(''); on(Number(e.currentTarget.value)) }} /></div>
  </div>
}

const NameForm = ({ s }: { s?: SavedShape }) => {
  const [name, setName] = useState(s?.name ?? ''), list = avatar.value.saved, clean = name.trim(), twin = list.find(x => x.id !== s?.id && x.name.toLowerCase() === clean.toLowerCase())
  const save = async () => {
    const { current } = avatar.value
    if (s) setAvatar({ saved: list.map(x => x.id === s.id ? { ...x, name: clean } : x) })
    else if (twin) setAvatar({ saved: list.map(x => x.id === twin.id ? { ...x, shape: { ...current }, at: Date.now() } : x) })
    else setAvatar({ saved: [...list, { id: uid(), name: clean, shape: { ...current }, at: Date.now() }] })
    flushAvatar(); await closeSheet(); say(s ? 'Nome alterado' : twin ? 'Configuração atualizada' : 'Configuração salva')
  }
  return <><SheetHead title={s ? 'Renomear' : 'Salvar configuração'} /><TextField id="av-nome" label="Nome" value={name} max={24} onChange={setName} placeholder="Ex.: Ombros largos" />
    {twin && <p class="tx">{s ? 'Já existe uma configuração com esse nome.' : `Isso substitui a configuração "${twin.name}".`}</p>}
    <Btn wide disabled={!clean || (!!s && !!twin)} onClick={() => void save()}>{twin && !s ? 'Substituir' : 'Salvar'}</Btn></>
}

const Saved = ({ onLoad }: { onLoad: () => void }) => {
  const { saved, current } = avatar.value
  if (!saved.length) return <Card><Empty title="Nenhuma configuração salva" action={<Btn onClick={() => openSheet(() => <NameForm />)}>Salvar a atual</Btn>}>Ajuste o corpo e salve para voltar a ele ou comparar depois.</Empty></Card>
  const use = (s: SavedShape) => { const old = current; setAvatar({ current: { ...s.shape } }); onLoad(); say(`"${s.name}" aberta`, () => setAvatar({ current: old })) }
  const drop = (s: SavedShape) => { const old = avatar.value.saved; setAvatar({ saved: old.filter(x => x.id !== s.id) }); say('Configuração excluída', () => setAvatar({ saved: old })) }
  return <><div class="list">{saved.map(s => <div class="lr" key={s.id}><button type="button" onClick={() => use(s)}><span><b>{s.name}</b><small>{same(s.shape, current) ? 'Aberta agora' : `${num(s.shape.altura)} cm, tórax ${num(s.shape.torax)}, cintura ${num(s.shape.cintura)}`}</small></span></button>
    <IconBtn label={`Renomear ${s.name}`} onClick={() => openSheet(() => <NameForm s={s} />)}><Pencil /></IconBtn><IconBtn label={`Excluir ${s.name}`} onClick={() => drop(s)}><Trash2 /></IconBtn></div>)}</div>
    <Btn wide kind="soft" onClick={() => openSheet(() => <NameForm />)}>Salvar a atual</Btn></>
}

const CompareShapes = ({ a, b, setA, setB, A, B }: { a: string; b: string; setA: (s: string) => void; setB: (s: string) => void; A: Shape; B: Shape }) => {
  const opts: [string, string][] = [['atual', 'Atual'], ['original', 'Original'], ...avatar.value.saved.map(s => [s.id, s.name] as [string, string])], ok = (v: string, d: string) => opts.some(o => o[0] === v) ? v : d
  const Sel = (v: string, on: (s: string) => void, label: string, id: string) => <label class="slc"><select id={id} aria-label={label} value={v} onChange={e => on(e.currentTarget.value)}>{opts.map(([k, n]) => <option value={k}>{n}</option>)}</select></label>
  return <Card><Head title="Lado a lado" /><div class="g2">{Sel(ok(a, 'atual'), setA, 'Avatar da esquerda', 'av-a')}{Sel(ok(b, 'atual'), setB, 'Avatar da direita', 'av-b')}</div>
    <ul class="cmp">{PARAMS.map(p => <li><span>{p.name}</span><b>{num(A[p.key], 1)} → {num(B[p.key], 1)}</b><em>{A[p.key] === B[p.key] ? 'igual' : `${signed(B[p.key] - A[p.key])} ${p.unit}`}</em></li>)}</ul></Card>
}

const LimitsForm = () => {
  const [l, setL] = useState<Record<string, [number | null, number | null]>>(() => Object.fromEntries(PARAMS.map(p => [p.key, [...range(p, avatar.value.limits)]])))
  const bad = PARAMS.some(p => { const [x, y] = l[p.key]!; return x == null || y == null || Number.isNaN(x) || Number.isNaN(y) || y - x < p.step * 4 })
  const save = async (limits: Limits) => {
    const cur = avatar.value.current
    setAvatar({ limits, current: Object.fromEntries(PARAMS.map(p => [p.key, clampTo(cur[p.key], range(p, limits))])) as Shape }); flushAvatar(); await closeSheet(); say('Limites atualizados')
  }
  const picked = () => Object.fromEntries(PARAMS.filter(p => l[p.key]![0] !== p.min || l[p.key]![1] !== p.max).map(p => [p.key, l[p.key]])) as Limits
  return <><SheetHead title="Limites dos controles" /><p class="tx">Defina até onde cada controle vai. Os valores ficam dentro do que é possível para um corpo adulto.</p>
    {PARAMS.map(p => <div class="lim"><b>{p.name}</b><div class="g2">{([0, 1] as const).map(i => <NumField id={`lim-${p.key}-${i}`} label={i ? 'Máximo' : 'Mínimo'} unit={p.unit} min={p.hardMin} max={p.hardMax} value={l[p.key]![i]} onChange={n => setL(o => { const q = [...o[p.key]!] as [number | null, number | null]; q[i] = n; return { ...o, [p.key]: q } })} />)}</div></div>)}
    {bad && <p class="tx err">Confira os campos: o máximo precisa ser maior que o mínimo.</p>}
    <div class="row2"><Btn kind="soft" onClick={() => void save({})}>Voltar ao padrão</Btn><Btn disabled={bad} onClick={() => void save(picked())}>Salvar</Btn></div></>
}
