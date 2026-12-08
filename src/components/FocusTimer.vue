<script setup>
import { inject, ref, watch } from 'vue'
import { formatClock } from '../lib/taskUtils'

// 计时状态由 App 通过 provide 注入；本组件独占每秒变化的部分
const props = defineProps({
  task: { type: Object, required: true },
  settings: { type: Object, required: true },
})
const state = inject('focusTimerState')
const api = inject('focusTimerApi')

// 番茄时长：开始前就能选，不再写死 25 + 5
const POMO_PRESETS = [
  { label: '15 + 3', focus: 15, rest: 3 },
  { label: '25 + 5', focus: 25, rest: 5 },
  { label: '45 + 10', focus: 45, rest: 10 },
  { label: '50 + 10', focus: 50, rest: 10 },
]
const showCustom = ref(false)
const customFocus = ref(props.settings.pomodoroFocus || 25)
const customRest = ref(props.settings.pomodoroBreak || 5)

watch(
  () => [props.settings.pomodoroFocus, props.settings.pomodoroBreak],
  ([f, r]) => { customFocus.value = f; customRest.value = r }
)

const pickPreset = (p) => api.setPomo(p.focus, p.rest)
const applyCustom = () => {
  api.setPomo(customFocus.value, customRest.value)
  showCustom.value = false
}
</script>

<template>
  <div class="timer-box">
    <template v-if="state.timerTaskId.value === props.task.id">
      <template v-if="props.settings.pomodoro">
        <div class="pomo-info">
          <span class="pomo-stage" :class="{ break: state.pomoMode.value === 'break' }">
            {{ state.pomoMode.value === 'break' ? '☕ 休息中' : '🍅 专注中' }}
          </span>
          <span class="timer-clock pomo-clock" :class="{ running: state.timerRunning.value }">
            {{ formatClock(state.pomoSecondsLeft.value) }}
          </span>
          <span class="pomo-count">🍅 × {{ props.task.pomodoroCount || 0 }}</span>
        </div>
      </template>
      <template v-else>
        <span class="timer-clock" :class="{ running: state.timerRunning.value }">
          {{ formatClock(state.timerSeconds.value) }}
        </span>
      </template>
      <button class="timer-btn" @click="api.toggle()">
        {{ state.timerRunning.value ? '⏸ 暂停' : '▶ 继续' }}
      </button>
      <button class="timer-btn stop" @click="api.stop()">⏹ 结束</button>
    </template>
    <div v-else class="timer-start">
      <button
        class="btn-timer"
        :title="props.settings.pomodoro ? `专注 ${props.settings.pomodoroFocus} 分钟 + 休息 ${props.settings.pomodoroBreak} 分钟` : '开始计时'"
        @click="api.start(props.task.id)"
      >
        {{ props.settings.pomodoro ? '🍅 开始番茄' : '⏱ 开始专注' }}
      </button>
      <p v-if="props.settings.pomodoro" class="pomo-start-hint">
        当前：专注 {{ props.settings.pomodoroFocus }} 分钟 · 休息 {{ props.settings.pomodoroBreak }} 分钟
      </p>
      <div v-if="props.settings.pomodoro" class="pomo-quick-presets">
        <button
          v-for="p in POMO_PRESETS"
          :key="p.label"
          :class="{ active: props.settings.pomodoroFocus === p.focus && props.settings.pomodoroBreak === p.rest }"
          @click="pickPreset(p)"
        >{{ p.label }}</button>
        <button
          class="pomo-custom-toggle"
          :class="{ active: showCustom }"
          @click="showCustom = !showCustom"
        >自定义</button>
      </div>
      <div v-if="props.settings.pomodoro && showCustom" class="pomo-quick-custom">
        <label>专注 <input type="number" min="5" v-model.number="customFocus" /> 分</label>
        <label>休息 <input type="number" min="1" v-model.number="customRest" /> 分</label>
        <button @click="applyCustom">确定</button>
      </div>
    </div>
  </div>
</template>
