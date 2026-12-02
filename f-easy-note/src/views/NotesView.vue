<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { ApiError } from '@/api/http'
import { createNote } from '@/api/notes'
import type { NoteInfo, NoteType } from '@/api/types'
import { useAuthStore } from '@/stores/auth'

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

const titleLeft = computed(() => 50 - form.title.length)
const contentLeft = computed(() => 1000 - form.content.length)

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

function selectType(type: NoteType): void {
  if (form.type === type) return
  form.type = type
  form.planDate = defaultPlanDate(type)
}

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
  else if (form.type === '年' && !/^\d{4}$/.test(form.planDate)) errors.plan_date = '请输入四位年份'

  if (category.length > 15) errors.note_category = '分类最多 15 个字符'

  form.items.forEach((item, index) => {
    const text = item.trim()
    // 空行视为“未填写”，直接忽略；只有真正写了内容才校验长度
    if (text.length > 200) errors[`items.${index}.content`] = '子项最多 200 个字符'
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
  const pad = (num: number) => String(num).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

onMounted(() => {
  void auth.loadUser()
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
            <p class="account__meta">账号 {{ auth.user.account }} · {{ auth.user.gender }} · {{ auth.user.age }} 岁</p>
          </div>
          <button class="btn btn--quiet" type="button" @click="router.push('/playground')">测试页</button>
          <button class="btn btn--quiet" type="button" @click="handleLogout">退出</button>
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

        <p v-if="formError" class="alert alert--danger" role="alert">{{ formError }}</p>
        <p v-else-if="successMsg" class="alert alert--ok" role="status">{{ successMsg }}</p>

        <form class="composer" novalidate @submit.prevent="submit">
          <div class="field">
            <label class="field__label" for="note_title">
              标题
              <span class="field__hint">{{ titleLeft }} 字可用</span>
            </label>
            <input
              id="note_title"
              v-model="form.title"
              class="input"
              type="text"
              maxlength="50"
              placeholder="例如：周五下班前要完成的事"
              :aria-invalid="Boolean(errors.note_title)"
              aria-describedby="note-title-error"
            />
            <p v-if="errors.note_title" id="note-title-error" class="field__error">{{ errors.note_title }}</p>
          </div>

          <div class="row">
            <div class="field">
              <span class="field__label">类型</span>
              <div class="segmented" role="radiogroup" aria-label="记事簿类型">
                <button
                  v-for="type in NOTE_TYPES"
                  :key="type"
                  class="segmented__item"
                  :class="{ 'segmented__item--active': form.type === type }"
                  type="button"
                  role="radio"
                  :aria-checked="form.type === type"
                  @click="selectType(type)"
                >
                  {{ type }}
                </button>
              </div>
            </div>

            <div class="field">
              <label class="field__label" for="note_category">
                分类
                <span class="field__hint">可选，≤15 字</span>
              </label>
              <input
                id="note_category"
                v-model="form.category"
                class="input"
                type="text"
                maxlength="30"
                placeholder="工作 / 生活 / 灵感"
                :aria-invalid="Boolean(errors.note_category)"
                aria-describedby="note-category-error"
              />
              <p v-if="errors.note_category" id="note-category-error" class="field__error">
                {{ errors.note_category }}
              </p>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="plan_date">计划时间</label>
            <input
              v-if="form.type === '日'"
              id="plan_date"
              v-model="form.planDate"
              class="input"
              type="date"
              :aria-invalid="Boolean(errors.plan_date)"
            />
            <input
              v-else-if="form.type === '月'"
              id="plan_date"
              v-model="form.planDate"
              class="input"
              type="month"
              :aria-invalid="Boolean(errors.plan_date)"
            />
            <input
              v-else
              id="plan_date"
              v-model="form.planDate"
              class="input"
              type="number"
              min="1970"
              max="2100"
              placeholder="例如 2026"
              :aria-invalid="Boolean(errors.plan_date)"
            />
            <p v-if="monthHint" class="field__hint">{{ monthHint }}</p>
            <p v-if="errors.plan_date" class="field__error">{{ errors.plan_date }}</p>
          </div>

          <div class="field">
            <label class="field__label" for="note_content">
              内容
              <span class="field__hint">{{ contentLeft }} 字可用</span>
            </label>
            <textarea
              id="note_content"
              v-model="form.content"
              class="textarea"
              maxlength="1000"
              placeholder="写下具体内容…"
              :aria-invalid="Boolean(errors.note_content)"
              aria-describedby="note-content-error"
            />
            <p v-if="errors.note_content" id="note-content-error" class="field__error">
              {{ errors.note_content }}
            </p>
          </div>

          <fieldset class="items">
            <legend class="field__label">
              子项
              <span class="field__hint">可选，按添加顺序保存</span>
            </legend>

            <div v-for="(item, index) in form.items" :key="index" class="items__row">
              <span class="items__index" aria-hidden="true">{{ index + 1 }}</span>
              <div class="items__input">
                <input
                  v-model="form.items[index]"
                  class="input"
                  type="text"
                  maxlength="200"
                  :placeholder="`子项 ${index + 1}`"
                  :aria-invalid="Boolean(itemError(index))"
                  :aria-label="`子项 ${index + 1} 内容`"
                />
                <p v-if="itemError(index)" class="field__error">{{ itemError(index) }}</p>
              </div>
              <button
                class="btn btn--quiet items__remove"
                type="button"
                :aria-label="`删除子项 ${index + 1}`"
                @click="removeItem(index)"
              >
                删除
              </button>
            </div>

            <p v-if="form.items.length === 0" class="field__hint">暂无子项，可按需添加</p>

            <button class="btn btn--ghost items__add" type="button" @click="addItem">+ 添加子项</button>
          </fieldset>

          <div class="composer__foot">
            <label class="toggle">
              <input v-model="form.isPublic" type="checkbox" class="toggle__input" />
              <span class="toggle__track" aria-hidden="true"><span class="toggle__thumb" /></span>
              <span class="toggle__label">公开这则记事</span>
            </label>

            <button class="btn btn--primary" type="submit" :disabled="submitting">
              {{ submitting ? '保存中…' : '保存笔记' }}
            </button>
          </div>
        </form>
      </section>

      <aside class="log" aria-labelledby="log-title">
        <div class="log__head">
          <h2 id="log-title" class="log__title">本次记录</h2>
          <span class="log__count">{{ createdNotes.length }}</span>
        </div>

        <p v-if="createdNotes.length === 0" class="log__empty">
          还没有新建记录。<br />
          后端目前只提供创建接口，这里展示的是本次会话保存成功的记事簿。
        </p>

        <ul v-else class="log__list">
          <li v-for="note in createdNotes" :key="note.id" class="log__item card">
            <div class="log__item-head">
              <h3 class="log__item-title">{{ note.note_title }}</h3>
              <span v-if="note.is_public" class="badge">公开</span>
            </div>
            <p class="log__item-meta">
              {{ note.note_type }} ·
              {{ note.period_start === note.period_end ? note.period_start : `${note.period_start} ~ ${note.period_end}` }} ·
              {{ note.note_category || '未分类' }} · {{ formatTime(note.create_time) }}
            </p>
            <p class="log__item-content">{{ note.note_content }}</p>
            <p v-if="note.items.length" class="log__item-items">
              {{ note.items.map((item) => item.content).join(' / ') }}
            </p>
          </li>
        </ul>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
  padding: 0 0 64px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  max-width: 1160px;
  margin: 0 auto;
  padding: 24px 28px 18px;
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
  gap: 12px;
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
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: 24px;
  max-width: 1160px;
  margin: 28px auto 0;
  padding: 0 28px;
  align-items: start;
}

.sheet {
  padding: 28px 30px 30px;
  position: relative;
  overflow: hidden;
}

.sheet::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--accent);
}

.sheet__head {
  margin-bottom: 20px;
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
  display: grid;
  gap: 18px;
  margin-top: 16px;
}

.row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 16px;
}

