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
    <form class="form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="alert alert--danger" role="alert">{{ formError }}</p>

      <div class="field">
        <label class="field__label" for="account_name">账户名</label>
        <input
          id="account_name"
          v-model="form.account_name"
          class="input"
          type="text"
          autocomplete="username"
          placeholder="2–20 个字符"
          :aria-invalid="Boolean(errors.account_name)"
          aria-describedby="login-name-error"
        />
        <p v-if="errors.account_name" id="login-name-error" class="field__error">
          {{ errors.account_name }}
        </p>
      </div>

      <div class="field">
        <label class="field__label" for="password">密码</label>
        <input
          id="password"
          v-model="form.password"
          class="input"
          type="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          :aria-invalid="Boolean(errors.password)"
          aria-describedby="login-pwd-error"
        />
        <p v-if="errors.password" id="login-pwd-error" class="field__error">{{ errors.password }}</p>
      </div>

      <button class="btn btn--primary form__submit" type="submit" :disabled="submitting">
        {{ submitting ? '登录中…' : '登录' }}
      </button>
    </form>

    <template #footer>
      <p class="auth-switch">
        还没有账户？<RouterLink :to="{ name: 'register' }">创建一个</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>

<style scoped>
.form {
  display: grid;
  gap: 18px;
}

.form__submit {
  margin-top: 4px;
  width: 100%;
}

.auth-switch {
  font-size: 13.5px;
  color: var(--ink-soft);
}
</style>
