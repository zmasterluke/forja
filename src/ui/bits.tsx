import type { ButtonHTMLAttributes, ComponentChildren, HTMLAttributes } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { ArrowLeft, Check, Minus, Plus, Search, X } from 'lucide-preact'
import { num } from '../lib/calc'
import { say, toast } from '../lib/store'
import { back, closeSheet, openSheet, sheet } from './nav'

type Kids = { children?: ComponentChildren }

export const Btn = ({ kind = 'main', wide, ...p }: { kind?: 'main' | 'soft' | 'ghost' | 'danger'; wide?: boolean } & ButtonHTMLAttributes) =>
  <button type="button" {...p} class={`btn ${kind} ${wide ? 'wide' : ''}`} />
export const IconBtn = ({ label, ...p }: { label: string } & ButtonHTMLAttributes) => <button type="button" aria-label={label} title={label} class="ib" {...p} />

export const Page = ({ title, sub, onBack, action, children, wide }: { title: string; sub?: ComponentChildren; onBack?: string | true; action?: ComponentChildren; wide?: boolean } & Kids) =>
  <main class={`page ${wide ? 'wide' : ''}`}>
    <header class="top">
      {onBack && <IconBtn label="Voltar" onClick={() => void back(onBack === true ? 'inicio' : onBack)}><ArrowLeft /></IconBtn>}
      <div class="tt"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{action}
    </header>
    {children}
  </main>

export const Card = ({ children, cls = '', ...p }: { cls?: string } & Kids & HTMLAttributes<HTMLElement>) => <section class={`card ${cls}`} {...p}>{children}</section>
export const Head = ({ title, children }: { title: string } & Kids) => <div class="hdr"><h2>{title}</h2>{children}</div>

export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) =>
  <div class="seg" role="group" aria-label={label}>{options.map(([v, n]) => <button type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{n}</button>)}</div>
export const Chips = <T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) => {
  const ref = useRef<HTMLDivElement>(null)
  // A opção escolhida pode começar fora da tela, como "Jantar".
  useEffect(() => { const c = ref.current, b = c?.querySelector<HTMLElement>('[aria-pressed=true]'); if (c && b && b.offsetLeft + b.offsetWidth > c.offsetLeft + c.clientWidth) c.scrollLeft = b.offsetLeft - c.offsetLeft - (c.clientWidth - b.offsetWidth) / 2 }, [])
  return <div ref={ref} class="chips" role="group" aria-label={label}>{options.map(([v, n]) => <button type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{n}</button>)}</div>
}

