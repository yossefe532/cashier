"""add whatsapp templates, logs and sessions tables

Revision ID: 20260830_0001
Revises: 20260816_0005
Create Date: 2026-08-30 00:01:00
"""

from __future__ import annotations

from typing import Iterable

from alembic import op
import sqlalchemy as sa


revision = "20260830_0001"
down_revision = "20260816_0005"
branch_labels = None
depends_on = None


def _table_exists(inspector: sa.Inspector, table_name: str) -> bool:
    return table_name in inspector.get_table_names()


def _column_names(inspector: sa.Inspector, table_name: str) -> set[str]:
    return {col["name"] for col in inspector.get_columns(table_name)}


def _has_column(inspector: sa.Inspector, table_name: str, column_name: str) -> bool:
    return column_name in _column_names(inspector, table_name)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not _table_exists(inspector, "whatsapp_templates"):
        op.create_table(
            "whatsapp_templates",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("category", sa.String(), nullable=False),
            sa.Column("language", sa.String(), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("variables", sa.Text(), nullable=True, server_default=sa.text("'[]'")),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_by", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
            sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
    else:
        if not _has_column(inspector, "whatsapp_templates", "category"):
            op.add_column("whatsapp_templates", sa.Column("category", sa.String(), nullable=False, server_default="receipt"))
        if not _has_column(inspector, "whatsapp_templates", "language"):
            op.add_column("whatsapp_templates", sa.Column("language", sa.String(), nullable=False, server_default="ar"))

    if not _table_exists(inspector, "whatsapp_logs"):
        op.create_table(
            "whatsapp_logs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("session_id", sa.String(), nullable=True),
            sa.Column("phone", sa.String(), nullable=False),
            sa.Column("recipient_name", sa.String(), nullable=True),
            sa.Column("template_name", sa.String(), nullable=True),
            sa.Column("variables", sa.Text(), nullable=True),
            sa.Column("message_text", sa.Text(), nullable=False),
            sa.Column("status", sa.String(), nullable=False, server_default="pending"),
            sa.Column("error", sa.Text(), nullable=True),
            sa.Column("sent_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )

    if not _table_exists(inspector, "whatsapp_sessions"):
        op.create_table(
            "whatsapp_sessions",
            sa.Column("session_id", sa.String(), primary_key=True),
            sa.Column("status", sa.String(), nullable=False, server_default="needs_qr"),
            sa.Column("qr_code", sa.Text(), nullable=True),
            sa.Column("last_active_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
