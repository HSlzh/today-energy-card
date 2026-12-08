<script setup>
import { ref, computed, watch } from 'vue'
import LineIcon from './LineIcon.vue'
import StickerIcon from './StickerIcon.vue'
import { tsToDateInput } from '../lib/taskUtils'
import { isStickerKey } from '../lib/stickers'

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

const emit = defineEmits(['openDetail', 'subtaskToggle', 'addModule', 'reorderModule', 'quickUpdate'])

// 可装在卡片上的模块（与 App.vue 的 MODULES 保持一致）
const MODULE_LIST = [
  { key: 'subtasks', icon: 'check',    name: '子任务' },
  { key: 'deadline', icon: 'calendar', name: '截止日' },
  { key: 'note',     icon: 'note',     name: '备注' },
  { key: 'tags',     icon: 'tag',      name: '标签' },
]

// 卡片内部 UI 状态（只在这张卡内用）
const cardSubsExpanded = ref(false)

// 这个任务实际可用的模块：自己装了 + 总开关允许（截止日可单任务豁免）
const hasModule = (key) => {
  const m = props.task.modules
  let installed
  if (Array.isArray(m)) installed = m.includes(key)
  else {
    const t = props.task
    installed = key === 'subtasks' ? (t.subtasks || []).length > 0
      : key === 'deadline' ? !!t.dueDate
      : key === 'note' ? !!t.note
      : key === 'tags' ? (t.tags || []).length > 0
      : false
  }
  if (!installed) return false
  if (key === 'deadline') {
    return !!props.settings.dueDate || (props.settings.dueDateKeep || []).includes(props.task.id)
  }
  return true
}

// modules 数组的顺序就是这个任务自己的模块布局顺序
const orderedModules = computed(() => {
  if (Array.isArray(props.task.modules)) {
    return props.task.modules.filter(key => MODULE_LIST.some(m => m.key === key) && hasModule(key))
  }
  return MODULE_LIST.filter(m => hasModule(m.key)).map(m => m.key)
})

const installedModuleList = computed(() =>
  orderedModules.value.map(key => MODULE_LIST.find(m => m.key === key))
)
// 「添加功能」里只列当前不可用的
const addableModules = computed(() => MODULE_LIST.filter(m => !hasModule(m.key)))

// 截止日装了模块且有值就直接显示，不再藏进「更多信息」
const showDueBadge = () => hasModule('deadline') && !!props.task.dueDate

const onOpenDetail = () => emit('openDetail', props.task)
const onToggleSubtask = (subId) => emit('subtaskToggle', props.task.id, subId)

// ===== 卡片内快捷编辑：点模块按钮就地打开对应设置 =====
const quickEdit = ref('')   // '' | 'deadline' | 'note' | 'tags' | 'subtasks'
const qDue = ref('')
const qNote = ref('')
const qTagInput = ref('')
const qTags = ref([])
const qSubInput = ref('')
const qSubs = ref([])

const QUICK_TITLES = { deadline: '截止日', note: '备注', tags: '标签', subtasks: '子任务' }
const quickTitle = computed(() => QUICK_TITLES[quickEdit.value] || '')
const quickIcon = computed(() => (MODULE_LIST.find(m => m.key === quickEdit.value) || {}).icon || 'edit')
const dueHint = computed(() => (props.task.dueDate ? props.formatDue(props.task.dueDate) : ''))

// 「添加功能」面板
const showAddPanel = ref(false)

const closeQuick = () => {
  quickEdit.value = ''
  qTagInput.value = ''
  qSubInput.value = ''
}

const openQuick = (key) => {
  if (quickEdit.value === key) { closeQuick(); return }
  const t = props.task
  if (key === 'deadline') qDue.value = tsToDateInput(t.dueDate)
  if (key === 'note') qNote.value = t.note || ''
  if (key === 'tags') qTags.value = [...(t.tags || [])]
  if (key === 'subtasks') qSubs.value = (t.subtasks || []).map(s => ({ ...s }))
  qTagInput.value = ''
  qSubInput.value = ''
  showAddPanel.value = false
  quickEdit.value = key
}

// 点图标后装上该功能，并直接给出它的设置界面
const addModule = (key) => {
  emit('addModule', props.task.id, key)
  showAddPanel.value = false
  openQuick(key)
}

