import calendar
from datetime import date

from fastapi import APIRouter

from common.enums import NoteType
from core.deps import CurrentUser, DbSession
from core.resp import Resp
from models import Note, NoteItem
from schemas.common.schema_common import PageResp
from schemas.note.schema_note import CreateNoteReq, NoteInfo, NoteItemInfo, QueryNoteReq

router = APIRouter(prefix="/notes", tags=["记事簿"])


def _resolve_period(note_type: NoteType, plan_date: date) -> tuple[date, date]:#其中对于tuple[date, date]而言，其中的tuple表示元组，后面的[]表示泛型，内部的date表示当前该泛型可接受的参数以及个数
    """把「类型 + 用户选择」换算成计划区间（自然日 / 自然月 / 自然年）"""
    if note_type == NoteType.DAY:
        return plan_date, plan_date
    if note_type == NoteType.MONTH:
        start = plan_date.replace(day=1)
        last_day = calendar.monthrange(start.year, start.month)[1]
        return start, start.replace(day=last_day)
    return date(plan_date.year, 1, 1), date(plan_date.year, 12, 31)


# 创建记事簿
@router.post("/create", summary="创建记事簿", response_model=Resp[NoteInfo])
async def create_note(
    req: CreateNoteReq,
    db: DbSession,
    current_user: CurrentUser,
):
    """创建记事簿"""
    # 0. 请求参数检验（这一步由ORM自动完成）

    # 1. 由类型和用户选择算出计划区间，客户端不直接传区间
    period_start, period_end = _resolve_period(req.note_type, req.plan_date)

    # 2. 构造主表对象：去掉items（为嵌套结构）和plan_date（非数据库列），将Pydantic模型转换为ORM对象
    note_data = req.model_dump(exclude={"items", "plan_date"})
    note = Note(
        **note_data,
        user_id=current_user.id,          # user_id来源于token
        period_start=period_start,
        period_end=period_end,
    )

    # 3. 登记主表并flush，并拿到自增id
    db.add(note)
    await db.flush()

    # 4. 构造子项对象：此时note.id才有值
    items: list[NoteItem] = [
        NoteItem(
            note_id=note.id,
            content=item.content,
            sort_order=index,
        )
        for index, item in enumerate(req.items)
    ]

    # 5. 有子项才插入；空列表直接跳过
    if items:
        db.add_all(items)
        await db.flush()

    # 6. 刷新主表，读回 create_time / update_time 等数据库默认值
    await db.refresh(note)

    # 7. 组装响应：主表用 model_validate，子项单独转换
    data = NoteInfo.model_validate(note)
    data.items = [NoteItemInfo.model_validate(item) for item in items]

    # 8. 不 commit：事务由 get_db 统一提交
    return Resp[NoteInfo].success(data=data)

@router.post('/query', summary="记事簿查询", response_model=Resp[PageResp[NoteInfo]])
async def get_notes(
    req: QueryNoteReq,
    db: DbSession,
    current_user: CurrentUser,
):
    """ 记事簿查询 """
    # 0. 请求参数检验（这一步由ORM自动完成）

    # 1. 构建查询参数
    # print(req)
    print("query req:", req.model_dump(), flush=True)
    print("query end", req)

    return Resp.success()