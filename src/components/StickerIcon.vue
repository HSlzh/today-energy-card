<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { animate } from 'motion-v'

// 「计划通」贴纸 v4：底稿来自 Lucide（ISC License）
// lit = 被选中：统一的「入场弹一下 + 主元素多段动作 + 次级元素延迟联动 + 低频循环」
const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 22 },
  lit: { type: Boolean, default: false },
})

const root = ref(null)
let controls = []
let token = 0
const q = (sel) => root.value?.querySelector(sel) || null
const qa = (sel) => (root.value ? Array.from(root.value.querySelectorAll(sel)) : [])
const stopAll = () => {
  token += 1
  controls.forEach(c => c?.stop?.())
  controls = []
}
const run = (el, keyframes, options) => {
  if (el) controls.push(animate(el, keyframes, options))
}
// 同一类元素错峰执行（蒸汽 / 音柱 / 火星 / 气泡）
const runEach = (sel, keyframes, options, stagger = 0.1) => {
  qa(sel).forEach((el, i) => {
    run(el, keyframes, { ...options, delay: (options.delay || 0) + i * stagger })
  })
}
const resetStyles = () => {
  if (!root.value) return
  root.value.style.transform = ''
  root.value.style.opacity = ''
  root.value.querySelectorAll('*').forEach((el) => {
    el.style.transform = ''
    el.style.opacity = ''
  })
}
// 所有贴纸共用的入场：明显回弹
const popIn = () => run(root.value, { scale: [0.82, 1.1, 1] }, { duration: 0.5, easing: [0.34, 1.56, 0.64, 1] })