watch(() => props.task.id, () => { closeQuick(); showAddPanel.value = false })

// 截止日：快捷日期 + 保存（提示文案就是倒计时）
const quickDueChip = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  qDue.value = tsToDateInput(d.getTime())
}
const saveQuickDue = () => {
  emit('quickUpdate', props.task.id, {
    dueDate: qDue.value ? new Date(qDue.value + 'T23:59:59').getTime() : null,
  })
  closeQuick()
}
const saveQuickNote = () => {
  emit('quickUpdate', props.task.id, { note: qNote.value.trim() })
  closeQuick()
}

// 标签
const addQuickTag = () => {
  const v = qTagInput.value.trim()
  if (!v) return
  if (!qTags.value.includes(v)) qTags.value.push(v)
  qTagInput.value = ''
}
const removeQuickTag = (tag) => { qTags.value = qTags.value.filter(t => t !== tag) }
const saveQuickTags = () => {
  emit('quickUpdate', props.task.id, { tags: [...qTags.value] })
  closeQuick()
}

// 子任务
const addQuickSub = () => {
  const v = qSubInput.value.trim()
  if (!v) return
  qSubs.value.push({ id: Date.now() + Math.random(), text: v, done: false })
  qSubInput.value = ''
}
const removeQuickSub = (id) => { qSubs.value = qSubs.value.filter(s => s.id !== id) }
const toggleQuickSub = (id) => {
  const s = qSubs.value.find(x => x.id === id)
  if (s) s.done = !s.done
}
const saveQuickSubs = () => {
  emit('quickUpdate', props.task.id, { subtasks: qSubs.value.map(s => ({ ...s })) })
  closeQuick()
}

// 拖拽排序：已装模块拖到另一个模块上调整顺序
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
</script>

