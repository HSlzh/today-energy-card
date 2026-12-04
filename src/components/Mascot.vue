<script setup>
// 幽灵少女「小幽」——代码骨骼 + Verlet 物理 + 2.5D 镜头
// 不再换图：所有姿势都由关节约束连续演算，可抓手 / 抓脚 / 抓身体拖拽
import { ref, onMounted, onUnmounted, watch } from 'vue'

const props = defineProps({
  happy: { type: Boolean, default: false },
  bubble: { type: String, default: '' },
  hasTasks: { type: Boolean, default: false },
})
const emit = defineEmits(['poke', 'say'])

const root = ref(null)
const bubbleRef = ref(null)
const vw = ref(window.innerWidth)
const vh = ref(window.innerHeight)
const face = ref('calm')   // calm | panic | happy
const blink = ref(false)

// ===== 骨骼静止姿势（单位：局部坐标，原点在骨盆，y 向下） =====
const U = 1.15
const REST = {
  pelvis: [0, 0],
  chest: [0, -32],
  neck: [0, -46],
  head: [0, -76],
  shoulderL: [-17, -37],
  shoulderR: [17, -37],
  elbowL: [-33, -20],
  elbowR: [33, -20],
  handL: [-44, -2],
  handR: [44, -2],
  hipL: [-8, 3],
  hipR: [8, 3],
  kneeL: [-11, 33],
  kneeR: [11, 33],
  footL: [-13, 63],
  footR: [13, 63],
}
const ORDER = Object.keys(REST)
const PAIRS = [
  ['pelvis', 'chest', 1], ['chest', 'neck', 1], ['neck', 'head', 1],
  ['chest', 'shoulderL', 0.9], ['chest', 'shoulderR', 0.9], ['shoulderL', 'shoulderR', 0.9],
  ['shoulderL', 'elbowL', 1], ['elbowL', 'handL', 1],
  ['shoulderR', 'elbowR', 1], ['elbowR', 'handR', 1],
  ['pelvis', 'hipL', 0.9], ['pelvis', 'hipR', 0.9], ['hipL', 'hipR', 0.9],
  ['hipL', 'kneeL', 1], ['kneeL', 'footL', 1],
  ['hipR', 'kneeR', 1], ['kneeR', 'footR', 1],
  ['shoulderL', 'hipL', 0.6], ['shoulderR', 'hipR', 0.6],
  ['neck', 'pelvis', 0.55],
  ['head', 'shoulderL', 0.22], ['head', 'shoulderR', 0.22],
]
const PART_PIN = {
  handL: 'handL', handR: 'handR',
  footL: 'footL', footR: 'footR',
  head: 'head', body: 'pelvis',
  armL: 'elbowL', armR: 'elbowR',
  legL: 'kneeL', legR: 'kneeR',
}

const lenUpper = Math.hypot(16, 17) * U
const lenFore = Math.hypot(11, 18) * U
const lenThigh = Math.hypot(3, 30) * U
const lenShin = Math.hypot(2, 30) * U

// ===== 运行状态（非响应式，逐帧更新） =====
const HOME_KEY = 'today-energy-card-pet-v2'
const state = {
  home: { x: 0, y: 0 },
  target: { x: 0, y: 0 },
  anchor: { x: 0, y: 0 },
  z: 0, zTarget: 0,
  grabbed: false, pin: null, grabPart: '',
  pinOffset: { x: 0, y: 0 },
  pointer: { x: 0, y: 0 },
  grabbedAt: 0,
  releaseUntil: 0,
  happyUntil: 0,
  waveUntil: 0,
  nextBlink: 0,
  blinkUntil: 0,
  lastTouch: 0,
  leaveWarnAt: 0,
  hairAng: 0,
  skirtAng: 0,
  skeletonReady: false,
}

let pts = {}
let cons = []
let els = {}
let raf = 0
let lastTs = 0
let timers = []

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

const mkTimers = (fn, ms) => {
  const id = setTimeout(fn, ms)
  timers.push(id)
  return id
}

const clampAnchor = (p) => ({
  x: clamp(p.x, 80, window.innerWidth - 80),
  y: clamp(p.y, 166, window.innerHeight - 110),
})

function initSkeleton() {
  pts = {}
  for (const k of ORDER) {
    const x = state.home.x + REST[k][0] * U
    const y = state.home.y + REST[k][1] * U
    pts[k] = { x, y, px: x, py: y }
  }
  cons = PAIRS.map(([a, b, s]) => ({
    a, b, s,
    len: Math.hypot(
      (REST[a][0] - REST[b][0]) * U,
      (REST[a][1] - REST[b][1]) * U
    ),
  }))
}

