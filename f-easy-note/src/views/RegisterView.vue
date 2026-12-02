<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import AuthShell from '@/components/AuthShell.vue'
import { ApiError } from '@/api/http'
import type { Gender } from '@/api/types'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const form = reactive({
  account_name: '',
  password: '',
  gender: '保密' as Gender,
  age: 0,
})
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)
const passwordTouched = ref(false)

const ALLOWED = /^[A-Za-z0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]+$/

const rules = computed(() => [
  { label: '6–18 个字符', ok: form.password.length >= 6 && form.password.length <= 18 },
  { label: '包含大写字母', ok: /[A-Z]/.test(form.password) },
  { label: '包含小写字母', ok: /[a-z]/.test(form.password) },
  { label: '包含数字', ok: /[0-9]/.test(form.password) },
  { label: '包含特殊符号', ok: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(form.password) },
  { label: '仅使用允许的字符', ok: form.password.length > 0 && ALLOWED.test(form.password) },
])

function validate(): boolean {
  Object.keys(errors).forEach((key) => delete errors[key])
  const name = form.account_name.trim()

  if (!name) errors.account_name = '请输入账户名'
  else if (name.length < 2 || name.length > 20) errors.account_name = '账户名需为 2–20 个字符'

  if (!form.password) errors.password = '请输入密码'
  else if (rules.value.some((rule) => !rule.ok)) errors.password = '密码不符合要求'

  if (!Number.isInteger(form.age) || form.age < 0 || form.age > 150) {
    errors.age = '年龄需为 0–150 的整数'
  }
  return Object.keys(errors).length === 0
}

async function submit(): Promise<void> {
  formError.value = ''
  passwordTouched.value = true
  if (!validate() || submitting.value) return

  submitting.value = true
  try {
    await auth.register({
      account_name: form.account_name.trim(),
      password: form.password,
      gender: form.gender,
      age: form.age,
    })
    await router.replace('/')
  } catch (error) {
    if (error instanceof ApiError) {
      Object.entries(error.fieldErrors).forEach(([key, msg]) => {
        errors[key] = msg
      })
      formError.value = error.message
    } else {
      formError.value = '注册失败，请稍后再试'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthShell title="创建账户" subtitle="注册成功即自动登录，马上就能开始记录。">
    <el-form class="form" label-position="top" @submit.prevent="submit">
      <el-alert v-if="formError" :title="formError" type="error" :closable="false" show-icon />

      <el-form-item label="账户名" :error="errors.account_name">
        <el-input
          v-model="form.account_name"
          autocomplete="username"
          placeholder="给自己起个名字（2–20 个字符）"
        />
      </el-form-item>

      <el-form-item label="密码" :error="errors.password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="设置登录密码"
          @blur="passwordTouched = true"
        />
        <ul class="rules" :class="{ 'rules--shown': passwordTouched || form.password }">
          <li
            v-for="rule in rules"
            :key="rule.label"
            class="rules__item"
            :class="{ 'rules__item--ok': rule.ok }"
          >
            <span class="rules__mark" aria-hidden="true">{{ rule.ok ? '✓' : '·' }}</span>
            {{ rule.label }}
          </li>
        </ul>
      </el-form-item>

      <div class="form__row">
        <el-form-item label="性别">
          <el-select v-model="form.gender" class="form__control">
            <el-option label="保密" value="保密" />
            <el-option label="男" value="男" />
            <el-option label="女" value="女" />
          </el-select>
        </el-form-item>

        <el-form-item label="年龄" :error="errors.age">
          <el-input-number
            v-model="form.age"
            class="form__control"
            :min="0"
            :max="150"
            :step="1"
            controls-position="right"
          />
        </el-form-item>
      </div>

      <el-button class="form__submit" type="primary" native-type="submit" :loading="submitting">
        {{ submitting ? '创建中…' : '创建并登录' }}
      </el-button>
    </el-form>

    <template #footer>
      <p class="auth-switch">
        已有账户？<RouterLink :to="{ name: 'login' }">去登录</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>

<style scoped>
.form__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.form__control {
  width: 100%;
}

.form__submit {
  width: 100%;
  margin-top: 4px;
}

.rules {
  display: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
  width: 100%;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  color: var(--ink-faint);
}

.rules--shown {
  display: grid;
}

.rules__item {
  display: flex;
  align-items: center;
  gap: 6px;
  transition: color 140ms var(--ease);
}

.rules__item--ok {
  color: var(--ok);
}

.rules__mark {
  width: 12px;
  text-align: center;
  font-weight: 700;
}

.auth-switch {
  font-size: 13.5px;
  color: var(--ink-soft);
}

@media (max-width: 480px) {
  .form__row {
    grid-template-columns: 1fr;
  }

  .rules {
    grid-template-columns: 1fr;
  }
}
</style>
