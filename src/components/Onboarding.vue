<template>
  <Transition name="onboarding-fade">
    <div v-if="visible" class="onboarding-overlay" @click.self="skip">
      <div class="onboarding-card">
        <div class="onboarding-emoji">{{ current.emoji }}</div>
        <h2 class="onboarding-title">{{ current.title }}</h2>
        <p class="onboarding-desc">{{ current.desc }}</p>
        <div class="onboarding-dots">
          <span
            v-for="(s, i) in steps"
            :key="i"
            class="ob-dot"
            :class="{ active: i === step }"
          ></span>
        </div>
        <div class="onboarding-actions">
          <button v-if="step < steps.length - 1" class="ob-skip" @click="skip">跳过</button>
          <button class="ob-next" @click="next">
            {{ step === steps.length - 1 ? '开始使用 ✨' : '下一步' }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed } from 'vue'

defineProps({ visible: Boolean })
const emit = defineEmits(['done'])

const steps = [
  {
    emoji: '🃏',
    title: '一次只看一件事',
    desc: '打开只给你一张「能量卡」，不用在长清单里翻找焦虑。翻到想做的那件，就去做。',
  },
  {
    emoji: '👻',
    title: '小幽陪着你',
    desc: '桌宠小幽会在这儿打盹、眨眼。你点「先放放」时它偶尔还会调皮一下——别被吓到～',
  },
  {
    emoji: '🏷️',
    title: '选个心情，别选优先级',
    desc: '每件事标个心情（deadline冲 / 摸鱼也能做…）就好，不用逼自己排高、中、低。',
  },
]

const step = ref(0)
const current = computed(() => steps[step.value])

const next = () => {
  if (step.value < steps.length - 1) step.value++
  else finish()
}
const skip = () => finish()
const finish = () => {
  step.value = 0
  emit('done')
}
</script>
