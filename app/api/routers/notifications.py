import logging

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator

from app.core.feature_flags import is_whatsapp_enabled
from app.services.whatsapp_service import send_whatsapp_message
from auth.dependencies import require_roles

logger = logging.getLogger("pos_api.whatsapp")
router = APIRouter(prefix="/whatsapp")


class SendReceiptRequest(BaseModel):
    phone: str
    message: str

    @field_validator("message")
    @classmethod
    def _non_empty_message(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("message must not be empty")
        return v


@router.post("/send-receipt", status_code=status.HTTP_200_OK)
def send_receipt(
    payload: SendReceiptRequest,
    _: object = Depends(require_roles("cashier", "manager", "admin")),
):
    if not is_whatsapp_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WhatsApp cloud delivery is disabled",
        )
    try:
        result = send_whatsapp_message(payload.phone, payload.message)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return {"status": "sent", "detail": result}
