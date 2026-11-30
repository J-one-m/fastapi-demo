import type { Resp, ValidationDetail } from './types'

const BASE = '/api/v1'

let authToken: string | null = null
let unauthorizedHandler: (() => void) | null = null

/** 由 auth store 在登录 / 退出时同步 token */
export function setAuthToken(token: string | null): void {
  authToken = token
}

/** 由 auth store 注册 401 的回调（清 token 并跳登录） */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

export class ApiError extends Error {
  readonly status: number
  readonly errcode: number | null
  /** 422 校验错误：key 形如 note_title、items.0.content */
  readonly fieldErrors: Record<string, string>

  constructor(
    message: string,
    status: number,
    errcode: number | null = null,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errcode = errcode
    this.fieldErrors = fieldErrors
  }
}

function parseValidationErrors(payload: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  if (!payload || typeof payload !== 'object') return result

  const detail = (payload as { detail?: unknown }).detail
  if (!Array.isArray(detail)) return result

  for (const raw of detail as ValidationDetail[]) {
    if (!raw || !Array.isArray(raw.loc)) continue
    // 去掉最前面的 body / query / header，只保留字段路径
    const path = raw.loc.filter((part) => typeof part !== 'string' || part !== 'body').join('.')
    if (!path) continue
    if (!result[path]) result[path] = raw.msg
  }
  return result
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`)
  }

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('无法连接服务器，请确认后端已在 8000 端口启动', 0)
  }

  let payload: unknown = null
  const text = await response.text()
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (response.status === 401) {
    unauthorizedHandler?.()
    throw new ApiError('登录凭证无效，请重新登录', 401)
  }

  if (!response.ok) {
    const fieldErrors = parseValidationErrors(payload)
    const detail = (payload as { detail?: unknown } | null)?.detail
    const message =
      typeof detail === 'string' && detail
        ? detail
        : Object.keys(fieldErrors).length > 0
          ? '请检查表单填写内容'
          : `请求失败（${response.status}）`
    throw new ApiError(message, response.status, null, fieldErrors)
  }

  const body = payload as Resp<T> | null
  if (body && typeof body.errcode === 'number' && body.errcode !== 0) {
    throw new ApiError(body.msg || '操作失败', response.status, body.errcode)
  }

  return (body?.data ?? null) as T
}
