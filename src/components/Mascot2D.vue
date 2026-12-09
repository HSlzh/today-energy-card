<script setup>
// 幽灵少女「小幽」——2.5D 分层布偶
// 图层：头 / 身体 / 左腿 / 右腿 / 幽灵，整图做刚体（位置+旋转+缩放），
// 头与双腿用弹簧滞后，抓任意部位都会像摆锤一样自然吊起、甩动、落地。
import { ref, reactive, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { createClipPlayer } from '../lib/clipPlayer'

const props = defineProps({
  happy: { type: Boolean, default: false },
  bubble: { type: String, default: '' },
  hasTasks: { type: Boolean, default: false },
  size: { type: Number, default: 300 },
  receiving: { type: Boolean, default: false },   // 伸手接卡片
  smug: { type: Boolean, default: false },        // 得逞的掩嘴偷笑
  pocketed: { type: Boolean, default: false },    // 把卡片藏到身后
  ghostTimer: { type: Number, default: -1 },      // 小幽灵变成倒计时（剩余秒数，-1 表示不显示）
})
const emit = defineEmits(['poke', 'say'])

// 幽灵倒计时：秒数 → 05:00
const ghostClockText = computed(() => {
  const s = Math.max(0, props.ghostTimer)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
})

// 素材根路径跟着 Vite base 走：本地 dev 是 /，GitHub Pages 子路径下是 ./
// 这样部署到 /today-energy-card/ 时也不会把 /mascot 解析到域名根目录
const MASCOT_BASE = `${import.meta.env.BASE_URL}mascot`
const mascotAsset = (p) => (
  typeof p === 'string' && p.startsWith('/mascot/')
    ? MASCOT_BASE + p.slice('/mascot'.length)
    : p
)

const SRC = {
  head: `${MASCOT_BASE}/layers/head.webp`,
  headClosed: `${MASCOT_BASE}/layers/head-closed.webp`,   // 闭眼版头部（仅眼睛像素不同）
  body: `${MASCOT_BASE}/layers/body.webp`,
  legL: `${MASCOT_BASE}/layers/leg-l.webp`,
  legR: `${MASCOT_BASE}/layers/leg-r.webp`,
  ghostBody: `${MASCOT_BASE}/layers/ghost-body.webp`,
  neck: `${MASCOT_BASE}/layers/neck.webp`,
}

// 小幽灵：独立个体。裁剪图尺寸 + 它在原画布中的中心点（用于跟随目标）
const GHOST = {
  w: 117,
  h: 117,
  anchor: { x: 174, y: 268 },        // 平时待的位置
  worryAnchor: { x: 182, y: 256 },   // 小幽被提起时只稍微靠近，不贴太紧
}

// ===== 手感参数：集中在这里调，不用满文件找 =====
const TUNE = {
  ghost: {
    stiff: 24,             // 平常跟随刚度
    worryStiff: 8,         // 担心时额外刚度
    maxSpeed: 900,         // 跟随最大速度 px/s
    damp: 0.9,             // 每 1/60 秒速度衰减
    bobSpeed: 1.15,        // 浮动频率基准
    bobSpeedWorry: 1.1,    // 担心时额外频率
    bobAmpX: 2.2,
    bobAmpY: 2.0,
    bobAmpWorry: 0.9,
    bobAmpWorryY: 1.0,
    worryRamp: 2.6,        // 担心程度爬升速度
  },
  click: {
    dragDist: 10,          // 超过多少像素算拖拽
    doubleMs: 400,         // 双击判定窗口
    singleDelay: 260,      // 单击跳跃延迟（给双击让路）
  },
  pat: { duration: 1.3 },  // 摸头脸红/偏头持续
  sleep: { idleSec: 45 },  // 无互动多久开始犯困
  swing: { speed: 320, angular: 2 },
  lift: { startPx: 24, stopPx: 8, delay: 0.18 },
}

// ===== 动作片段表（状态 → clip）=====
// 正式姿态图规格：644×1080 透明 PNG；角色水平居中 x≈332；脚底 y≈1003；
// 角色高度约 902px；画面里不要带幽灵（幽灵由分层保留）。
// lifted 姿态：被提腰悬空，双臂自然下垂、双腿并拢脚尖朝下、裙摆自然垂落。
//
// 目前只有 idle（分层）和 lifted（单图）；以后加动作有两种写法：
//   swing: { type: 'pose', src: MASCOT_BASE + '/poses/swing.webp' }
//   fall:  { type: 'frames', fps: 12, loop: false, frames: [MASCOT_BASE + '/poses/fall-1.webp', ...] }
const CLIPS = {
  idle: { type: 'layered' },
  // 完成任务：双臂举起、开心跳起
  celebrate: { type: 'pose', src: `${MASCOT_BASE}/poses/celebrate.webp` },
  // 坐姿：坐在「搞定了」按钮上沿（644×1080 同坐标系，臀部 y≈612）
  sitting: { type: 'pose', src: `${MASCOT_BASE}/poses/sitting.webp`, sit: true },
  // 接卡片：单臂前伸、掌心朝上，手里是空的，按钮会精确落到手心上
  receive: { type: 'pose', src: `${MASCOT_BASE}/poses/receive.webp` },
  // 恶作剧：掩嘴偷笑，眼睛弯成月牙
  smug: { type: 'pose', src: `${MASCOT_BASE}/poses/smug.webp` },
  // 收卡片：手绕到身后藏起来，带点小得意
  pocket: { type: 'pose', src: `${MASCOT_BASE}/poses/pocket.webp` },
  // 被提起：抓领口/上胸用「提领子」，抓腰腹用「托肚子」
  lifted: { type: 'pose', src: `${MASCOT_BASE}/poses/lifted-collar.webp` },
  liftedBelly: { type: 'pose', src: `${MASCOT_BASE}/poses/lifted-cat.webp` },
  // 幽灵溜达：自己闲逛横移时裹着床单偷偷飘行，不露脚、带点小坏笑
  stroll: { type: 'pose', src: `${MASCOT_BASE}/poses/ghost-stroll.webp` },
  // 甩飞：暂时用程序动画（分层原画 + 更强倾斜/拖尾 + 速度线）
  // 以后有序列帧可改成 { type: 'frames', fps: 12, loop: false, frames: [...] }
  swing: { type: 'layered', motion: 'swing' },
}

// 姿态图不再首屏预加载：切换到对应动作时由浏览器按需加载，避免首屏带宽被占满

const clipPlayer = createClipPlayer(CLIPS, 'idle')

// 素材清单：姿态/序列帧自动注册；表情与特效按状态叠加
const manifestExprs = reactive({})
const manifestFx = reactive({})
const activeExprs = ref([])
const activeFx = ref([])
let exprKey = ''
let fxKey = ''

async function loadManifest() {
  try {
    const res = await fetch(`${MASCOT_BASE}/manifest.json`, { cache: 'no-cache' })
    if (!res.ok) return
    const m = await res.json()
    if (m.clips && typeof m.clips === 'object') {
      for (const [name, clip] of Object.entries(m.clips)) {
        if (!clip || !clip.type) continue
        const c = { ...clip }
        if (c.src) c.src = mascotAsset(c.src)
        if (Array.isArray(c.frames)) c.frames = c.frames.map(mascotAsset)
        CLIPS[name] = c
        // 不在首屏预加载姿态/序列帧，等真正切换到该动作时再加载
      }
    }
    if (m.expressions) {
      Object.assign(manifestExprs, m.expressions)
      Object.values(manifestExprs).forEach((o) => { if (o && o.src) o.src = mascotAsset(o.src) })
    }
    if (m.fx) {
      Object.assign(manifestFx, m.fx)
      Object.values(manifestFx).forEach((o) => { if (o && o.src) o.src = mascotAsset(o.src) })
    }
  } catch (e) {}
}

function pickOverlays(map, states) {
  const out = []
  for (const [id, item] of Object.entries(map)) {
    if (!item || !item.src || item.enabled === false) continue
    const when = item.when || 'always'
    if (when !== 'always' && !states.includes(when)) continue
    out.push({ id, ...item })
  }
  return out
}

function overlayStyle(o) {
  return {
    left: (o.left ?? 0) + '%',
    top: (o.top ?? 0) + '%',
    width: (o.width ?? 100) + '%',
    opacity: o.opacity ?? 1,
  }
}

// ===== 原图坐标系（644×1080） =====
const W = 644
const H = 1080
const CHAR_TOP = 101
const CHAR_BOTTOM = 1003
const COM = { x: 332, y: 552 }        // 质心
const FOOT = { x: 330, y: 1003 }      // 脚底接地参考点
const SIT = { x: 324, y: 612 }        // 坐姿“坐点”（臀部/裙摆根部），坐按钮时用它对齐按钮上沿
const NECK = { x: 335, y: 304 }       // 头部旋转轴
const HEAD_TOP = { x: 335, y: 100 }
const GRAV = 2350

const stageEl = ref(null)
const innerEl = ref(null)
const layersEl = ref(null)
// 核心分层图全部就绪前隐藏角色，避免腿/身体/头分批拼出来
const booted = ref(false)
const poseEl = ref(null)
const headEl = ref(null)
const legLEl = ref(null)
const legREl = ref(null)
const breathEl = ref(null)
const ghostRootEl = ref(null)
const windEl = ref(null)
const fxCssEl = ref(null)
const shadowEl = ref(null)
const bubbleEl = ref(null)
const lidEl = ref(null)
const mouthEl = ref(null)
const k = ref(0.33)                    // 原图 px → 屏幕 px
const cw = computed(() => W * k.value)
const ch = computed(() => H * k.value)

const HOME_KEY = 'today-energy-card-pet-2d-home'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// 靠墙倾斜角度：贴到视口左/右边缘静置后，整个人向墙侧压过去
const LEAN_TILT = 0.105

const st = {
  x: 0, y: 0, vx: 0, vy: 0,
  rot: 0, w: 0,
  grabbed: false, grab: null, part: '',
  pointer: { x: 0, y: 0, vx: 0, vy: 0, t: 0, stamp: 0 },
  pAccX: 0, pAccY: 0,
  mode: 'ground',           // ground | air | seek | drag | guard
  guard: null,              // 守在「搞定了」旁边时的目标点
  guardHopUntil: 0,         // 守按钮时原地弹跳的结束时间
  guardEl: null,            // 坐着的座位元素（跟着它滚动）
  seatBaseY: 0,             // 坐下时座位的视口坐标，用来判断滚走了多远
  seatReleased: false,      // 因滚动站起来后，等滚回原位再坐回去
  lastSeatX: 0,             // 上一帧座位坐标：滚动时按增量 1:1 跟随，避免缓动滞后
  lastSeatY: 0,
  liftTimer: 0,             // 被提离地面累计时长
  liftedPose: false,        // 是否处于整图 lifted 姿态
  liftCollar: false,        // 提起时是否抓的上半身（领口/上胸）
  lagX: 0,                  // 被提起时渲染位置（弹簧滞后）
  lagY: 0,
  lagVX: 0,
  lagVY: 0,
  lagInit: false,
  lagLast: 0,
  lean: 0,                  // 靠墙程度：-1 左墙 .. +1 右墙
  leanDir: 0,               // 当前贴边方向（0 表示没贴边）
  leanSince: 0,             // 开始贴边的时刻（停留 1 秒才真正靠上去）
  swingUntil: 0,            // 甩飞动作持续到的时间点
  swingPower: 0,            // 甩飞强度 0..1
  head: 0, headV: 0,
  legL: 0, legLV: 0, legR: 0, legRV: 0,
  sq: 1, sqV: 0, z: 1, zT: 1,
  camX: 0, camY: 0, camTX: 0, camTY: 0, shake: 0,
  t: 0, hoverY: 0,
  nextBlink: 0, blinkUntil: 0, sleepyUntil: 0, lid: 0,
  nextGlance: 0, glanceUntil: 0, glanceTo: 0,
  talkUntil: 0,
  happyUntil: 0, joyUntil: 0, kickUntil: 0,
  patUntil: 0, lastClickAt: 0, sleepAt: TUNE.sleep.idleSec, sleeping: false,
  home: { x: 0, y: 0 },
  target: null,
  lastTouch: 0, leaveWarnAt: 0,
  faceRight: false, // 幽灵溜达用：原图朝左，向右走时水平镜像
  strollActive: false, swapStart: -1, // 幽灵形象进出时的闪淡过场
  dragging: false, userMoved: false, downX: 0, downY: 0,
}

// 小幽灵独立状态（屏幕坐标）：可单独拖动，松手后自主追回小幽
const gs = {
  x: 0, y: 0, vx: 0, vy: 0,
  grabbed: false, dragging: false,
  offX: 0, offY: 0, downX: 0, downY: 0,
  lastX: 0, lastY: 0, lastT: 0,
  worry: 0,   // 0 平静 → 1 担心（小幽被提起）
  bobT: 0,    // 浮动相位（积分推进，避免频率变化时跳变）
}

// 供外部（如「先放放」抢夺）获取角色手部附近的屏幕坐标
function getAnchor(mode) {
  const kz = k.value * st.z
  // 藏到身后时，卡片跟着挪到她身侧，高度和接住时基本齐平
  if (mode === 'pocket') return { x: st.x + 104 * kz, y: st.y - 18 * kz }
  return { x: st.x + 40 * kz, y: st.y - 24 * kz }
}

// 守「搞定了」：坐到按钮上沿，臀部对齐按钮顶部，小腿自然垂在按钮前
function guardAt(el) {
  if (!el || st.grabbed) return
  const r = el.getBoundingClientRect()
  const kz = k.value * st.z
  const seatX = clamp(r.left + r.width / 2, 90, window.innerWidth - 90)
  const seatY = clamp(r.top + 4, 90, window.innerHeight - 10)
  st.guard = {
    x: seatX + (COM.x - SIT.x) * kz,
    y: seatY + (COM.y - SIT.y) * kz,
    lookX: seatX,
    lookY: r.top + r.height / 2,
  }
  // 记住座位和坐下时的位置：页面滚动时跟着它走一段，滚太远就站起来
  st.guardEl = el
  st.seatBaseY = r.top + 4
  st.seatReleased = false
  st.lastSeatX = r.left + r.width / 2
  st.lastSeatY = r.top + 4
  if (st.mode !== 'air') {
    st.mode = 'guard'
    st.vx = 0
    st.vy = 0
  }
}

function releaseGuard() {
  st.guard = null
  st.guardHopUntil = 0
  st.guardEl = null
  st.seatReleased = false
  if (st.mode === 'guard') {
    st.mode = 'ground'
    st.vy = 0
  }
}

// 页面滚动时：座位跟着走一小段；走得太多（快要挡住/带出屏幕）就站起来落回地面
const SEAT_FOLLOW_LIMIT = 96
function syncGuardSeat() {
  const el = st.guardEl
  if (!el) return
  if (!el.isConnected) {
    releaseGuard()
    return
  }
  const r = el.getBoundingClientRect()
  const seatY = r.top + 4
  const seatX = clamp(r.left + r.width / 2, 90, window.innerWidth - 90)
  // 座位这一帧移动了多少：直接按增量跟随，滚动再快也不会落后/回弹
  const seatDX = seatX - st.lastSeatX
  const seatDY = seatY - st.lastSeatY
  st.lastSeatX = seatX
  st.lastSeatY = seatY

  if (st.mode === 'guard' && st.guard) {
    const tooFar = Math.abs(seatY - st.seatBaseY) > SEAT_FOLLOW_LIMIT
    const outOfView = r.bottom < 90 || r.top > window.innerHeight - 20
    if (tooFar || outOfView) {
      // 站起来：从座位上轻跳一下，自然落回地面（idle 立绘）
      st.guard = null
      st.guardHopUntil = 0
      st.mode = 'ground'
      st.vx = 0
      st.vy = -80
      st.seatReleased = true
      return
    }
    // 1:1 贴合座位，不再用缓动追目标
    st.guard.x += seatDX
    st.guard.y += seatDY
    st.x += seatDX
    st.y += seatDY
    st.guard.lookX = seatX
    st.guard.lookY = r.top + r.height / 2
  } else if (st.seatReleased && !st.grabbed && st.mode === 'ground') {
    // 又滚回原位：坐回去（滞回，避免来回抖）
    if (Math.abs(seatY - st.seatBaseY) < 20 && r.bottom > 120) guardAt(el)
  }
}

// 拖拽松手时：找出指针下方最近的「可坐」元素（带 data-seat），忽略小幽自身的容器
function findSeatAt(x, y) {
  if (typeof document === 'undefined' || !document.elementsFromPoint) return null
  const els = document.elementsFromPoint(x, y)
  for (const el of els) {
    if (!el || typeof el.closest !== 'function') continue
    // 跳过自己：.p2-root / .p2-ghost-root 及其子元素，避免把角色当成座位
    if (el.closest('.p2-root') || el.closest('.p2-ghost-root')) continue
    const seat = el.closest('[data-seat]')
    if (seat) return seat
  }
  return null
}

defineExpose({ getAnchor, guardAt, releaseGuard })

let raf = 0
let clickTimer = 0
let lastTs = 0
let acc = 0
let alphaData = null
const timers = []

const later = (fn, ms) => {
  const id = setTimeout(() => {
    const i = timers.indexOf(id)
    if (i >= 0) timers.splice(i, 1)
    fn()
  }, ms)
  timers.push(id)
  return id
}

// ===== 位置换算 =====
function footToCom(f) {
  return { x: f.x, y: f.y - (FOOT.y - COM.y) * k.value * st.zT }
}
function defaultHome() {
  return {
    x: clamp(window.innerWidth * 0.84, 110, window.innerWidth - 110),
    y: window.innerHeight - 20,
  }
}
function resetToHome() {
  st.z = 1
  st.zT = 1
  // 窗口缩小后把家重新夹到可视范围内，避免角色一半在屏幕外
  st.home.x = clamp(st.home.x, 70, window.innerWidth - 70)
  st.home.y = clamp(st.home.y, 160, window.innerHeight - 10)
  const c = footToCom(st.home)
  st.x = c.x
  st.y = c.y
  st.vx = st.vy = 0
  st.rot = 0
  st.w = 0
  st.mode = 'ground'
}

function measure() {
  // 手机屏上按可视线高度缩放：太矮的屏幕再小一点，避免脑袋挡住卡片标题
  const cap = window.innerWidth < 480 ? clamp(window.innerHeight - 600, 180, 240) : 300
  const target = Math.min(props.size || cap, cap, window.innerHeight * 0.46)
  k.value = target / (CHAR_BOTTOM - CHAR_TOP)
}

// ===== 命中测试（按 alpha 采样，透明处点击可穿透） =====
function loadAlpha() {
  // 用角色分层合成命中区域（不含小幽灵，幽灵已拆成独立个体）
  // 同时兼任首屏加载闸门：这些图全部就绪后才显示角色
  const srcs = [SRC.legL, SRC.legR, SRC.neck, SRC.body, SRC.head, SRC.headClosed]
  const imgs = []
  let loaded = 0
  const done = () => {
    if (++loaded < srcs.length) return
    booted.value = true
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')
    imgs.forEach((im) => im && g.drawImage(im, 0, 0))
    alphaData = g.getImageData(0, 0, W, H).data
  }
  srcs.forEach((src, i) => {
    const img = new Image()
    img.onload = () => { imgs[i] = img; done() }
    img.onerror = done
    img.src = src
  })
}
function alphaAt(lx, ly) {
  if (!alphaData) return 0
  const x = Math.round(lx)
  const y = Math.round(ly)
  if (x < 0 || y < 0 || x >= W || y >= H) return 0
  return alphaData[(y * W + x) * 4 + 3]
}
function toLocal(cx, cy) {
  const dx = (cx - st.x) / (k.value * st.z)
  const dy = (cy - st.y) / (k.value * st.z)
  const c = Math.cos(st.rot)
  const s = Math.sin(st.rot)
  return { x: COM.x + dx * c + dy * s, y: COM.y - dx * s + dy * c }
}

// ===== 物理步进（固定步长） =====
function step(dt) {
  st.t += dt
  const t = st.t
  const swinging = st.mode === 'air' && t < st.swingUntil
  const patting = t < st.patUntil
  st.z += (st.zT - st.z) * Math.min(1, dt * 7)

  if (st.mode === 'drag' && st.grabbed) {
    // 抓握点钉在指针上；身体绕抓握点做重力摆 + 拖拽惯性滞后
    const kz = k.value * st.z
    const rlx = (COM.x - st.grab.x) * kz
    const rly = (COM.y - st.grab.y) * kz
    const L2 = rlx * rlx + rly * rly + 1400
    if (performance.now() - (st.pointer.stamp || 0) > 90) {
      st.pointer.vx = 0
      st.pointer.vy = 0
    }
    // 平滑指针加速度（拖拽时身体滞后）
    const ax = clamp((st.pointer.vx - (st.pAccX || 0)) * 22, -9000, 9000)
    const ay = clamp((st.pointer.vy - (st.pAccY || 0)) * 22, -9000, 9000)
    st.pAccX = st.pointer.vx
    st.pAccY = st.pointer.vy

    const c = Math.cos(st.rot)
    const s = Math.sin(st.rot)
    const wx = rlx * c - rly * s
    const wy = rlx * s + rly * c
    st.w += (wx * GRAV / L2) * dt
    st.w += ((wy * ax - wx * ay) / L2) * 0.045 * dt
    st.w *= Math.pow(0.88, dt * 60)
    st.rot += st.w * dt

    // 抓握点钉在指针上：T = 指针 + 旋转后的(质心→抓点) 偏移
    const nx = st.pointer.x + (rlx * Math.cos(st.rot) - rly * Math.sin(st.rot))
    const ny = st.pointer.y + (rlx * Math.sin(st.rot) + rly * Math.cos(st.rot))
    st.x = nx
    st.y = ny
    st.vx = st.pointer.vx
    st.vy = st.pointer.vy
  } else if (st.mode === 'guard' && !st.grabbed && st.guard) {
    // 守在按钮旁：缓慢贴到目标点，不受重力影响
    const upright = 16
    const damp = 7
    st.w += (-st.rot * upright - st.w * damp) * dt
    st.rot += st.w * dt

    const dx = st.guard.x - st.x
    const dy = st.guard.y - st.y
    const ease = Math.min(1, dt * 3.6)
    st.x += dx * ease
    st.y += dy * ease
    st.vx = dx * 3.6
    st.vy = 0
    if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) {
      st.vx = 0
      st.vy = 0
    }
  } else {
    const upright = st.mode === 'air' ? (swinging ? 1.1 : 3.2) : 18
    const damp = st.mode === 'air' ? (swinging ? 0.9 : 1.6) : 7
    st.w += (-st.rot * upright - st.w * damp) * dt
    st.rot += st.w * dt

    if (st.mode === 'seek' && st.target) {
      const dy = st.target.y - st.y
      const dx = st.target.x - st.x
      // 朝向跟着移动方向走：原画朝左，往右走时镜像
      if (Math.abs(dx) > 12) st.faceRight = dx > 0
      st.x += dx * Math.min(1, dt * 3.4)
      st.y += dy * Math.min(1, dt * 3.4)
      st.vx = dx * 3.4
      st.vy = dy * 3.4
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) {
        st.mode = 'ground'
        st.vx = st.vy = 0
        st.target = null
      }
    } else {
      st.vy += GRAV * dt
      st.x += st.vx * dt
      st.y += st.vy * dt
      st.vx *= Math.pow(0.996, dt * 60)
    }

    // 触地
    const kz = k.value * st.z
    const c = Math.cos(st.rot)
    const s = Math.sin(st.rot)
    const fdx = (FOOT.x - COM.x) * kz
    const fdy = (FOOT.y - COM.y) * kz
    const fy = st.y + fdx * s + fdy * c
    const floorY = window.innerHeight - 16
    if (st.mode !== 'seek' && fy > floorY) {
      st.y -= fy - floorY
      const hit = st.vy
      if (hit > 0) {
        st.vy = hit > 300 ? -hit * 0.28 : 0
        st.sqV = -Math.min(0.3, hit / 3200)
        st.shake = Math.min(0.04, hit / 9000)
        st.vx *= 0.86
        st.w *= 0.5
      }
      if (Math.abs(st.vy) < 30) {
        st.vy = 0
        if (st.mode === 'air') {
          st.mode = st.guard ? 'guard' : 'ground'
          if (Math.abs(st.rot) > 0.12) st.w += st.rot > 0 ? -2.4 : 2.4
          if (st.userMoved) {
            st.userMoved = false
            // 落地后把新位置记为家
            const kz2 = k.value * st.z
            const c2 = Math.cos(st.rot)
            const s2 = Math.sin(st.rot)
            st.home = {
              x: clamp(st.x + (FOOT.x - COM.x) * kz2 * c2 - (FOOT.y - COM.y) * kz2 * s2, 70, window.innerWidth - 70),
              y: clamp(st.y + (FOOT.x - COM.x) * kz2 * s2 + (FOOT.y - COM.y) * kz2 * c2, 160, window.innerHeight - 10),
            }
            try { localStorage.setItem(HOME_KEY, JSON.stringify(st.home)) } catch (e) {}
          }
        }
      }
    }
  }

  // ===== 靠墙：落地静止并贴住视口左/右边缘约 1 秒后，身体向该侧倾斜 =====
  const nearEdge =
    st.mode === 'ground' && !st.grabbed && Math.abs(st.vy) < 30 && Math.abs(st.vx) < 40
  let edgeDir = 0
  if (nearEdge) {
    if (st.x > window.innerWidth - 105) edgeDir = 1
    else if (st.x < 105) edgeDir = -1
  }
  if (edgeDir !== 0) {
    if (st.leanDir !== edgeDir) st.leanSince = st.t
    st.leanDir = edgeDir
  } else {
    st.leanDir = 0
  }
  const wantLean = st.leanDir !== 0 && st.t - st.leanSince > 1 ? st.leanDir : 0
  st.lean += (wantLean - st.lean) * Math.min(1, dt * 3.2)
  if (Math.abs(st.lean) < 0.001) st.lean = 0
  // 靠上去的同时再往墙边挪一点，让肩膀真正贴住视口边缘
  if (wantLean > 0) st.x += (window.innerWidth - 56 - st.x) * Math.min(1, dt * 1.6)
  else if (wantLean < 0) st.x += (56 - st.x) * Math.min(1, dt * 1.6)

  // ===== 姿态切换时机：提离地面并保持片刻后才换图，落地再切回 =====
  const kzP = k.value * st.z
  const cP = Math.cos(st.rot)
  const sP = Math.sin(st.rot)
  const footScreenY = st.y + (FOOT.x - COM.x) * kzP * sP + (FOOT.y - COM.y) * kzP * cP
  const liftPx = (window.innerHeight - 16) - footScreenY
  const grabLift = st.grabbed && (st.part === 'body' || st.part === 'head')
  if (grabLift && liftPx > TUNE.lift.startPx) st.liftTimer += dt
  else if (st.grabbed) st.liftTimer = Math.max(0, st.liftTimer - dt * 3)

  if (grabLift && st.liftTimer > TUNE.lift.delay) {
    if (!st.liftedPose) {
      st.liftedPose = true
      // 抓头/脖子/蝴蝶结一带算「提领子」，抓胸以下、腰腹算「托肚子」
      st.liftCollar = st.part === 'head' || st.pointer.y < st.y - 165 * kzP
    }
  }
  if (st.grabbed) {
    // 抓头或抓腰才用提起姿态；重新放回地面（低于 8px）也切回原画，留出滞回避免抖动
    if ((st.part !== 'body' && st.part !== 'head') || (grabLift && liftPx < TUNE.lift.stopPx)) st.liftedPose = false
  } else if ((st.mode === 'ground' || st.mode === 'guard') && Math.abs(st.vy) < 30) {
    st.liftedPose = false
  }

  // 抓握时因指针移动而"乱蹬"
  const pSpeed = Math.hypot(st.pointer.vx, st.pointer.vy)
  if (st.grabbed && pSpeed > 260) st.kickUntil = t + 0.35

  // 头部：抵消身体倾斜 + 轻微看向指针
  let look = 0
  if (st.mode === 'guard' && st.guard) {
    look = clamp((st.guard.lookX - st.x) / 500, -0.08, 0.08)
  } else if (st.pointer.t > 0) {
    const lp = toLocal(st.pointer.x, st.pointer.y)
    look = clamp((lp.x - NECK.x) / 700, -0.07, 0.07)
  }
  const patTilt = patting ? clamp((st.pointer.x - st.x) / 900, -0.08, 0.08) : 0
  const headTarget = clamp(
    -st.rot * 0.35 + look + (t < st.glanceUntil ? st.glanceTo : 0) +
      -st.lean * LEAN_TILT * 0.4 +
      (swinging ? clamp(-st.w * 0.03, -0.07, 0.07) : 0) +
      patTilt + (st.sleeping ? 0.035 : 0) +
      Math.sin(t * 0.9) * 0.012,
    -0.12,
    0.12
  )
  st.headV += (headTarget - st.head) * 26 * dt
  st.headV *= Math.pow(0.86, dt * 60)
  st.head += st.headV * dt

  // 双腿：始终"朝重力方向"下垂，外加甩动/乱蹬
  const swing = clamp(-st.vx / 2600, -0.3, 0.3)
  // 甩飞时双腿额外向后拖，方向与甩出方向相反
  const trail = swinging ? clamp(st.vx / 2200, -0.3, 0.3) * st.swingPower : 0
  let kickL = 0
  let kickR = 0
  if (t < st.kickUntil) {
    kickL = Math.sin(t * 21) * 0.22
    kickR = Math.sin(t * 21 + 2.4) * 0.22
  }
  const guardSway = st.mode === 'guard' ? Math.sin(t * 2.3) * 0.055 : 0
  const lTarget = clamp(st.rot * 0.45 + swing + kickL + trail + guardSway, -0.85, 0.85)
  const rTarget = clamp(st.rot * 0.45 + swing + kickR + trail - guardSway, -0.85, 0.85)
  st.legLV += (lTarget - st.legL) * 30 * dt
  st.legLV *= Math.pow(0.84, dt * 60)
  st.legL += st.legLV * dt
  st.legRV += (rTarget - st.legR) * 30 * dt
  st.legRV *= Math.pow(0.84, dt * 60)
  st.legR += st.legRV * dt

  // 挤压回弹
  st.sqV += (1 - st.sq) * 42 * dt
  st.sqV *= Math.pow(0.8, dt * 60)
  st.sq += st.sqV * dt
  st.sq = clamp(st.sq, 0.86, 1.12)

  // 呼吸 / 悬停
  const grounded = st.mode === 'ground' && !st.grabbed
  const guardHop =
    st.mode === 'guard' && t < st.guardHopUntil
      ? -Math.sin(((st.guardHopUntil - t) / 0.65) * Math.PI) * 26
      : 0
  st.hoverY = grounded
    ? Math.sin(t * (st.sleeping ? 0.75 : 1.6)) * (st.sleeping ? 1.5 : 2.6)
    : guardHop

  // 透视镜头：视线跟随指针 + 拖拽方向 + 待机微摆
  // 鼠标还没动过时不要把 (0,0) 当成指针，否则待机会一直朝左上倾斜
  const px = st.pointer.t > 0 ? clamp((st.pointer.x - st.x) / (window.innerWidth * 0.5), -1, 1) : 0
  const py = st.pointer.t > 0 ? clamp((st.pointer.y - st.y) / (window.innerHeight * 0.5), -1, 1) : 0
  st.camTX = clamp(px * 0.13 + st.vx * 0.00006 + Math.sin(t * 0.55) * 0.012, -0.17, 0.17)
  st.camTY = clamp(-py * 0.08 + Math.cos(t * 0.42) * 0.009, -0.12, 0.12)
  const camEase = Math.min(1, dt * 6)
  st.camX += (st.camTX - st.camX) * camEase
  st.camY += (st.camTY - st.camY) * camEase
  st.shake *= Math.pow(0.86, dt * 60)

  // 眨眼 / 半睁 / 偶尔发呆和视线游移
  if (t > st.nextBlink) {
    st.blinkUntil = t + (Math.random() < 0.16 ? 0.42 : 0.1)
    st.nextBlink = t + 2.4 + Math.random() * 3.6
  }
  if (t > st.nextGlance) {
    st.glanceTo = (Math.random() - 0.5) * 0.075
    st.glanceUntil = t + 0.9 + Math.random() * 0.9
    st.nextGlance = t + 3.4 + Math.random() * 4.2
  }
  if (!st.grabbed && t - st.lastTouch > 15 && t > st.sleepyUntil && Math.random() < dt * 0.05) {
    st.sleepyUntil = t + 1.5 + Math.random()
  }
  // 久坐犯困：45 秒没有互动且站在地上
  if (!st.grabbed && st.mode === 'ground' && t > st.sleepAt) st.sleeping = true
  if (st.grabbed || st.mode !== 'ground') st.sleeping = false

  // 保持原有待机眨眼节奏；犯困时慢慢合眼（闭眼帧不做半透明，避免和睁眼叠影）
  const blinking = t < st.blinkUntil
  const drowsy = !blinking && t < st.sleepyUntil
  const lidT = blinking || drowsy ? 1 : 0
  const lidK = blinking ? 24 : drowsy ? 5 : 14
  st.lid += (lidT - st.lid) * Math.min(1, dt * lidK)

  // 开心：站在地上就跳，守在按钮旁就原地弹一下
  if (st.happyUntil && t < st.happyUntil) {
    if (st.mode === 'ground') {
      st.mode = 'air'
      st.vy = -300
      st.sqV = 0.1
      st.happyUntil = 0
    } else if (st.mode === 'guard') {
      st.guardHopUntil = t + 0.65
      st.sqV = 0.12
      st.happyUntil = 0
    }
  }

  // ===== 小幽灵自主跟随：目标 = 原画里幽灵中心经角色变换后的屏幕点 =====
  // 担心程度：小幽被提起时 → 1，靠近一点、跟得更紧、浮动更快
  const worryTarget = (st.liftedPose || (st.grabbed && st.part === 'body')) ? 1 : 0
  gs.worry += (worryTarget - gs.worry) * Math.min(1, dt * TUNE.ghost.worryRamp)

  gs.bobT += dt * (TUNE.ghost.bobSpeed + gs.worry * TUNE.ghost.bobSpeedWorry)

  // 目标不带角色旋转，避免小幽摆动时目标点来回甩、幽灵抽搐
  const kzG = k.value * st.z
  // 倒计时模式下：幽灵变大、飘到她头顶上方
  const clockMode = props.ghostTimer >= 0
  const ax = clockMode ? 335 : GHOST.anchor.x + (GHOST.worryAnchor.x - GHOST.anchor.x) * gs.worry
  const ay = clockMode ? 0 : GHOST.anchor.y + (GHOST.worryAnchor.y - GHOST.anchor.y) * gs.worry
  const ghostTX = st.x + (ax - COM.x) * kzG
  const ghostTY = st.y + st.hoverY + (ay - COM.y) * kzG
  if (!gs.grabbed) {
    // 弹簧跟随：拖小幽时幽灵不会硬跟着，而是慢慢飘过去
    const stiff = TUNE.ghost.stiff + gs.worry * TUNE.ghost.worryStiff
    gs.vx = clamp(gs.vx + (ghostTX - gs.x) * stiff * dt, -TUNE.ghost.maxSpeed, TUNE.ghost.maxSpeed)
    gs.vy = clamp(gs.vy + (ghostTY - gs.y) * stiff * dt, -TUNE.ghost.maxSpeed, TUNE.ghost.maxSpeed)
    gs.vx *= Math.pow(TUNE.ghost.damp, dt * 60)
    gs.vy *= Math.pow(TUNE.ghost.damp, dt * 60)
    gs.x += gs.vx * dt
    gs.y += gs.vy * dt
  }

  // 动作片段推进（状态 → clip；manifest 里有的姿态才会切换）
  let wantClip = 'idle'
  if (st.liftedPose) wantClip = st.liftCollar ? 'lifted' : 'liftedBelly'
  else if (swinging) wantClip = 'swing'
  else if (st.grabbed && st.part !== 'body' && CLIPS.held) wantClip = 'held'
  else if (props.happy && CLIPS.celebrate && !st.grabbed) wantClip = 'celebrate'
  // 先伸手接住卡片，拿稳之后偷笑，再把卡片藏到身后
  else if (props.pocketed && CLIPS.pocket && !st.grabbed) wantClip = 'pocket'
  else if (props.smug && CLIPS.smug && !st.grabbed) wantClip = 'smug'
  else if (props.receiving && CLIPS.receive && !st.grabbed) wantClip = 'receive'
  // 走到按钮上沿、坐稳之后才切坐姿图，避免走动时突然变成坐姿
  else if (
    st.mode === 'guard' &&
    st.guard &&
    !st.grabbed &&
    Math.hypot(st.guard.x - st.x, st.guard.y - st.y) < 30
  ) {
    wantClip = 'sitting'
  } else if (st.t < (st.strollUntil || 0) && !st.grabbed && CLIPS.stroll) {
    // 自己溜达的那几秒切成幽灵床单形象，结束自动回到分层立绘
    wantClip = 'stroll'
  }
  clipPlayer.play(CLIPS[wantClip] ? wantClip : 'idle')
  clipPlayer.update(dt)
}

