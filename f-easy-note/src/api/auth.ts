import { request } from './http'
import type { AuthResult, Gender, UserInfo } from './types'

export interface RegisterPayload {
  account_name: string
  password: string
  gender: Gender
  age: number
}

export interface LoginPayload {
  account_name: string
  password: string
}

/** 注册成功即自动登录，直接返回 token */
export function register(payload: RegisterPayload): Promise<AuthResult> {
  return request<AuthResult>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function login(payload: LoginPayload): Promise<AuthResult> {
  return request<AuthResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function logout(): Promise<string> {
  return request<string>('/auth/logout', { method: 'POST' })
}

export function fetchMe(): Promise<UserInfo> {
  return request<UserInfo>('/user/me')
}