const play = () => {
  stopAll()
  const name = props.name
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (name === 'bulb') {
    const body = q('.bulb-body')
    const glow = q('.bulb-glow')
    const rays = q('.bulb-rays')
    if (reduce) {
      if (glow) glow.style.opacity = '.22'
      if (rays) rays.style.opacity = '.85'
      return
    }
    // 三段：旋转 → 停顿 → 点亮
    const myToken = token
    animate(body, { rotate: [0, 360] }, { duration: 0.62, easing: [0.65, 0, 0.35, 1] })
      .then(() => {
        if (myToken !== token) return
        return animate(body, { rotate: 360 }, { duration: 0.16 })
      })
      .then(() => {
        if (myToken !== token) return
        run(body, { scale: [1, 1.08, 1] }, { duration: 0.5, easing: [0.34, 1.56, 0.64, 1] })
        run(glow, { opacity: [0, 0.32, 0.18] }, { duration: 0.8, easing: 'ease-out' })
        run(rays, { opacity: [0, 1], scale: [0.55, 1] }, { duration: 0.5, easing: [0.34, 1.56, 0.64, 1] })
        run(glow, { opacity: [0.14, 0.26] }, { duration: 1.8, delay: 0.9, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      })
    return
  }

  if (reduce) return
  popIn()

  const motions = {
    // 盖章：高高抬起 → 重重砸下 → 明显余震，墨迹冲击环扩散
    stamp: () => {
      run(q('.stamp-body'), { y: [0, -4, -4, 0], scale: [1, 1.08, 1.12, 0.88], rotate: [0, -10, -10, 0] }, { duration: 0.75, easing: [0.2, 0.7, 0.4, 1] })
      run(q('.stamp-body'), { scale: [0.88, 1.06, 1] }, { duration: 0.5, delay: 0.75, easing: [0.34, 1.56, 0.64, 1] })
      run(q('.stamp-ripple'), { scale: [0.3, 2.1], opacity: [0.6, 0] }, { duration: 0.7, delay: 0.72, easing: 'ease-out' })
    },
    // 太阳：光芒整圈甩起来并向外爆开，核心弹大
    sun: () => {
      run(q('.sun-rays'), { rotate: [0, 360], scale: [0.55, 1.22, 1] }, { duration: 0.9, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.sun-rays'), { rotate: [360, 720] }, { duration: 16, delay: 0.9, easing: 'linear' })
      run(q('.sun-core'), { scale: [0.5, 1.3, 1] }, { duration: 0.8, delay: 0.02, easing: [0.34, 1.56, 0.64, 1] })
    },
    // 月亮：大幅阻尼摆动，两颗小星向外飞开后闪烁
    moon: () => {
      run(q('.moon-body'), { rotate: [-24, 14, -7, 3, 0], y: [-1.6, 0.6, -0.3, 0.1, 0] }, { duration: 1.25, easing: 'easeOut' })
      run(q('.moon-body'), { rotate: [-6, 6], y: [-0.6, 0.6] }, { duration: 3.4, delay: 1.25, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.moon-spark.spark-a'), { x: [0, 1.4], y: [0, -1.4], scale: [0, 1.7, 1], opacity: [0, 1, 0.9] }, { duration: 0.65, delay: 0.25, easing: [0.34, 1.56, 0.64, 1] })
      run(q('.moon-spark.spark-b'), { x: [0, -1.4], y: [0, 1.4], scale: [0, 1.7, 1], opacity: [0, 1, 0.9] }, { duration: 0.65, delay: 0.4, easing: [0.34, 1.56, 0.64, 1] })
      runEach('.moon-spark', { opacity: [0.25, 1] }, { duration: 1.7, delay: 1.05, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }, 0.35)
    },
    // 书：几乎翻到侧面再翻回来，落定后呼吸
    book: () => {
      run(q('.book-body'), { rotateY: [-95, 14, -5, 0], rotate: [-10, 7, -2, 0], scale: [0.8, 1.1, 0.98, 1], y: [-1.6, 0, 0, 0] }, { duration: 1.05, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.book-body'), { scale: [1, 1.05], y: [0, -0.6] }, { duration: 3, delay: 1.05, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
    },
    // 耳机：从高处落下砸出回弹，三根音柱大幅跳动
    headphones: () => {
      run(q('.headphones-body'), { y: [-5, 0, 0], scale: [0.82, 1.08, 1] }, { duration: 0.85, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.headphones-body'), { y: [-1.1, 1.1] }, { duration: 2.4, delay: 0.85, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      runEach('.hp-bar', { scaleY: [0.15, 1.25, 0.4, 1.1, 0.15] }, { duration: 1.4, delay: 0.5, easing: 'easeInOut', repeat: Infinity }, 0.12)
    },
    // 咖啡：杯子沉一下，三缕热气大幅升起、错峰淡出
    coffee: () => {
      run(q('.coffee-body'), { y: [0, 1.6, 0], scale: [1, 0.95, 1] }, { duration: 0.55, easing: [0.3, 0.9, 0.4, 1] })
      runEach('.coffee-steam path', { y: [0, -2.2, -3.4], x: [0, 0.5, 0.2], opacity: [0, 0.95, 0] }, { duration: 1.9, delay: 0.1, easing: 'easeOut', repeat: Infinity, repeatDelay: 0.2 }, 0.3)
    },
    // 樱桃：大角度阻尼摇晃，叶子夸张地跟着颤
    cherry: () => {
      run(q('.cherry-body'), { rotate: [-20, 13, -7, 3, 0] }, { duration: 1.35, easing: 'easeOut' })
      run(q('.cherry-body'), { rotate: [-6, 6] }, { duration: 2.6, delay: 1.35, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.cherry-leaf'), { rotate: [-16, 10, -4, 0], scale: [1, 1.15, 1] }, { duration: 1, delay: 0.15, easing: 'easeOut' })
      run(q('.cherry-leaf'), { rotate: [-5, 5] }, { duration: 2.2, delay: 1.15, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
    },
    // 便签：被风高高掀起，翻着落下，折角弹开
    note: () => {
      run(q('.note-body'), { y: [-4, 0, 0], rotate: [-14, 6, 0], scale: [0.85, 1.06, 1] }, { duration: 0.8, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.note-body'), { rotate: [-3.5, 3.5] }, { duration: 2.4, delay: 0.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.note-fold'), { rotate: [-30, 0], scale: [0.65, 1] }, { duration: 0.65, delay: 0.25, easing: [0.34, 1.56, 0.64, 1] })
    },
    // 铅笔：大幅落笔、横划、抬起，再落笔
    pencil: () => {
      run(q('.pencil-body'), { x: [0, -1.8, 1.6, -1.2, 1, 0], y: [0, 1, 0.2, 0.9, 0.1, 0], rotate: [-10, 5, -6, 4, -3, 0] }, { duration: 1.8, easing: 'easeInOut', repeat: Infinity, repeatDelay: 0.5 })
    },
    // 星星：从很小炸开、转过半圈，两颗小星向外飞开
    star: () => {
      run(q('.star-body'), { scale: [0.5, 1.35, 0.92, 1.12, 1], rotate: [-45, 18, -6, 2, 0] }, { duration: 1.05, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.star-body'), { scale: [1, 1.1], rotate: [0, 8] }, { duration: 2.2, delay: 1.05, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.star-spark.spark-a'), { x: [0, 1.6], y: [0, -1.6], scale: [0, 1.8, 1], opacity: [0, 1, 0.9] }, { duration: 0.65, delay: 0.2, easing: [0.34, 1.56, 0.64, 1] })
      run(q('.star-spark.spark-b'), { x: [0, -1.6], y: [0, 1.6], scale: [0, 1.8, 1], opacity: [0, 1, 0.9] }, { duration: 0.65, delay: 0.35, easing: [0.34, 1.56, 0.64, 1] })
      runEach('.star-spark', { opacity: [0.25, 1] }, { duration: 1.6, delay: 1, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }, 0.35)
    },
    // 火：火苗明显窜动，火星大幅上飘
    flame: () => {
      run(q('.flame-body'), { scale: [1, 0.85, 1.16, 0.94, 1.05, 1], rotate: [-4, 5, -3, 2, 0], y: [0, -1, 0.2, -0.4, 0] }, { duration: 1.5, easing: 'easeInOut', repeat: Infinity })
      runEach('.ember', { y: [0, -5], x: [0, 0.8], opacity: [1, 0], scale: [1.2, 0.4] }, { duration: 2.2, delay: 0.15, easing: 'easeOut', repeat: Infinity }, 0.5)
    },
    // 猫：大幅度好奇歪头，再左右摇
    cat: () => {
      run(q('.cat-body'), { rotate: [-14, 8, -4, 0], y: [1.8, -0.4, 0, 0], scale: [0.88, 1.06, 1] }, { duration: 1, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.cat-body'), { rotate: [-4, 4], y: [-0.6, 0.6] }, { duration: 3.2, delay: 1, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
    },
    // 鱼：猛地前窜，再大幅度摆尾游动，气泡上浮
    fish: () => {
      run(q('.fish-body'), { x: [0, 3, 1.2, 0], rotate: [0, -4, 2, 0] }, { duration: 0.8, easing: [0.22, 0.9, 0.3, 1] })
      run(q('.fish-body'), { x: [-0.9, 0.9], rotate: [-1.5, 1.5] }, { duration: 2.2, delay: 0.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.fish-tail'), { rotate: [-24, 16, -10, 5, 0] }, { duration: 1.15, easing: 'easeOut' })
      run(q('.fish-tail'), { rotate: [-14, 14] }, { duration: 1.4, delay: 1.15, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      runEach('.bubble', { y: [0, -4], x: [0, 0.6], opacity: [0, 0.9, 0], scale: [0.5, 1.2, 1] }, { duration: 2.2, delay: 0.2, easing: 'easeOut', repeat: Infinity }, 0.45)
    },
  }
  motions[name]?.()
}

watch(() => props.lit, (v) => {
  if (v) play()
  else {
    stopAll()
    resetStyles()
  }
})
onMounted(() => { if (props.lit) play() })
onUnmounted(stopAll)
</script>

<template>
  <svg
    ref="root"
    class="sticker-icon"
    :class="[`sticker-icon--${name}`, { 'is-lit': lit }]"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--stamp-ink)"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <!-- 打卡章：落下时的墨迹冲击环 -->
    <g v-if="name === 'stamp'">
      <circle class="stamp-ripple" cx="12" cy="19.4" r="2.6" stroke="var(--stamp-accent)" stroke-width="1.2" opacity="0" />
      <path
        class="stamp-body"
        d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13m10 2.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1zM5 22h14"
      />
    </g>

    <!-- 太阳：光芒整圈甩起来 -->
    <g v-else-if="name === 'sun'">
      <circle class="sun-core" cx="12" cy="12" r="4" />
      <g class="sun-rays">
        <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </g>
    </g>

    <!-- 月亮：阻尼摇晃，小星错峰亮起 -->
    <g v-else-if="name === 'moon'">
      <circle class="moon-spark spark-a" cx="19.8" cy="4.6" r="1" fill="var(--stamp-accent)" stroke="none" opacity="0" />
      <circle class="moon-spark spark-b" cx="4.8" cy="17.2" r="0.8" fill="var(--stamp-accent)" stroke="none" opacity="0" />
      <path
        class="moon-body"
        d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
      />
    </g>

    <!-- 书：侧转翻页后呼吸 -->
    <path
      v-else-if="name === 'book'"
      class="book-body"
      d="M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z"
    />

    <!-- 灯泡：旋转 → 停顿 → 点亮 -->
    <g v-else-if="name === 'bulb'">
      <circle class="bulb-glow" cx="12" cy="10" r="9" fill="var(--stamp-accent)" stroke="none" opacity="0" />
      <g class="bulb-rays" stroke="var(--stamp-accent)" opacity="0">
        <path d="M12 1.2v1.6M12 18.2v1.2M2.6 10h1.6M19.8 10h1.6M5.2 3.2l1.1 1.1M17.7 15.7l1.1 1.1M18.8 3.2l-1.1 1.1M6.3 15.7l-1.1 1.1" />
      </g>
      <path
        class="bulb-body"
        d="M15 14c.2-1 .7-1.7 1.5-2.5c1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5c.7.7 1.3 1.5 1.5 2.5m0 4h6m-5 4h4"
      />
    </g>

    <!-- 耳机：落下回弹，音柱错峰跳动 -->
    <g v-else-if="name === 'headphones'">
      <path
        class="headphones-body"
        d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"
      />
      <g class="hp-bars" stroke="var(--stamp-accent)">
        <path class="hp-bar" d="M9.4 12.4v-2.4" />
        <path class="hp-bar" d="M12 12.8v-3.6" />
        <path class="hp-bar" d="M14.6 12.4v-2.4" />
      </g>
    </g>

    <!-- 咖啡：杯子落定，热气依次升起 -->
    <g v-else-if="name === 'coffee'">
      <g class="coffee-steam" stroke="var(--stamp-accent)">
        <path d="M6 2v2" />
        <path d="M10 2v2" />
        <path d="M14 2v2" />
      </g>
      <path
        class="coffee-body"
        d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"
      />
    </g>

    <!-- 樱桃：阻尼摇摆，叶子晚半拍 -->
    <g v-else-if="name === 'cherry'" class="cherry-body">
      <path d="M2 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3c-2.5-2-5 .24-5 3m10 0a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3c-2.5-2-5 .24-5 3" />
      <path d="M7 14c3.22-2.91 4.29-8.75 5-12c1.66 2.38 4.94 9 5 12" />
      <path class="cherry-leaf" d="M22 9c-4.29 0-7.14-2.33-10-7c5.71 0 10 4.67 10 7" stroke="var(--stamp-accent)" />
    </g>

    <!-- 便签：掀起一角，落到桌上轻摇 -->
    <g v-else-if="name === 'note'" class="note-body">
      <path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" />
      <path class="note-fold" d="M15 3v5a1 1 0 0 0 1 1h5" />
    </g>

    <!-- 铅笔：一笔一笔写 -->
    <path
      v-else-if="name === 'pencil'"
      class="pencil-body"
      d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4"
    />

    <!-- 星星：闪一下，小星随后亮起 -->
    <g v-else-if="name === 'star'">
      <path
        class="star-body"
        d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"
      />
      <g stroke="var(--stamp-accent)" stroke-width="1.4">
        <path class="star-spark spark-a" d="M19.4 3.2v2.4M18.2 4.4h2.4" opacity="0" />
        <path class="star-spark spark-b" d="M4.6 16.8v2M3.6 17.8h2" opacity="0" />
      </g>
    </g>

    <!-- 火：火苗抖动，火星上飘 -->
    <g v-else-if="name === 'flame'">
      <path
        class="flame-body"
        d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0a5 5 0 0 1 1-3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
      />
      <circle class="ember ember-a" cx="13.4" cy="5.6" r="0.8" fill="var(--stamp-accent)" stroke="none" opacity="0" />
      <circle class="ember ember-b" cx="10.6" cy="7.2" r="0.65" fill="var(--stamp-accent)" stroke="none" opacity="0" />
    </g>

    <!-- 猫：好奇歪头，再慢慢晃 -->
    <g v-else-if="name === 'cat'" class="cat-body">
      <path d="M12 5c.67 0 1.35.09 2 .26c1.78-2 5.03-2.84 6.42-2.26c1.4.58-.42 7-.42 7c.57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44c0 0-1.89-6.42-.5-7s4.72.23 6.5 2.23A9 9 0 0 1 12 5m-4 9v.5m8-.5v.5" />
      <path d="M11.25 16.25h1.5L12 17z" />
    </g>

    <!-- 鱼：窜一下再摆尾，气泡上浮 -->
    <g v-else-if="name === 'fish'">
      <circle class="bubble bubble-a" cx="20.4" cy="6.4" r="1" stroke="var(--stamp-accent)" opacity="0" />
      <circle class="bubble bubble-b" cx="18.4" cy="3.8" r="0.7" stroke="var(--stamp-accent)" opacity="0" />
      <path
        class="fish-body"
        d="M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6M18 12v.5"
      />
      <path
        class="fish-tail"
        d="M16 17.93a9.77 9.77 0 0 1 0-11.86m-9 4.6C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5c-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"
      />
      <path
        d="M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4m0 11.86l-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98"
      />
    </g>
  </svg>
</template>

<style scoped>
.sticker-icon { display: inline-block; vertical-align: middle; transform-origin: 50% 50%; overflow: visible; }

/* 以自身包围盒为原点的图标 */
.sticker-icon .moon-body,
.sticker-icon .book-body,
.sticker-icon .note-body,
.sticker-icon .star-body,
.sticker-icon .headphones-body,
.sticker-icon .coffee-body,
.sticker-icon .fish-body {
  transform-box: fill-box;
  transform-origin: center;
}
.sticker-icon .flame-body,
.sticker-icon .cat-body {
  transform-box: fill-box;
  transform-origin: 50% 100%;
}

/* 粒子 / 次级元素 */
.sticker-icon .moon-spark,
.sticker-icon .star-spark,
.sticker-icon .ember,
.sticker-icon .bubble {
  transform-box: fill-box;
  transform-origin: center;
}
.sticker-icon .hp-bar { transform-box: fill-box; transform-origin: 50% 100%; }
.sticker-icon .cherry-leaf { transform-box: fill-box; transform-origin: 0% 100%; }
.sticker-icon .note-fold { transform-box: fill-box; transform-origin: 0% 0%; }

/* 以指定坐标旋转 / 缩放 */
.sticker-icon--stamp .stamp-body { transform-origin: 12px 13px; }
.sticker-icon--stamp .stamp-ripple { transform-origin: 12px 19.4px; }
.sticker-icon--sun .sun-rays { transform-origin: 12px 12px; }
.sticker-icon--sun .sun-core { transform-origin: 12px 12px; }
.sticker-icon--bulb .bulb-body { transform-origin: 12px 10.8px; }
.sticker-icon--bulb .bulb-rays { transform-origin: 12px 10.4px; }
.sticker-icon--cherry .cherry-body { transform-origin: 12px 2.5px; }
.sticker-icon--pencil .pencil-body { transform-origin: 4px 20px; }
.sticker-icon--fish .fish-tail { transform-origin: 15px 12px; }
</style>
