from datetime import date, datetime
from typing import ClassVar


from common.enums import NoteType
from pydantic import BaseModel, ConfigDict, Field

from schemas.common.schema_common import PageReq, PageResp


class CreateNoteItemReq(BaseModel):
    """ 创建记事簿子项请求参数 """

    content: str = Field(..., min_length=1, max_length=200, description="子项内容")


class CreateNoteReq(BaseModel): 
    """ 创建记事簿请求参数 """

    # model_config = ConfigDict(from_attributes=True)

    note_title: str = Field(..., min_length=1, max_length=50, description="记事簿标题")
    note_content: str = Field(..., min_length=1, max_length=1000, description="记事簿内容")
    note_type: NoteType = Field(default=NoteType.DAY, description="记事簿类型") #年月日三种类型
    plan_date: date = Field(..., description="计划日期：类型为日时传当天，月/年传对应月份或年份中的任意一天")
    # note_creator_name: str = Field(..., min_length=2, max_length=12, description="记事簿创建者姓名")
    is_public: bool = Field(default=False, description="是否公开")
    # is_done: bool = Field(default=False, description="是否完成")
    # complete_time: datetime | None = Field(default=None, description="完成时间")
    # is_deleted: bool = Field(default=False, description="是否删除") #逻辑删除
    #TODO（南风）: 对于记事簿类别暂时前端硬编码，后续再考虑是否需要从数据库读取
    note_category: str | None = Field(default=None, max_length=15, description="记事簿所属分类")
    items: list[CreateNoteItemReq] = Field(default_factory=list, description="子项列表，按数组顺序排序")
    

class QueryNoteReq(PageReq):
    """ 查询记事簿请求参数 """

    note_category: str | None = Field(default=None, description="记事簿所属分类")
    note_type: NoteType | None = Field(default=None, description="记事簿类型")
    is_done: bool | None = Field(default=None, description="是否完成") #None表示查询全部
    complete_from: datetime | None = Field(default=None, description="完成时间起（含）")
    complete_to: datetime | None = Field(default=None, description="完成时间止（含）")
    note_title: str | None = Field(default=None, description="记事簿标题")

class NoteItemInfo(BaseModel):
    """ 记事簿子项视图 """

    model_config: ClassVar[ConfigDict] = ConfigDict(from_attributes=True)

    id: int = Field(description="子项id")
    content: str = Field(description="子项内容")
    is_done: bool = Field(description="是否完成")
    sort_order: int = Field(description="排序顺序")
    complete_time: datetime | None = Field(default=None, description="完成时间")


class NoteInfo(BaseModel):
    """ 记事簿视图：创建返回、查询列表、详情共用 """
    model_config: ClassVar[ConfigDict] = ConfigDict(from_attributes=True)

    id: int = Field(description="记事簿id")
    note_title: str = Field(description="记事簿标题")
    note_content: str = Field(description="记事簿内容")
    note_type: NoteType = Field(description="记事簿类型")
    period_start: date = Field(description="计划开始日（含）")
    period_end: date = Field(description="计划截止日（含）")
    note_category: str | None = Field(default=None, description="记事簿所属分类")
    is_public: bool = Field(description="是否公开")
    is_done: bool = Field(description="是否完成")
    complete_time: datetime | None = Field(default=None, description="完成时间")
    create_time: datetime = Field(description="创建时间")
    update_time: datetime = Field(description="更新时间")
    items: list[NoteItemInfo] = Field(default_factory=list, description="子项列表")