// ===== 叠加层同步：表情/特效按当前状态激活 =====
function syncOverlays() {
  const states = []
  if (st.sleeping) states.push('sleep')
  if (st.t < st.patUntil) states.push('pat')
  if (st.liftedPose) states.push('lifted')
  if (st.mode === 'air' && st.t < st.swingUntil) states.push('swing')

  const e = pickOverlays(manifestExprs, states)
  const f = pickOverlays(manifestFx, states)
  const ek = e.map((x) => x.id).join(',')
  const fk = f.map((x) => x.id).join(',')
  if (ek !== exprKey) {
    exprKey = ek
    activeExprs.value = e
  }
  if (fk !== fxKey) {
    fxKey = fk
    activeFx.value = f
  }
}

// ===== 渲染 =====
function render() {
  syncOverlays()
  const kk = k.value
  const z = st.z
  const ox = COM.x * kk
  const oy = COM.y * kk
  // ===== 纯前端增强（档位1 v3：呼吸只作用身体层 + 幅度回归正常） =====
  // 呼吸：独立正弦，只缩放身体层（头/腿不动 → 不像整图拉扯）；站立+溜达生效
  const alive = st.mode === 'ground' || st.mode === 'seek'
  const breatheAmp = st.grabbed ? 0.006 : 0.012
  const breathe = alive ? Math.sin(st.t * 1.6) * breatheAmp : 0
  const groundedIdle = st.mode === 'ground' && !st.grabbed
  const idleSway = groundedIdle ? Math.sin(st.t * 0.6) * 0.018 : 0
  const pSpeed = Math.hypot(st.pointer.vx, st.pointer.vy)
  const struggle = (st.mode === 'drag' && st.grabbed)
    ? Math.sin(st.t * 30) * 0.07 * Math.min(1, pSpeed / 850)
    : 0
  if (stageEl.value) {
    const shakeX = (Math.random() - 0.5) * st.shake
    const shakeY = (Math.random() - 0.5) * st.shake
    // 坐姿单图没有独立小腿层，用整体轻微摇摆代替“晃腿”
    const sitPose = !!(clipPlayer.clip && clipPlayer.clip.sit)
    const sitSway = sitPose && !st.grabbed && st.mode === 'guard' ? Math.sin(st.t * 2.6) * 0.02 : 0
    // 被提起时：渲染位置用弹簧跟随目标，形成一点滞后和跟手的摆动
    let drawX = st.x
    let drawY = st.y + st.hoverY
    if (st.liftedPose) {
      const n2 = performance.now()
      const ldt = st.lagLast ? Math.min(0.05, (n2 - st.lagLast) / 1000) : 0.016
      st.lagLast = n2
      const tx = st.x
      const ty = st.y + st.hoverY
      if (!st.lagInit) {
        st.lagX = tx; st.lagY = ty; st.lagVX = 0; st.lagVY = 0; st.lagInit = true
      }
      st.lagVX += ((tx - st.lagX) * 130 - st.lagVX * 13) * ldt
      st.lagVY += ((ty - st.lagY) * 130 - st.lagVY * 13) * ldt
      st.lagX += st.lagVX * ldt
      st.lagY += st.lagVY * ldt
      drawX = st.lagX
      drawY = st.lagY
    } else if (st.lagInit) {
      st.lagInit = false
      st.lagLast = 0
    }
    stageEl.value.style.transform =
      `translate3d(${(drawX - ox).toFixed(2)}px, ${(drawY - oy).toFixed(2)}px, 0)` +
      ` perspective(1100px)` +
      ` rotateX(${(st.camY + shakeY).toFixed(4)}rad)` +
      ` rotateY(${(st.camX + shakeX).toFixed(4)}rad)` +
      ` rotate(${(st.rot + sitSway + st.lean * LEAN_TILT + idleSway + struggle).toFixed(4)}rad) scale(${z.toFixed(3)})`
    const sp = Math.hypot(st.vx, st.vy)
    const blur = st.grabbed || st.mode === 'seek' ? 0 : Math.min(1.1, Math.max(0, (sp - 700) / 1400))
    const f = blur > 0.12 ? `blur(${blur.toFixed(2)}px)` : ''
    if (stageEl.value.style.filter !== f) stageEl.value.style.filter = f
  }
  if (innerEl.value) {
    const sy = st.sq
    const sx = 1 + (1 - sy) * 0.6
    innerEl.value.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`
  }
  // 呼吸：包裹层整体 scaleY（支点在胸部），分层+单图一起动 → 无层间接缝
  if (breathEl.value) {
    breathEl.value.style.transform = `scaleY(${(1 + breathe).toFixed(4)})`
  }
  // 幽灵形象进出：做一次快速闪淡过场，避免女仆装和白床单两种轮廓长时间叠影
  const curClipSrc = (clipPlayer.clip && clipPlayer.clip.src) || ''
  const strollNow = curClipSrc.indexOf('ghost-stroll') >= 0
  if (strollNow !== st.strollActive) {
    st.strollActive = strollNow
    st.swapStart = st.t
  }
  if (stageEl.value) {
    let so = 1
    if (st.swapStart >= 0) {
      const el = st.t - st.swapStart
      if (el < 0.46) so = 0.18 + Math.abs(el / 0.23 - 1) * 0.82
      else st.swapStart = -1
    }
    stageEl.value.style.opacity = so < 0.999 ? so.toFixed(3) : ''
  }
  // 动作片段渲染：图片层（pose / frames）与分层原画交叉淡入
  const useImage = clipPlayer.useImage
  if (poseEl.value) {
    if (useImage && clipPlayer.src) {
      if (poseEl.value.getAttribute('src') !== clipPlayer.src) {
        poseEl.value.setAttribute('src', clipPlayer.src)
      }
    }
    // 注意：离开 pose 时不清空 src。
    // 因为 opacity 用 CSS transition 淡出（0.14s），若此刻 removeAttribute('src')，
    // 淡出的 140ms 里 img 会显示 broken 占位符——保留最后一张有效图即可平滑淡出。
    // 每个 clip 可配 align：x/y 按原画布像素偏移，scale 缩放，用于换图后微调对齐
    const al = clipPlayer.clip && clipPlayer.clip.align
    // 幽灵溜达图原画朝左，向右移动时水平镜像，避免"倒着飘"
    const isStrollClip = !!(clipPlayer.clip && clipPlayer.clip.src && clipPlayer.clip.src.indexOf('ghost-stroll') >= 0)
    const flipX = isStrollClip && st.faceRight ? -1 : 1
    let poseTr = ''
    if (al) {
      const kzA = kk * z
      poseTr = `translate(${((al.x || 0) * kzA).toFixed(2)}px, ${((al.y || 0) * kzA).toFixed(2)}px) scale(${al.scale || 1})`
    }
    if (flipX === -1) poseTr = (poseTr ? poseTr + ' ' : '') + 'scaleX(-1)'
    if (poseEl.value.style.transform !== poseTr) poseEl.value.style.transform = poseTr
    const o = useImage ? '1' : '0'
    if (poseEl.value.style.opacity !== o) poseEl.value.style.opacity = o
  }
  if (layersEl.value) {
    const o = useImage ? '0' : '1'
    if (layersEl.value.style.opacity !== o) layersEl.value.style.opacity = o
  }

  // 程序表情/特效：开心闪光、摸头爱心、甩飞汗滴和惊叹号
  if (fxCssEl.value) {
    fxCssEl.value.classList.toggle('p2-joy', st.t < st.joyUntil)
    fxCssEl.value.classList.toggle('p2-panic', st.mode === 'air' && st.t < st.swingUntil)
    fxCssEl.value.classList.toggle('p2-pat', st.t < st.patUntil)
  }

  // 甩飞速度线：沿速度方向出现，强度跟随甩出速度
  if (windEl.value) {
    const active = st.mode === 'air' && st.t < st.swingUntil
    const o = active ? (0.3 + st.swingPower * 0.45).toFixed(2) : '0'
    if (windEl.value.style.opacity !== o) windEl.value.style.opacity = o
    if (active) {
      const ang = Math.atan2(st.vy, st.vx) * 180 / Math.PI
      windEl.value.style.transform = `rotate(${ang.toFixed(1)}deg)`
    }
  }
  if (headEl.value) {
    headEl.value.style.transform = `rotate(${st.head.toFixed(4)}rad)`
    headEl.value.classList.toggle('p2-patting', st.t < st.patUntil)
    headEl.value.classList.toggle('p2-sleeping', st.sleeping)
  }
  // 闭眼帧没有中间帧，用阈值切换，避免睁/闭两张图叠影
  if (lidEl.value) lidEl.value.style.opacity = st.lid > 0.5 ? '1' : '0'
  if (mouthEl.value) {
    const talking = st.t < st.talkUntil
    mouthEl.value.style.opacity = talking ? '1' : '0'
    mouthEl.value.style.transform = `scaleY(${talking ? (0.35 + 0.65 * Math.abs(Math.sin(st.t * 19))).toFixed(2) : 0.2})`
  }
  if (legLEl.value) legLEl.value.style.transform = `translateZ(0px) rotate(${st.legL.toFixed(4)}rad)`
  if (legREl.value) legREl.value.style.transform = `translateZ(0px) rotate(${st.legR.toFixed(4)}rad)`
  // 小幽灵独立渲染（屏幕坐标，不跟角色舞台硬绑定）
  if (ghostRootEl.value) {
    const scale = kk * z * (props.ghostTimer >= 0 ? 2 : 1)
    const gw = GHOST.w * scale
    const gh = GHOST.h * scale
    const bobX = gs.grabbed ? 0 : Math.sin(gs.bobT) * (TUNE.ghost.bobAmpX + gs.worry * TUNE.ghost.bobAmpWorry)
    const bobY = gs.grabbed ? 0 : Math.sin(gs.bobT * 1.55 + 1.2) * (TUNE.ghost.bobAmpY + gs.worry * TUNE.ghost.bobAmpWorryY)
    // 视口钳制：跟随/拖拽坐标本身没有边界，小幽灵会被带到屏幕外而“消失”，这里把最终位置钳在视口内
    const gx = clamp(gs.x - gw / 2 + bobX, 0, window.innerWidth - gw)
    const gy = clamp(gs.y - gh / 2 + bobY, 0, window.innerHeight - gh)
    ghostRootEl.value.style.transform =
      `translate3d(${gx.toFixed(2)}px, ${gy.toFixed(2)}px, 0)` +
      ` scale(${scale.toFixed(4)})`
    const hide = clipPlayer.useImage && clipPlayer.clip && clipPlayer.clip.hideGhost
    const o = hide ? '0' : '1'
    if (ghostRootEl.value.style.opacity !== o) ghostRootEl.value.style.opacity = o
    const pe = hide ? 'none' : 'auto'
    if (ghostRootEl.value.style.pointerEvents !== pe) ghostRootEl.value.style.pointerEvents = pe
  }

  // 地面阴影
  if (shadowEl.value) {
    const kz = kk * z
    const c = Math.cos(st.rot)
    const s = Math.sin(st.rot)
    const fx = st.x + (FOOT.x - COM.x) * kz * c - (FOOT.y - COM.y) * kz * s
    const bottom = window.innerHeight - 14
    const h = clamp((1 - (bottom - (st.y + (FOOT.y - COM.y) * kz)) / 420), 0.15, 1)
    shadowEl.value.style.transform =
      `translate3d(${fx.toFixed(1)}px, ${bottom}px, 0) scale(${(z * h).toFixed(2)})`
    shadowEl.value.style.opacity = (0.55 * h).toFixed(2)
  }

  // 气泡跟随头顶
  if (bubbleEl.value) {
    const kz = kk * z
    const c = Math.cos(st.rot)
    const s = Math.sin(st.rot)
    const hx = st.x + (HEAD_TOP.x - COM.x) * kz * c - (HEAD_TOP.y - COM.y) * kz * s
    const hy = st.y + st.hoverY + (HEAD_TOP.x - COM.x) * kz * s + (HEAD_TOP.y - COM.y) * kz * c
    bubbleEl.value.style.transform = `translate3d(${hx.toFixed(1)}px, ${(hy - 12).toFixed(1)}px, 0) translate(-50%, -100%)`
  }
}

function loop(ts) {
  raf = requestAnimationFrame(loop)
  if (!lastTs) lastTs = ts
  let dt = (ts - lastTs) / 1000
  lastTs = ts
  if (dt > 0.1) dt = 0.1
  // 座位元素可能随页面滚动：先同步目标点，再走物理
  syncGuardSeat()
  acc += dt
  const h = 1 / 120
  let guard = 0
  while (acc >= h && guard++ < 8) {
    step(h)
    acc -= h
  }
  render()
}

// ===== 交互 =====
let ptrLast = { x: 0, y: 0, t: 0 }

function onDown(e) {
  if (e.button !== 0) return
  if (!alphaData) return
  const l = toLocal(e.clientX, e.clientY)
  // 坐在「搞定了」上时，垂在按钮前的腿不拦截点击，保证按钮本身还能按
  if (st.mode === 'guard' && l.y >= SIT.y) return
  const overChar = alphaAt(l.x, l.y) >= 40
  const overGhost = !!(e.target && e.target.closest && e.target.closest('.p2-ghost-root'))
  // 幽灵在上层且这里没有角色实体 → 交给幽灵自己的拖动处理
  if (overGhost && !overChar) return
  if (!overChar) return

  st.sleeping = false
  st.sleepAt = st.t + TUNE.sleep.idleSec
  e.stopPropagation()
  e.preventDefault()
  st.grabbed = true
  st.dragging = false
  st.userMoved = true
  st.guard = null
  // 被抱走后不再跟着原座位
  st.guardEl = null
  st.seatReleased = false
  st.grab = l
  st.downX = e.clientX
  st.downY = e.clientY
  st.part = l.y < NECK.y ? 'head' : (l.y >= 665 ? (l.x < 330 ? 'legL' : 'legR') : 'body')
  // 摸头：仅立刻脸红 + 偏头，不强制闭眼（闭眼遮罩太大，停久了突兀）
  if (st.part === 'head') st.patUntil = st.t + TUNE.pat.duration
  st.mode = 'drag'
  st.lastTouch = st.t
  st.zT = 1
  st.pointer.x = e.clientX
  st.pointer.y = e.clientY
  st.pointer.vx = st.pointer.vy = 0
  st.pointer.t = st.t
  st.pointer.stamp = performance.now()
  st.pAccX = st.pAccY = 0
  ptrLast = { x: e.clientX, y: e.clientY, t: performance.now() }
  document.body.style.cursor = 'grabbing'
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function onMove(e) {
  const now = performance.now()
  const dt = Math.max(8, now - ptrLast.t) / 1000
  st.pointer.x = e.clientX
  st.pointer.y = e.clientY
  st.pointer.t = st.t
  if (st.grabbed) {
    st.pointer.vx = clamp((e.clientX - ptrLast.x) / dt, -2400, 2400)
    st.pointer.vy = clamp((e.clientY - ptrLast.y) / dt, -2400, 2400)
    st.pointer.stamp = now
    st.lastTouch = st.t
    if (!st.dragging && Math.hypot(e.clientX - st.downX, e.clientY - st.downY) > TUNE.click.dragDist) {
      st.dragging = true
    }
  }
  ptrLast = { x: e.clientX, y: e.clientY, t: now }
}

function onUp(e) {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
  document.body.style.cursor = ''
  if (!st.grabbed) return
  st.grabbed = false
  st.grab = null
  st.lastTouch = st.t

  if (!st.dragging) {
    st.userMoved = false
    st.lastTouch = st.t
    st.sleeping = false
    st.sleepAt = st.t + TUNE.sleep.idleSec

    // 摸头：闭眼、脸红、轻轻偏头
    if (st.part === 'head') {
      st.patUntil = st.t + TUNE.pat.duration
      st.mode = 'air'   // 让物理正常落回地面，避免停在 drag 状态
      say(['嘿嘿…', '好舒服', '再摸一下'][Math.floor(Math.random() * 3)])
      return
    }

    // 双击：原地转圈（延迟单击，避免先跳一下再转）
    const now = performance.now()
    if (now - st.lastClickAt < TUNE.click.doubleMs) {
      st.lastClickAt = 0
      if (clickTimer) {
        clearTimeout(clickTimer)
        clickTimer = 0
      }
      st.mode = 'air'
      st.vy = -220
      st.w = (Math.random() < 0.5 ? -1 : 1) * 10
      st.sqV = 0.12
      say('转圈圈～')
      return
    }
    st.lastClickAt = now
    if (clickTimer) clearTimeout(clickTimer)
    clickTimer = setTimeout(() => {
      clickTimer = 0
      if (st.grabbed) return
      // 单击：开心地跳一下
      emit('poke')
      st.mode = 'air'
      st.vy = -330
      st.sqV = 0.14
      st.w = (Math.random() - 0.5) * 0.8
    }, TUNE.click.singleDelay)
    return
  }

  // 松手时若指针落在「可坐」元素上 → 直接坐上去；否则按原逻辑甩出去落回地面
  const rx = (e && e.clientX != null) ? e.clientX : st.pointer.x
  const ry = (e && e.clientY != null) ? e.clientY : st.pointer.y
  const seat = findSeatAt(rx, ry)
  if (seat) {
    guardAt(seat)
    st.liftedPose = false     // 确保切到坐姿而不是提起姿态
    st.swingUntil = 0
    st.guardHopUntil = st.t + 0.55   // 落座小弹跳
    st.sqV = -0.12
    return
  }

  // 甩出去：保留指针速度和摆动角速度
  st.mode = 'air'
  st.vx = clamp(st.pointer.vx * 0.85, -1500, 1500)
  st.vy = clamp(st.pointer.vy * 0.8, -1500, 1500)
  st.w = clamp(st.w + st.pointer.vx * 0.0006, -14, 14)

  // 甩得够快 → 进入 swing 动作：保持倾斜、腿向后拖、加一点速度线
  const speed = Math.hypot(st.vx, st.vy)
  if (speed > TUNE.swing.speed || Math.abs(st.w) > TUNE.swing.angular) {
    st.swingUntil = st.t + clamp(speed / 900, 0.55, 1.2)
    st.swingPower = clamp(speed / 1000, 0.45, 1)
  }
}

function say(text) {
  emit('say', text)
}

// ===== 小幽灵独立拖拽 =====
function onGhostDown(e) {
  if (e.button !== 0) return
  gs.grabbed = true
  gs.dragging = false
  gs.downX = e.clientX
  gs.downY = e.clientY
  gs.offX = gs.x - e.clientX
  gs.offY = gs.y - e.clientY
  gs.lastX = e.clientX
  gs.lastY = e.clientY
  gs.lastT = performance.now()
  gs.vx = 0
  gs.vy = 0
  document.body.style.cursor = 'grabbing'
  window.addEventListener('pointermove', onGhostMove)
  window.addEventListener('pointerup', onGhostUp)
  window.addEventListener('pointercancel', onGhostUp)
}

function onGhostMove(e) {
  const now = performance.now()
  const dt = Math.max(8, now - gs.lastT) / 1000
  const nx = e.clientX + gs.offX
  const ny = e.clientY + gs.offY
  gs.vx = clamp((nx - gs.x) / dt, -1800, 1800)
  gs.vy = clamp((ny - gs.y) / dt, -1800, 1800)
  gs.x = nx
  gs.y = ny
  if (!gs.dragging && Math.hypot(e.clientX - gs.downX, e.clientY - gs.downY) > 6) {
    gs.dragging = true
  }
  gs.lastX = e.clientX
  gs.lastY = e.clientY
  gs.lastT = now
}

function onGhostUp() {
  window.removeEventListener('pointermove', onGhostMove)
  window.removeEventListener('pointerup', onGhostUp)
  window.removeEventListener('pointercancel', onGhostUp)
  document.body.style.cursor = ''
  if (!gs.grabbed) return
  gs.grabbed = false
  if (!gs.dragging) {
    gs.vx = 0
    gs.vy = 0
    say(['嘿嘿～', '我在这儿', '别戳我啦'][Math.floor(Math.random() * 3)])
  } else {
    gs.vx = clamp(gs.vx * 0.6, -900, 900)
    gs.vy = clamp(gs.vy * 0.6, -900, 900)
  }
}

// 鼠标靠近右上角 → 挽留
function onGlobalMove(e) {
  st.pointer.x = e.clientX
  st.pointer.y = e.clientY
  st.pointer.t = st.t
  const t = st.t
  if (t - st.leaveWarnAt < 40) return
  if (e.clientY > 60 || e.clientX < window.innerWidth - 190) return
  st.leaveWarnAt = t + 45
  say('诶…要走了吗？还没做完呢')
  st.target = footToCom({ x: window.innerWidth - 120, y: 200 })
  st.mode = 'seek'
  later(() => {
    if (!st.grabbed) {
      st.target = footToCom(st.home)
      st.mode = 'seek'
    }
  }, 2600)
}

// 自己溜达：只在同一高度缓慢横移，不自动跳跃、不突然放大
function wander() {
  later(wander, 22000 + Math.random() * 16000)
  if (st.grabbed || document.hidden) return
  if (st.sleeping) return
  if (Math.abs(st.lean) > 0.3) return // 正在靠墙发呆，不要自己走开
  if (st.t - st.lastTouch < 7) return
  // 正坐在座位/按钮上时先起身，否则落地逻辑会按 st.guard 把她拉回原位，看起来只换了图没走动
  if (st.guard || st.mode === 'guard') releaseGuard()
  const h = st.home
  const tx = clamp(h.x + (Math.random() * 280 - 140), 90, window.innerWidth - 90)
  st.target = footToCom({ x: tx, y: h.y })
  st.mode = 'seek'
  // 去程 + 停留 + 回家整段溜达都保持幽灵形象（总时长收紧到约 4 秒）
  st.strollUntil = st.t + 4.2
  later(() => {
    if (!st.grabbed && (st.mode === 'seek' || st.mode === 'ground')) {
      st.target = footToCom(st.home)
      st.mode = 'seek'
    }
  }, 3000)
}

function onResize() {
  measure()
  st.home = {
    x: clamp(st.home.x, 70, window.innerWidth - 70),
    y: clamp(st.home.y, 160, window.innerHeight - 10),
  }
  if (!st.grabbed) resetToHome()
}

onMounted(() => {
  measure()
  loadAlpha()
  loadManifest()
  const saved = localStorage.getItem(HOME_KEY)
  st.home = defaultHome()
  if (saved) {
    try {
      const p = JSON.parse(saved)
      if (p && p.x > 40 && p.x < window.innerWidth - 40) st.home = p
    } catch (e) {}
  }
  resetToHome()
  // 幽灵初始就落在它原本的位置，避免开场从左上角飞过来
  gs.x = st.x + (GHOST.anchor.x - COM.x) * k.value
  gs.y = st.y + (GHOST.anchor.y - COM.y) * k.value
  gs.vx = gs.vy = 0
  st.nextBlink = 1.5 + Math.random() * 2
  st.wanderAt = 8
  st.t = 0

  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('pointermove', onGlobalMove)
  window.addEventListener('resize', onResize)
  raf = requestAnimationFrame(loop)
  later(wander, 12000)
  // 首屏稳定后再预加载庆祝图，避免第一次完成任务时图片还没下载完
  later(() => { if (CLIPS.celebrate?.src) new Image().src = CLIPS.celebrate.src }, 2500)
  nextTick(render)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  if (clickTimer) clearTimeout(clickTimer)
  timers.forEach(clearTimeout)
  timers.length = 0
  window.removeEventListener('pointerdown', onDown, true)
  window.removeEventListener('pointermove', onGlobalMove)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
  window.removeEventListener('pointermove', onGhostMove)
  window.removeEventListener('pointerup', onGhostUp)
  window.removeEventListener('pointercancel', onGhostUp)
  document.body.style.cursor = ''
})

watch(() => props.happy, (v) => {
  if (v) {
    st.happyUntil = st.t + 0.05
    st.joyUntil = st.t + 1.8
  }
})

watch(() => props.bubble, (v) => {
  if (v) st.talkUntil = st.t + 3.2
})

watch(() => props.hasTasks, (v) => {
  if (!v) {
    st.target = null
    st.mode = 'ground'
  }
})

const bubbleText = computed(() => props.bubble)
</script>

<template>
  <!-- 小幽灵：独立个体，可单独拖动，未拖动时自主追随小幽 -->
  <div
    class="p2-ghost-root"
    ref="ghostRootEl"
    :style="{ width: GHOST.w + 'px', height: GHOST.h + 'px' }"
    @pointerdown.stop.prevent="onGhostDown"
  >
    <img class="p2-ghost-img" :class="{ clocking: ghostTimer >= 0 }" :src="SRC.ghostBody" alt="" draggable="false" />
    <!-- 倒计时：数字直接从幽灵身上「挖」出来，透出背后的颜色，而不是贴一块白底 -->
    <svg class="p2-ghost-hole" :class="{ on: ghostTimer >= 0 }" viewBox="0 0 117 117" aria-hidden="true">
      <defs>
        <mask id="p2GhostHoleMask" maskUnits="userSpaceOnUse" x="0" y="0" width="117" height="117">
          <image :href="MASCOT_BASE + '/layers/ghost-silhouette.webp'" x="0" y="0" width="117" height="117" />
          <text class="p2-ghost-hole-t" x="58" y="66" text-anchor="middle">{{ ghostClockText }}</text>
        </mask>
      </defs>
      <image :href="MASCOT_BASE + '/layers/ghost-blank.webp'" x="0" y="0" width="117" height="117" mask="url(#p2GhostHoleMask)" />
      <text class="p2-ghost-hole-edge" x="58" y="66" text-anchor="middle">{{ ghostClockText }}</text>
    </svg>
  </div>
  <div class="p2-root" aria-hidden="true" :style="{ visibility: booted ? 'visible' : 'hidden' }">
    <div class="p2-shadow" ref="shadowEl"></div>
    <div
      class="p2-stage"
      ref="stageEl"
      :style="{ width: cw + 'px', height: ch + 'px' }"
    >
      <div class="p2-inner" ref="innerEl">
        <div class="p2-wind" ref="windEl" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <div class="p2-breath" ref="breathEl">
        <div class="p2-layers" ref="layersEl">
          <div class="p2-wrap p2-leg-l" ref="legLEl">
            <img class="p2-layer" :src="SRC.legL" alt="" draggable="false" />
          </div>
          <div class="p2-wrap p2-leg-r" ref="legREl">
            <img class="p2-layer" :src="SRC.legR" alt="" draggable="false" />
          </div>
          <img class="p2-layer" :src="SRC.neck" alt="" draggable="false" />
          <img class="p2-layer" :src="SRC.body" alt="" draggable="false" />
          <div class="p2-wrap p2-head" ref="headEl">
            <img class="p2-layer" :src="SRC.head" alt="" draggable="false" />
            <img class="p2-lid" :src="SRC.headClosed" ref="lidEl" alt="" draggable="false" />
            <div class="p2-mouth" ref="mouthEl"></div>
            <div class="p2-blush p2-blush-l"></div>
            <div class="p2-blush p2-blush-r"></div>
            <img
              v-for="e in activeExprs"
              :key="e.id"
              class="p2-overlay p2-expr"
              :src="e.src"
              :style="overlayStyle(e)"
              alt=""
              draggable="false"
            />
          </div>
        </div>
        <!-- 动作图片层：pose / frames 片段在此播放，src 由播放器直接更新 -->
        <img class="p2-pose" ref="poseEl" alt="" draggable="false" />
        </div>
        <div class="p2-fx">
          <img
            v-for="f in activeFx"
            :key="f.id"
            class="p2-overlay"
            :src="f.src"
            :style="overlayStyle(f)"
            alt=""
            draggable="false"
          />
        </div>
        <div class="p2-fx-css" ref="fxCssEl" aria-hidden="true">
          <span class="p2-spark s1">✦</span>
          <span class="p2-spark s2">✦</span>
          <span class="p2-spark s3">✦</span>
          <span class="p2-spark s4">✦</span>
          <span class="p2-heart h1">♥</span>
          <span class="p2-heart h2">♥</span>
          <span class="p2-sweat"></span>
          <span class="p2-excl">!</span>
        </div>
      </div>
    </div>
  </div>
  <div v-if="bubbleText" ref="bubbleEl" class="pet-bubble p2-bubble">{{ bubbleText }}</div>
</template>