<template>
  <div
    class="energy-card"
    data-seat
    :style="{ '--mood-color': moodColor(task.mood) }"
  >
    <!-- 编辑按钮 -->
    <button class="card-edit" @click="onOpenDetail" title="给这件事加点东西">
      <LineIcon name="edit" :size="15" />
    </button>

    <!-- === 固定内容区 === -->
    <div class="card-mood-emoji">
      <StickerIcon v-if="isStickerKey(task.emoji)" :name="task.emoji" :size="54" />
      <template v-else>{{ task.emoji || task.moodEmoji }}</template>
    </div>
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

    <!-- === 按这个任务保存的模块顺序渲染（装了就显示，不再藏起来） === -->
    <template v-for="moduleKey in orderedModules" :key="moduleKey">
      <div v-if="moduleKey === 'note' && task.note" class="card-extra">
        <p class="card-note">{{ task.note }}</p>
      </div>

      <div v-else-if="moduleKey === 'tags' && task.tags && task.tags.length" class="card-extra">
        <div class="card-tags">
          <span v-for="tag in task.tags" :key="tag" class="card-tag">#{{ tag }}</span>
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

    <div v-if="settings.timer && task.focusSeconds" class="card-extra">
      <div class="card-focus-total">
        <LineIcon name="clock" :size="13" /> 已专注 {{ Math.floor(task.focusSeconds / 60) }} 分
      </div>
    </div>

    <!-- === 点模块按钮后，就地展开的快捷设置 === -->
    <div v-if="quickEdit" class="card-quick-edit" :data-quick="quickEdit">
      <div class="card-quick-head">
        <span class="card-quick-title"><LineIcon :name="quickIcon" :size="13" /> {{ quickTitle }}</span>
        <button type="button" class="card-quick-close" title="收起" @click="closeQuick">
          <LineIcon name="close" :size="13" />
        </button>
      </div>

      <template v-if="quickEdit === 'deadline'">
        <p v-if="dueHint" class="card-quick-hint">
          <LineIcon name="clock" :size="12" /> {{ dueHint }} · 可以当倒计时看
        </p>
        <input v-model="qDue" type="date" class="field-input" />
        <div class="card-quick-chips">
          <button type="button" @click="quickDueChip(0)">今天</button>
          <button type="button" @click="quickDueChip(1)">明天</button>
          <button type="button" @click="quickDueChip(3)">3 天后</button>
          <button v-if="qDue" type="button" @click="qDue = ''">清除</button>
        </div>
        <div class="card-quick-actions">
          <button type="button" class="quick-cancel" @click="closeQuick">取消</button>
          <button type="button" class="quick-save" @click="saveQuickDue">保存</button>
        </div>
      </template>

      <template v-else-if="quickEdit === 'note'">
        <textarea
          v-model="qNote"
          class="field-textarea"
          rows="3"
          placeholder="写点补充，比如在哪儿做、需要准备什么…"
        ></textarea>
        <div class="card-quick-actions">
          <button type="button" class="quick-cancel" @click="closeQuick">取消</button>
          <button type="button" class="quick-save" @click="saveQuickNote">保存</button>
        </div>
      </template>

      <template v-else-if="quickEdit === 'tags'">
        <div v-if="qTags.length" class="card-quick-tags">
          <span v-for="tag in qTags" :key="tag" class="card-tag">
            #{{ tag }}
            <button type="button" class="quick-tag-x" title="移除标签" @click="removeQuickTag(tag)">
              <LineIcon name="close" :size="10" />
            </button>
          </span>
        </div>
        <div class="card-quick-inline">
          <input
            v-model="qTagInput"
            class="field-input"
            placeholder="输入标签后回车，如：高数"
            @keyup.enter="addQuickTag"
          />
          <button type="button" class="quick-add" title="添加标签" @click="addQuickTag">+</button>
        </div>
        <div class="card-quick-actions">
          <button type="button" class="quick-cancel" @click="closeQuick">取消</button>
          <button type="button" class="quick-save" @click="saveQuickTags">完成</button>
        </div>
      </template>

      <template v-else-if="quickEdit === 'subtasks'">
        <div v-for="s in qSubs" :key="s.id" class="card-quick-sub">
          <button
            type="button"
            class="subtask-check"
            :class="{ done: s.done }"
            @click="toggleQuickSub(s.id)"
          >{{ s.done ? '✓' : '' }}</button>
          <span class="subtask-text" :class="{ done: s.done }">{{ s.text }}</span>
          <button type="button" class="quick-sub-x" title="删除这一步" @click="removeQuickSub(s.id)">
            <LineIcon name="close" :size="11" />
          </button>
        </div>
        <p v-if="!qSubs.length" class="card-quick-empty">还没有小步骤，先加一步试试。</p>
        <div class="card-quick-inline">
          <input
            v-model="qSubInput"
            class="field-input"
            placeholder="加一步，回车添加"
            @keyup.enter="addQuickSub"
          />
          <button type="button" class="quick-add" title="添加子任务" @click="addQuickSub">+</button>
        </div>
        <div class="card-quick-actions">
          <button type="button" class="quick-cancel" @click="closeQuick">取消</button>
          <button type="button" class="quick-save" @click="saveQuickSubs">完成</button>
        </div>
      </template>
    </div>

    <!-- === 这张卡自己的模块：只显示已装，其余收进「添加功能」 === -->
    <div class="card-module-bar">
      <button
        v-for="m in installedModuleList"
        :key="m.key"
        class="card-module-btn on"
        :class="{ dragging: dragModuleKey === m.key, editing: quickEdit === m.key }"
        :data-module="m.key"
        :title="`编辑${m.name} · 拖动可排序，卸下在详情里`"
        draggable="true"
        @dragstart="onModuleDragStart($event, m.key)"
        @dragend="onModuleDragEnd"
        @dragover.prevent
        @drop.prevent.stop="onModuleDrop($event, m.key)"
        @click="openQuick(m.key)"
      >
        <LineIcon :name="m.icon" :size="13" />
        <span>{{ m.name }}</span>
      </button>
      <button
        v-if="addableModules.length"
        class="card-module-btn add"
        :class="{ active: showAddPanel }"
        title="添加功能"
        @click="showAddPanel = !showAddPanel"
      >
        <span class="slot-plus">+</span>
        <span>添加功能</span>
      </button>
    </div>

    <!-- 添加功能：所有还能装的功能图标都在这里 -->
    <div v-if="showAddPanel && addableModules.length" class="card-add-panel">
      <button
        v-for="m in addableModules"
        :key="m.key"
        class="card-add-item"
        @click="addModule(m.key)"
      >
        <LineIcon :name="m.icon" :size="15" />
        <span>{{ m.name }}</span>
      </button>
    </div>
  </div>
</template>
