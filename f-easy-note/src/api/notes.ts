import { request } from './http'
import type { CreateNoteReq, NoteInfo } from './types'

export function createNote(payload: CreateNoteReq): Promise<NoteInfo> {
  return request<NoteInfo>('/notes/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