function baseAnchor() {
  if (props.hasTasks) {
    try {
      const raw = localStorage.getItem(HOME_KEY)
      if (raw) {
        const p = JSON.parse(raw)
        return clampAnchor(p)
      }
    } catch (e) {}
    return clampAnchor({ x: 90, y: window.innerHeight - 196 })
  }
  const ph = document.querySelector('.placeholder')
  if (ph) {
    const r = ph.getBoundingClientRect()
    return clampAnchor({ x: r.left + r.width / 2, y: r.top - 96 })
  }
  return clampAnchor({ x: window.innerWidth / 2, y: window.innerHeight * 0.44 })
}

function applyAnchor() {
  const a = baseAnchor()
  state.anchor = { ...a }
  state.target = { ...a }
  if (!state.skeletonReady) {
    state.home = { ...a }
    initSkeleton()
    state.skeletonReady = true
  }
}

function saveHome() {
  try {
    localStorage.setItem(HOME_KEY, JSON.stringify({ x: state.anchor.x, y: state.anchor.y }))
  } catch (e) {}
}

// ===== 物理步进 =====
function step(now) {
  const s = state
  s.home.x += (s.target.x - s.home.x) * 0.045
  s.home.y += (s.target.y - s.home.y) * 0.045
  s.z += (s.zTarget - s.z) * 0.05

  const t = now / 1000
  const sway = Math.sin(t * 0.8) * 0.03
  const cos = Math.cos(sway)
  const sin = Math.sin(sway)
  const bob = Math.sin(t * 1.9) * 1.8
  const breathe = Math.sin(t * 1.9) * 1.1

  const happyNow = now < s.happyUntil
  let hop = 0
  if (happyNow) {
    const prog = clamp(1 - (s.happyUntil - now) / 900, 0, 1)
    hop = Math.sin(prog * Math.PI) * 24
  }

  const tg = {}
  for (const k of ORDER) {
    const rx = REST[k][0] * U
    const ry = REST[k][1] * U
    tg[k] = {
      x: s.home.x + rx * cos - ry * sin,
      y: s.home.y + rx * sin + ry * cos + bob - hop,
    }
  }
  tg.chest.y -= breathe

  // 头部与瞳孔看向指针
  const ph = tg.head
  const pdx = s.pointer.x - ph.x
  const pdy = s.pointer.y - ph.y
  ph.x += clamp(pdx * 0.045, -7, 7)
  ph.y += clamp(pdy * 0.03, -5, 5)

  // 挥手
  if (now < s.waveUntil) {
    const w = Math.sin(t * 15)
    tg.handR = { x: s.home.x + 30 + w * 7, y: s.home.y - 62 + Math.cos(t * 15) * 5 }
    tg.elbowR = { x: s.home.x + 34, y: s.home.y - 36 }
  }

  const grabbed = s.grabbed
  const releasing = now < s.releaseUntil
  const grav = grabbed ? 0.35 : (releasing ? 0.12 : 0.03)
  const drive = grabbed ? 0 : (now < s.waveUntil ? 0.11 : (releasing ? 0.012 : 0.06))

  // 被抓住身体/头时，手脚乱蹬
  const pSpeed = Math.hypot(s.pointer.x - s.pointer.px, s.pointer.y - s.pointer.py)
  if (grabbed && (s.grabPart === 'head' || s.grabPart === 'body') && pSpeed > 1.4) {
    const amp = Math.min(4.5, pSpeed * 0.5)
    const limbs = ['handL', 'handR', 'footL', 'footR']
    for (let i = 0; i < limbs.length; i++) {
      const p = pts[limbs[i]]
      p.x += Math.sin(t * 24 + i * 1.7) * amp
      p.y += Math.cos(t * 21 + i * 2.1) * amp
    }
  }

  for (const k of ORDER) {
    const p = pts[k]
    if (grabbed && k === s.pin) continue
    const vx = (p.x - p.px) * 0.985
    const vy = (p.y - p.py) * 0.985
    p.px = p.x
    p.py = p.y
    p.x += vx
    p.y += vy + grav
    if (drive) {
      p.x += (tg[k].x - p.x) * drive
      p.y += (tg[k].y - p.y) * drive
    }
  }

  // 约束求解
  for (let iter = 0; iter < 4; iter++) {
    for (const c of cons) {
      const a = pts[c.a]
      const b = pts[c.b]
      const aPin = grabbed && c.a === s.pin
      const bPin = grabbed && c.b === s.pin
      if (aPin && bPin) continue
      let dx = b.x - a.x
      let dy = b.y - a.y
      const d = Math.hypot(dx, dy) || 0.0001
      const diff = ((d - c.len) / d) * 0.5 * c.s
      dx *= diff
      dy *= diff
      if (!aPin) { a.x += dx; a.y += dy }
      if (!bPin) { b.x -= dx; b.y -= dy }
    }
    if (grabbed && s.pin) {
      const p = pts[s.pin]
      p.px = p.x
      p.py = p.y
      p.x = s.pointer.x + s.pinOffset.x
      p.y = s.pointer.y + s.pinOffset.y
    }
  }

  s.pointer.px = s.pointer.x
  s.pointer.py = s.pointer.y

  // 表情
  if (grabbed) {
    setFace('panic')
  } else if (happyNow) {
    setFace('happy')
  } else {
    setFace('calm')
  }

  // 眨眼
  if (now > s.nextBlink) {
    blink.value = true
    s.blinkUntil = now + 110
    s.nextBlink = now + 2600 + Math.random() * 3200
  }
  if (blink.value && now > s.blinkUntil) blink.value = false
}

