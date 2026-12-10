<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { ApiError } from '@/api/http'
import { createNote, queryNotes } from '@/api/notes'
import type { NoteInfo, NoteType } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { onUnmounted } from 'vue'

const auth = useAuthStore()
const router = useRouter()

const NOTE_TYPES: NoteType[] = ['年', '月', '日']

function pad(num: number): string {
  return String(num).padStart(2, '0')
}

function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function monthISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
}

function yearISO(now = new Date()): string {
  return String(now.getFullYear())
}

/** 距本月最后一天还剩几天（不含今天） */
function daysLeftInMonth(now = new Date()): number {
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  return lastDay - now.getDate()
}

/** 按类型给出默认计划时间：月类型剩余不足 7 天时默认下个月 */
function defaultPlanDate(type: NoteType): string {
  if (type === '日') return todayISO()
  if (type === '月') {
    if (daysLeftInMonth() < 7) {
      const next = new Date()
      next.setMonth(next.getMonth() + 1, 1)
      return monthISO(next)
    }
    return monthISO()
  }
  return yearISO()
}

const form = reactive({
  title: '',
  content: '',
  type: '日' as NoteType,
  planDate: defaultPlanDate('日'),
  category: '',
  isPublic: false,
  items: [] as string[],
})

const errors = reactive<Record<string, string>>({})
const formError = ref('')
const successMsg = ref('')
const submitting = ref(false)
const createdNotes = ref<NoteInfo[]>([])

// ---------- 记事簿查询 ----------
const panel = ref<'created' | 'query'>('created')

const query = reactive({
  title: '',
  type: '' as NoteType | '',
  category: '',
  isDone: '' as '' | 'true' | 'false',
  completeFrom: null as string | null,
  completeTo: null as string | null,
  pageSize: 10,
})

const PAGE_SIZE_OPTIONS = [10, 20, 50]

const queryPage = ref(1)
const queryTotal = ref(0)
const queryItems = ref<NoteInfo[]>([])
const querying = ref(false)
const queryError = ref('')
const hasQueried = ref(false)

const totalPages = computed(() => Math.max(1, Math.ceil(queryTotal.value / query.pageSize)))

async function loadNotes(page = 1): Promise<void> {
  if (querying.value) return
  querying.value = true
  queryError.value = ''
  try {
    const result = await queryNotes({
      page,
      page_size: query.pageSize,
      note_title: query.title.trim() || null,
      note_type: query.type || null,
      note_category: query.category.trim() || null,
      is_done: query.isDone === '' ? null : query.isDone === 'true',
      complete_from: query.completeFrom || null,
      complete_to: query.completeTo || null,
    })
    // 后端查询逻辑尚未实现时 data 为 null，这里先兜底，避免页面报错
    if (!result) {
      queryItems.value = []
      queryTotal.value = 0
      queryError.value = '后端 /notes/query 暂未返回分页数据'
      return
    }
    queryItems.value = result.items
    queryTotal.value = result.total
    queryPage.value = result.page
  } catch (error) {
    queryItems.value = []
    queryTotal.value = 0
    if (error instanceof ApiError) {
      queryError.value = error.message
      if (error.status === 401) {
        auth.clearSession()
        await router.replace({ name: 'login' })
      }
    } else {
      queryError.value = '查询失败，请稍后再试'
    }
  } finally {
    hasQueried.value = true
    querying.value = false
  }
}

function resetQuery(): void {
  query.title = ''
  query.type = ''
  query.category = ''
  query.isDone = ''
  query.completeFrom = null
  query.completeTo = null
  query.pageSize = 10
  queryPage.value = 1
  queryTotal.value = 0
  queryItems.value = []
  queryError.value = ''
  hasQueried.value = false
}

/** 月度任务：选中本月且剩余不足 7 天时给出内联提示（不阻断提交） */
const monthHint = computed(() => {
  if (form.type !== '月' || !form.planDate) return ''
  const [yearStr, monthStr] = form.planDate.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const now = new Date()
  if (year !== now.getFullYear() || month !== now.getMonth() + 1) return ''

  const lastDay = new Date(year, month, 0).getDate()
  const left = lastDay - now.getDate()
  if (left <= 0) return '今天是本月最后一天，确定创建本月任务吗？'
  if (left <= 4) return `距离本月底仅剩 ${left} 天，建议改为下个月`
  if (left <= 7) return `距离本月底还剩 ${left} 天，请确认是否来得及完成`
  return ''
})

