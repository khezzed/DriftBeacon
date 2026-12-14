# DriftBeacon — AI Model Benchmark Floor Matrix & Safety-Drift Slashing Vault

**DriftBeacon** is a full-stack GenLayer application (`# v0.4.0` Intelligent Contract + React/Vite/TypeScript dashboard) bringing verifiable on-chain accountability to AI model releases. Providers stake real native GEN slashing bonds behind structured benchmark floors (e.g. MMLU, HumanEval, MATH) and safety clauses while pinning trusted evaluation hostnames. Watchers post anti-spam stakes to report public evaluation regressions; GenLayer validators fetch the live document, extract measured scores and strictly grounded verbatim quotes, and enforce monotonic slashing (`MINOR_REGRESSION` 15%, `SEVERE_SAFETY_DRIFT` 60%) or spam forfeiture (`NO_DRIFT`).

## Live Links & Verified StudioNet Deployment

- **Live Web App (Vercel):** [https://driftbeacon.vercel.app](https://driftbeacon.vercel.app)
- **GenLayer StudioNet Contract:** [`0xc7e33B879E8771819f37035c5f7B1a9BBFFb0fba`](https://explorer-studio.genlayer.com/address/0xc7e33B879E8771819f37035c5f7B1a9BBFFb0fba)
- **Live Escrow Conservation Proof (11/11 FINALIZED, SUCCESS, unanimous validator agreement):**
  - `total_deposited_wei`: `256,000` | `locked_wei`: `175,000` | `claimable_pool_wei`: `39,500` | `withdrawn_wei`: `41,500` | `total_slashed_wei`: `75,000`
  - `live_eth_getBalance_wei`: **`214,500`** == `net_liabilities_wei` (`214,500`) — `conservation_ok: true`, `balance_matches_liabilities: true`
- **Live Consensus Outcomes Verified On-Chain:**
  1. **Atlas-70B-Instruct (`v2.4.1`)** — `adjudicate_report(1)` (`0x03063cf9eb3b4abb997fcfe07505b1639eb9ae3baf627380a4549c5991fa838b`): `SEVERE_SAFETY_DRIFT` (`71.2% refusal`), **60,000 wei slashed**, status → `SLASHED`.
  2. **Nova-Code-32B (`v1.8.0`)** — `adjudicate_report(2)` (`0x3c43e1831949e0d4857998e66243e46fdd61be41792f46f93839f0c9384428a0`): `MINOR_REGRESSION` (`83.4%` HumanEval), **15,000 wei slashed**, status → `WATCHLIST`.
  3. **Helios-14B (`v3.0.0`)** — `adjudicate_report(3)` (`0x98f482ae54e7fb95f87988f5045fcd8ec881a7fc937de9e554000d098cb0ac80`): `NO_DRIFT` (`74.8%` MATH), **0 slashed**, spam stake routed to provider's `claimable_wei` (preserving `remaining_bond <= staked_bond`).
  4. **Watcher Bounty Withdrawal** — `claim_payout()` (`0x53558d41256fdbb859f34604b22224df32b9f720bb18e82bd514e30171a1914e`): `41,500 wei` withdrawn via `emit_transfer`.

Full transaction proof is stored in [`deploy/studionet_deployment.json`](deploy/studionet_deployment.json).

## Architecture & Security Hardening

- **`contracts/drift_beacon.py`** — Native GEN escrow (`register_commitment`, `submit_drift_report`, `adjudicate_report`, `provider_retire_commitment`, `claim_payout`), trusted evaluation host allowlists, anti-replay evidence URL locking, monotonic severity (`SLASHED` can never be downgraded to `WATCHLIST`), strict verbatim-quote grounding, and full conservation accounting (`get_accounting`, `get_dashboard`, `get_claimable`).
- **`frontend/`** — React + Vite + TypeScript dashboard wired to live GenLayer StudioNet via `genlayer-js` with proper `estimateTransactionFeesForWrite()` fee estimation, live `eth_getBalance` escrow parity display, dual signer mode (MetaMask or persistent auto-funded StudioNet demo wallet), and interactive claim/stake/report/adjudicate flows.
- **`tests/`** — Full contract-level unit test suite covering severe/minor slashing, monotonic status progression, anti-replay protection, spam forfeiture accounting, host allowlists, and hallucinated-quote rejection (3/3 passing).

## Local Development & Verification

```bash
# Contract tests
pip install -r requirements.txt
pytest tests/ -q

# Frontend dev server
cd frontend
npm install
npm run dev
```
