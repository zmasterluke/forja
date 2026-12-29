import './styles.css'
import { Component, render, type ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { Dumbbell, Flame, HeartPulse, House, TrendingUp, UserRound } from 'lucide-preact'
import { active, failed, fresh, load, profile, ready, say, today } from './lib/store'
import { ACHIEVEMENTS } from './lib/game'
import { iso } from './lib/dates'
import { startPwa } from './lib/pwa'
import { SheetHost, ToastHost, Btn } from './ui/bits'
import { go, href, route } from './ui/nav'
import { Onboarding } from './screens/Onboarding'
import { Home } from './screens/Home'
import { Day, EditRoutine, ExercisePage, Organize, Prepare, Workouts } from './screens/Workouts'
import { Player, Summary, useNow } from './screens/Player'
import { Cardio, Mover } from './screens/Cardio'
import { Progress } from './screens/Progress'
import { Foods, Nutrition } from './screens/Nutrition'
import { Achievements, Goals, ProfilePage } from './screens/Profile'
import { clock } from './lib/dates'

const VIEWS: Record<string, [() => ComponentChildren, string]> = {
  inicio: [Home, 'inicio'], treinos: [Workouts, 'treinos'], dia: [Day, 'treinos'], organizar: [Organize, 'treinos'], preparar: [Prepare, 'treinos'], editar: [EditRoutine, 'treinos'], exercicio: [ExercisePage, 'treinos'],
  treino: [Player, ''], resumo: [Summary, 'evolucao'], cardio: [Cardio, 'cardio'], mover: [Mover, ''], evolucao: [Progress, 'evolucao'], nutricao: [Nutrition, 'inicio'], alimentos: [Foods, 'inicio'],
  perfil: [ProfilePage, 'perfil'], metas: [Goals, 'perfil'], conquistas: [Achievements, 'perfil'],
}
const TABS = [['inicio', 'Início', House], ['treinos', 'Treinos', Dumbbell], ['cardio', 'Cardio', HeartPulse], ['evolucao', 'Evolução', TrendingUp], ['perfil', 'Perfil', UserRound]] as const

const Resume = () => { const a = active.value!; const now = useNow(1000); return <a class="resume" href={href('treino')}><Flame /><span><b>{a.name}</b><small>{a.rest && a.rest.until > now ? `Descanso ${clock((a.rest.until - now) / 1000)}` : clock((now - a.start) / 1000)}</small></span><em>Continuar</em></a> }

class Safe extends Component<{ children: ComponentChildren }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() { return this.state.bad ? <main class="page"><h1>Esta tela travou</h1><p class="tx">Seus registros continuam salvos.</p><Btn onClick={() => { this.setState({ bad: false }); void go('inicio', '', true) }}>Voltar ao início</Btn></main> : this.props.children }
}
const App = () => {
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') today.value = iso() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  const news = fresh.value, name = route.value.name
  // Fora do resumo do treino, a conquista aparece como aviso.
  useEffect(() => { if (news.length && name !== 'resumo' && name !== 'treino') { say(`Conquista: ${news.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!.name).join(', ')}`); fresh.value = [] } }, [news, name])
  if (failed.value) return <main class="page"><h1>Não foi possível abrir</h1><p class="tx">{failed.value}</p><Btn onClick={() => location.reload()}>Tentar de novo</Btn></main>
  if (!ready.value) return <main class="boot" aria-label="Carregando"><Flame /></main>
  if (!profile.value) return <><Onboarding /><SheetHost /><ToastHost /></>
  const [View, tab] = VIEWS[name] ?? VIEWS.inicio, full = !tab
  return <div class={`app ${full ? 'full' : ''}`}>
    {!full && <nav class="nav" aria-label="Principal"><div class="brand"><Flame /><b>Forja</b></div>{TABS.map(([id, n, I]) => <a href={href(id)} aria-current={tab === id ? 'page' : undefined}><I /><span>{n}</span></a>)}</nav>}
    <Safe key={`${name}/${['preparar', 'editar', 'mover', 'exercicio', 'dia', 'resumo'].includes(name) ? route.value.param : ''}`}><View /></Safe>
    {!full && active.value && name !== 'inicio' && <Resume />}<SheetHost /><ToastHost /></div>
}
// Teclado aberto: some com a barra inferior para sobrar tela. "Concluído" no teclado fecha o campo.
{
  const typing = (e: EventTarget | null) => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !['checkbox', 'file', 'date'].includes(e.type))
  let tall = innerHeight, wide = innerWidth
  const fit = () => { if (innerWidth !== wide) { wide = innerWidth; tall = innerHeight } tall = Math.max(tall, innerHeight); const open = typing(document.activeElement) && innerHeight < tall * 0.78, was = document.documentElement.classList.toggle('kb', open); if (was) document.activeElement!.scrollIntoView({ block: 'center' }) }
  addEventListener('resize', fit); addEventListener('focusout', () => setTimeout(fit))
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && typing(e.target)) e.target.blur() })
}
startPwa()
void load().then(() => render(<App />, document.getElementById('app')!))
