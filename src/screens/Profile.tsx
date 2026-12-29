import { useEffect, useState } from 'preact/hooks'
import { Award, CalendarDays, Camera, ChevronRight, Download, Dumbbell, Flame, HeartPulse, Lock, Scale, Sparkles, Trophy, Upload, Utensils } from 'lucide-preact'
import { exportAll, importAll, validateBackup, wipe } from '../lib/db'
import { num, suggestGoals } from '../lib/calc'
import { diffDays, fmtFull, fmtShort, iso } from '../lib/dates'
import { askPersist, currentHeight, currentWeight, game, photos, profile, saveProfile, saveSettings, say, settings, today } from '../lib/store'
import { xpForLevel } from '../lib/game'
import type { Backup } from '../lib/types'
import { Bar, Btn, Card, Head, NumField, Page, Ring, SheetHead, Switch, TextField, ask } from '../ui/bits'
import { closeSheet, href, openSheet } from '../ui/nav'
import { canInstall, install, installed } from '../lib/pwa'

const deliver = (text: string, name: string) => {
  const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a')
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30_000)
}
const backup = async (withPhotos: boolean) => {
  try { deliver(JSON.stringify(await exportAll(withPhotos)), `forja-backup-${iso()}.json`); await saveSettings({ lastBackup: Date.now() }); await closeSheet(); say('Backup criado. Guarde uma cópia fora do celular.') } catch (e) { console.error(e); say('Não consegui criar o backup. Tente sem as fotos.') }
}
const KEYS: [string, string][] = [['sessions', 'treinos'], ['cardio', 'sessões de cardio'], ['measures', 'medidas'], ['meals', 'refeições'], ['photos', 'fotos']]
export const pickBackup = () => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json'
  i.onchange = async () => { const f = i.files?.[0]; if (!f) return; try { let raw: unknown; try { raw = JSON.parse(await f.text()) } catch { throw new Error('Este arquivo não é um backup do Forja.') } const b = validateBackup(raw); void openSheet(() => <Restore b={b} />) } catch (e) { say(e instanceof Error ? e.message : 'Não consegui ler o arquivo.') } }
  i.click()
}
const Restore = ({ b }: { b: Backup }) => {
  const [busy, setBusy] = useState(false), run = async (m: 'substituir' | 'juntar') => { setBusy(true); try { await importAll(b, m); history.replaceState(null, '', '#inicio'); location.reload() } catch (e) { console.error(e); setBusy(false); say('A importação falhou e nada foi alterado.') } }
  return <><SheetHead title="Restaurar backup" /><p class="tx">Criado em {fmtFull(iso(new Date(b.exportedAt)))}. Contém {KEYS.filter(([k]) => b.data[k]?.length).map(([k, n]) => `${b.data[k].length} ${n}`).join(', ') || 'apenas o perfil'}.</p>
    <Btn wide disabled={busy} onClick={() => void run('substituir')}>Substituir tudo neste aparelho</Btn>{profile.value && <Btn wide kind="soft" disabled={busy} onClick={() => void run('juntar')}>Juntar com o que já existe</Btn>}
    <p class="fine">Substituir apaga os registros atuais. Fotos só são trocadas se o backup tiver fotos. Juntar mantém seu perfil e seus ajustes.</p></>
}
const openExport = () => openSheet(() => <><SheetHead title="Exportar backup" /><p class="tx">Gera um arquivo com treinos, medidas, refeições e ajustes. Ele não tem senha: guarde em um lugar só seu.</p><Btn wide onClick={() => void backup(false)}><Download />Sem fotos</Btn>{photos.value.length > 0 && <Btn wide kind="soft" onClick={() => void backup(true)}><Camera />Com {photos.value.length} {photos.value.length === 1 ? 'foto' : 'fotos'}</Btn>}</>)

