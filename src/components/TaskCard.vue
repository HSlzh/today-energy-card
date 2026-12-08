<script setup>
import { ref, computed } from 'vue'
import LineIcon from './LineIcon.vue'

// ===== 任务卡组件：按「这个任务自己装了哪些模块」渲染 =====
// 只负责渲染一张卡；导航、操作按钮、计时器仍在 App.vue

const props = defineProps({
  task: { type: Object, required: true },
  settings: { type: Object, required: true },
  moodColor: Function,        // (mood) → css color
  dueClass: Function,          // (dueDate) → class string
  formatDue: Function,         // (dueDate) → 格式化字符串
  repeatLabel: Function,       // (repeat, weekdays) → string
  subtaskDone: Function,       // (task) → number
  subtaskPct: Function,        // (task) → "xx 100" stroke-dasharray 值
})

const emit = defineEmits(['openDetail', 'subtaskToggle', 'toggleModule', 'reorderModule'])

// 可装在卡片上的模块（与 App.vue 的 MODULES 保持一致）
const MODULE_LIST = [
  { key: 'subtasks', icon: 'check',    name: '子任务' },
  { key: 'deadline', icon: 'calendar', name: '截止日' },
  { key: 'note',     icon: 'note',     name: '备注' },
  { key: 'tags',     icon: 'tag',      name: '标签' },
]

// 卡片内部 UI 状态（只在这张卡内用）
const cardShowMore = ref(false)
const cardSubsExpanded = ref(false)

// 这个任务装了哪些模块；老数据没有 modules 字段时，按已有内容兜底
const hasModule = (key) => {
  const m = props.task.modules
  if (Array.isArray(m)) return m.includes(key)
  const t = props.task
  if (key === 'subtasks') return (t.subtasks || []).length > 0
  if (key === 'deadline') return !!t.dueDate
  if (key === 'note') return !!t.note
  if (key === 'tags') return (t.tags || []).length > 0
  return false
}

// modules 数组的顺序就是这个任务自己的模块布局顺序
const orderedModules = computed(() => {
  if (Array.isArray(props.task.modules)) {
    return props.task.modules.filter(key => MODULE_LIST.some(m => m.key === key))
  }
  return MODULE_LIST.filter(m => hasModule(m.key)).map(m => m.key)
})

const orderedModuleList = computed(() => {
  const installed = new Set(orderedModules.value)
  return [
    ...orderedModules.value.map(key => MODULE_LIST.find(m => m.key === key)),
    ...MODULE_LIST.filter(m => !installed.has(m.key)),
  ]
})

// 截止日只在装了模块、且有值、且临近时才冒出来
const showDueBadge = () => (
  props.settings.dueDate && hasModule('deadline') && !!props.task.dueDate
  && props.dueClass(props.task.dueDate) !== 'due-far'
)

// 有没有「更多信息」可展开
const hasCardExtra = () => {
  const t = props.task
  return (hasModule('note') && !!t.note)
    || (hasModule('tags') && (t.tags || []).length > 0)
    || (props.settings.dueDate && hasModule('deadline') && !!t.dueDate)
    || (props.settings.timer && !!t.focusSeconds)
}

const onOpenDetail = () => emit('openDetail', props.task)
const onToggleSubtask = (subId) => emit('subtaskToggle', props.task.id, subId)
const onToggleModule = (key) => emit('toggleModule', props.task.id, key)

// 拖拽装配：未装模块拖到卡面即装上；已装模块拖到另一模块上即调整顺序
const dragModuleKey = ref('')
const onModuleDragStart = (e, key) => {
  dragModuleKey.value = key
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', key)
}
const onModuleDragEnd = () => { dragModuleKey.value = '' }
const getDraggedKey = (e) => dragModuleKey.value || e.dataTransfer.getData('text/plain')
const onModuleDrop = (e, targetKey) => {
  const sourceKey = getDraggedKey(e)
  if (sourceKey && sourceKey !== targetKey) {
    emit('reorderModule', props.task.id, sourceKey, targetKey)
  }
  dragModuleKey.value = ''
}
const onCardDrop = (e) => {
  const sourceKey = getDraggedKey(e)
  if (sourceKey && !hasModule(sourceKey)) onToggleModule(sourceKey)
  dragModuleKey.value = ''
}
</script>

