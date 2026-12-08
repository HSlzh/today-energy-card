<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { animate } from 'motion-v'

// 「计划通」贴纸：统一印章墨色 + 纸面填充
// lit = 被选中/点亮：用 Motion 编排每个图标自己的小动画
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
    const filament = q('.bulb-filament')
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
        run(body, { scale: [1, 1.07, 1] }, { duration: 0.5, easing: [0.34, 1.56, 0.64, 1] })
        run(glow, { opacity: [0, 0.32, 0.18] }, { duration: 0.8, easing: 'ease-out' })
        run(rays, { opacity: [0, 1], scale: [0.55, 1] }, { duration: 0.5, easing: [0.34, 1.56, 0.64, 1] })
        run(filament, { opacity: [0.25, 1] }, { duration: 0.5, easing: 'ease-out', repeat: Infinity, repeatType: 'reverse' })
        run(glow, { opacity: [0.14, 0.26] }, { duration: 1.8, delay: 0.9, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' })
      })
    return
  }

  if (reduce) return
  const motions = {
    stamp: () => run(q('.stamp-check'), { scale: [1.65, 0.94, 1], opacity: [0, 1, 1] }, { duration: 0.5, easing: [0.2, 0.9, 0.3, 1.4] }),
    sun: () => run(q('.sun-rays'), { rotate: 360 }, { duration: 14, easing: 'linear', repeat: Infinity }),
    moon: () => run(q('.moon-body'), { rotate: [-4, 4] }, { duration: 3.2, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    coffee: () => run(q('.coffee-steam'), { y: [-1, 1], opacity: [0.35, 1] }, { duration: 1.7, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    star: () => run(q('.star-body'), { scale: [1, 1.12] }, { duration: 1.8, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
    flame: () => run(q('.flame-body'), { scale: [1, 0.95, 1.04, 1] }, { duration: 1.3, easing: 'easeInOut', repeat: Infinity }),
    cat: () => run(q('.cat-eyes'), { opacity: [1, 0.1, 1] }, { duration: 0.3, delay: 1.4, repeat: Infinity, repeatDelay: 3.4 }),
    tomato: () => run(q('.tomato-leaf'), { rotate: [0, -7, 5, 0] }, { duration: 2.6, easing: 'easeInOut', repeat: Infinity }),
    fish: () => run(q('.fish-body'), { x: [-0.7, 0.7] }, { duration: 2.4, easing: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }),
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
    const filament = q('.bulb-filament')
    if (body) body.style.transform = ''
    if (glow) glow.style.opacity = '0'
    if (rays) { rays.style.opacity = '0'; rays.style.transform = '' }
    if (filament) filament.style.opacity = ''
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
    stroke-width="1.7"
    stroke-linecap="square"
    stroke-linejoin="miter"
    aria-hidden="true"
  >
    <!-- 打卡章：品牌母题 -->
    <g v-if="name === 'stamp'">
      <rect x="4" y="4" width="16" height="16" rx="1.5" fill="var(--stamp-wash)" />
      <path class="stamp-check" d="M8 12.4 L11 15.4 L16.4 8.8" stroke-width="2.4" />
    </g>

    <!-- 太阳：点亮后光芒慢慢转 -->
    <g v-else-if="name === 'sun'">
      <circle cx="12" cy="12" r="4" fill="var(--stamp-wash)" />
      <path class="sun-rays" d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
    </g>

    <!-- 月亮：轻轻晃 -->
    <g v-else-if="name === 'moon'">
      <path class="moon-body" d="M15.6 4.2a7.6 7.6 0 1 0 4.2 11.2 8.4 8.4 0 0 1-4.2-11.2z" fill="var(--stamp-wash)" />
      <path d="M18.2 4.6v2M17.2 5.6h2" stroke="var(--stamp-accent)" />
    </g>

    <!-- 书 -->
    <g v-else-if="name === 'book'">
      <path d="M4 6.2c2.8-1.4 5-1.4 8 0v12.4c-3-1.4-5.2-1.4-8 0z" fill="var(--stamp-wash)" />
      <path d="M20 6.2c-2.8-1.4-5-1.4-8 0v12.4c3-1.4 5.2-1.4 8 0z" />
      <path d="M12 6.2v12.4" />
    </g>

    <!-- 灯泡：点亮时先转一圈，再亮起来 -->
    <g v-else-if="name === 'bulb'">
      <circle class="bulb-glow" cx="12" cy="10.6" r="8.8" fill="var(--stamp-accent)" opacity="0" />
      <g class="bulb-rays" opacity="0" stroke="var(--stamp-accent)">
        <path d="M12 1.3v1.7M12 18.4v1.3M2.7 10.4h1.7M19.6 10.4h1.7M5.3 3.6l1.2 1.2M17.5 15.8l1.2 1.2M18.7 3.6l-1.2 1.2M6.5 15.8l-1.2 1.2" />
      </g>
      <g class="bulb-body">
        <path class="bulb-glass" d="M12 3.4a5.6 5.6 0 0 0-3.3 10.1v2.1h6.6v-2.1A5.6 5.6 0 0 0 12 3.4z" fill="var(--stamp-wash)" />
        <path class="bulb-filament" d="M9.9 11.6c.7-1.7 3.5-1.7 4.2 0" stroke="var(--stamp-accent)" />
        <path d="M9.6 18.6h4.8M10.4 21h3.2" />
      </g>
    </g>

    <!-- 耳机 -->
    <g v-else-if="name === 'headphones'">
      <path d="M4.8 14v-2a7.2 7.2 0 0 1 14.4 0v2" />
      <rect x="3.6" y="13.4" width="3.6" height="6" rx="1.2" fill="var(--stamp-wash)" />
      <rect x="16.8" y="13.4" width="3.6" height="6" rx="1.2" fill="var(--stamp-wash)" />
    </g>

    <!-- 咖啡：热气会飘 -->
    <g v-else-if="name === 'coffee'">
      <path d="M4.8 8.8h9.6v6.4a3.2 3.2 0 0 1-3.2 3.2H8a3.2 3.2 0 0 1-3.2-3.2z" fill="var(--stamp-wash)" />
      <path d="M14.4 10h1.4a2.2 2.2 0 0 1 0 4.4h-1.4" />
      <g class="coffee-steam" stroke="var(--stamp-accent)">
        <path d="M7.6 3.8c-.8 1 .8 1.6 0 2.6M11.2 3.8c-.8 1 .8 1.6 0 2.6" />
      </g>
    </g>

    <!-- 番茄 -->
    <g v-else-if="name === 'tomato'">
      <circle cx="12" cy="13.8" r="6.2" fill="var(--stamp-wash)" />
      <path class="tomato-leaf" d="M12 7.6 9.6 4.4l2.4 1 2.4-1L12 7.6z" fill="var(--stamp-accent)" />
      <path d="M9 11.4h.1M15 11.4h.1" stroke-width="2.2" />
    </g>

    <!-- 便签 -->
    <g v-else-if="name === 'note'">
      <path d="M4.8 4.8h9.8l4.6 4.6v9.8H4.8z" fill="var(--stamp-wash)" />
      <path d="M14.6 4.8v4.6h4.6M8 12h7.2M8 15.4h5" />
    </g>

    <!-- 铅笔 -->
    <g v-else-if="name === 'pencil'">
      <path d="M4 20l1.2-4.2L15.6 5.4l3 3L8.2 18.8z" fill="var(--stamp-wash)" />
      <path d="M13.8 7.2l3 3M4.6 19.4l3.6-.8" />
    </g>

    <!-- 星星：一闪一闪 -->
    <g v-else-if="name === 'star'">
      <path class="star-body" d="M12 3.6l2.6 5.4 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.8l5.8-.8z" fill="var(--stamp-wash)" />
    </g>

    <!-- 火：火苗会跳 -->
    <g v-else-if="name === 'flame'">
      <g class="flame-body">
        <path d="M12 3.4c3.4 4 5.2 6.4 5.2 9.4a5.2 5.2 0 0 1-10.4 0c0-1.8.8-3.4 2.4-5 .2 1.4.8 2.2 1.8 2.8.4-2.6.8-4.8 1-7.2z" fill="var(--stamp-wash)" />
        <path d="M10.6 15.2c0-1.6 1.4-2.8 1.4-4.4 1 1 2 2 2 3.6a1.7 1.7 0 0 1-3.4.8z" stroke="var(--stamp-accent)" />
      </g>
    </g>

    <!-- 猫：会眨眼 -->
    <g v-else-if="name === 'cat'">
      <path d="M5.2 10.4 5.8 5l4 3.2h4.4L18.2 5l.6 5.4v3.8a6.8 6.8 0 0 1-13.6 0z" fill="var(--stamp-wash)" />
      <path class="cat-eyes" d="M9 12h.1M15 12h.1" stroke-width="2.2" />
      <path d="M12 14.4v1.2M10.6 16.4c.9.7 1.9.7 2.8 0M3.6 13.2h2M18.4 13.2h2" />
    </g>

    <!-- 鱼：轻轻游 -->
    <g v-else-if="name === 'fish'">
      <path class="fish-body" d="M3.4 12c2.6-3.4 6-5 9.8-5 2.2 0 4 .8 5.4 2.4l2-2.4v10l-2-2.4c-1.4 1.6-3.2 2.4-5.4 2.4-3.8 0-7.2-1.6-9.8-5z" fill="var(--stamp-wash)" />
      <path d="M8 10.6h.1" stroke-width="2.2" />
      <path d="M11 12c1.2-.8 2.4-.8 3.6 0" stroke="var(--stamp-accent)" />
    </g>
  </svg>
</template>

<style scoped>
.sticker-icon { display: inline-block; vertical-align: middle; }

/* 通用：动画组以自身包围盒为原点 */
.sticker-icon .sun-rays,
.sticker-icon .moon-body,
.sticker-icon .star-body,
.sticker-icon .flame-body,
.sticker-icon .tomato-leaf,
.sticker-icon .stamp-check {
  transform-box: fill-box;
  transform-origin: center;
}

/* 灯泡旋转中心 */
.sticker-icon--bulb .bulb-body { transform-origin: 12px 10.8px; }
.sticker-icon--bulb .bulb-rays { transform-origin: 12px 10.4px; }

/* 点亮后的灯丝保持暖色（动画由 Motion 控制） */
.sticker-icon--bulb.is-lit .bulb-filament {
  stroke-width: 2.1;
  filter: drop-shadow(0 0 3px var(--stamp-accent));
}
</style>
