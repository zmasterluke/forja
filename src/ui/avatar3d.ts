import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three'
import { deform, parseModel, solve, type Model, type Part, type Rig, type Shape } from '../lib/avatar'

const skin = new Color('#b98a6e'), hair = new Color('#1d1512'), cloth = new Color('#2b2727'), stripe = new Color('#9a2c18'), mix = new Color()
let model: Promise<Model> | null = null
const getModel = () => (model ??= fetch('avatar.bin').then(async r => { if (!r.ok) throw new Error('avatar.bin'); return parseModel(await r.arrayBuffer()) }).catch(e => { model = null; throw e }))

/** Normais por vértice sem alocar nada; o shader normaliza. */
function normals(p: Float32Array, ix: Uint16Array, n: Float32Array) {
  n.fill(0)
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i]! * 3, b = ix[i + 1]! * 3, c = ix[i + 2]! * 3, ax = p[a]!, ay = p[a + 1]!, az = p[a + 2]!
    const ux = p[b]! - ax, uy = p[b + 1]! - ay, uz = p[b + 2]! - az, vx = p[c]! - ax, vy = p[c + 1]! - ay, vz = p[c + 2]! - az
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    n[a]! += x; n[a + 1]! += y; n[a + 2]! += z; n[b]! += x; n[b + 1]! += y; n[b + 2]! += z; n[c]! += x; n[c + 1]! += y; n[c + 2]! += z
  }
}

class Figure3 {
  group = new Group(); rig?: Rig; m: Model; parts: { src: Part; geo: BufferGeometry; pos: BufferAttribute; nor: BufferAttribute }[] = []
  constructor(m: Model, shadow: MeshBasicMaterial) {
    this.m = m
    for (const src of [m.body, m.shorts]) {
      const geo = new BufferGeometry(), n = src.arm.length, pos = new BufferAttribute(new Float32Array(n * 3), 3), nor = new BufferAttribute(new Float32Array(n * 3), 3), col = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) (src === m.body ? mix.lerpColors(skin, hair, src.tone[i]! / 255) : mix.lerpColors(cloth, stripe, Math.min(1, Math.max(0, src.pos[i * 3 + 1]! - 93.4)))).toArray(col, i * 3)
      geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('color', new BufferAttribute(col, 3)); geo.setIndex(new BufferAttribute(src.index, 1))
      const mesh = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: src === m.body ? 0.62 : 0.92 })); mesh.frustumCulled = false
      this.group.add(mesh); this.parts.push({ src, geo, pos, nor })
    }
    const floor = new Mesh(new PlaneGeometry(95, 70), shadow); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.1; this.group.add(floor)
  }
  /** Durante o arraste parte da solução anterior; `exact` refaz tudo com precisão total. */
  shape(s: Shape, exact: boolean) {
    this.rig = solve(this.m, s, exact ? undefined : this.rig, exact || !this.rig ? 7 : 2)
    for (const p of this.parts) { deform(p.src, this.rig, p.pos.array as Float32Array); p.pos.needsUpdate = true; normals(p.pos.array as Float32Array, p.src.index, p.nor.array as Float32Array); p.nor.needsUpdate = true }
  }
  dispose() { for (const p of this.parts) p.geo.dispose() }
}

export interface Viewer { show(a: Shape, b: Shape | null): void; face(angle: number): void; spin(on: boolean): void; dispose(): void }