.segmented {
  display: inline-flex;
  padding: 3px;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  gap: 2px;
}

.segmented__item {
  padding: 6px 18px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
  font-weight: 600;
  color: var(--ink-soft);
  transition: background-color 140ms var(--ease), color 140ms var(--ease);
}

.segmented__item:hover {
  color: var(--ink);
}

.segmented__item--active {
  background: var(--paper-raised);
  color: var(--accent);
  box-shadow: 0 1px 2px rgba(31, 28, 23, 0.12);
}

.items {
  margin: 0;
  padding: 0;
  border: 0;
  display: grid;
  gap: 10px;
}

.items__row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
}

.items__index {
  padding-top: 9px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ink-faint);
  text-align: center;
}

.items__input {
  display: grid;
  gap: 4px;
}

.items__remove {
  margin-top: 1px;
}

.items__add {
  justify-self: start;
  padding: 6px 12px;
  font-size: 13px;
}

.composer__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 18px;
  border-top: 1px dashed var(--line-strong);
}

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 13.5px;
  color: var(--ink-soft);
}

.toggle__input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.toggle__track {
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: var(--line-strong);
  display: inline-flex;
  align-items: center;
  padding: 2px;
  transition: background-color 160ms var(--ease);
}

.toggle__thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--paper-raised);
  box-shadow: 0 1px 2px rgba(31, 28, 23, 0.25);
  transition: transform 160ms var(--ease);
}

.toggle__input:checked + .toggle__track {
  background: var(--accent);
}

.toggle__input:checked + .toggle__track .toggle__thumb {
  transform: translateX(16px);
}

.toggle__input:focus-visible + .toggle__track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.log {
  display: grid;
  gap: 14px;
  position: sticky;
  top: 24px;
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
  padding: 22px 18px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-md);
  font-size: 13px;
  color: var(--ink-faint);
  line-height: 1.9;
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
  font-size: 15.5px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  flex: none;
  padding: 1px 7px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  font-size: 11px;
  color: var(--accent);
}

.log__item-meta {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--ink-faint);
  font-family: var(--font-mono);
}

.log__item-content {
  margin-top: 8px;
  font-size: 13.5px;
  color: var(--ink-soft);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-wrap;
}

.log__item-items {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
  font-size: 12.5px;
  color: var(--ink-faint);
}

@media (max-width: 960px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .log {
    position: static;
  }
}

@media (max-width: 600px) {
  .topbar {
    flex-wrap: wrap;
    padding: 18px 18px 14px;
  }

  .layout {
    padding: 0 18px;
    margin-top: 20px;
  }

  .sheet {
    padding: 22px 20px 24px;
  }

  .row {
    grid-template-columns: 1fr;
  }

  .composer__foot {
    flex-direction: column;
    align-items: stretch;
  }

  .composer__foot .btn--primary {
    width: 100%;
  }

  .account {
    text-align: left;
  }
}
</style>
