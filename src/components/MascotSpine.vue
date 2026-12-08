<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { Application, Assets } from 'pixi.js'
import { Spine } from 'pixi-spine'

const containerEl = ref(null)
const status = ref('加载中…')

let app = null
let spine = null
let tickerFn = null

// 把 mesh 顶点从「整画布像素坐标」反变换到骨头局部空间。
// 运行时计算的 world = boneMatrix * vertex，因此令 vertex' = inv(boneMatrix) * 原顶点，
// setup 姿态下 world 就等于原画布像素坐标（每层拼回原位）。
function convertMeshVerticesToBoneLocal(spineObj) {
  const sk = spineObj.skeleton
  sk.updateWorldTransform()
  const done = new Set()
  for (const slot of sk.slots) {
    const att = slot.getAttachment()
    if (!att || att.type !== 2 /* MeshAttachment */) continue
    if (att.bones || !att.vertices || att.vertices.length === 0) continue
    if (done.has(att.vertices)) continue // linked mesh 共享数组时只转一次
    done.add(att.vertices)

    const m = slot.bone.matrix
    const A = m.a, B = m.b, C = m.c, D = m.d, TX = m.tx, TY = m.ty
    const det = A * D - B * C
    if (!det) continue
    const ia = D / det, ib = -B / det, ic = -C / det, id = A / det
    const itx = (C * TY - D * TX) / det
    const ity = (B * TX - A * TY) / det

    const v = att.vertices
    for (let i = 0; i < v.length; i += 2) {
      const x = v[i], y = v[i + 1]
      v[i] = ia * x + ic * y + itx
      v[i + 1] = ib * x + id * y + ity
    }
  }
}

async function init() {
  const el = containerEl.value
  const w = el.clientWidth
  const h = el.clientHeight

  app = new Application({
    width: w,
    height: h,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  })
  el.appendChild(app.view)
  app.view.style.display = 'block'
  app.view.style.width = '100%'
  app.view.style.height = '100%'

  // 先预加载 atlas（含 atlas.png），再把 atlas 传给 json 解析器，避免嵌套加载路径出问题
  const atlas = await Assets.load('/spine/xiaoyou/skeleton.atlas')
  const data = await Assets.load({ src: '/spine/xiaoyou/skeleton.json', data: { spineAtlas: atlas } })
  spine = new Spine(data.spineData)
  spine.autoUpdate = false // 我们自己每帧驱动，顺序可控
  app.stage.addChild(spine)

  // StretchyStudio 导出的 mesh 顶点是「整画布像素坐标(Y 向下)」，
  // 而运行时把顶点当骨头局部坐标再乘一次骨头世界矩阵 → 每层被二次偏移/翻转。
  // 用运行时自己的骨头矩阵把顶点反变换回局部空间，使 setup 姿态下精确落回原画布位置。
  convertMeshVerticesToBoneLocal(spine)

  // 先算一帧世界变换，再取包围盒做适配
  spine.update(0)
  const b = spine.getBounds()
  const vw = app.screen.width
  const vh = app.screen.height
  const scale = Math.min(vw / b.width, vh / b.height) * 0.92
  spine.scale.set(scale)
  spine.x = vw / 2 - (b.x + b.width / 2) * scale
  spine.y = vh - 24 - (b.y + b.height) * scale // 脚贴近底部，留 24px

  const sk = spine.skeleton
  const torso = sk.findBone('torso')
  const head = sk.findBone('head')
  const eyes = sk.findBone('eyes')
  const lArm = sk.findBone('leftArm')
  const rArm = sk.findBone('rightArm')

  let t = 0
  let nextBlink = 2.5
  let blinkT = 0
  let blinking = false
  let blinkScale = 1

  tickerFn = () => {
    const dt = app.ticker.deltaMS / 1000
    t += dt

    // 呼吸：torso 是上半身共同父骨，单源缩放 → 所有层一起变形，无缝隙
    const breath = Math.sin(t * 1.6)
    torso.scaleY = 1 + breath * 0.028
    torso.scaleX = 1 + breath * 0.014

    // 转头 2.5D：head 带全部五官一起转 + 轻微横向挤压模拟透视
    const look = Math.sin(t * 0.5)
    head.rotation = look * 0.07
    head.scaleX = 1 + look * 0.035

    // 手臂自然摆动
    lArm.rotation = Math.sin(t * 1.1) * 0.09
    rArm.rotation = -Math.sin(t * 1.1) * 0.09

    // 眼部微张合（跟随呼吸）
    eyes.scaleY = 1 + breath * 0.06

    // 眨眼：压低 eyes 骨 Y 缩放，眼白+瞳孔一起合拢（mesh 不吃 alpha，必须用形变）
    if (!blinking) {
      nextBlink -= dt
      if (nextBlink <= 0) {
        blinking = true
        blinkT = 0
      }
      blinkScale = 1
    } else {
      blinkT += dt
      const p = Math.min(blinkT / 0.14, 1)
      const closed = p < 0.5 ? p * 2 : (1 - p) * 2 // 0→1→0
      blinkScale = 1 - closed * 0.94
      if (blinkT >= 0.14) {
        blinking = false
        nextBlink = 3 + Math.random() * 3
        blinkScale = 1
      }
    }
    eyes.scaleY *= blinkScale

    spine.update(dt)
  }
  app.ticker.add(tickerFn)

  status.value = '就绪 ✓ 呼吸 / 转头 / 摆臂 / 眨眼 都在跑'
}

onMounted(() => {
  init().catch((e) => {
    console.error(e)
    status.value = '出错：' + (e && e.message ? e.message : String(e))
  })
})

onUnmounted(() => {
  if (tickerFn && app) app.ticker.remove(tickerFn)
  if (app) {
    app.destroy(true, { children: true })
    app = null
  }
  spine = null
})
</script>

<template>
  <div class="spine-test">
    <div ref="containerEl" class="spine-stage" />
    <div class="spine-hint">{{ status }}</div>
  </div>
</template>

<style scoped>
.spine-test {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: linear-gradient(180deg, #eaf1ff 0%, #f7edff 100%);
}
.spine-stage {
  width: 100%;
  height: 100%;
}
.spine-hint {
  position: absolute;
  top: 12px;
  left: 12px;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 12px;
  color: #4a4a6a;
  background: rgba(255, 255, 255, 0.75);
  padding: 5px 10px;
  border-radius: 8px;
  pointer-events: none;
}
</style>