const setFace = (f) => { if (face.value !== f) face.value = f }

// ===== 渲染 =====
function seg(id, a, b) {
  const el = els[id]
  if (!el) return
  const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
  el.setAttribute('transform', `translate(${a.x.toFixed(2)} ${a.y.toFixed(2)}) rotate(${ang.toFixed(2)})`)
}

function render(now) {
  const p = pts
  if (!p.pelvis || !els.scale) return
  const sc = 1 / (1 + Math.max(-0.4, state.z / 520))
  els.scale.setAttribute(
    'transform',
    `translate(${p.pelvis.x.toFixed(2)} ${p.pelvis.y.toFixed(2)}) scale(${sc.toFixed(3)}) translate(${(-p.pelvis.x).toFixed(2)} ${(-p.pelvis.y).toFixed(2)})`
  )

  seg('thighL', p.hipL, p.kneeL)
  seg('thighR', p.hipR, p.kneeR)
  seg('shinL', p.kneeL, p.footL)
  seg('shinR', p.kneeR, p.footR)
  seg('armLUp', p.shoulderL, p.elbowL)
  seg('armRUp', p.shoulderR, p.elbowR)
  seg('armLLo', p.elbowL, p.handL)
  seg('armRLo', p.elbowR, p.handR)

  // 手
  for (const k of ['handL', 'handR']) {
    const el = els[k]
    if (el) el.setAttribute('transform', `translate(${p[k].x.toFixed(2)} ${p[k].y.toFixed(2)})`)
  }
  // 鞋：沿小腿方向，但保持鞋底朝前
  for (const side of ['L', 'R']) {
    const knee = p['knee' + side]
    const foot = p['foot' + side]
    const shinAng = Math.atan2(foot.y - knee.y, foot.x - knee.x)
    const el = els['shoe' + side]
    if (el) {
      el.setAttribute(
        'transform',
        `translate(${foot.x.toFixed(2)} ${foot.y.toFixed(2)}) rotate(${((shinAng - Math.PI / 2) * 180 / Math.PI).toFixed(2)})`
      )
    }
  }

  const torsoAng = Math.atan2(p.chest.x - p.pelvis.x, -(p.chest.y - p.pelvis.y))
  state.skirtAng += (torsoAng - state.skirtAng) * 0.15
  const skirtSkew = clamp((p.pelvis.x - p.pelvis.px) * -1.5, -7, 7)

  if (els.torso) {
    els.torso.setAttribute(
      'transform',
      `translate(${p.pelvis.x.toFixed(2)} ${p.pelvis.y.toFixed(2)}) rotate(${(torsoAng * 180 / Math.PI).toFixed(2)})`
    )
  }
  if (els.skirt) {
    els.skirt.setAttribute(
      'transform',
      `translate(${p.pelvis.x.toFixed(2)} ${p.pelvis.y.toFixed(2)}) rotate(${(state.skirtAng * 180 / Math.PI).toFixed(2)}) skewX(${skirtSkew.toFixed(1)})`
    )
  }
  if (els.neck) {
    els.neck.setAttribute(
      'transform',
      `translate(${p.neck.x.toFixed(2)} ${p.neck.y.toFixed(2)}) rotate(${(torsoAng * 180 / Math.PI).toFixed(2)})`
    )
  }

  // 头部朝向 + 看向指针
  const headAng = Math.atan2(p.head.x - p.neck.x, -(p.head.y - p.neck.y))
  if (els.head) {
    els.head.setAttribute(
      'transform',
      `translate(${p.head.x.toFixed(2)} ${p.head.y.toFixed(2)}) rotate(${(headAng * 180 / Math.PI).toFixed(2)})`
    )
  }
  if (els.hair) {
    const hAng = clamp((p.head.x - p.head.px) * 1.2 + (p.neck.x - p.neck.px) * 0.8, -3.5, 3.5)
    els.hair.setAttribute('transform', `rotate(${hAng.toFixed(2)})`)
  }
  if (els.iris) {
    const dx = clamp((state.pointer.x - p.head.x) * 0.05, -1.8, 1.8)
    const dy = clamp((state.pointer.y - p.head.y) * 0.04, -1.4, 1.4)
    els.iris.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`)
  }

  // 气泡跟随头顶
  if (bubbleRef.value) {
    const bx = p.head.x
    const by = p.head.y - 46 * sc
    bubbleRef.value.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0) translate(-50%, -100%)`
  }
}

