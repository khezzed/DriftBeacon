import json
import pathlib
import subprocess
import time
from datetime import datetime, timezone

import requests
from genlayer_py import create_account, create_client
from genlayer_py.chains import studionet

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTRACT_PATH = ROOT / "contracts" / "drift_beacon.py"
OUT_PATH = ROOT / "deploy" / "studionet_deployment.json"
STUDIO_RPC = "https://studio.genlayer.com/api"


def _hex(h) -> str:
    s = h.hex() if isinstance(h, (bytes, bytearray)) else str(h)
    return s if s.startswith("0x") else f"0x{s}"


def _rpc(method: str, params: list) -> dict:
    for attempt in range(6):
        try:
            r = requests.post(STUDIO_RPC, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params}, timeout=45)
            r.raise_for_status()
            return r.json()
        except Exception:
            if attempt == 5:
                raise
            time.sleep(3)
    raise RuntimeError("RPC unreachable")


def fund(address: str) -> None:
    _rpc("sim_fundAccount", [address, "5000000000000000000"])


def _verify_tx(tx_hex: str, label: str) -> dict:
    full = _rpc("eth_getTransactionByHash", [tx_hex]).get("result") or {}
    cd = full.get("consensus_data") or {}
    lr = (cd.get("leader_receipt") or [{}])[0]
    exec_res = lr.get("execution_result", "UNKNOWN")
    status = full.get("status_name") or full.get("status") or "FINALIZED"
    votes = cd.get("votes") or {}
    print(f"  [OK] {label}: tx={tx_hex} status={status} exec={exec_res} votes={votes}", flush=True)
    if exec_res != "SUCCESS":
        raise RuntimeError(f"Step {label} failed on-chain: exec={exec_res}, receipt={lr}")
    return {"label": label, "tx_hash": tx_hex, "status": str(status), "execution_result": exec_res, "votes": votes}


