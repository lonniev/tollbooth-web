"""Regenerate wire.json and reply.json from tollbooth-dpyc itself.

Run from a tollbooth-dpyc checkout's environment (it needs pynostr):

    cd ../tollbooth-dpyc && uv run python ../tollbooth-web/fixtures/courier/generate_wire.py

wire.json: a real courier request as open_channel builds it (NIP-17 gift
wrap with the form and attestation rumor tags, from an ephemeral delivery
key, plus the NIP-04 twin), and the throwaway keys that open it. The keys are
test-only and protect nothing.

reply.json: replies built the way the browser builds them, with what
tollbooth-dpyc's _parse_reply reads from each. This script asserts the
parse, so the fixture is only written if Python accepts every reply.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from pynostr.key import PrivateKey  # type: ignore[import-untyped]

from tollbooth.credential_templates import CredentialTemplate, FieldSpec, courier_form_schema
from tollbooth.identity_proof import create_provenance_attestation
from tollbooth.nostr_credentials import NostrCredentialExchange, _parse_reply, courier_url

HERE = Path(__file__).parent
RELAY = "wss://relay.example"
NONCE = "bold-hawk-42"
EXPIRES_AT = 1_890_000_000

CREDENTIALS = CredentialTemplate(
    service="schwab-operator",
    version=1,
    fields={
        "app_key": FieldSpec(required=True, sensitive=True, title="App key",
                             description="From developer.schwab.com, your app's page"),
        "secret": FieldSpec(required=True, sensitive=True, title="Secret"),
        "account_label": FieldSpec(required=False, sensitive=False),
    },
    description="Schwab operator credentials",
)


def sdk_commit() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
    except Exception:  # noqa: BLE001
        return "unknown"


def wire() -> dict:
    op, patron, ephemeral = PrivateKey(), PrivateKey(), PrivateKey()
    ex = NostrCredentialExchange(nsec=op.nsec, relays=[RELAY], templates={})
    form = courier_form_schema(CREDENTIALS, nonce=NONCE, rendezvous_relay=RELAY,
                               description="Paste your keys below.")
    attestation = create_provenance_attestation(
        op.hex(), sender_pubkey_hex=ephemeral.public_key.hex(),
        subject_npub=patron.public_key.bech32(), service=CREDENTIALS.service,
        challenge=NONCE, reason="Connect your Schwab app", verify_at="your Claude.ai conversation",
    )
    text = f"Paste your keys below.\n\n  nonce = @@@{NONCE}@@@\n  rendezvous_relay = @@@{RELAY}@@@\n"
    tags = [["form", json.dumps(form, separators=(",", ":"))], ["attestation", attestation]]
    gift = json.loads(ex._build_gift_wrap_with(
        ephemeral.hex(), ephemeral.public_key.hex(), patron.public_key.hex(), text, tags))[1]
    nip04 = json.loads(ex._build_nip04_dm_with(
        ephemeral.hex(), ephemeral.public_key.hex(), patron.public_key.hex(), text))[1]
    return {
        "_provenance": f"generate_wire.py against tollbooth-dpyc {sdk_commit()}",
        "patron_nsec_hex": patron.hex(),
        "patron_npub": patron.public_key.bech32(),
        "operator_npub": op.public_key.bech32(),
        "operator_hex": op.public_key.hex(),
        "sender_hex": ephemeral.public_key.hex(),
        "sender_nsec_hex": ephemeral.hex(),
        "courier_url": courier_url(
            relay=RELAY, nonce=NONCE, operator_npub=op.public_key.bech32(),
            recipient_npub=patron.public_key.bech32(), service=CREDENTIALS.service,
            expires_at=EXPIRES_AT,
        ),
        "expires_at": EXPIRES_AT,
        "nonce": NONCE,
        "relay": RELAY,
        "text": text,
        "form": form,
        "gift_wrap": gift,
        "nip04": nip04,
    }


def replies() -> dict:
    cases = [
        {
            "form": "credential_form.json",
            "values": {"app_key": "AK-1\nline two", "secret": "s\"q\\uote ✓", "account_label": ""},
        },
        {
            "form": "approval.json",
            "values": {"confirm": "yes", "cache_duration": "1d"},
        },
        {
            "form": "peer_grant.json",
            "values": {"confirm": "ok", "allow_for": "30d"},
        },
    ]
    for case in cases:
        form = json.loads((HERE / case["form"]).read_text())
        props = form["properties"]
        order = sorted((k for k in props if k not in ("nonce", "rendezvous_relay")),
                       key=lambda k: props[k]["propertyOrder"])
        reply = {k: case["values"][k] for k in order if case["values"].get(k, "").strip()}
        reply["nonce"] = props["nonce"]["const"]
        reply["rendezvous_relay"] = props["rendezvous_relay"]["const"]
        case["reply"] = json.dumps(reply, ensure_ascii=False, separators=(",", ":"))
        parsed = _parse_reply(case["reply"])
        assert parsed is not None and parsed["nonce"] == reply["nonce"], case
        case["parsed"] = parsed
    return {"_provenance": f"generate_wire.py against tollbooth-dpyc {sdk_commit()}", "cases": cases}


if __name__ == "__main__":
    (HERE / "wire.json").write_text(json.dumps(wire(), indent=2, ensure_ascii=False) + "\n")
    (HERE / "reply.json").write_text(json.dumps(replies(), indent=2, ensure_ascii=False) + "\n")
    print("wrote wire.json and reply.json", file=sys.stderr)