function loop(ts) {
  raf = requestAnimationFrame(loop)
  if (!lastTs) lastTs = ts
  const dt = Math.min(64, ts - lastTs)
  lastTs = ts
  const steps = Math.max(1, Math.min(4, Math.round(dt / 16.67)))
  for (let i = 0; i < steps; i++) step(performance.now())
  render(performance.now())
}

// ===== 交互 =====
const down = { active: false, moved: false, x: 0, y: 0, part: '', pin: '' }

function onPointerDown(e) {
  const hit = e.target.closest && e.target.closest('[data-part]')
  if (!hit) return
  const part = hit.getAttribute('data-part')
  const pin = PART_PIN[part]
  if (!pin || !pts[pin]) return
  e.preventDefault()
  state.lastTouch = performance.now()
  state.pointer.x = e.clientX
  state.pointer.y = e.clientY
  state.pointer.px = e.clientX
  state.pointer.py = e.clientY
  state.pinOffset.x = pts[pin].x - e.clientX
  state.pinOffset.y = pts[pin].y - e.clientY
  down.active = true
  down.moved = false
  down.x = e.clientX
  down.y = e.clientY
  down.part = part
  down.pin = pin
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(e) {
  state.pointer.x = e.clientX
  state.pointer.y = e.clientY
  if (!down.active) return
  if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
    down.moved = true
    state.grabbed = true
    state.grabPart = down.part
    state.pin = down.pin
    state.grabbedAt = performance.now()
    state.lastTouch = performance.now()
    emit('say', '哇啊——放我下来！')
  }
}

function onPointerUp() {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  if (!down.active) return
  down.active = false

  if (!down.moved) {
    // 点一下：挥手 + 打招呼
    state.waveUntil = performance.now() + 1500
    state.lastTouch = performance.now()
    emit('poke')
    return
  }

  state.grabbed = false
  state.pin = null
  state.grabPart = ''
  state.releaseUntil = performance.now() + 420
  state.lastTouch = performance.now()

  if (pts.pelvis) {
    const a = clampAnchor({ x: pts.pelvis.x, y: pts.pelvis.y })
    state.anchor = { ...a }
    state.target = { ...a }
    state.home = { ...a }
    saveHome()
  }
  mkTimers(() => emit('say', '呼…站稳了'), 520)
}

// ===== 自主动作 =====
function wander() {
  mkTimers(wander, 24000 + Math.random() * 16000)
  if (state.grabbed || document.hidden) return
  if (performance.now() - state.lastTouch < 6000) return
  const a = state.anchor
  state.target = clampAnchor({
    x: a.x + (Math.random() * 120 - 60),
    y: a.y + (Math.random() * 60 - 34),
  })
  mkTimers(() => {
    if (!state.grabbed) state.target = { ...state.anchor }
  }, 2800)
}

