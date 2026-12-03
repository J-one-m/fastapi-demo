import { request } from './http'
import type { CreateNoteReq, NoteInfo, PageResp, QueryNoteReq } from './types'

export function createNote(payload: CreateNoteReq): Promise<NoteInfo> {
  return request<NoteInfo>('/notes/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** 查询记事簿：条件较多走 POST 请求体；空值不传，交给后端按“未筛选”处理 */
export function queryNotes(params: QueryNoteReq = {}): Promise<PageResp<NoteInfo>> {
  const payload: Record<string, unknown> = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    payload[key] = value
  })
  return request<PageResp<NoteInfo>>('/notes/query', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
