import { signal } from '@preact/signals'
import { say } from './store'

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let saved: Prompt | null = null
export const canInstall = signal(false)
export const installed = () => matchMedia('(display-mode: standalone)').matches
export const install = async () => { if (!saved) return; await saved.prompt(); await saved.userChoice; saved = null; canInstall.value = false }

export const startPwa = () => {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as Prompt; canInstall.value = true })
  addEventListener('appinstalled', () => { canInstall.value = false })
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('./sw.js').then((r) => {
    const offer = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) say('Há uma versão nova do app', () => w.postMessage('atualizar'), 'Atualizar') }
    offer(r.waiting)
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w) }) })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void r.update().catch(() => undefined) })
  }).catch((e: unknown) => console.warn('Sem modo offline:', e))
  let had = !!navigator.serviceWorker.controller
  // O treino em andamento está salvo no banco, então recarregar é seguro.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true })
}