function peek() {
  mkTimers(peek, 65000 + Math.random() * 40000)
  if (!props.hasTasks || state.grabbed || document.hidden) return
  if (performance.now() - state.lastTouch < 8000) return
  const card = document.querySelector('.energy-card')
  if (!card) return
  const r = card.getBoundingClientRect()
  state.target = clampAnchor({ x: r.left + r.width / 2, y: r.top + r.height * 0.42 })
  state.zTarget = -150
  emit('say', '嗯…这件，现在做？')
  mkTimers(() => {
    if (!state.grabbed) {
      state.target = { ...state.anchor }
      state.zTarget = 0
    }
  }, 2400)
}

function onGlobalMove(e) {
  state.pointer.x = e.clientX
  state.pointer.y = e.clientY
  const now = performance.now()
  if (now - state.leaveWarnAt < 50000) return
  if (e.clientY > 64 || e.clientX < window.innerWidth - 170) return
  state.leaveWarnAt = now
  emit('say', '诶…要走了吗？还没做完呢')
  state.target = clampAnchor({ x: window.innerWidth - 130, y: 190 })
  mkTimers(() => {
    if (!state.grabbed) state.target = { ...state.anchor }
  }, 2400)
}

function onResize() {
  vw.value = window.innerWidth
  vh.value = window.innerHeight
  if (!state.grabbed) {
    applyAnchor()
    if (state.skeletonReady) {
      for (const k of ORDER) {
        const p = pts[k]
        const x = state.home.x + REST[k][0] * U
        const y = state.home.y + REST[k][1] * U
        p.x = x; p.y = y; p.px = x; p.py = y
      }
    }
  }
}

onMounted(() => {
  // 指针位置先给个初始值，避免瞳孔乱飘
  state.pointer.x = window.innerWidth / 2
  state.pointer.y = window.innerHeight / 2
  state.nextBlink = performance.now() + 2000
  applyAnchor()

  els = {
    scale: root.value.querySelector('#petScale'),
    torso: root.value.querySelector('#torsoG'),
    skirt: root.value.querySelector('#skirtG'),
    head: root.value.querySelector('#headG'),
    hair: root.value.querySelector('#hairSway'),
    neck: root.value.querySelector('#neckG'),
    iris: root.value.querySelector('#irisG'),
    thighL: root.value.querySelector('#thighL'),
    thighR: root.value.querySelector('#thighR'),
    shinL: root.value.querySelector('#shinL'),
    shinR: root.value.querySelector('#shinR'),
    shoeL: root.value.querySelector('#shoeL'),
    shoeR: root.value.querySelector('#shoeR'),
    armLUp: root.value.querySelector('#armLUp'),
    armRUp: root.value.querySelector('#armRUp'),
    armLLo: root.value.querySelector('#armLLo'),
    armRLo: root.value.querySelector('#armRLo'),
    handL: root.value.querySelector('#handL'),
    handR: root.value.querySelector('#handR'),
  }

  raf = requestAnimationFrame(loop)
  mkTimers(wander, 14000)
  mkTimers(peek, 75000)
  window.addEventListener('mousemove', onGlobalMove)
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  timers.forEach(clearTimeout)
  timers = []
  window.removeEventListener('mousemove', onGlobalMove)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
})

watch(() => props.happy, (v) => {
  if (v) state.happyUntil = performance.now() + 900
})

watch(() => props.hasTasks, () => {
  if (!state.grabbed) {
    applyAnchor()
    const a = state.anchor
    for (const k of ORDER) {
      if (!pts[k]) continue
      const x = a.x + REST[k][0] * U
      const y = a.y + REST[k][1] * U
      pts[k].x = x; pts[k].y = y; pts[k].px = x; pts[k].py = y
    }
    state.home = { ...state.anchor }
    state.target = { ...state.anchor }
  }
})
</script>