const pickerType = computed(() => (form.type === '日' ? 'date' : form.type === '月' ? 'month' : 'year'))
const pickerFormat = computed(() =>
  form.type === '日' ? 'YYYY-MM-DD' : form.type === '月' ? 'YYYY-MM' : 'YYYY',
)

watch(
  () => form.type,
  (type) => {
    form.planDate = defaultPlanDate(type)
  },
)

/** 把用户选择转换成后端需要的 plan_date */
function toPlanDate(): string {
  if (form.type === '月') return `${form.planDate}-01`
  if (form.type === '年') return `${form.planDate}-01-01`
  return form.planDate
}

function clearErrors(): void {
  Object.keys(errors).forEach((key) => delete errors[key])
}

function itemError(index: number): string | undefined {
  return errors[`items.${index}.content`]
}

function validate(): boolean {
  clearErrors()
  const title = form.title.trim()
  const content = form.content.trim()
  const category = form.category.trim()

  if (!title) errors.note_title = '请填写标题'
  else if (title.length > 50) errors.note_title = '标题最多 50 个字符'

  if (!content) errors.note_content = '请填写内容'
  else if (content.length > 1000) errors.note_content = '内容最多 1000 个字符'

  if (!form.planDate) errors.plan_date = '请选择计划时间'

  if (category.length > 15) errors.note_category = '分类最多 15 个字符'

  form.items.forEach((item, index) => {
    // 空行视为“未填写”，直接忽略；只有真正写了内容才校验长度
    if (item.trim().length > 200) errors[`items.${index}.content`] = '子项最多 200 个字符'
  })

  if (Object.keys(errors).length > 0) {
    formError.value = '请先修正标红的字段'
    return false
  }
  return true
}

function addItem(): void {
  form.items.push('')
}

function updateItem(index: number, value: string): void {
  form.items[index] = value
}

function removeItem(index: number): void {
  form.items.splice(index, 1)
}

function resetForm(): void {
  form.title = ''
  form.content = ''
  form.type = '日'
  form.planDate = defaultPlanDate('日')
  form.category = ''
  form.isPublic = false
  form.items = []
  clearErrors()
}

async function submit(): Promise<void> {
  formError.value = ''
  successMsg.value = ''
  if (submitting.value) return
  if (!validate()) return

  submitting.value = true
  try {
    const note = await createNote({
      note_title: form.title.trim(),
      note_content: form.content.trim(),
      note_type: form.type,
      plan_date: toPlanDate(),
      is_public: form.isPublic,
      note_category: form.category.trim() || null,
      items: form.items
        .map((item) => item.trim())
        .filter((text) => text.length > 0)
        .map((content) => ({ content })),
    })
    createdNotes.value.unshift(note)
    successMsg.value = `已保存「${note.note_title}」`
    resetForm()
  } catch (error) {
    if (error instanceof ApiError) {
      Object.entries(error.fieldErrors).forEach(([key, msg]) => {
        errors[key] = msg
      })
      formError.value = error.message
      if (error.status === 401) {
        auth.clearSession()
        await router.replace({ name: 'login' })
      }
    } else {
      formError.value = '保存失败，请稍后再试'
    }
  } finally {
    submitting.value = false
  }
}

