import calendar
from datetime import date

from fastapi import APIRouter
from sqlalchemy import func, select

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
    # 0. 请求参数检验（Pydantic / FastAPI 完成校验，ORM仅负责数据库层，不做HTTP参数校验）

    # 1. 由类型和用户选择算出计划区间，客户端不直接传区间
    period_start, period_end = _resolve_period(req.note_type, req.plan_date)

    # 2. 构造主表对象：去掉items（为嵌套结构）和plan_date（非数据库列），将Pydantic模型转换为ORM对象
    # 其中model_dump是Pydantic方法，结果是一个字典
    note_data = req.model_dump(exclude={"items", "plan_date"})
    # 在内存中构造一个待插入的数据行对象，调用db_note.py中的Note模型实例化，是一个对象。
    note = Note(
        **note_data,
        user_id=current_user.id,          # user_id来源于token
        period_start=period_start,
        period_end=period_end,
    )
    # print('内存中被构造的待插入的数据行对象：', note, '\n', 'ORM对象：', note_data)
    # return Resp.success()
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

# 记事簿查询
@router.post('/query', summary="记事簿查询", response_model=Resp[PageResp[NoteInfo]])
async def get_notes(
    req: QueryNoteReq,
    db: DbSession,
    current_user: CurrentUser,
):
    """记事簿查询：支持标题/类型/分类/完成状态/完成时间筛选，分页返回"""
    # 1. 固定条件：只看自己的、未删除的
    conditions = [
        Note.user_id == current_user.id,
        Note.is_deleted.is_(False),
    ]

    # 2. 动态条件：只拼前端真正传了的（None 走默认“不筛选”）
    if req.note_title:
        conditions.append(Note.note_title.like(f"%{req.note_title}%"))
    if req.note_type is not None:
        conditions.append(Note.note_type == req.note_type)
    if req.note_category:
        conditions.append(Note.note_category == req.note_category)
    if req.is_done is not None:
        conditions.append(Note.is_done.is_(req.is_done))
    if req.complete_from is not None:
        conditions.append(Note.complete_time >= req.complete_from)
    if req.complete_to is not None:
        conditions.append(Note.complete_time <= req.complete_to)

    # 3. 总条数（条件必须和下面列表完全一致）
    total = await db.scalar(select(func.count(Note.id)).where(*conditions))

    # 4. 当前页数据
    notes = (
        await db.scalars(
            select(Note)
            .where(*conditions)
            .order_by(Note.period_start.desc(), Note.id.desc())
            .offset(req.offset)
            .limit(req.page_size)
        )
    ).all()

    # 5. 子项一次性批量查，避免 N+1
    item_map: dict[int, list[NoteItem]] = {}
    note_ids = [note.id for note in notes]
    if note_ids:
        items = (
            await db.scalars(
                select(NoteItem)
                .where(
                    NoteItem.note_id.in_(note_ids),
                    NoteItem.is_deleted.is_(False),
                )
                .order_by(NoteItem.note_id, NoteItem.sort_order)
            )
        ).all()
        for item in items:
            item_map.setdefault(item.note_id, []).append(item)

    # 6. ORM -> 响应模型
    data: list[NoteInfo] = []
    for note in notes:
        info = NoteInfo.model_validate(note)
        info.items = [
            NoteItemInfo.model_validate(item)
            for item in item_map.get(note.id, [])
        ]
        data.append(info)

    # 7. 组装分页响应
    page = PageResp[NoteInfo](
        total=total or 0,
        page=req.page,
        page_size=req.page_size,
        items=data,
    )
    return Resp[PageResp[NoteInfo]].success(data=page)