import os


def is_wallet_ledger_enabled() -> bool:
    """Feature flag for the immutable student wallet ledger.

    Default: disabled (False) for production safety. Protected environments
    must explicitly opt in by setting WALLET_LEDGER_ENABLED=true.
    """
    raw = os.getenv("WALLET_LEDGER_ENABLED")
    if raw is None:
        return False
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def is_whatsapp_enabled() -> bool:
    """Feature flag for cloud WhatsApp receipt delivery via the open-wa gateway.

    Default: disabled (False). Must be explicitly enabled with WHATSAPP_ENABLED=true
    and the gateway configured (WHATSAPP_GATEWAY_URL / WHATSAPP_GATEWAY_TOKEN).
    """
    raw = os.getenv("WHATSAPP_ENABLED")
    if raw is None:
        return False
    return raw.strip().lower() in {"1", "true", "yes", "on"}