async function handleLogout(): Promise<void> {
  await auth.logout()
  await router.replace({ name: 'login' })
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// 其中KeyboardEvent为事件对象的类型声明
const onKeyDown = (e: KeyboardEvent)=>{
  


  console.log("事件对象e：", e)
}

// 处理事件监听
onMounted(() => {
  void auth.loadUser()
  // 注册键盘事件监听对象
  document.addEventListener('keydown', onKeyDown)
})

onUnmounted(()=>{
  // 移除键盘事件监听对象
  document.removeEventListener('keydown', onKeyDown)   
})


</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand__seal" aria-hidden="true">易</span>
        <div>
          <p class="brand__name">易记</p>
          <p class="brand__sub">Easy Note</p>
        </div>
      </div>

      <div class="account">
        <template v-if="auth.user">
          <div class="account__text">
            <p class="account__name">{{ auth.user.account_name }}</p>
            <p class="account__meta">
              账号 {{ auth.user.account }} · {{ auth.user.gender }} · {{ auth.user.age }} 岁
            </p>
          </div>
          <el-button text @click="router.push('/playground')">测试页</el-button>
          <el-button text @click="handleLogout">退出</el-button>
        </template>
        <p v-else-if="auth.loadingUser" class="account__meta">加载中…</p>
        <p v-else class="account__meta">未获取到用户信息</p>
      </div>
    </header>

    <main class="layout">
      <section class="sheet card" aria-labelledby="composer-title">
        <div class="sheet__head">
          <h1 id="composer-title" class="sheet__title">写一页</h1>
          <p class="sheet__hint">想到什么就先记下来，标题必填，其余可以留空。</p>
        </div>

        <el-alert v-if="formError" :title="formError" type="error" :closable="false" show-icon />
        <el-alert v-else-if="successMsg" :title="successMsg" type="success" :closable="false" show-icon />

        <el-form class="composer" label-position="top" @submit.prevent="submit">
          <el-form-item label="标题" :error="errors.note_title">
            <el-input
              v-model="form.title"
              maxlength="50"
              show-word-limit
              clearable
              placeholder="例如：周五下班前要完成的事"
            />
          </el-form-item>

          <div class="row">
            <el-form-item label="类型">
              <el-radio-group v-model="form.type">
                <el-radio-button v-for="type in NOTE_TYPES" :key="type" :value="type">
                  {{ type }}
                </el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="分类" :error="errors.note_category">
              <el-input
                v-model="form.category"
                maxlength="15"
                show-word-limit
                clearable
                placeholder="工作 / 生活 / 灵感"
              />
            </el-form-item>
          </div>

          <el-form-item label="计划时间" :error="errors.plan_date">
            <el-date-picker
              v-model="form.planDate"
              class="picker"
              :type="pickerType"
              :value-format="pickerFormat"
              :placeholder="form.type === '年' ? '选择年份' : '选择日期'"
            />
            <p v-if="monthHint" class="hint">{{ monthHint }}</p>
          </el-form-item>

          <el-form-item label="内容" :error="errors.note_content">
            <el-input
              v-model="form.content"
              type="textarea"
              :rows="5"
              maxlength="1000"
              show-word-limit
              placeholder="写下具体内容…"
            />
          </el-form-item>

          <el-form-item label="子项">
            <div class="items">
              <div v-for="(item, index) in form.items" :key="index" class="items__row">
                <span class="items__index" aria-hidden="true">{{ index + 1 }}</span>
                <div class="items__field">
                  <el-input
                    :model-value="item"
                    maxlength="200"
                    :placeholder="`子项 ${index + 1}`"
                    @update:model-value="(value: string) => updateItem(index, value)"
                  />
                  <p v-if="itemError(index)" class="item-error">{{ itemError(index) }}</p>
                </div>
                <el-button text type="danger" @click="removeItem(index)">删除</el-button>
              </div>

              <p v-if="form.items.length === 0" class="hint">暂无子项，可按需添加</p>

              <el-button plain class="items__add" @click="addItem">+ 添加子项</el-button>
            </div>
          </el-form-item>

          <div class="composer__foot">
            <el-switch v-model="form.isPublic" active-text="公开这则记事" />
            <el-button type="primary" native-type="submit" :loading="submitting">保存笔记</el-button>
          </div>
        </el-form>
      </section>

      <aside class="log" aria-labelledby="log-title">
        <el-tabs v-model="panel" class="log__tabs">
          <el-tab-pane label="本次记录" name="created">
            <div class="log__head">
              <h2 id="log-title" class="log__title">本次记录</h2>
              <span class="log__count">{{ createdNotes.length }}</span>
            </div>

            <el-empty
              v-if="createdNotes.length === 0"
              description="还没有新建记录"
              :image-size="80"
            >
              <p class="log__empty">这里展示本次会话保存成功的记事簿。</p>
            </el-empty>

            <ul v-else class="log__list">
              <li v-for="note in createdNotes" :key="note.id" class="log__item card">
                <div class="log__item-head">
                  <h3 class="log__item-title">{{ note.note_title }}</h3>
                  <el-tag v-if="note.is_public" size="small" type="danger" effect="plain">公开</el-tag>
                </div>
                <p class="log__item-meta">
                  {{ note.note_type }} ·
                  {{ note.period_start === note.period_end ? note.period_start : `${note.period_start} ~ ${note.period_end}` }}
                  · {{ note.note_category || '未分类' }} · {{ formatTime(note.create_time) }}
                </p>
                <p class="log__item-content">{{ note.note_content }}</p>
                <p v-if="note.items.length" class="log__item-items">
                  {{ note.items.map((item) => item.content).join(' / ') }}
                </p>
              </li>
            </ul>
          </el-tab-pane>

          <el-tab-pane label="查询记事簿" name="query" lazy>
            <el-form class="query" label-position="top" @submit.prevent="loadNotes(1)">
              <div class="query__grid">
                <el-form-item label="标题">
                  <el-input v-model="query.title" maxlength="50" clearable placeholder="按标题搜索" />
                </el-form-item>
                <el-form-item label="类型">
                  <el-select v-model="query.type" clearable placeholder="全部">
                    <el-option v-for="type in NOTE_TYPES" :key="type" :label="type" :value="type" />
                  </el-select>
                </el-form-item>
                <el-form-item label="分类">
                  <el-input v-model="query.category" maxlength="15" clearable placeholder="如 工作" />
                </el-form-item>
                <el-form-item label="状态">
                  <el-select v-model="query.isDone">
                    <el-option label="全部" value="" />
                    <el-option label="未完成" value="false" />
                    <el-option label="已完成" value="true" />
                  </el-select>
                </el-form-item>
                <el-form-item label="完成时间起">
                  <el-date-picker
                    v-model="query.completeFrom"
                    type="datetime"
                    value-format="YYYY-MM-DDTHH:mm:ss"
                    placeholder="不限"
                  />
                </el-form-item>
                <el-form-item label="完成时间止">
                  <el-date-picker
                    v-model="query.completeTo"
                    type="datetime"
                    value-format="YYYY-MM-DDTHH:mm:ss"
                    placeholder="不限"
                  />
                </el-form-item>
              </div>

              <div class="query__actions">
                <el-select v-model.number="query.pageSize" class="query__size">
                  <el-option
                    v-for="size in PAGE_SIZE_OPTIONS"
                    :key="size"
                    :label="`每页 ${size} 条`"
                    :value="size"
                  />
                </el-select>
                <el-button type="primary" native-type="submit" :loading="querying">查询</el-button>
                <el-button @click="resetQuery">重置</el-button>
              </div>
            </el-form>

            <el-alert v-if="queryError" :title="queryError" type="error" :closable="false" show-icon />

            <el-empty v-else-if="!hasQueried" description="设置条件后点击查询" :image-size="80" />
            <el-empty v-else-if="queryItems.length === 0" description="没有符合条件的记录" :image-size="80" />


            <!-- 记事簿查询结果 -->
            <template v-else class="log-list-container">
              <!-- 查询结果标题 -->
              <div class="log__head">
                <span class="log__title">查询结果</span>
                <span class="log__count">共 {{ queryTotal }} 条</span>
              </div>

              <!-- 记事簿查询结果列表 -->
              <ul class="log__list">
                <li v-for="note in queryItems" :key="note.id" class="log__item card">
                  <div class="log__item-head">
                    <h3 class="log__item-title">{{ note.note_title }}</h3>
                    <el-tag v-if="note.is_public" size="small" type="danger" effect="plain">公开</el-tag>
                    <el-tag size="small" :type="note.is_done ? 'success' : 'info'" effect="plain">
                      {{ note.is_done ? '已完成' : '未完成' }}
                    </el-tag>
                  </div>
                  <p class="log__item-meta">
                    {{ note.note_type }} ·
                    {{ note.period_start === note.period_end ? note.period_start : `${note.period_start} ~ ${note.period_end}` }}
                    · {{ note.note_category || '未分类' }} · {{ formatTime(note.create_time) }}
                  </p>
                  <p class="log__item-content">{{ note.note_content }}</p>
                  <p v-if="note.items.length" class="log__item-items">
                    {{ note.items.map((item) => item.content).join(' / ') }}
                  </p>
                </li>
              </ul>

              <!-- 分页按钮 -->
              <div class="pager">
                <el-button size="small" :disabled="queryPage <= 1 || querying" @click="loadNotes(queryPage - 1)">
                  上一页
                </el-button>
                <span class="pager__text">{{ queryPage }} / {{ totalPages }}</span>
                <el-button
                  size="small"
                  :disabled="queryPage >= totalPages || querying"
                  @click="loadNotes(queryPage + 1)"
                >
                  下一页
                </el-button>
              </div>
            </template>
          </el-tab-pane>
        </el-tabs>
      </aside>
    </main>
  </div>
</template>

<style scoped>
/* 视口高度收敛：整页不滚动，左右两栏各自内部滚动 */
.shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.topbar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 20px 28px 16px;
  border-bottom: 1px solid var(--line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand__seal {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: 1px solid var(--accent);
  border-radius: 4px;
  color: var(--accent);
  font-family: var(--font-display);
  font-size: 20px;
}

.brand__name {
  font-family: var(--font-display);
  font-size: 20px;
  letter-spacing: 0.12em;
  line-height: 1.2;
}

.brand__sub {
  font-size: 10.5px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--ink-faint);
}

.account {
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: right;
}

.account__name {
  font-weight: 600;
}

.account__meta {
  font-size: 12px;
  color: var(--ink-faint);
}

.layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: 24px;
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 20px 28px 24px;
  overflow: hidden;
}

