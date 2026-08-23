import logging
import os

import httpx

from app.core.feature_flags import is_whatsapp_enabled

logger = logging.getLogger("pos_api.whatsapp")


def _normalize_phone(phone: str | None) -> str | None:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if len(digits) < 8:
        return None
    return digits


def send_whatsapp_message(to_phone: str, message: str, timeout: float = 20.0) -> dict:
    """Send a WhatsApp text message through the hosted open-wa gateway.

    Raises ValueError for invalid input and RuntimeError if the feature is
    disabled or the gateway is unreachable / returns an error.
    """
    if not is_whatsapp_enabled():
        raise RuntimeError("WhatsApp cloud delivery is disabled")

    gateway_url = (os.getenv("WHATSAPP_GATEWAY_URL") or "").strip()
    gateway_token = (os.getenv("WHATSAPP_GATEWAY_TOKEN") or "").strip()
    if not gateway_url or not gateway_token:
        raise RuntimeError("WHATSAPP_GATEWAY_URL and WHATSAPP_GATEWAY_TOKEN must be configured")

    to = _normalize_phone(to_phone)
    if not to:
        raise ValueError("A valid phone number is required")
    if not message or not message.strip():
        raise ValueError("A non-empty message is required")

    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                f"{gateway_url.rstrip('/')}/send",
                headers={
                    "Authorization": f"Bearer {gateway_token}",
                    "Content-Type": "application/json",
                },
                json={"to": to, "message": message},
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error(
            "whatsapp_gateway_status_error status=%s body=%s",
            exc.response.status_code,
            exc.response.text,
        )
        raise RuntimeError(f"WhatsApp gateway returned {exc.response.status_code}") from exc
    except httpx.HTTPError as exc:
        logger.error("whatsapp_gateway_error %s", exc)
        raise RuntimeError(f"WhatsApp gateway request failed: {exc}") from exc
