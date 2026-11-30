from fastapi import APIRouter

from core.deps import CurrentUser, DbSession
from core.resp import Resp
from models import Note, NoteItem
from schemas.note.schema_note import CreateNoteReq, NoteInfo, NoteItemInfo

router = APIRouter(prefix="/notes", tags=["记事簿"])


# 创建记事簿
@router.post("/create")
async def create_note(
    req: CreateNoteReq,
    db: DbSession,
    current_user: CurrentUser,
):
    """创建记事簿"""
    # 0. 请求参数检验（这一步由ORM自动完成）

    # 1. 构造主表对象：去掉items（为嵌套结构，不属于Mote的列）
    note_data = req.model_dump(exclude={"items"})
    note = Note(**note_data, user_id=current_user.id)#user_id来源于token

    # 2. 登记主表并flush，并拿到自增id
    db.add(note)
    await db.flush()

    # 3. 构造子项对象：此时note.id才有值
    items: list[NoteItem] = [
        NoteItem(
            note_id= note.id,
            content=item.content,
            sort_order=index,
        )
        for index, item in enumerate(req.items)
    ]

    # 4. 有子项才插入；空列表直接跳过
    if items:
        db.add_all(items)
        await db.flush()

    # 5. 刷新主表，读回 create_time / update_time 等数据库默认值
    await db.refresh(note)

    # 6) 组装响应：主表用 model_validate，子项单独转换
    data = NoteInfo.model_validate(note)
    data.items = [NoteItemInfo.model_validate(item) for item in items]

    # 7) 不 commit：事务由 get_db 统一提交
    return Resp[NoteInfo].success(data=data)