/** Monta a cena no canvas. Só redesenha quando algo muda, para não gastar bateria. */
export async function createViewer(canvas: HTMLCanvasElement, onAngle: (deg: number) => void, onUser: () => void): Promise<Viewer> {
  const m = await getModel()
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true }); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.15
  gl.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new Scene(), cam = new PerspectiveCamera(20, 1, 50, 3000)
  scene.add(new HemisphereLight('#fff3ea', '#3a2a24', 1.1))
  for (const [c, i, x, y, z] of [['#fff1e4', 2.6, -180, 260, 240], ['#ffd9c8', 0.7, 260, 120, 160], ['#ff6a4a', 2.2, 160, 200, -260]] as const) { const l = new DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l) }
  const sc = document.createElement('canvas'); sc.width = sc.height = 128
  const g = sc.getContext('2d')!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
  const shadow = new MeshBasicMaterial({ map: new CanvasTexture(sc), transparent: true, depthWrite: false })

  const a = new Figure3(m, shadow); let b: Figure3 | null = null
  scene.add(a.group)
  let angle = 0.45, target: number | null = null, spinning = false, zoom = 1, panY = 0, raf = 0, last = 0, dead = false
  let want: { a: Shape; b: Shape | null } | null = null, had: { a: Shape | null; b: Shape | null } = { a: null, b: null }, settle = 0, lastDeg = NaN, tall = 175

  const frame = (t: number) => {
    raf = 0; if (dead) return
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t
    if (want) {
      if (want.a !== had.a) a.shape(want.a, false)
      if (want.b) { if (!b) { b = new Figure3(m, shadow); scene.add(b.group) } if (want.b !== had.b) b.shape(want.b, false); b.group.visible = true } else if (b) b.group.visible = false
      had = want; tall = Math.max(want.a.altura, want.b?.altura ?? 0); want = null
      clearTimeout(settle); settle = setTimeout(() => { if (had.a) a.shape(had.a, true); if (had.b) b?.shape(had.b, true); ask() }, 160) as unknown as number
    }
    if (spinning) angle += dt * 0.7
    else if (target !== null) { const d = target - angle; if (Math.abs(d) < 0.004) { angle = target; target = null } else angle += d * Math.min(1, dt * 9) }
    const two = !!had.b, half = two ? 46 : 0
    a.group.rotation.y = angle; a.group.position.x = -half; if (b) { b.group.rotation.y = angle; b.group.position.x = half }
    const h = Math.max(190, tall * 1.09), w = two ? 185 : 100, tan = Math.tan((cam.fov * Math.PI) / 360), fit = Math.max(h / 2 / tan, w / 2 / tan / cam.aspect), dist = fit / zoom
    const room = (h / 2) * (1 - 1 / zoom); panY = Math.max(-room, Math.min(room, panY))
    const cy = h / 2 - 8 + panY; cam.position.set(0, cy + 6, dist); cam.lookAt(0, cy, 0)
    gl.render(scene, cam)
    const deg = ((Math.round((angle * 180) / Math.PI) % 360) + 360) % 360; if (deg !== lastDeg) { lastDeg = deg; onAngle(deg) }
    if (spinning || target !== null) ask(); else last = 0
  }
  const ask = () => { if (!raf && !dead) raf = requestAnimationFrame(frame) }
  const size = () => { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); ask() }
  const ro = new ResizeObserver(size); ro.observe(canvas)

  // Um dedo gira; dois dedos ou a roda aproximam; com zoom, arrastar na vertical percorre o corpo.
  const pts = new Map<number, [number, number]>(); let gap = 0
  const setZoom = (z: number) => { zoom = Math.max(1, Math.min(4, z)); canvas.style.touchAction = zoom > 1.01 ? 'none' : 'pan-y'; ask() }
  const spread = () => { const [p, q] = [...pts.values()]; return Math.hypot(p![0] - q![0], p![1] - q![1]) }
  const down = (e: PointerEvent) => { pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (pts.size === 2) gap = spread(); target = null; spinning = false; onUser() }
  const move = (e: PointerEvent) => {
    const p = pts.get(e.pointerId); if (!p) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.size === 2) { const s = spread(); if (gap) setZoom((zoom * s) / gap); gap = s } else { angle += dx * 0.011; if (zoom > 1.01) panY += (dy * 205) / canvas.clientHeight / zoom }
    ask()
  }
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); gap = 0 }
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey && zoom <= 1.01 && e.deltaY > 0) return; e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * 0.0015)) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { angle += e.key === 'ArrowRight' ? 0.2 : -0.2; target = null; spinning = false; onUser(); ask() }
    else if (e.key === '+' || e.key === '=') setZoom(zoom * 1.25); else if (e.key === '-') setZoom(zoom / 1.25); else return
    e.preventDefault()
  }
  const lost = (e: Event) => e.preventDefault()
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('keydown', key); canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', ask)
  setZoom(1); size()
  return {
    show(x, y) { want = { a: x, b: y }; ask() },
    face(d) { spinning = false; setZoom(1); panY = 0; const full = Math.PI * 2; target = d + Math.round((angle - d) / full) * full; ask() },
    spin(on) { spinning = on; target = null; ask() },
    dispose() { dead = true; cancelAnimationFrame(raf); clearTimeout(settle); ro.disconnect(); a.dispose(); b?.dispose(); shadow.map?.dispose(); shadow.dispose(); gl.dispose(); gl.forceContextLoss() },
  }
}
