<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import AuthShell from '@/components/AuthShell.vue'
import { ApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({
  account_name: '',
  password: '',
})
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)

function validate(): boolean {
  Object.keys(errors).forEach((key) => delete errors[key])
  const name = form.account_name.trim()
  if (!name) errors.account_name = '请输入账户名'
  else if (name.length < 2 || name.length > 20) errors.account_name = '账户名需为 2–20 个字符'
  if (!form.password) errors.password = '请输入密码'
  return Object.keys(errors).length === 0
}

async function submit(): Promise<void> {
  formError.value = ''
  if (!validate() || submitting.value) return

  submitting.value = true
  try {
    await auth.login({
      account_name: form.account_name.trim(),
      password: form.password,
    })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect)
  } catch (error) {
    if (error instanceof ApiError) {
      Object.entries(error.fieldErrors).forEach(([key, msg]) => {
        errors[key] = msg
      })
      formError.value = error.message
    } else {
      formError.value = '登录失败，请稍后再试'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthShell title="登录" subtitle="回到你的记事簿，继续写下去。">
    <el-form class="form" label-position="top" @submit.prevent="submit">
      <el-alert v-if="formError" :title="formError" type="error" :closable="false" show-icon />

      <el-form-item label="账户名" :error="errors.account_name">
        <el-input
          v-model="form.account_name"
          autocomplete="username"
          placeholder="2–20 个字符"
        />
      </el-form-item>

      <el-form-item label="密码" :error="errors.password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          autocomplete="current-password"
          placeholder="请输入密码"
        />
      </el-form-item>

      <el-button class="form__submit" type="primary" native-type="submit" :loading="submitting">
        {{ submitting ? '登录中…' : '登录' }}
      </el-button>
    </el-form>

    <template #footer>
      <p class="auth-switch">
        还没有账户？<RouterLink :to="{ name: 'register' }">创建一个</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>

<style scoped>
.form__submit {
  width: 100%;
  margin-top: 4px;
}

.auth-switch {
  font-size: 13.5px;
  color: var(--ink-soft);
}
</style>