<template>
  <div
    class="energy-card"
    data-seat
    :style="{ '--mood-color': moodColor(task.mood) }"
    @dragover.prevent
    @drop.prevent="onCardDrop"
  >
    <!-- 编辑按钮 -->
    <button class="card-edit" @click="onOpenDetail" title="给这件事加点东西">
      <LineIcon name="edit" :size="15" />
    </button>

    <!-- === 固定内容区 === -->
    <div class="card-mood-emoji">{{ task.emoji || task.moodEmoji }}</div>
    <p class="card-text">{{ task.text }}</p>

    <div class="card-badges">
      <span class="card-mood-label">{{ task.moodLabel }}</span>
      <span v-if="task.repeat && task.repeat !== 'none'" class="card-repeat">
        <LineIcon name="repeat" :size="12" /> {{ repeatLabel(task.repeat, task.repeatWeekdays) }}
      </span>
      <span
        v-if="showDueBadge()"
        class="card-due-badge"
        :class="dueClass(task.dueDate)"
      >
        <LineIcon name="calendar" :size="12" /> {{ formatDue(task.dueDate) }}
      </span>
    </div>

    <button v-if="hasCardExtra()" class="card-more-toggle" @click="cardShowMore = !cardShowMore">
      {{ cardShowMore ? '收起 ▴' : '更多信息 ▾' }}
    </button>

    <!-- === 按这个任务保存的模块顺序渲染 === -->
    <template v-for="moduleKey in orderedModules" :key="moduleKey">
      <div v-if="moduleKey === 'note' && cardShowMore && task.note" class="card-extra">
        <p class="card-note">{{ task.note }}</p>
      </div>

      <div v-else-if="moduleKey === 'tags' && cardShowMore && task.tags && task.tags.length" class="card-extra">
        <div class="card-tags">
          <span v-for="tag in task.tags" :key="tag" class="card-tag">#{{ tag }}</span>
        </div>
      </div>

      <div v-else-if="moduleKey === 'deadline' && cardShowMore && settings.dueDate && task.dueDate" class="card-extra">
        <div class="card-due" :class="dueClass(task.dueDate)">
          <LineIcon name="calendar" :size="13" /> {{ formatDue(task.dueDate) }}
        </div>
      </div>

      <div v-else-if="moduleKey === 'subtasks' && task.subtasks && task.subtasks.length" class="subtask-box">
        <div class="subtask-head">
          <span class="subtask-title">小步骤 {{ subtaskDone(task) }}/{{ task.subtasks.length }}</span>
          <svg class="progress-ring" viewBox="0 0 36 36">
            <circle class="ring-bg" cx="18" cy="18" r="15.9155" pathLength="100" />
            <circle
              class="ring-fg" cx="18" cy="18" r="15.9155" pathLength="100"
              :style="{ strokeDasharray: subtaskPct(task) + ' 100' }"
            />
          </svg>
        </div>
        <div
          v-for="s in (cardSubsExpanded ? task.subtasks : task.subtasks.slice(0, 3))"
          :key="s.id"
          class="subtask-row"
          @click="onToggleSubtask(s.id)"
        >
          <span class="subtask-check" :class="{ done: s.done }">{{ s.done ? '✓' : '' }}</span>
          <span class="subtask-text" :class="{ done: s.done }">{{ s.text }}</span>
        </div>
        <button
          v-if="task.subtasks.length > 3"
          class="subtask-more"
          @click="cardSubsExpanded = !cardSubsExpanded"
        >{{ cardSubsExpanded ? '收起' : `还有 ${task.subtasks.length - 3} 步，展开` }}</button>
      </div>
    </template>

    <div v-if="cardShowMore && settings.timer && task.focusSeconds" class="card-extra">
      <div class="card-focus-total">
        <LineIcon name="clock" :size="13" /> 已专注 {{ Math.floor(task.focusSeconds / 60) }} 分
      </div>
    </div>

    <!-- === 这张卡自己的模块装卸条 === -->
    <div class="card-module-bar">
      <button
        v-for="m in orderedModuleList"
        :key="m.key"
        class="card-module-btn"
        :class="{ on: hasModule(m.key), empty: !hasModule(m.key), dragging: dragModuleKey === m.key }"
        :data-module="m.key"
        :title="hasModule(m.key) ? `点击卸下${m.name}，拖动可排序` : `空插槽：点击或拖到卡面装上${m.name}`"
        draggable="true"
        @dragstart="onModuleDragStart($event, m.key)"
        @dragend="onModuleDragEnd"
        @dragover.prevent
        @drop.prevent.stop="onModuleDrop($event, m.key)"
        @click="onToggleModule(m.key)"
      >
        <span v-if="!hasModule(m.key)" class="slot-plus">+</span>
        <LineIcon :name="m.icon" :size="13" />
        <span>{{ m.name }}</span>
      </button>
    </div>
  </div>
</template>
