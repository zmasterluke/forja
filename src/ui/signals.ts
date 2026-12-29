import { settings } from '../lib/store'

let ctx: AudioContext | null = null
/** Precisa ser chamado dentro de um toque, por exigência do navegador. */
export const unlockAudio = () => { try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume() } catch { /* sem áudio */ } }
const tone = (f: number, at: number, len: number) => {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
  o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len)
}
export const cue = (kind: 'fim' | 'tique' | 'troca') => {
  if (settings.value.sound) { if (kind === 'fim') { tone(660, 0, 0.18); tone(880, 0.2, 0.32) } else if (kind === 'troca') tone(740, 0, 0.25); else tone(520, 0, 0.08) }
  if (settings.value.vibrate) try { navigator.vibrate?.(kind === 'fim' ? [180, 80, 180] : kind === 'troca' ? 160 : 40) } catch { /* sem vibração */ }
}

let lock: WakeLockSentinel | null = null, want = false
const grab = async () => { if (want && settings.value.awake && document.visibilityState === 'visible') try { lock = await navigator.wakeLock?.request('screen') ?? null } catch { /* bateria fraca */ } }
export const keepAwake = (on: boolean) => { want = on; if (on) void grab(); else { void lock?.release().catch(() => undefined); lock = null } }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void grab())
