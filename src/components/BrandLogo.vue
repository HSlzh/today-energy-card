<script setup>
// 「计划通」品牌标识 —— 圆角卡片 + 对勾 + 小闪电，纯 SVG 绘制（零外部资源）
defineProps({
  size: { type: Number, default: 40 },
})
</script>

<template>
  <svg
    class="brand-logo"
    :width="size"
    :height="size"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient id="planLogoGrad" x1="7" y1="8" x2="41" y2="42" gradientUnits="userSpaceOnUse">
        <stop class="brand-stop-a" stop-color="#FF9EB5" />
        <stop offset="1" class="brand-stop-b" stop-color="#FFB98C" />
      </linearGradient>
      <linearGradient id="planLogoShine" x1="8" y1="8" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop stop-color="#FFFFFF" stop-opacity="0.55" />
        <stop offset="1" stop-color="#FFFFFF" stop-opacity="0" />
      </linearGradient>
    </defs>

    <!-- 卡片主体 -->
    <rect x="5" y="8" width="38" height="33" rx="11" fill="url(#planLogoGrad)" />
    <!-- 卡片高光 -->
    <rect x="5" y="8" width="38" height="33" rx="11" fill="url(#planLogoShine)" />
    <!-- 对勾：计划打通的瞬间 -->
    <path
      d="M15.5 25.2 L21.3 30.8 L32.8 18.8"
      stroke="#FFFFFF"
      stroke-width="4.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- 右上角小闪电：能量感 -->
    <path
      d="M37.4 2 L34.6 9.6 L37.9 9.6 L35.2 16.4 L41.4 8.2 L37.9 8.2 L40.6 2 Z"
      fill="#FFD25E"
      stroke="#FFEAB0"
      stroke-width="0.6"
      stroke-linejoin="round"
    />
  </svg>
</template>