<template>
  <svg
    ref="root"
    class="pet-svg"
    :viewBox="`0 0 ${vw} ${vh}`"
    preserveAspectRatio="none"
    @pointerdown="onPointerDown"
  >
    <defs>
      <radialGradient id="glowGrad">
        <stop offset="0%" stop-color="#ffb9c6" stop-opacity="0.55" />
        <stop offset="55%" stop-color="#ffcfd8" stop-opacity="0.22" />
        <stop offset="100%" stop-color="#ffcfd8" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="hairGrad" x1="0" y1="0" x2="0.3" y2="1">
        <stop offset="0%" stop-color="#a99a93" />
        <stop offset="55%" stop-color="#91817a" />
        <stop offset="100%" stop-color="#7d6d67" />
      </linearGradient>
      <linearGradient id="skinGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff3ec" />
        <stop offset="100%" stop-color="#ffe3d6" />
      </linearGradient>
      <linearGradient id="dressGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3a3742" />
        <stop offset="60%" stop-color="#26242c" />
        <stop offset="100%" stop-color="#1a191f" />
      </linearGradient>
      <linearGradient id="skirtGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#302d36" />
        <stop offset="65%" stop-color="#232129" />
        <stop offset="100%" stop-color="#1b1a20" />
      </linearGradient>
      <radialGradient id="irisGrad" cx="0.4" cy="0.3" r="0.8">
        <stop offset="0%" stop-color="#f7cb74" />
        <stop offset="60%" stop-color="#e0a03a" />
        <stop offset="100%" stop-color="#b9761d" />
      </radialGradient>
    </defs>

    <g id="petScale">
      <!-- 粉色光晕 -->
      <ellipse id="glow" cx="0" cy="10" rx="88" ry="118" fill="url(#glowGrad)" />

      <!-- 腿（在裙子后面） -->
      <g id="thighL" class="hit" data-part="legL">
        <line x1="0" y1="0" :x2="lenThigh" y2="0" stroke="#ffe3d6" stroke-width="11" stroke-linecap="round" />
      </g>
      <g id="thighR" class="hit" data-part="legR">
        <line x1="0" y1="0" :x2="lenThigh" y2="0" stroke="#ffe3d6" stroke-width="11" stroke-linecap="round" />
      </g>
      <g id="shinL" class="hit" data-part="legL">
        <line x1="0" y1="0" :x2="lenShin" y2="0" stroke="#f7f2ef" stroke-width="9.5" stroke-linecap="round" />
        <line :x2="lenShin * 0.94" y1="-3.8" y2="-3.8" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.75" />
      </g>
      <g id="shinR" class="hit" data-part="legR">
        <line x1="0" y1="0" :x2="lenShin" y2="0" stroke="#f7f2ef" stroke-width="9.5" stroke-linecap="round" />
        <line :x2="lenShin * 0.94" y1="-3.8" y2="-3.8" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.75" />
      </g>

      <!-- 鞋 -->
      <g id="shoeL" class="hit" data-part="footL">
        <circle r="15" fill="rgba(0,0,0,0)" />
        <ellipse cx="4" cy="0" rx="10" ry="6" fill="#24222a" />
        <path d="M -2 -4.5 Q 4 -6 9 -4" stroke="#4a4753" stroke-width="1.6" fill="none" stroke-linecap="round" />
        <path d="M -7 -1 L -7 4" stroke="#111015" stroke-width="1.6" />
      </g>
      <g id="shoeR" class="hit" data-part="footR">
        <circle r="15" fill="rgba(0,0,0,0)" />
        <ellipse cx="4" cy="0" rx="10" ry="6" fill="#24222a" />
        <path d="M -2 -4.5 Q 4 -6 9 -4" stroke="#4a4753" stroke-width="1.6" fill="none" stroke-linecap="round" />
        <path d="M -7 -1 L -7 4" stroke="#111015" stroke-width="1.6" />
      </g>

      <!-- 裙摆 -->
      <g id="skirtG" class="hit" data-part="body">
        <path
          d="M -15 -5 C -30 10 -44 30 -48 46 Q -24 53 0 48 Q 24 53 48 46 C 44 30 30 10 15 -5 Z"
          fill="#f4ece8"
        />
        <path
          d="M -13 -5 C -26 9 -40 27 -43 41 Q -22 48 0 43 Q 22 48 43 41 C 40 27 26 9 13 -5 Z"
          fill="url(#skirtGrad)"
        />
        <path
          d="M -43 41 Q -22 48 0 43 Q 22 48 43 41"
          fill="none" stroke="#faf5f2" stroke-width="3.6"
          stroke-dasharray="0.1 7" stroke-linecap="round"
        />
        <path d="M -12 -6 L 12 -6 L 16 20 Q 0 26 -16 20 Z" fill="#fbf7f4" opacity="0.94" />
        <path d="M -16 20 Q 0 26 16 20" fill="none" stroke="#efe6e1" stroke-width="1.4" />
        <path d="M -12 -6 Q 0 -1 12 -6" fill="none" stroke="#e7dcd6" stroke-width="1.6" />
      </g>

      <!-- 上身 -->
      <g id="torsoG" class="hit" data-part="body">
        <path
          d="M -17 -33 C -22 -27 -20 -15 -13 -4 L -11 3 L 11 3 L 13 -4 C 20 -15 22 -27 17 -33 C 8 -37 -8 -37 -17 -33 Z"
          fill="url(#dressGrad)"
        />
        <path d="M -12 -4 L 12 -4 L 11 2 L -11 2 Z" fill="#17161c" />
        <path d="M -14 -31 Q 0 -25 14 -31 L 16 -25 Q 0 -18 -16 -25 Z" fill="#fdfbfa" />
        <path d="M -16 -25 Q 0 -19 16 -25" fill="none" stroke="#e9ded8" stroke-width="1.2" />
        <path d="M 0 -26 L -7 -30 L -6 -22 Z M 0 -26 L 7 -30 L 6 -22 Z" fill="#15141a" />
        <circle cx="0" cy="-26" r="1.8" fill="#15141a" />
        <path d="M -8 -17 L 8 -17 L 10 -3 L -10 -3 Z" fill="#fbf7f4" opacity="0.9" />
      </g>

      <!-- 手臂 -->
      <g id="armLUp" class="hit" data-part="armL">
        <line x1="0" y1="0" :x2="lenUpper" y2="0" stroke="#2b2831" stroke-width="8.5" stroke-linecap="round" />
        <circle cx="0" cy="0" r="7.6" fill="#35313c" />
      </g>
      <g id="armRUp" class="hit" data-part="armR">
        <line x1="0" y1="0" :x2="lenUpper" y2="0" stroke="#2b2831" stroke-width="8.5" stroke-linecap="round" />
        <circle cx="0" cy="0" r="7.6" fill="#35313c" />
      </g>
      <g id="armLLo" class="hit" data-part="armL">
        <line x1="0" y1="0" :x2="lenFore" y2="0" stroke="#2b2831" stroke-width="7" stroke-linecap="round" />
        <line :x2="lenFore * 0.26" y1="0" y2="0" stroke="#fdfbfa" stroke-width="8" stroke-linecap="round" />
      </g>
      <g id="armRLo" class="hit" data-part="armR">
        <line x1="0" y1="0" :x2="lenFore" y2="0" stroke="#2b2831" stroke-width="7" stroke-linecap="round" />
        <line :x2="lenFore * 0.26" y1="0" y2="0" stroke="#fdfbfa" stroke-width="8" stroke-linecap="round" />
      </g>
      <g id="handL" class="hit" data-part="handL">
        <circle r="13" fill="rgba(0,0,0,0)" />
        <circle r="5.2" fill="#ffe3d6" stroke="#f3cdbd" stroke-width="0.8" />
      </g>
      <g id="handR" class="hit" data-part="handR">
        <circle r="13" fill="rgba(0,0,0,0)" />
        <circle r="5.2" fill="#ffe3d6" stroke="#f3cdbd" stroke-width="0.8" />
      </g>

      <!-- 脖子 -->
      <g id="neckG">
        <ellipse cx="0" cy="2" rx="7" ry="7" fill="#ffe3d6" />
      </g>

      <!-- 头 -->
      <g id="headG" class="hit" data-part="head">
        <!-- 后发 -->
        <path
          d="M -34 -8 C -41 10 -34 32 -20 44 L 20 44 C 34 32 41 10 34 -8 C 28 -34 8 -45 -6 -43 C -22 -41 -29 -28 -34 -8 Z"
          fill="url(#hairGrad)"
        />
        <g id="hairSway">
          <!-- 侧发 -->
          <path d="M -31 -14 C -38 2 -37 20 -31 35 C -28 20 -29 4 -25 -12 Z" fill="#8d7d76" />
          <path d="M 31 -14 C 38 2 37 20 31 35 C 28 20 29 4 25 -12 Z" fill="#8d7d76" />
          <!-- 呆毛 -->
          <path d="M -4 -40 C -3 -52 5 -57 10 -50 C 4 -50 2 -45 5 -39 Z" fill="#91817a" />
          <!-- 脸 -->
          <ellipse cx="0" cy="1" rx="30" ry="32" fill="url(#skinGrad)" />
          <ellipse cx="15" cy="8" rx="5.4" ry="2.6" fill="#ffb3b3" opacity="0.5" />
          <ellipse cx="-14" cy="8" rx="5" ry="2.4" fill="#ffb3b3" opacity="0.32" />

          <!-- 眼 -->
          <g v-show="!blink">
            <path d="M 2 -8 C 6 -12.5 13 -11.5 16 -5" stroke="#3b2d2b" stroke-width="2.4" fill="none" stroke-linecap="round" />
            <ellipse cx="9.5" cy="-1" rx="5.6" ry="7" fill="#fffaf7" />
            <g id="irisG">
              <ellipse cx="9.5" cy="-1" rx="4.2" ry="5.9" fill="url(#irisGrad)" />
              <ellipse cx="9.5" cy="0" rx="1.9" ry="3.2" fill="#3b2312" />
              <circle cx="11.4" cy="-4" r="1.4" fill="#fff" />
            </g>
            <path d="M 4 5.5 C 8 7.5 12 7 15 4" stroke="#c98b80" stroke-width="1.2" fill="none" stroke-linecap="round" opacity="0.7" />
          </g>
          <path v-show="blink" d="M 3 -1 C 7 3 12 3 15 -1" stroke="#3b2d2b" stroke-width="2.2" fill="none" stroke-linecap="round" />

          <path d="M 8 -14 Q 12 -15.5 15 -13" stroke="#7d6b64" stroke-width="1.4" fill="none" stroke-linecap="round" opacity="0.85" />

          <!-- 嘴 -->
          <path v-if="face === 'calm'" d="M 0 14 Q 3 15.5 6 14" stroke="#b06a5f" stroke-width="1.6" fill="none" stroke-linecap="round" />
          <ellipse v-else-if="face === 'panic'" cx="3.5" cy="15" rx="3" ry="4.2" fill="#a3554f" />
          <path v-else d="M -1 12 Q 3 18.5 8 12 Z" fill="#c4695f" />

          <!-- 刘海（盖住左眼） -->
          <path
            d="M -33 -6 C -36 -26 -18 -43 2 -41 C 22 -39 34 -22 32 -6 C 27 -18 19 -23 12 -19 C 7 -28 -2 -27 -6 -17 C -10 -6 -18 1 -24 -3 C -28 -5 -31 -6 -33 -6 Z"
            fill="url(#hairGrad)"
          />
          <path d="M -27 -20 C -32 -4 -28 12 -18 22 C -24 6 -22 -8 -14 -18 C -18 -22 -23 -22 -27 -20 Z" fill="#96867f" />
          <path d="M -31 -14 C -35 4 -30 20 -16 28 C -21 12 -19 -2 -10 -13 C -18 -16 -25 -17 -31 -14 Z" fill="#8b7b74" />
          <path d="M -28 -18 C -32 -4 -29 10 -21 20" stroke="#b7a79f" stroke-width="1.5" fill="none" opacity="0.5" stroke-linecap="round" />
          <path d="M 12 -36 C 16 -28 16 -20 13 -14 C 18 -20 20 -30 18 -37 Z" fill="#8d7d76" opacity="0.9" />
          <path d="M 30 -12 C 24 -2 23 8 26 20 C 30 6 33 -2 35 -11 Z" fill="#8d7d76" />
          <path d="M -14 -35 C -4 -41 8 -39 17 -31" stroke="#c0b2aa" stroke-width="2.2" fill="none" opacity="0.45" stroke-linecap="round" />

          <!-- 小白幽灵（跟着头一起动） -->
          <g transform="translate(56 6)">
            <g class="buddy-bob">
              <circle r="21" fill="url(#glowGrad)" opacity="0.9" />
              <path
                d="M -13 6 C -13 -10 -5 -18 4 -18 C 14 -18 20 -10 20 2 L 20 14 L 15 9 L 10 14 L 5 9 L 0 14 L -5 9 L -10 14 L -13 9 Z"
                fill="#ffffff" stroke="#f0dede" stroke-width="1.4"
              />
              <circle cx="0" cy="-4" r="1.7" fill="#4a3b3b" />
              <circle cx="10" cy="-4" r="1.7" fill="#4a3b3b" />
              <path d="M 3 1 Q 5 3 7 1" stroke="#4a3b3b" stroke-width="1.2" fill="none" stroke-linecap="round" />
              <ellipse cx="-4" cy="1" rx="2" ry="1.2" fill="#ffc7c7" opacity="0.7" />
              <ellipse cx="14" cy="1" rx="2" ry="1.2" fill="#ffc7c7" opacity="0.7" />
            </g>
          </g>
        </g>
      </g>
    </g>
  </svg>

  <div v-if="bubble" ref="bubbleRef" class="pet-bubble">{{ bubble }}</div>
</template>
