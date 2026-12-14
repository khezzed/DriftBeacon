# DriftBeacon — AI Model Benchmark & Safety Card Drift Monitor + Slashing Vault

**DriftBeacon** is a full-stack GenLayer application that brings verifiable accountability to AI model releases. Model providers stake a slashing bond on-chain alongside their committed benchmark floors (e.g. MMLU, GSM8K, HumanEval) and safety guardrail clauses. Independent watchers can submit public evaluation logs or red-team disclosures; GenLayer validators fetch the live web document, extract a SHA-256-hashed evidence slice, and reach prompt-injection-hardened LLM consensus to automatically slash bonds on verified drift (`MINOR_REGRESSION` 15%, `SEVERE_SAFETY_DRIFT` 60%) or forfeit spam watcher stakes on `NO_DRIFT`.

## Live Links

- **Live Web App (Vercel):** [https://driftbeacon.vercel.app](https://driftbeacon.vercel.app)
- **GenLayer StudioNet Contract:** [`0xbC154c1ca3CdBb20E61e5b05fD9245C31E0f0202`](https://explorer-studio.genlayer.com/address/0xbC154c1ca3CdBb20E61e5b05fD9245C31E0f0202)
- **Verified StudioNet Transactions:**
  - Deploy: `0x5d8837ed6b2c2a3b2bdd7a2bfdbf31cb790b892f35ae9d0ec7b3cf79cf1edf08`
  - `register_commitment #1`: `0x28c3cc52c4b3b1d8fbc729c3163ffc531352bb3c549a35a840aac5cf2d77c56a`
  - `register_commitment #2`: `0x137365293e3b5abfcf5160b4785fc371f331e3712d06efd7b9b140af3a3463fe`
  - `submit_drift_report`: `0x5126f6d6c11ba4a3e8bdff7ef9dded5efb53043693b5ff50b09abada55c60cf3`
  - `adjudicate_report` (live web + LLM consensus): `0x6db53df38136976d97886ed710d2dc3e91e5c79d17881f7809b0290f9f8f20a8`

Full deployment proof is stored in [`deploy/studionet_deployment.json`](deploy/studionet_deployment.json).

## Architecture

- **`contracts/drift_beacon.py`** — GenVM v0.4.0 Intelligent Contract (`register_commitment`, `submit_drift_report`, `adjudicate_report`, `get_dashboard`) with `gl.nondet.web.get` + `gl.vm.run_nondet` consensus and verbatim-quote validation.
- **`frontend/`** — React + Vite + TypeScript web application powered by `genlayer-js`, displaying live StudioNet state, model commitments, drift reports, and interactive on-chain registration, reporting, and adjudication workflows.
- **`tests/`** — Deterministic unit test suite covering severe safety drift slashing, minor benchmark regression watchlist transitions, false-report stake forfeiture, and HTTP failure handling (5/5 passing).

## Local Development

```bash
# Run contract unit tests
pytest tests/ -q

# Run frontend locally
cd frontend
npm install
npm run dev
```
