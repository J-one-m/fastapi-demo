// 与后端 b-easy-note 的 schema 一一对应

export interface Resp<T> {
  errcode: number
  msg: string
  data: T | null
}

export type Gender = '男' | '女' | '保密'
export type NoteType = '年' | '月' | '日'

export interface UserInfo {
  id: number
  account: string
  account_name: string
  birthday: string | null
  address: string | null
  user_name: string | null
  gender: Gender
  age: number
  last_login_time: string | null
  last_login_address: string | null
}

export interface AuthResult {
  token: string
  user: UserInfo
}

export interface CreateNoteItemReq {
  content: string
}

export interface CreateNoteReq {
  note_title: string
  note_content: string
  note_type: NoteType
  /** 计划日期：日类型传 YYYY-MM-DD，月传 YYYY-MM-01，年传 YYYY-01-01 */
  plan_date: string
  is_public: boolean
  note_category: string | null
  items: CreateNoteItemReq[]
}

export interface NoteItemInfo {
  id: number
  content: string
  is_done: boolean
  sort_order: number
  complete_time: string | null
}

export interface NoteInfo {
  id: number
  note_title: string
  note_content: string
  note_type: NoteType
  period_start: string
  period_end: string
  note_category: string | null
  is_public: boolean
  is_done: boolean
  complete_time: string | null
  create_time: string
  update_time: string
  items: NoteItemInfo[]
}

export interface PageResp<T> {
  total: number
  page: number
  page_size: number
  items: T[]
}

export interface QueryNoteReq {
  page?: number
  page_size?: number
  note_title?: string | null
  note_type?: NoteType | null
  note_category?: string | null
  is_done?: boolean | null
  complete_from?: string | null
  complete_to?: string | null
}

/** FastAPI 422 的 detail 单项 */
export interface ValidationDetail {
  type: string
  loc: (string | number)[]
  msg: string
  input?: unknown
}
