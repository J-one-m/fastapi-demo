"""rename note to notes and create note_items

Revision ID: a45ecd04a3c1
Revises: 178856e8638a
Create Date: 2026-11-30 16:18:44.896840

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a45ecd04a3c1'
down_revision: Union[str, Sequence[str], None] = '178856e8638a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """note 改名为 notes，并新建子项表 note_items"""
    # 1. 表名统一为复数：note 表为空，直接重命名，不重建、不丢数据
    op.rename_table("note", "notes")
    op.drop_index("ix_note_user_id", table_name="notes")
    op.create_index(op.f("ix_notes_user_id"), "notes", ["user_id"], unique=False)

    # 2. 新建子项表
    op.create_table(
        "note_items",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False, comment="记事簿子项主键id"),
        sa.Column("note_id", sa.Integer(), nullable=False, comment="关联的记事簿id"),
        sa.Column("content", sa.Text(), nullable=False, comment="记事簿子项内容"),
        sa.Column("is_done", sa.Boolean(), server_default=sa.text("0"), nullable=False, comment="是否完成"),
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.text("0"), nullable=False, comment="是否删除"),
        sa.Column("sort_order", sa.Integer(), server_default=sa.text("0"), nullable=False, comment="排序顺序"),
        sa.Column("complete_time", sa.DateTime(), nullable=True, comment="完成时间"),
        sa.Column("create_time", sa.DateTime(), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False, comment="创建时间"),
        sa.Column("update_time", sa.DateTime(), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False, comment="更新时间"),
        sa.ForeignKeyConstraint(["note_id"], ["notes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        comment="记事簿子项表",
    )
    op.create_index(op.f("ix_note_items_note_id"), "note_items", ["note_id"], unique=False)


def downgrade() -> None:
    """回滚：删除子项表，notes 改回 note"""
    op.drop_index(op.f("ix_note_items_note_id"), table_name="note_items")
    op.drop_table("note_items")

    op.drop_index(op.f("ix_notes_user_id"), table_name="notes")
    op.rename_table("notes", "note")
    op.create_index(op.f("ix_note_user_id"), "note", ["user_id"], unique=False)
