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
    <form class="form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="alert alert--danger" role="alert">{{ formError }}</p>

      <div class="field">
        <label class="field__label" for="account_name">
          账户名
          <span class="field__hint">2–20 个字符</span>
        </label>
        <input
          id="account_name"
          v-model="form.account_name"
          class="input"
          type="text"
          autocomplete="username"
          placeholder="给自己起个名字"
          :aria-invalid="Boolean(errors.account_name)"
          aria-describedby="reg-name-error"
        />
        <p v-if="errors.account_name" id="reg-name-error" class="field__error">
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
          autocomplete="new-password"
          placeholder="设置登录密码"
          :aria-invalid="Boolean(errors.password)"
          aria-describedby="reg-rules reg-pwd-error"
          @blur="passwordTouched = true"
        />
        <ul id="reg-rules" class="rules" :class="{ 'rules--shown': passwordTouched || form.password }">
          <li v-for="rule in rules" :key="rule.label" class="rules__item" :class="{ 'rules__item--ok': rule.ok }">
            <span class="rules__mark" aria-hidden="true">{{ rule.ok ? '✓' : '·' }}</span>
            {{ rule.label }}
          </li>
        </ul>
        <p v-if="errors.password" id="reg-pwd-error" class="field__error">{{ errors.password }}</p>
      </div>

      <div class="form__row">
        <div class="field">
          <label class="field__label" for="gender">性别</label>
          <select id="gender" v-model="form.gender" class="select">
            <option value="保密">保密</option>
            <option value="男">男</option>
            <option value="女">女</option>
          </select>
        </div>

        <div class="field">
          <label class="field__label" for="age">年龄</label>
          <input
            id="age"
            v-model.number="form.age"
            class="input"
            type="number"
            min="0"
            max="150"
            step="1"
            :aria-invalid="Boolean(errors.age)"
            aria-describedby="reg-age-error"
          />
          <p v-if="errors.age" id="reg-age-error" class="field__error">{{ errors.age }}</p>
        </div>
      </div>

      <button class="btn btn--primary form__submit" type="submit" :disabled="submitting">
        {{ submitting ? '创建中…' : '创建并登录' }}
      </button>
    </form>

    <template #footer>
      <p class="auth-switch">
        已有账户？<RouterLink :to="{ name: 'login' }">去登录</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>

<style scoped>
.form {
  display: grid;
  gap: 18px;
}

.form__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.form__submit {
  margin-top: 4px;
  width: 100%;
}

.rules {
  display: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
  margin: 2px 0 0;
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
