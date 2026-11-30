
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum as SAEnum, ForeignKey, Integer, String, Text, false, func, text
from sqlalchemy.orm import Mapped, mapped_column

from common.enums import NoteType
from db.base_model import Base

class Note(Base):
    """ 记事簿模型 """
    __tablename__ = "notes"
    __table_args__ = {"comment": "记事簿表"}
    """记事簿表：关联用户表，存储用户创建的记事簿信息

        server_default: 数据库层面的默认值（DDL 里的 DEFAULT）
        default:        ORM 层面的默认值（INSERT 时写入）
        onupdate:       更新时自动填充
        外键参数是"表名.列名"，例如 users.id 中的 users 是表名
        布尔字段的数据库默认值用 false() / true() 函数
    """

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True, comment="主键id")
    note_title: Mapped[str] = mapped_column(String(50), nullable=False, comment="记事簿标题")   
    note_content: Mapped[str] = mapped_column(Text, nullable=False, comment="记事簿内容") 
    note_type: Mapped[NoteType] = mapped_column(
        SAEnum(
            NoteType,                                       # 枚举类：决定 Python 侧值域，读取时自动转回枚举成员
            native_enum=False,                              # 不用数据库原生 ENUM，改用 VARCHAR + CHECK（跨库可移植）
            create_constraint=True,                         # 生成 CHECK 约束（2.0 默认 False，不加则数据库不校验）
            values_callable=lambda e: [m.value for m in e],  # 存 value（"月"），不存成员名（"MONTH"）
            name="note_type",                               # 约束/类型名，Alembic 生成约束名依赖它
            length=10,                                      # VARCHAR 长度，给以后加更长的枚举值留余量
        ),
        nullable=False,
        default=NoteType.DAY,                               # ORM 层默认值：插入时自动填"日"
        server_default=NoteType.DAY,                       # 数据库层面的默认值：插入时自动填"日"
        comment="记事簿类型",
    )
    note_category: Mapped[str | None] = mapped_column(String(15), nullable=True, comment="记事簿所属分类")
    is_public: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否公开")
    is_done: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否完成")
    is_deleted: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否删除")
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True, comment="关联的用户id")
    complete_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, comment="完成时间")
    create_time: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), comment="创建时间")
    update_time: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now(), comment="更新时间")



class NoteItem(Base):
    """ 记事簿子项模型 """

    __tablename__ = "note_items"
    __table_args__ = {"comment": "记事簿子项表"}

    # 其中的autoincrement=True可以保留，在SQLAlchemy中会自动处理自增列
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True, comment="记事簿子项主键id")
    note_id: Mapped[int] = mapped_column(
        # ondelete是规定父记录删除时，子记录的行为，默认的CASCADE表示父记录被删时，子记录也跟着一起删除
        # 但此处用不上，因为是逻辑删除，并不是物理删除，但是可以关联
        ForeignKey("notes.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
        comment="关联的记事簿id",
    )
    content: Mapped[str] = mapped_column(Text, nullable=False, comment="记事簿子项内容")
    is_done: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否完成")
    is_deleted: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否删除")
    # is_public: Mapped[bool] = mapped_column(Boolean, server_default=false(), comment="是否公开")
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), comment="排序顺序")
    complete_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, comment="完成时间")
    create_time: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), comment="创建时间")
    update_time: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now(), comment="更新时间"
    )

