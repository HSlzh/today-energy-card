<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { animate } from 'motion-v'

// 「计划通」贴纸 v3：底稿改用 Lucide（专业图标库，2px 圆头线条 / 24 网格）
// lit = 被选中：每枚图标都有自己的 Motion 小动画
// 图标来源：Lucide（ISC License），路径数据保持原样，仅增加动画分组
const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 22 },
  lit: { type: Boolean, default: false },
})

const root = ref(null)
let controls = []
let token = 0
const q = (sel) => root.value?.querySelector(sel) || null
const stopAll = () => {
  token += 1
  controls.forEach(c => c?.stop?.())
  controls = []
}
const run = (el, keyframes, options) => {
  if (el) controls.push(animate(el, keyframes, options))
}

const play = () => {
  stopAll()
  const name = props.name
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const body = q('.bulb-body')

  if (name === 'bulb') {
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
  const motions = {
    stamp: () => run(q('.stamp-body'), { scale: [1.16, 0.93, 1], rotate: [-3, -1, 0] }, { duration: 0.5, easing: [0.2, 0.9, 0.3, 1.35] }),
    sun: () => run(q('.sun-rays'), { rotate: 360 }, { duration: 20, easing: 'linear', repeat: Infinity }),
    moon: () => run(q('.moon-body'), { rotate: [-5, 5] }, { duration: 3.6, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    book: () => run(q('.book-body'), { scale: [1, 1.06, 1] }, { duration: 2.8, easing: 'easeInOut', repeat: Infinity }),
    headphones: () => run(q('.headphones-body'), { y: [-0.6, 0.6], scale: [1, 1.03] }, { duration: 2.2, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    coffee: () => run(q('.coffee-steam'), { y: [-1.4, 0.6], opacity: [0.35, 1] }, { duration: 1.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    cherry: () => run(q('.cherry-body'), { rotate: [-5, 5] }, { duration: 2.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    note: () => run(q('.note-body'), { rotate: [-2.5, 2.5] }, { duration: 2.6, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    pencil: () => run(q('.pencil-body'), { rotate: [-7, 4] }, { duration: 1.9, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    star: () => run(q('.star-body'), { scale: [1, 1.13], rotate: [0, 6] }, { duration: 1.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    flame: () => run(q('.flame-body'), { scale: [1, 0.94, 1.05, 1], y: [0, -0.6, 0] }, { duration: 1.2, easing: 'easeInOut', repeat: Infinity }),
    cat: () => run(q('.cat-body'), { rotate: [-2.5, 2.5] }, { duration: 3, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    fish: () => {
      run(q('.fish-tail'), { rotate: [-9, 9] }, { duration: 1.5, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      run(q('.fish-body'), { x: [-0.5, 0.5] }, { duration: 2.4, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
    },
  }
  motions[name]?.()
}

watch(() => props.lit, (v) => {
  if (v) play()
  else {
    stopAll()
    const body = q('.bulb-body')
    const glow = q('.bulb-glow')
    const rays = q('.bulb-rays')
    if (body) body.style.transform = ''
    if (glow) glow.style.opacity = '0'
    if (rays) { rays.style.opacity = '0'; rays.style.transform = '' }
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
    <!-- 打卡章 -->
    <path
      v-if="name === 'stamp'"
      class="stamp-body"
      d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13m10 2.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1zM5 22h14"
    />

    <!-- 太阳：光芒慢慢转 -->
    <g v-else-if="name === 'sun'">
      <circle cx="12" cy="12" r="4" />
      <g class="sun-rays">
        <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </g>
    </g>

    <!-- 月亮：轻轻晃 -->
    <path
      v-else-if="name === 'moon'"
      class="moon-body"
      d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
    />

    <!-- 书：呼吸 -->
    <path
      v-else-if="name === 'book'"
      class="book-body"
      d="M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z"
    />

    <!-- 灯泡：点亮时先转一圈，再亮起来 -->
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

    <!-- 耳机：轻轻浮动 -->
    <path
      v-else-if="name === 'headphones'"
      class="headphones-body"
      d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"
    />

    <!-- 咖啡：热气会飘 -->
    <g v-else-if="name === 'coffee'">
      <g class="coffee-steam" stroke="var(--stamp-accent)">
        <path d="M6 2v2M10 2v2M14 2v2" />
      </g>
      <path
        class="coffee-body"
        d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"
      />
    </g>

    <!-- 樱桃：挂着小晃 -->
    <g v-else-if="name === 'cherry'" class="cherry-body">
      <path d="M2 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3c-2.5-2-5 .24-5 3m10 0a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3c-2.5-2-5 .24-5 3" />
      <path d="M7 14c3.22-2.91 4.29-8.75 5-12c1.66 2.38 4.94 9 5 12" />
      <path d="M22 9c-4.29 0-7.14-2.33-10-7c5.71 0 10 4.67 10 7" stroke="var(--stamp-accent)" />
    </g>

    <!-- 便签：轻轻歪头 -->
    <g v-else-if="name === 'note'" class="note-body">
      <path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" />
      <path d="M15 3v5a1 1 0 0 0 1 1h5" />
    </g>

    <!-- 铅笔：写字时的摆动 -->
    <path
      v-else-if="name === 'pencil'"
      class="pencil-body"
      d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4"
    />

    <!-- 星星：一闪一闪 -->
    <path
      v-else-if="name === 'star'"
      class="star-body"
      d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"
    />

    <!-- 火：火苗跳动 -->
    <path
      v-else-if="name === 'flame'"
      class="flame-body"
      d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0a5 5 0 0 1 1-3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
    />

    <!-- 猫：轻轻摇头 -->
    <g v-else-if="name === 'cat'" class="cat-body">
      <path d="M12 5c.67 0 1.35.09 2 .26c1.78-2 5.03-2.84 6.42-2.26c1.4.58-.42 7-.42 7c.57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44c0 0-1.89-6.42-.5-7s4.72.23 6.5 2.23A9 9 0 0 1 12 5m-4 9v.5m8-.5v.5" />
      <path d="M11.25 16.25h1.5L12 17z" />
    </g>

    <!-- 鱼：摆尾游动 -->
    <g v-else-if="name === 'fish'">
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
.sticker-icon { display: inline-block; vertical-align: middle; }

/* 需要以自身包围盒为原点的图标 */
.sticker-icon .moon-body,
.sticker-icon .book-body,
.sticker-icon .note-body,
.sticker-icon .star-body {
  transform-box: fill-box;
  transform-origin: center;
}
.sticker-icon .flame-body,
.sticker-icon .cat-body {
  transform-box: fill-box;
  transform-origin: 50% 100%;
}

/* 以指定坐标旋转的图标 */
.sticker-icon--stamp .stamp-body { transform-origin: 12px 13px; }
.sticker-icon--sun .sun-rays { transform-origin: 12px 12px; }
.sticker-icon--bulb .bulb-body { transform-origin: 12px 10.8px; }
.sticker-icon--bulb .bulb-rays { transform-origin: 12px 10.4px; }
.sticker-icon--cherry .cherry-body { transform-origin: 12px 2.5px; }
.sticker-icon--pencil .pencil-body { transform-origin: 4px 20px; }
.sticker-icon--fish .fish-tail { transform-origin: 15px 12px; }
</style>