export const Bar = ({ v, label, tone = '' }: { v: number; label: string; tone?: string }) =>
  <div class={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(Math.min(1, v) * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(1, Math.max(0, v)) * 100}%` }} /></div>

export const Ring = ({ v, size = 64, children, label }: { v: number; size?: number; label: string } & Kids) => {
  const r = size / 2 - 4, c = 2 * Math.PI * r
  return <div class="ring" style={{ width: `${size}px`, height: `${size}px` }} role="img" aria-label={label}>
    <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} class="tr" /><circle cx={size / 2} cy={size / 2} r={r} class="va" stroke-dasharray={c} stroke-dashoffset={c * (1 - Math.min(1, Math.max(0, v)))} /></svg>
    <div>{children}</div>
  </div>
}

/** Busca que não trava a digitação: o texto aparece na hora e a lista só é refeita quando os dedos param. */
export const SearchBox = ({ id, label, placeholder, value = '', onChange, auto }: { id: string; label: string; placeholder: string; value?: string; onChange: (s: string) => void; auto?: boolean }) => {
  const [t, setT] = useState(value), timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const input = (s: string) => { setT(s); clearTimeout(timer.current); if (s) timer.current = window.setTimeout(() => onChange(s), 200); else onChange('') }
  return <label class="srch"><Search /><input id={id} type="search" enterkeyhint="search" autocomplete="off" value={t} placeholder={placeholder} aria-label={label} data-auto={auto || undefined} onInput={(e) => input(e.currentTarget.value)} /></label>
}

/** Aceita vírgula ou ponto. Vazio vira null. */
export const parseNum = (s: string): number | null => { const t = s.trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : NaN }

export const NumField = ({ label, value, onChange, unit, min = 0, max = 9999, hint, id, optional, int }: { label: string; value: number | null | undefined; onChange: (n: number | null) => void; unit?: string; min?: number; max?: number; hint?: string; id: string; optional?: boolean; int?: boolean }) => {
  const [txt, setTxt] = useState(value == null ? '' : num(value, 2).replace(/\./g, '')); const [err, setErr] = useState('')
  const own = useRef(value)
  useEffect(() => { if (value !== own.current) { own.current = value; setTxt(value == null || Number.isNaN(value) ? '' : num(value, 2).replace(/\./g, '')); setErr('') } }, [value])
  const input = (s: string) => {
    setTxt(s); const n = parseNum(s)
    const bad = n === null ? (optional ? '' : 'Preencha este campo') : Number.isNaN(n) ? 'Use só números' : n < min || n > max ? `Use um valor entre ${num(min)} e ${num(max)}` : int && !Number.isInteger(n) ? 'Use um número inteiro' : ''
    setErr(bad); const out = bad ? NaN : n; own.current = out; onChange(out)
  }
  return <label class="fld" for={id}><span>{label}</span>
    <span class={`inp ${err ? 'bad' : ''}`}><input id={id} inputMode={int ? 'numeric' : 'decimal'} enterkeyhint="done" autocomplete="off" value={txt} onFocus={(e) => e.currentTarget.select()} onInput={(e) => input(e.currentTarget.value)} aria-invalid={!!err} />{unit && <em>{unit}</em>}</span>
    {(err || hint) && <small class={err ? 'err' : ''}>{err || hint}</small>}</label>
}
export const TextField = ({ label, value, onChange, id, placeholder, max = 60 }: { label: string; value: string; onChange: (s: string) => void; id: string; placeholder?: string; max?: number }) =>
  <label class="fld" for={id}><span>{label}</span><span class="inp"><input id={id} value={value} maxLength={max} placeholder={placeholder} autocomplete="off" onInput={(e) => onChange(e.currentTarget.value)} /></span></label>
export const DateField = ({ label, value, onChange, id, max, min }: { label: string; value: string; onChange: (s: string) => void; id: string; max?: string; min?: string }) =>
  <label class="fld" for={id}><span>{label}</span><span class="inp"><input id={id} type="date" value={value} max={max} min={min} onInput={(e) => e.currentTarget.value && onChange(e.currentTarget.value)} /></span></label>
export const Switch = ({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (b: boolean) => void }) =>
  <button type="button" class="sw" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i /></button>

export const Stepper = ({ label, value, step, onChange, unit, min = 0, max = 999, id }: { label: string; value: number | null; step: number; onChange: (n: number | null) => void; unit: string; min?: number; max?: number; id: string }) => {
  const [txt, setTxt] = useState<string | null>(null)
  const set = (n: number) => { setTxt(null); onChange(Math.min(max, Math.max(min, Math.round(n * 100) / 100))) }
  return <div class="stp"><span id={`${id}-l`}>{label}</span><div>
    <button type="button" aria-label={`Diminuir ${label.toLowerCase()}`} onClick={() => set((value ?? 0) - step)}><Minus /></button>
    <span class="stv"><input id={id} aria-labelledby={`${id}-l`} inputMode="decimal" enterkeyhint="done" autocomplete="off" value={txt ?? (value == null ? '' : num(value, 2).replace(/\./g, ''))} placeholder="–"
      onFocus={(e) => e.currentTarget.select()} onInput={(e) => { const s = e.currentTarget.value; setTxt(s); const n = parseNum(s); if (n === null) onChange(null); else if (!Number.isNaN(n) && n >= min && n <= max) onChange(n) }} onBlur={() => { const n = txt === null ? null : parseNum(txt); if (n !== null && n > max) { set(max); say(`O máximo aqui é ${num(max)} ${unit}`) } else if (n !== null && n < min) set(min); setTxt(null) }} /><em>{unit}</em></span>
    <button type="button" aria-label={`Aumentar ${label.toLowerCase()}`} onClick={() => set((value ?? 0) + step)}><Plus /></button>
  </div></div>
}

export const Empty = ({ title, children, action }: { title: string; action?: ComponentChildren } & Kids) => <div class="empty"><b>{title}</b><p>{children}</p>{action}</div>

/** Painel que sobe da base. Prende o foco e fecha com Esc, com o fundo ou com o botão voltar. */
export const SheetHost = () => {
  const ref = useRef<HTMLDivElement>(null); const from = useRef<Element | null>(null); const open = !!sheet.value
  useEffect(() => {
    if (!open) return
    from.current = document.activeElement; (ref.current?.querySelector<HTMLElement>('[data-auto]') ?? ref.current)?.focus(); document.documentElement.classList.add('lock')
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void closeSheet()
      if (e.key !== 'Tab' || !ref.current) return
      const f = [...ref.current.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]')].filter((x) => !x.hasAttribute('disabled'))
      if (!f.length) return
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === ref.current)) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); document.documentElement.classList.remove('lock'); if (from.current instanceof HTMLElement) from.current.focus({ preventScroll: true }) }
  }, [open])
  if (!sheet.value) return null
  const Body = sheet.value
  return <div class="ov" onClick={(e) => e.target === e.currentTarget && void closeSheet()}><div class="sh" ref={ref} tabIndex={-1} role="dialog" aria-modal="true"><Body /></div></div>
}
export const SheetHead = ({ title }: { title: string }) => <div class="shh"><h2>{title}</h2><IconBtn label="Fechar" onClick={() => void closeSheet()}><X /></IconBtn></div>
export const ask = (title: string, text: string, action: string, run: () => unknown, danger = false) => openSheet(() => <>
  <SheetHead title={title} /><p class="tx">{text}</p>
  <div class="row2"><Btn kind="soft" onClick={() => void closeSheet()}>Cancelar</Btn><Btn kind={danger ? 'danger' : 'main'} onClick={() => void closeSheet().then(run)}>{action}</Btn></div></>)

export const ToastHost = () => {
  const t = toast.value
  useEffect(() => { if (!t) return; const id = setTimeout(() => { if (toast.value === t) toast.value = null }, t.undo ? 6000 : 3500); return () => clearTimeout(id) }, [t])
  return <div class="tst" role="status" aria-live="polite">{t && <div key={t.id}><span>{t.text}</span>{t.undo && <button type="button" onClick={() => { t.undo!(); toast.value = null }}>{t.label ?? 'Desfazer'}</button>}</div>}</div>
}
export const Tick = () => <span class="tick"><Check /></span>
