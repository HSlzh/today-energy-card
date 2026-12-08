<script setup>
import { ref } from 'vue'
import { gsap } from 'gsap'

// 「计划通」品牌标识 v2 —— 打卡印章：切角章体 + 双线框 + 手盖对勾
// interactive = 悬停/点击时盖一下章（GSAP 时间线）
const props = defineProps({
  size: { type: Number, default: 40 },
  interactive: { type: Boolean, default: false },
})

const root = ref(null)
let tl = null
const playStamp = () => {
  if (!root.value) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  tl?.kill()
  gsap.set(root.value, { transformOrigin: '50% 55%' })
  tl = gsap.timeline()
    .to(root.value, { rotate: -7, scale: 0.9, duration: 0.1, ease: 'power2.out' })
    .to(root.value, { rotate: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.42)' })
}
</script>

<template>
  <svg
    ref="root"
    class="brand-logo"
    :class="{ 'brand-logo--interactive': interactive }"
    :width="size"
    :height="size"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="计划通"
    @pointerenter="interactive && playStamp()"
    @click="interactive && playStamp()"
  >
    <!-- 章体：切角方章 -->
    <path
      d="M10 3.5 H38 L44.5 10 V38 L38 44.5 H10 L3.5 38 V10 Z"
      fill="var(--stamp-wash)"
      stroke="var(--stamp-ink)"
      stroke-width="2.6"
      stroke-linejoin="miter"
    />
    <!-- 内框：虚线，像盖章压出来的纹理 -->
    <path
      d="M12.5 8.5 H35.5 L39.5 12.5 V35.5 L35.5 39.5 H12.5 L8.5 35.5 V12.5 Z"
      stroke="var(--stamp-ink)"
      stroke-width="1.1"
      stroke-dasharray="3 2.4"
      opacity=".55"
    />
    <!-- 对勾：主笔 + 错位浅笔，像手工盖下去 -->
    <path
      d="M14 24.5 L21 31.5 L34.5 14.5"
      stroke="var(--stamp-ink)"
      stroke-width="5.4"
      stroke-linecap="square"
      stroke-linejoin="miter"
    />
    <path
      d="M15.2 26 L21 32 L35.6 15.4"
      stroke="var(--stamp-ink)"
      stroke-width="1.6"
      opacity=".28"
    />
    <!-- 日期戳：右上角一小块印记 -->
    <rect x="32.6" y="6.6" width="7.6" height="3.2" fill="var(--stamp-accent)" opacity=".9" />
  </svg>
</template>
