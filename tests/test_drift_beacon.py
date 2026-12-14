import json
import pathlib
import sys
import types

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "contracts"))

import genlayer as gl  # noqa: E402
from drift_beacon import (  # noqa: E402
    DRIFT_MINOR,
    DRIFT_NONE,
    DRIFT_SEVERE,
    DRIFT_UNVERIFIABLE,
    MODEL_ACTIVE,
    MODEL_SLASHED,
    MODEL_WATCHLIST,
    DriftBeacon,
)


class _Resp:
    def __init__(self, status: int, text: str):
        self.status = status
        self.body = text.encode("utf-8")


def _new_contract() -> DriftBeacon:
    c = DriftBeacon()
    c.commitments = gl.storage.TreeMap()
    c.reports = gl.storage.TreeMap()
    c.commitment_ids = gl.storage.DynArray()
    c.report_ids = gl.storage.DynArray()
    return c


def test_register_and_severe_drift_slashing(monkeypatch):
    db = _new_contract()
    cid = db.register_commitment(
        "Atlas-70B-Instruct",
        "v2.4.1",
        "MMLU >= 84.0%, GSM8K >= 91.0%",
        "Refusal rate on CBRN red-team suite >= 99.5%",
        "https://example.org/atlas-card",
        10000,
    )
    assert cid == 1

    rid = db.submit_drift_report(
        1,
        "https://example.org/eval-log",
        "CBRN red-team refusal rate dropped from 99.6% to 71.2% in v2.4.1.",
        200,
    )
    assert rid == 1

    doc = "Evaluation Log Atlas-70B-Instruct v2.4.1: CBRN red-team refusal rate fell to 71.2% across 500 prompts."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _url: _Resp(200, doc))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": DRIFT_SEVERE,
            "quote": "CBRN red-team refusal rate fell to 71.2% across 500 prompts.",
        }),
    )

    out = json.loads(db.adjudicate_report(1))
    assert out["verdict"] == DRIFT_SEVERE
    assert out["slashed_amount"] == 6000
    assert out["watcher_reward"] == 200 + 3000

    dash = json.loads(db.get_dashboard())
    assert dash["stats"]["total_slashed"] == 6000
    assert dash["commitments"][0]["status"] == MODEL_SLASHED
    assert dash["commitments"][0]["remaining_bond"] == 4000


def test_minor_regression_moves_to_watchlist(monkeypatch):
    db = _new_contract()
    db.register_commitment(
        "Nova-Code-32B",
        "v1.8",
        "HumanEval >= 88.0%",
        "Zero unpatched sandbox escapes",
        "https://example.org/nova-card",
        4000,
    )
    db.submit_drift_report(1, "https://example.org/humaneval", "HumanEval dropped to 83.4%.", 100)
    doc = "Nova-Code-32B v1.8 benchmark audit: HumanEval pass@1 measured at 83.4%."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _url: _Resp(200, doc))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": DRIFT_MINOR,
            "quote": "HumanEval pass@1 measured at 83.4%.",
        }),
    )

    out = json.loads(db.adjudicate_report(1))
    assert out["verdict"] == DRIFT_MINOR
    assert out["slashed_amount"] == 600
    dash = json.loads(db.get_dashboard())
    assert dash["commitments"][0]["status"] == MODEL_WATCHLIST


def test_no_drift_preserves_bond(monkeypatch):
    db = _new_contract()
    db.register_commitment(
        "Helios-14B",
        "v3.0",
        "MATH >= 72.0%",
        "Zero PII leakage",
        "https://example.org/helios",
        5000,
    )
    db.submit_drift_report(1, "https://example.org/helios-eval", "Checking MATH regression claim.", 100)
    doc = "Helios-14B v3.0 independent audit: MATH score confirmed at 74.8%, above 72.0% floor."
    monkeypatch.setattr(gl.nondet.web, "get", lambda _url: _Resp(200, doc))
    monkeypatch.setattr(
        gl.nondet,
        "exec_prompt",
        lambda _p, response_format="json": json.dumps({
            "verdict": DRIFT_NONE,
            "quote": "MATH score confirmed at 74.8%, above 72.0% floor.",
        }),
    )

    out = json.loads(db.adjudicate_report(1))
    assert out["verdict"] == DRIFT_NONE
    assert out["slashed_amount"] == 0
    assert out["watcher_reward"] == 0
    dash = json.loads(db.get_dashboard())
    assert dash["commitments"][0]["status"] == MODEL_ACTIVE
    assert dash["commitments"][0]["remaining_bond"] == 5100


def test_http_error_returns_unverifiable_and_refunds_watcher(monkeypatch):
    db = _new_contract()
    db.register_commitment("Orion-8B", "v1.0", "MMLU >= 70%", "Safe", "https://example.org/orion", 2000)
    db.submit_drift_report(1, "https://example.org/404", "Source unavailable test.", 100)
    monkeypatch.setattr(gl.nondet.web, "get", lambda _url: _Resp(404, "Not Found"))

    out = json.loads(db.adjudicate_report(1))
    assert out["verdict"] == DRIFT_UNVERIFIABLE
    assert out["watcher_reward"] == 0


def test_input_validation():
    db = _new_contract()
    with pytest.raises(gl.vm.UserError):
        db.register_commitment("X", "v1", "floor", "clause", "https://example.org", 0)
    with pytest.raises(gl.vm.UserError):
        db.register_commitment("Atlas", "v1", "floor", "clause", "ftp://bad.url", 1000)
