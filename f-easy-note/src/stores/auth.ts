import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import * as authApi from '@/api/auth'
import type { RegisterPayload } from '@/api/auth'
import { setAuthToken, setUnauthorizedHandler } from '@/api/http'
import type { UserInfo } from '@/api/types'

const STORAGE_KEY = 'easy-note.token'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(STORAGE_KEY))
  const user = ref<UserInfo | null>(null)
  const loadingUser = ref(false)

  const isAuthed = computed(() => Boolean(token.value))

  setAuthToken(token.value)
  setUnauthorizedHandler(() => {
    clearSession()
  })

  function clearSession(): void {
    token.value = null
    user.value = null
    localStorage.removeItem(STORAGE_KEY)
    setAuthToken(null)
  }

  function saveSession(result: { token: string; user: UserInfo }): void {
    token.value = result.token
    user.value = result.user
    localStorage.setItem(STORAGE_KEY, result.token)
    setAuthToken(result.token)
  }

  async function login(payload: { account_name: string; password: string }): Promise<void> {
    saveSession(await authApi.login(payload))
  }

  async function register(payload: RegisterPayload): Promise<void> {
    saveSession(await authApi.register(payload))
  }

  async function loadUser(force = false): Promise<void> {
    if (!token.value) return
    if (user.value && !force) return
    loadingUser.value = true
    try {
      user.value = await authApi.fetchMe()
    } catch {
      // token 失效 / 后端不可用时清空会话，交给路由守卫跳登录
      clearSession()
    } finally {
      loadingUser.value = false
    }
  }

  async function logout(): Promise<void> {
    try {
      if (token.value) await authApi.logout()
    } catch {
      // 登出接口本身失败不阻塞前端清理
    } finally {
      clearSession()
    }
  }

  return { token, user, loadingUser, isAuthed, login, register, loadUser, logout, clearSession }
})