.sheet {
  position: relative;
  min-height: 0;
  padding: 24px 28px 28px;
  overflow-y: auto;
}

.sheet::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--accent);
}

.sheet__head {
  margin-bottom: 18px;
}

.sheet__title {
  font-size: 24px;
}

.sheet__hint {
  margin-top: 4px;
  font-size: 13px;
  color: var(--ink-soft);
}

.composer {
  margin-top: 8px;
}

.row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 16px;
}

.picker {
  width: 100%;
}

.hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-faint);
}

.items {
  display: grid;
  gap: 10px;
  width: 100%;
}

.items__row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
}

.items__index {
  padding-top: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ink-faint);
  text-align: center;
}

.items__field {
  display: grid;
  gap: 4px;
}

.item-error {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-color-danger);
}

.items__add {
  justify-self: start;
}

.composer__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--line-strong);
}

.log {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding-right: 4px;
}

.log__tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.log :deep(.el-tabs__header) {
  flex: none;
  margin-bottom: 12px;
}

.log :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.log :deep(.el-tab-pane) {
  display: grid;
  align-content: start;
  gap: 14px;
}

.log-list-container{
  height: 100%;
}

.log__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}

.log__title {
  font-size: 18px;
}

.log__count {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--ink-faint);
}

.log__empty {
  font-size: 13px;
  line-height: 1.9;
  color: var(--ink-faint);
}

