import json
import logging
import os
import urllib.request
import urllib.error

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.observability import log_event
from app.core.feature_flags import is_whatsapp_enabled
from app.services.whatsapp_service import send_whatsapp_message
from auth.dependencies import require_roles
from models import (
    WhatsappLog,
    WhatsappSession,
    WhatsappTemplate,
    User,
)
from schemas import (
    SendWhatsappReceiptRequest,
    WhatsappLogOut,
    WhatsappSessionOut,
    WhatsappSessionUpdateRequest,
    WhatsappTemplateCreate,
    WhatsappTemplateOut,
    WhatsappTemplateUpdate,
)

logger = logging.getLogger("pos_api.whatsapp")
router = APIRouter(prefix="/whatsapp")

GATEWAY_URL = (os.getenv("WHATSAPP_GATEWAY_URL") or "").strip()
GATEWAY_TOKEN = (os.getenv("WHATSAPP_GATEWAY_TOKEN") or "").strip()


def _parse_json(text: str | None):
    if not text:
        return None
    try:
        return json.loads(text)
    except (json.JSONDecodeError, TypeError):
        return None


def _render_body(body: str, variables: dict[str, str]) -> str:
    for key, value in variables.items():
        body = body.replace("{{" + key + "}}", str(value))
    return body


def _require_whatsapp_enabled():
    if not is_whatsapp_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp cloud delivery is disabled",
        )


def _ensure_gateway_ready():
    if not GATEWAY_URL or not GATEWAY_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="WHATSAPP_GATEWAY_URL / WHATSAPP_GATEWAY_TOKEN not configured",
        )
    try:
        req = urllib.request.Request(GATEWAY_URL.rstrip("/") + "/health")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
        if data.get("status") != "ok":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="WhatsApp gateway is not ready yet",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"WhatsApp gateway unreachable: {exc}",
        ) from exc


@router.post("/send-receipt", status_code=status.HTTP_200_OK)
def send_receipt(
    payload: SendWhatsappReceiptRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("cashier", "manager", "admin")),
):
    _require_whatsapp_enabled()
    _ensure_gateway_ready()

    message = payload.message.strip()
    template_name = (payload.template_name or "").strip() or None
    variables = payload.variables or {}

    if template_name:
        tmpl = (
            db.query(WhatsappTemplate)
            .filter(WhatsappTemplate.name == template_name, WhatsappTemplate.is_active == True)
            .first()
        )
        if tmpl is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
        message = _render_body(tmpl.body, variables)

    if not message:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="message is empty")

    result = send_whatsapp_message(payload.phone, message)

    db.add(WhatsappLog(
        session_id=None,
        phone=payload.phone,
        message_text=message,
        status="sent",
        template_name=template_name,
        variables=json.dumps(variables) if variables else None,
        sent_at=datetime.utcnow(),
    ))
    db.commit()
    log_event(logger, logging.INFO, "whatsapp_receipt_sent", phone=payload.phone)
    return {"status": "sent", "detail": result}


@router.get("/templates", response_model=list[WhatsappTemplateOut])
def list_templates(
    category: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("cashier", "manager", "admin")),
):
    q = db.query(WhatsappTemplate)
    if category:
        q = q.filter(WhatsappTemplate.category == category)
    if language:
        q = q.filter(WhatsappTemplate.language == language)
    items = q.order_by(WhatsappTemplate.updated_at.desc()).all()
    return items


@router.post("/templates", response_model=WhatsappTemplateOut, status_code=status.HTTP_201_CREATED)
def create_template(
    payload: WhatsappTemplateCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("manager", "admin")),
):
    existing = (
        db.query(WhatsappTemplate)
        .filter(WhatsappTemplate.name == payload.name, WhatsappTemplate.language == payload.language)
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Template already exists")
    item = WhatsappTemplate(
        name=payload.name,
        category=payload.category,
        language=payload.language,
        body=payload.body,
        variables=json.dumps(payload.variables),
        is_active=payload.is_active,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/templates/{template_id}", response_model=WhatsappTemplateOut)
def update_template(
    template_id: int,
    payload: WhatsappTemplateUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("manager", "admin")),
):
    item = db.query(WhatsappTemplate).filter(WhatsappTemplate.id == template_id).first()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    updates = payload.model_dump(exclude_unset=True)
    if "variables" in updates and updates["variables"] is not None:
        updates["variables"] = json.dumps(updates["variables"])
    for key, value in updates.items():
        setattr(item, key, value)
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return item


@router.delete("/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(
    template_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    item = db.query(WhatsappTemplate).filter(WhatsappTemplate.id == template_id).first()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    db.delete(item)
    db.commit()
    return None


@router.post("/session", response_model=WhatsappSessionOut)
def update_session(
    payload: WhatsappSessionUpdateRequest,
    db: Session = Depends(get_db),
):
    session_id = "default"
    session = db.query(WhatsappSession).filter(WhatsappSession.session_id == session_id).first()
    now = datetime.utcnow()
    if session is None:
        session = WhatsappSession(
            session_id=session_id,
            status=payload.status,
            qr_code=payload.qr_code,
            last_active_at=now if payload.status == "active" else None,
            updated_at=now,
        )
        db.add(session)
    else:
        session.status = payload.status
        if payload.qr_code is not None:
            session.qr_code = payload.qr_code
        if payload.status == "active":
            session.last_active_at = now
        session.updated_at = now
    db.commit()
    db.refresh(session)
    return session


@router.get("/sessions", response_model=list[WhatsappSessionOut])
def list_sessions(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("cashier", "manager", "admin")),
):
    return db.query(WhatsappSession).order_by(WhatsappSession.updated_at.desc()).all()


@router.get("/logs", response_model=list[WhatsappLogOut])
def list_logs(
    status_filter: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("manager", "admin")),
):
    q = db.query(WhatsappLog).order_by(WhatsappLog.created_at.desc())
    if status_filter:
        q = q.filter(WhatsappLog.status == status_filter)
    return q.offset(offset).limit(limit).all()