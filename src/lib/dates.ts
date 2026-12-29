/** Datas civis locais em YYYY-MM-DD. Nunca usa UTC, para o dia não virar às 21h no Brasil. */
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)
export const weekday = (s: string) => parse(s).getDay()
/** Segunda-feira da semana. */
export const weekStart = (s: string) => addDays(s, -((weekday(s) + 6) % 7))
export const weekDays = (s: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(s), i))
export const monthKey = (s: string) => s.slice(0, 7)

export const DAY = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const DAY3 = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat('pt-BR', o); return (s: string) => x.format(parse(s)).replace(/\.(?= |$)/g, '') }
export const fmtShort = f({ day: 'numeric', month: 'short' })
export const fmtLong = f({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtFull = f({ day: 'numeric', month: 'short', year: 'numeric' })
export const fmtMonth = f({ month: 'long', year: 'numeric' })
export const relative = (s: string, today = iso()) => {
  const d = diffDays(today, s)
  return d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : d === -1 ? 'Ontem' : fmtShort(s)
}
export const clock = (sec: number) => {
  const t = Math.max(0, Math.round(sec)); const h = Math.floor(t / 3600)
  return h ? `${h}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}` : `${Math.floor(t / 60)}:${pad(t % 60)}`
}