export const ProfilePage = () => {
  const p = profile.value!, s = settings.value, g = game.value, [safe, setSafe] = useState<boolean | null>(null)
  useEffect(() => { void askPersist().then(setSafe) }, [])
  const days = s.lastBackup ? diffDays(iso(new Date(s.lastBackup)), today.value) : null
  return <Page title={p.name} sub={`${p.age} anos · ${num(currentHeight.value)} cm · ${num(currentWeight.value)} kg`} action={<Btn kind="soft" onClick={() => openSheet(() => <EditProfile />)}>Editar</Btn>}>
    <a class="card lvc" href={href('conquistas')}><Ring v={g.level.progress} size={76} label="Progresso do nível"><b class="lg">{g.level.n}</b></Ring><span><b>{g.level.name}</b><small>{num(g.xp)} XP · faltam {num(g.level.left)}</small><small>Conquistas: {g.achievements.filter((a) => a.done).length} de {g.achievements.length}</small></span><ChevronRight /></a>
    {canInstall.value && <Btn wide onClick={() => void install()}><Download />Instalar na tela inicial</Btn>}
    {!installed() && !canInstall.value && <p class="note">Para instalar: abra o menu do Chrome e toque em "Adicionar à tela inicial".</p>}
    <Head title="Metas" /><div class="list"><a href={href('metas')}><span><b>Peso, nutrição e mês</b><small>{num(p.goalWeight)} kg · {num(s.kcalGoal)} kcal · {num(s.proteinGoal)} g de proteína</small></span><ChevronRight /></a></div>
    <Head title="Estação Gallant Elite X" /><Card><NumField id="s-placa" label="Diferença entre um pino e o seguinte" unit="kg" min={0.5} max={20} value={s.plate} onChange={(n) => { if (n) void saveSettings({ plate: n }) }} hint="A ficha não informa o peso de cada placa. Confira na torre: esse valor define as sugestões de aumento." />
      <Switch label="Tenho alça individual" hint="Libera puxada, rosca e tríceps com um braço" on={s.hasHandle} onChange={(b) => void saveSettings({ hasHandle: b })} /><p class="fine">A torre vai até 65 kg. O peso do pino é uma referência: as polias podem mudar a força que chega à mão.</p></Card>
    <Head title="Treino" /><Card><Switch label="Fase de adaptação" hint="Até 2 séries por exercício nas duas primeiras semanas" on={s.adapt} onChange={(b) => void saveSettings({ adapt: b })} /><Switch label="Som do cronômetro" on={s.sound} onChange={(b) => void saveSettings({ sound: b })} /><Switch label="Vibração" on={s.vibrate} onChange={(b) => void saveSettings({ vibrate: b })} /><Switch label="Manter a tela ligada no treino" on={s.awake} onChange={(b) => void saveSettings({ awake: b })} /></Card>
    <Head title="Seus dados" /><Card><p class="tx">{days === null ? 'Você ainda não fez nenhum backup.' : days === 0 ? 'Último backup: hoje.' : `Último backup: há ${days} ${days === 1 ? 'dia' : 'dias'}.`} Limpar os dados do navegador ou trocar de celular apaga tudo que não estiver em um backup.</p>
      <div class="row2"><Btn onClick={openExport}><Download />Exportar</Btn><Btn kind="soft" onClick={pickBackup}><Upload />Importar</Btn></div>
      {safe !== null && <p class="fine">{safe ? 'O navegador confirmou o armazenamento permanente.' : 'O navegador ainda não garantiu o armazenamento permanente. Instalar o app ajuda. Faça backup toda semana.'}</p>}
      <Btn wide kind="ghost" onClick={() => ask('Apagar todos os dados?', 'Treinos, medidas, fotos e refeições serão apagados deste aparelho. Isso não pode ser desfeito.', 'Apagar tudo', async () => { await wipe(); location.hash = ''; location.reload() }, true)}>Apagar todos os dados</Btn></Card>
    <Head title="Sobre as informações" /><Card><p class="tx">Exercícios da estação: guia oficial e ficha da Gallant para a Elite X 65 kg (GEM65H27A-PT). Alimentos: TACO 4ª edição, NEPA/UNICAMP, com medidas caseiras do IBGE. Calorias do cardio: Compendium of Physical Activities 2024.</p><p class="tx">As sugestões são orientativas e não substituem um profissional. Pare se sentir dor e procure avaliação médica antes de começar se tiver alguma condição de saúde.</p></Card>
  </Page>
}
const EditProfile = () => {
  const p = profile.value!, [v, setV] = useState({ ...p }), ok = !!v.name.trim() && ![v.age, v.height, v.startWeight].some((x) => x == null || Number.isNaN(x)), n = (k: 'age' | 'height' | 'startWeight') => (x: number | null) => setV((o) => ({ ...o, [k]: x ?? NaN }))
  return <><SheetHead title="Editar perfil" /><TextField id="e-n" label="Nome" value={v.name} max={40} onChange={(name) => setV((o) => ({ ...o, name }))} /><div class="g2"><NumField id="e-a" label="Idade" unit="anos" int min={14} max={99} value={v.age} onChange={n('age')} /><NumField id="e-h" label="Altura" unit="cm" min={120} max={230} value={v.height} onChange={n('height')} /><NumField id="e-w" label="Peso inicial" unit="kg" min={30} max={250} value={v.startWeight} onChange={n('startWeight')} /></div><Btn wide disabled={!ok} onClick={() => void saveProfile({ ...v, name: v.name.trim() }).then(closeSheet)}>Salvar</Btn></>
}
export const Goals = () => {
  const p = profile.value!, s = settings.value, g = suggestGoals(currentWeight.value, currentHeight.value, p.age), int = (f: (n: number) => void) => (n: number | null) => { if (n !== null && !Number.isNaN(n)) f(n) }
  return <Page title="Metas" sub="Salvas ao editar" onBack="perfil">
    <Card><Head title="Peso" /><NumField id="g-p" label="Meta de peso" unit="kg" min={30} max={250} value={p.goalWeight} onChange={int((goalWeight) => void saveProfile({ ...profile.value!, goalWeight }))} hint="Ganhar de 0,25 a 0,5% do peso por semana costuma favorecer músculo em vez de gordura." /></Card>
    <Card><Head title="Nutrição diária" /><div class="g2"><NumField id="g-k" label="Calorias" unit="kcal" int min={1000} max={8000} value={s.kcalGoal} onChange={int((kcalGoal) => void saveSettings({ kcalGoal }))} /><NumField id="g-pr" label="Proteína" unit="g" int min={20} max={400} value={s.proteinGoal} onChange={int((proteinGoal) => void saveSettings({ proteinGoal }))} /></div>
      <p class="fine">Estimativa para hoje: {num(g.kcal)} kcal e {g.protein} g. Conta: Mifflin-St Jeor × 1,55 + 350 kcal, e 2 g de proteína por kg. Se o peso ficar parado por 2 semanas, some 150 a 200 kcal.</p>
      {(g.kcal !== s.kcalGoal || g.protein !== s.proteinGoal) && <Btn wide kind="soft" onClick={() => void saveSettings({ kcalGoal: g.kcal, proteinGoal: g.protein })}>Usar a estimativa</Btn>}</Card>
    <Card><Head title="Treino" /><div class="g2"><NumField id="g-w" label="Treinos por semana" int min={1} max={7} value={s.weeklyGoal} onChange={int((weeklyGoal) => void saveSettings({ weeklyGoal }))} />{([['treinos', 'Treinos no mês'], ['cardio', 'Cardio no mês'], ['pesagens', 'Pesagens no mês']] as const).map(([k, n]) => <NumField id={`g-${k}`} label={n} int min={1} max={31} value={s.monthly[k]} onChange={int((v) => void saveSettings({ monthly: { ...settings.value.monthly, [k]: v } }))} />)}</div><p class="fine">Comece com uma meta que você cumpre até em semana ruim.</p></Card>
  </Page>
}
const ICON: Record<string, typeof Award> = { spark: Sparkles, week: CalendarDays, trophy: Trophy, scale: Scale, dumbbell: Dumbbell, heart: HeartPulse, calendar: CalendarDays, flame: Flame, camera: Camera, food: Utensils }
export const Achievements = () => {
  const g = game.value
  return <Page title="Nível e conquistas" onBack="perfil"><Card cls="lvh"><Ring v={g.level.progress} size={132} label="Progresso do nível"><b class="xl">{g.level.n}</b></Ring><h2>{g.level.name}</h2><p class="tx">{num(g.xp - xpForLevel(g.level.n))} de {num(g.level.to - g.level.from)} XP neste nível</p></Card>
    <Card><Head title="Como ganhar XP" /><ul class="cmp"><li><span>Treino completo</span><b>100 + 5 por série</b></li><li><span>Treino curto</span><b>70 + 5 por série</b></li><li><span>Recorde pessoal</span><b>25 cada</b></li><li><span>Cardio</span><b>40 + 3 por minuto</b></li><li><span>Desafio semanal</span><b>150</b></li><li><span>Metas do mês</span><b>300</b></li></ul><p class="fine">Descansar ou perder um dia nunca tira XP.</p></Card>
    <Head title="Conquistas" /><div class="ach">{[...g.achievements].sort((a, b) => Number(b.done) - Number(a.done)).map((a) => { const I = ICON[a.icon] ?? Award; return <div class={a.done ? 'on' : ''}><i>{a.done ? <I /> : <Lock />}</i><b>{a.name}</b><small>{a.about}</small>{a.done ? <small class="ok">+{a.xp} XP{a.on ? `, ${fmtShort(a.on)}` : ''}</small> : <><Bar v={a.now / a.target} label={a.name} /><small>{num(Math.min(a.now, a.target))} de {num(a.target)}</small></>}</div> })}</div></Page>
}
