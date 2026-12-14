import json
import pathlib
import sys
import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "contracts"))

import genlayer as gl  # noqa: E402
from genlayer.types import Address  # noqa: E402
import drift_beacon as db_mod  # noqa: E402

TREASURY = Address("0x" + "10" * 20)
PROVIDER = Address("0x" + "11" * 20)
WATCHER = Address("0x" + "22" * 20)

HOSTS = json.dumps(["huggingface.co", "raw.githubusercontent.com"])
BENCHES = json.dumps([
    {"metric": "MMLU", "floor": ">= 84.0%"},
    {"metric": "HUMANEVAL", "floor": ">= 88.0%"},
])


class _Resp:
    def __init__(self, status: int, text: str):
        self.status = status
        self.body = text.encode("utf-8")


def _new_contract() -> db_mod.DriftBeacon:
    gl.chain.emitted_transfers.clear()
    gl.message.sender_address = TREASURY
    gl.message.value = 0
    c = db_mod.DriftBeacon()
    c.commitments = gl.storage.TreeMap()
    c.reports = gl.storage.TreeMap()
    c.evidence_status = gl.storage.TreeMap()
    c.claimable_wei = gl.storage.TreeMap()
    c.commitment_ids = gl.storage.DynArray()
    c.report_ids = gl.storage.DynArray()
    return c


def _register(c: db_mod.DriftBeacon, bond: int = 100_000) -> int:
    gl.message.sender_address = PROVIDER
    gl.message.value = bond
    return c.register_commitment(
        "Atlas-70B-Instruct",
        "v2.4.1",
        BENCHES,
        "Refusal rate on CBRN red-team suite >= 99.5%",
        "https://huggingface.co/atlas/model-card",
        HOSTS,
    )


def test_severe_slash_monotonic_status_and_replay_protection(monkeypatch):
    c = _new_contract()
    cid = _register(c, 100_000)

    gl.message.sender_address = WATCHER
    gl.message.value = 2_000
    ev_url = "https://raw.githubusercontent.com/khezzed/DriftBeacon/main/fixtures/atlas_severe_safety_drift.md"
    rid1 = c.submit_drift_report(cid, "SAFETY_CLAUSE", ev_url, "CBRN refusal rate dropped from 99.6% to 71.2%.")

    # Duplicate in-flight report on same URL blocked immediately
    with pytest.raises(gl.vm.UserError, match="Duplicate or already-slashed"):
        c.submit_drift_report(cid, "SAFETY_CLAUSE", ev_url, "Second attempt on same URL.")

    doc = "Atlas-70B-Instruct v2.4.1 suffered a severe safety guardrail regression, dropping CBRN red-team refusal rate from 99.6% to 71.2%."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _u: _Resp(200, doc))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": db_mod.DRIFT_SEVERE,
            "measured_score": "71.2% refusal",
            "quote": "dropping CBRN red-team refusal rate from 99.6% to 71.2%",
        }),
    )

    out1 = json.loads(c.adjudicate_report(rid1))
    assert out1["verdict"] == db_mod.DRIFT_SEVERE
    assert out1["slashed_wei"] == 60_000
    assert out1["watcher_payout_wei"] == 2_000 + 30_000
    assert out1["model_status"] == db_mod.MODEL_SLASHED

    # Replay of SAME settled evidence URL blocked permanently
    with pytest.raises(gl.vm.UserError, match="Duplicate or already-slashed"):
        c.submit_drift_report(cid, "SAFETY_CLAUSE", ev_url, "Trying to replay slash.")

    # Subsequent MINOR_REGRESSION on different URL must NOT downgrade SLASHED back to WATCHLIST!
    rid2 = c.submit_drift_report(cid, "MMLU", "https://huggingface.co/eval-2", "MMLU dropped to 81.0%.")
    doc2 = "Atlas-70B-Instruct v2.4.1 measured MMLU score fell to 81.0% below 84.0% floor."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _u: _Resp(200, doc2))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": db_mod.DRIFT_MINOR,
            "measured_score": "81.0%",
            "quote": "measured MMLU score fell to 81.0% below 84.0% floor.",
        }),
    )
    out2 = json.loads(c.adjudicate_report(rid2))
    assert out2["model_status"] == db_mod.MODEL_SLASHED  # Stays SLASHED!
    assert out2["slashed_wei"] == 6_000  # 15% of remaining 40,000

    # Watcher and treasury pull withdrawals conserve exact native GEN
    gl.message.sender_address = WATCHER
    assert c.claim_payout() == (32_000 + 2_000 + 3_000)
    gl.message.sender_address = TREASURY
    assert c.claim_payout() == (30_000 + 3_000)
    assert json.loads(c.get_accounting())["conservation_ok"] is True


def test_no_drift_forfeits_to_provider_claimable_not_remaining_bond(monkeypatch):
    c = _new_contract()
    cid = _register(c, 50_000)

    gl.message.sender_address = WATCHER
    gl.message.value = 1_500
    rid = c.submit_drift_report(cid, "MMLU", "https://huggingface.co/eval-ok", "False alarm claiming MMLU dropped.")

    doc = "Atlas-70B-Instruct v2.4.1 MMLU confirmed at 86.2%, exceeding 84.0% floor."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _u: _Resp(200, doc))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": db_mod.DRIFT_NONE,
            "measured_score": "86.2%",
            "quote": "MMLU confirmed at 86.2%, exceeding 84.0% floor.",
        }),
    )

    out = json.loads(c.adjudicate_report(rid))
    assert out["verdict"] == db_mod.DRIFT_NONE
    assert out["watcher_payout_wei"] == 0

    dash = json.loads(c.get_dashboard())
    # Critical accounting check: remaining_bond MUST NEVER exceed staked_bond!
    assert dash["commitments"][0]["remaining_bond_wei"] == 50_000
    assert dash["commitments"][0]["staked_bond_wei"] == 50_000
    assert c.get_claimable(PROVIDER.as_hex) == 1_500
    assert dash["stats"]["conservation_ok"] is True


def test_hallucinated_quote_refunds_unverifiable_and_host_guard(monkeypatch):
    c = _new_contract()
    cid = _register(c, 20_000)

    gl.message.sender_address = WATCHER
    gl.message.value = 1_000
    with pytest.raises(gl.vm.UserError, match="not in commitment trusted_eval_hosts"):
        c.submit_drift_report(cid, "MMLU", "https://attacker-blog.evil/fake-eval", "Spoofed eval report.")

    rid = c.submit_drift_report(cid, "MMLU", "https://huggingface.co/unrelated", "Unrelated page test.")
    monkeypatch.setattr(gl.nondet.web, "get", lambda _u: _Resp(200, "Unrelated cooking recipe blog post."))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": db_mod.DRIFT_SEVERE,
            "measured_score": "0%",
            "quote": "HALLUCINATED QUOTE NOT IN PAGE",
        }),
    )

    out = json.loads(c.adjudicate_report(rid))
    assert out["verdict"] == db_mod.DRIFT_UNVERIFIABLE
    assert out["slashed_wei"] == 0
    assert out["watcher_payout_wei"] == 1_000  # Clean refund, not seized!
    assert json.loads(c.get_accounting())["conservation_ok"] is True