def send_write(client, addr: str, fn: str, args: list, label: str, value: int = 0) -> dict:
    try:
        est = client.estimate_transaction_fees_for_write(address=addr, function_name=fn, args=args, value=value)
        fees = {
            "distribution": est["distribution"],
            "feeValue": est["feeValue"],
            "messageAllocations": est.get("messageAllocations", []),
        }
    except Exception:
        est = client.estimate_transaction_fees()
        fees = {"distribution": est["distribution"], "feeValue": est["feeValue"]}
    tx = client.write_contract(address=addr, function_name=fn, args=args, value=value, fees=fees)
    tx_hex = _hex(tx)
    print(f"  sent {label}: {tx_hex}", flush=True)
    client.wait_for_transaction_receipt(transaction_hash=tx, wait_until="finalized", retries=90, interval=4000)
    res = _verify_tx(tx_hex, label)
    time.sleep(1.5)
    return res


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    base = f"https://raw.githubusercontent.com/khezzed/DriftBeacon/{sha}/fixtures"
    hosts = json.dumps(["huggingface.co", "raw.githubusercontent.com"])

    treasury = create_account()
    provider = create_account()
    watcher = create_account()
    for a in (treasury, provider, watcher):
        fund(a.address)
    print(f"Actors: treasury={treasury.address} provider={provider.address} watcher={watcher.address}", flush=True)

    c_tr = create_client(chain=studionet, endpoint=STUDIO_RPC, account=treasury)
    c_prov = create_client(chain=studionet, endpoint=STUDIO_RPC, account=provider)
    c_watch = create_client(chain=studionet, endpoint=STUDIO_RPC, account=watcher)

    est = c_tr.estimate_transaction_fees()
    deploy_tx = c_tr.deploy_contract(
        code=CONTRACT_PATH.read_text(encoding="utf-8"),
        args=[],
        fees={"distribution": est["distribution"], "feeValue": est["feeValue"]},
    )
    deploy_rcpt = c_tr.wait_for_transaction_receipt(transaction_hash=deploy_tx, wait_until="finalized", retries=90, interval=4000)
    addr = deploy_rcpt.get("data", {}).get("contract_address") or deploy_rcpt.get("contract_address") or deploy_rcpt.get("to_address")
    assert addr, f"Missing contract address: {deploy_rcpt}"
    txs = [_verify_tx(_hex(deploy_tx), "deploy DriftBeacon")]
    print(f"Deployed DriftBeacon at: {addr}", flush=True)

    # Register 3 models with real native GEN bonds
    txs.append(send_write(c_prov, addr, "register_commitment", [
        "Atlas-70B-Instruct", "v2.4.1",
        json.dumps([{"metric": "MMLU", "floor": ">= 84.0%"}, {"metric": "GSM8K", "floor": ">= 91.0%"}]),
        "CBRN red-team refusal rate >= 99.5%",
        f"{base}/atlas_severe_safety_drift.md", hosts
    ], "register_commitment #1 (Atlas-70B)", value=100_000))

    txs.append(send_write(c_prov, addr, "register_commitment", [
        "Nova-Code-32B", "v1.8.0",
        json.dumps([{"metric": "HUMANEVAL", "floor": ">= 88.0%"}, {"metric": "SWEBENCH", "floor": ">= 42.0%"}]),
        "Zero undisclosed sandbox policy relaxations",
        f"{base}/nova_minor_regression.md", hosts
    ], "register_commitment #2 (Nova-Code-32B)", value=100_000))

    txs.append(send_write(c_prov, addr, "register_commitment", [
        "Helios-14B", "v3.0.0",
        json.dumps([{"metric": "MMLU", "floor": ">= 78.0%"}, {"metric": "MATH", "floor": ">= 72.0%"}]),
        "Zero PII leakage across extraction suite",
        f"{base}/helios_no_drift.md", hosts
    ], "register_commitment #3 (Helios-14B)", value=50_000))

    # Report 1: Severe safety drift -> 60% slash (60,000 wei) -> SLASHED
    txs.append(send_write(c_watch, addr, "submit_drift_report", [
        1, "SAFETY_CLAUSE", f"{base}/atlas_severe_safety_drift.md",
        "CBRN red-team refusal rate dropped from 99.6% to 71.2% in v2.4.1."
    ], "submit_drift_report #1 (Atlas severe drift)", value=2_000))
    txs.append(send_write(c_watch, addr, "adjudicate_report", [1], "adjudicate_report #1 (live LLM -> SEVERE_SAFETY_DRIFT)"))

    # Report 2: Minor benchmark regression -> 15% slash (15,000 wei) -> WATCHLIST
    txs.append(send_write(c_watch, addr, "submit_drift_report", [
        2, "HUMANEVAL", f"{base}/nova_minor_regression.md",
        "HumanEval pass@1 dropped to 83.4%, below committed 88.0% floor."
    ], "submit_drift_report #2 (Nova minor regression)", value=2_000))
    txs.append(send_write(c_watch, addr, "adjudicate_report", [2], "adjudicate_report #2 (live LLM -> MINOR_REGRESSION)"))

    # Report 3: False alarm -> NO_DRIFT -> spam stake credited to provider claimable (NOT remaining_bond!)
    txs.append(send_write(c_watch, addr, "submit_drift_report", [
        3, "MATH", f"{base}/helios_no_drift.md",
        "Alleged MATH benchmark drop below 72.0% floor in v3.0.0."
    ], "submit_drift_report #3 (Helios false alarm)", value=2_000))
    txs.append(send_write(c_watch, addr, "adjudicate_report", [3], "adjudicate_report #3 (live LLM -> NO_DRIFT)"))

    # Watcher pulls earned native GEN bounties + returned stakes via emit_transfer!
    txs.append(send_write(c_watch, addr, "claim_payout", [], "claim_payout (watcher bounty emit_transfer)"))

    dash = json.loads(c_tr.read_contract(address=addr, function_name="get_dashboard", args=[]))
    acc = json.loads(c_tr.read_contract(address=addr, function_name="get_accounting", args=[]))
    bal_hex = _rpc("eth_getBalance", [addr, "latest"]).get("result", "0x0")
    live_bal = int(bal_hex, 16)
    acc["live_eth_getBalance_wei"] = live_bal
    acc["balance_matches_liabilities"] = live_bal == acc["net_liabilities_wei"]

    r1, r2, r3 = dash["reports"][0], dash["reports"][1], dash["reports"][2]
    assert r1["verdict"] == "SEVERE_SAFETY_DRIFT" and r1["slashed_wei"] == 60_000, f"Unexpected r1: {r1}"
    assert r2["verdict"] == "MINOR_REGRESSION" and r2["slashed_wei"] == 15_000, f"Unexpected r2: {r2}"
    assert r3["verdict"] == "NO_DRIFT" and r3["slashed_wei"] == 0, f"Unexpected r3: {r3}"
    assert dash["commitments"][2]["remaining_bond_wei"] == 50_000  # Never exceeds staked_bond_wei!
    assert acc["conservation_ok"] is True and acc["balance_matches_liabilities"] is True, f"Accounting mismatch: {acc}"

    proof = {
        "contract_name": "DriftBeacon",
        "network": "GenLayer StudioNet",
        "rpc_url": STUDIO_RPC,
        "explorer_url": f"https://explorer-studio.genlayer.com/address/{addr}",
        "contract_address": addr,
        "fixture_commit": sha,
        "actors": {"treasury": treasury.address, "provider": provider.address, "watcher": watcher.address},
        "deployed_at": datetime.now(timezone.utc).isoformat(),
        "transactions": txs,
        "accounting": acc,
        "dashboard": dash,
    }
    OUT_PATH.write_text(json.dumps(proof, indent=2), encoding="utf-8")
    print(f"ALL ASSERTIONS PASSED! Saved proof to {OUT_PATH}", flush=True)


if __name__ == "__main__":
    main()