.log__list {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.log__item {
  padding: 14px 16px;
}

.log__item-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.log__item-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 15.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log__item-meta {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--ink-faint);
}

.log__item-content {
  display: -webkit-box;
  margin-top: 8px;
  overflow: hidden;
  font-size: 13.5px;
  color: var(--ink-soft);
  white-space: pre-wrap;
  -webkit-box-orient: vertical;
  line-clamp: 3;
  -webkit-line-clamp: 3;
}

.log__item-items {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
  font-size: 12.5px;
  color: var(--ink-faint);
}

.query__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}

.query__grid :deep(.el-select),
.query__grid :deep(.el-date-editor) {
  width: 100%;
}

.query__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.query__size {
  width: 130px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 4px 0 8px;
}

.pager__text {
  font-family: var(--font-mono);
  font-size: 12.5px;
  color: var(--ink-faint);
}

/* 窄屏回归自然文档流，允许页面整体滚动 */
@media (max-width: 960px) {
  .shell {
    height: auto;
    min-height: 100vh;
    min-height: 100dvh;
    overflow: visible;
  }

  .layout {
    grid-template-columns: 1fr;
    overflow: visible;
  }

  .sheet,
  .log {
    overflow: visible;
  }
}

@media (max-width: 600px) {
  .topbar {
    flex-wrap: wrap;
    padding: 16px 18px 12px;
  }

  .layout {
    padding: 16px 18px 24px;
  }

  .sheet {
    padding: 20px 18px 22px;
  }

  .row {
    grid-template-columns: 1fr;
  }

  .query__grid {
    grid-template-columns: 1fr;
  }

  .account {
    text-align: left;
  }
}
</style>
