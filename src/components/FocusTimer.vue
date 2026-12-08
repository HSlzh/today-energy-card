<script setup>
import { inject } from 'vue'
import { formatClock } from '../lib/taskUtils'

// 计时状态由 App 通过 provide 注入；本组件独占每秒变化的部分
const props = defineProps({
  task: { type: Object, required: true },
  settings: { type: Object, required: true },
})
const state = inject('focusTimerState')
const api = inject('focusTimerApi')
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
        专注 {{ props.settings.pomodoroFocus }} 分钟 · 休息 {{ props.settings.pomodoroBreak }} 分钟 · 完成一个记 1 个番茄
      </p>
    </div>
  </div>
</template>
