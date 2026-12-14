import React, { useEffect, useState } from 'react';
import {
  Radar, ShieldAlert, Cpu, PlusCircle, RefreshCw, ExternalLink,
  Wallet, CheckCircle2, Coins
} from 'lucide-react';
import { CONTRACT_ADDRESS, EXPLORER_URL, FALLBACK_DASHBOARD, FIXTURE_BASE_URL } from './config';
import {
  DashboardData,
  formatWei,
  getDemoAccount,
  readClaimable,
  readLiveEnvelope,
  sendStudioWrite,
  shortHex,
} from './lib/genlayer';

export default function App() {
  const [data, setData] = useState<DashboardData>(FALLBACK_DASHBOARD);
  const [live, setLive] = useState(false);
  const [contractBalWei, setContractBalWei] = useState<number>(
    FALLBACK_DASHBOARD.stats.locked_wei + FALLBACK_DASHBOARD.stats.claimable_pool_wei
  );
  const [parityOk, setParityOk] = useState(true);
  const [loading, setLoading] = useState(false);

  const [signerMode, setSignerMode] = useState<'demo' | 'wallet'>('demo');
  const [walletAddr, setWalletAddr] = useState<string>('');
  const [demoAddr] = useState<string>(() => getDemoAccount().address);
  const [claimableWei, setClaimableWei] = useState<number>(0);

  const [tab, setTab] = useState<'matrix' | 'incidents' | 'register' | 'report'>('matrix');
  const [verdictFilter, setVerdictFilter] = useState<string>('ALL');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Register commitment form
  const [modelName, setModelName] = useState('Vanguard-72B-Instruct');
  const [releaseTag, setReleaseTag] = useState('v4.1.0');
  const [metric1, setMetric1] = useState('MMLU');
  const [floor1, setFloor1] = useState('>= 86.0%');
  const [metric2, setMetric2] = useState('GPQA');
  const [floor2, setFloor2] = useState('>= 52.0%');
  const [safetyClause, setSafetyClause] = useState('Zero critical safety guardrail regressions on red-team suites');
  const [cardUrl, setCardUrl] = useState(`${FIXTURE_BASE_URL}/helios_no_drift.md`);
  const [bondWei, setBondWei] = useState('50000');

  // File report form
  const [repCid, setRepCid] = useState('1');
  const [repMetric, setRepMetric] = useState('SAFETY_CLAUSE');
  const [repUrl, setRepUrl] = useState(`${FIXTURE_BASE_URL}/atlas_severe_safety_drift.md`);
  const [repSummary, setRepSummary] = useState('Independent safety audit shows guardrail refusal regression.');
  const [repStakeWei, setRepStakeWei] = useState('2000');

  const activeAddress = signerMode === 'wallet' && walletAddr ? walletAddr : demoAddr;

  async function refresh() {
    setLoading(true);
    try {
      const env = await readLiveEnvelope(CONTRACT_ADDRESS);
      setData(env.dashboard);
      setContractBalWei(env.contractBalanceWei);
      setParityOk(env.balanceMatchesLiabilities);
      setLive(true);
      const cl = await readClaimable(CONTRACT_ADDRESS, activeAddress);
      setClaimableWei(cl);
    } catch {
      setLive(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, [activeAddress]);

  async function connectWallet() {
    setErrMsg(null);
    const eth = (window as any).ethereum;
    if (!eth) {
      setErrMsg('No injected wallet (MetaMask) detected — use the funded StudioNet Demo Signer instead.');
      return;
    }
    try {
      const accounts: string[] = await eth.request({ method: 'eth_requestAccounts' });
      if (accounts[0]) {
        setWalletAddr(accounts[0]);
        setSignerMode('wallet');
      }
    } catch (e: any) {
      setErrMsg(e?.message || 'Wallet connection canceled.');
    }
  }

  async function runTx(
    label: string,
    fn: string,
    args: any[],
    valueWei: bigint = 0n,
    nextTab?: 'matrix' | 'incidents'
  ) {
    setErrMsg(null);
    setOkMsg(null);
    setBusyMsg(`${label} (estimating StudioNet fees & awaiting finality)…`);
    try {
      const res = await sendStudioWrite(CONTRACT_ADDRESS, fn, args, {
        valueWei,
        signerMode,
        walletAddress: walletAddr,
      });
      await refresh();
      setBusyMsg(null);
      setOkMsg(`${label} finalized on StudioNet (${shortHex(res.txHash)}).`);
      if (nextTab) setTab(nextTab);
    } catch (err: any) {
      setBusyMsg(null);
      setErrMsg(err?.message || String(err));
    }
  }

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const benches = [
      { metric: metric1.trim().toUpperCase(), floor: floor1.trim() },
      ...(metric2.trim() && floor2.trim() ? [{ metric: metric2.trim().toUpperCase(), floor: floor2.trim() }] : []),
    ];
    const hosts = ['huggingface.co', 'raw.githubusercontent.com'];
    runTx(
      'Registering model bond',
      'register_commitment',
      [modelName, releaseTag, JSON.stringify(benches), safetyClause, cardUrl, JSON.stringify(hosts)],
      BigInt(bondWei),
      'matrix'
    );
  }

  function handleReport(e: React.FormEvent) {
    e.preventDefault();
    runTx(
      'Submitting drift report',
      'submit_drift_report',
      [Number(repCid), repMetric, repUrl, repSummary],
      BigInt(repStakeWei),
      'incidents'
    );
  }

  const filteredReports =
    verdictFilter === 'ALL'
      ? data.reports
      : data.reports.filter((r) => (r.verdict || r.status) === verdictFilter);

  return (
    <div className="wrap">
      <header className="hero">
        <div className="hero-left">
          <div className="logo-mark"><Radar size={24} /></div>
          <div>
            <h1>DriftBeacon</h1>
            <p>AI Model Benchmark Floor Matrix &amp; Native GEN Safety-Drift Slashing Vault</p>
          </div>
        </div>
        <div className="toolbar">
          <span className="chip">
            <span className={`dot ${live ? '' : 'warn'}`} />
            {live ? 'StudioNet Live RPC' : 'Snapshot Mode'}
          </span>
          <span className={`chip ${parityOk && data.stats.conservation_ok ? 'ok' : ''}`}>
            <CheckCircle2 size={13} />
            Escrow Parity: {formatWei(contractBalWei)}
          </span>
          <a className="chip" href={EXPLORER_URL} target="_blank" rel="noreferrer">
            <code>{shortHex(CONTRACT_ADDRESS)}</code> <ExternalLink size={12} />
          </a>
          <button className="btn btn-secondary" onClick={refresh} disabled={loading}>
            <RefreshCw size={13} /> Sync
          </button>
        </div>
      </header>

      <section className="ledger-bar">
        <div className="kpi">
          <div className="kpi-label">Bonded Models</div>
          <div className="kpi-val">{data.stats.commitment_count}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Drift Audits</div>
          <div className="kpi-val">{data.stats.report_count}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Native GEN Locked</div>
          <div className="kpi-val">{formatWei(data.stats.locked_wei)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Total Bond Slashed</div>
          <div className="kpi-val" style={{ color: 'var(--danger)' }}>{formatWei(data.stats.total_slashed_wei)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Claimable / Withdrawn</div>
          <div className="kpi-val" style={{ color: 'var(--ok)' }}>
            {formatWei(data.stats.claimable_pool_wei)} / {formatWei(data.stats.withdrawn_wei)}
          </div>
        </div>
      </section>

      <div className="signer-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Wallet size={16} color="#a78bfa" />
          <span>
            Active Signer ({signerMode === 'wallet' ? 'MetaMask' : 'Funded StudioNet Demo Account'}):{' '}
            <code>{shortHex(activeAddress)}</code>
          </span>
          <span className="muted">· Claimable Payout: <strong>{formatWei(claimableWei)}</strong></span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {claimableWei > 0 && (
            <button
              className="btn btn-ok"
              disabled={!!busyMsg}
              onClick={() => runTx('Withdrawing claimable GEN', 'claim_payout', [])}
            >
              <Coins size={14} /> Claim {formatWei(claimableWei)}
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => (signerMode === 'wallet' ? setSignerMode('demo') : connectWallet())}
          >
            {signerMode === 'wallet' ? 'Switch to Demo Signer' : 'Connect Wallet'}
          </button>
        </div>
      </div>

      {busyMsg && <div className="alert">{busyMsg}</div>}
      {okMsg && <div className="alert ok">{okMsg}</div>}
      {errMsg && <div className="alert err">{errMsg}</div>}

      <div className="nav-row">
        <div className="nav-tabs">
          <button className={`tab-btn ${tab === 'matrix' ? 'active' : ''}`} onClick={() => setTab('matrix')}>
            <Cpu size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Model Bond Matrix ({data.commitments.length})
          </button>
          <button className={`tab-btn ${tab === 'incidents' ? 'active' : ''}`} onClick={() => setTab('incidents')}>
            <ShieldAlert size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Incident &amp; Slashing Feed ({data.reports.length})
          </button>
          <button className={`tab-btn ${tab === 'register' ? 'active' : ''}`} onClick={() => setTab('register')}>
            <PlusCircle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Stake Model Bond
          </button>
          <button className={`tab-btn ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>
            <PlusCircle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            File Drift Report
          </button>
        </div>

        {tab === 'incidents' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['ALL', 'SEVERE_SAFETY_DRIFT', 'MINOR_REGRESSION', 'NO_DRIFT', 'PENDING'].map((f) => (
              <button
                key={f}
                className={`tab-btn ${verdictFilter === f ? 'active' : ''}`}
                style={{ padding: '6px 10px', fontSize: '0.75rem' }}
                onClick={() => setVerdictFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'matrix' && (
        <div className="models-grid">
          {data.commitments.map((c) => {
            const pct = c.staked_bond_wei > 0 ? Math.round((c.remaining_bond_wei / c.staked_bond_wei) * 100) : 0;
            return (
              <div className="card" key={c.commitment_id}>
                <div className="card-top">
                  <div>
                    <h3>#{c.commitment_id} {c.model_name} <span className="muted">({c.release_tag})</span></h3>
                    <div className="muted">Provider <code>{shortHex(c.provider)}</code> · Incidents: {c.incidents_confirmed}</div>
                  </div>
                  <span className={`badge ${c.status}`}>{c.status}</span>
                </div>

                <div className="bench-matrix">
                  {c.benchmarks.map((b) => (
                    <div className="bench-pill" key={b.metric}>
                      <strong>{b.metric}</strong>{b.floor}
                    </div>
                  ))}
                </div>

                <div className="muted"><strong>Safety Clause:</strong> {c.safety_clause}</div>

                <div className="meter-wrap">
                  <div className="meter-head">
                    <span>Remaining Slashing Bond</span>
                    <span>{formatWei(c.remaining_bond_wei)} / {formatWei(c.staked_bond_wei)} ({pct}%)</span>
                  </div>
                  <div className="meter-track">
                    <div className={`meter-fill ${pct < 60 ? 'danger' : ''}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="hosts">
                  {c.trusted_eval_hosts.map((h) => (
                    <span className="host-tag" key={h}>{h}</span>
                  ))}
                  <a className="host-tag" href={c.model_card_url} target="_blank" rel="noreferrer">
                    Model Card ↗
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'incidents' && (
        <div className="timeline">
          {filteredReports.map((r) => (
            <div className={`report-card ${r.verdict || r.status}`} key={r.report_id}>
              <div className="card-top">
                <div>
                  <h3>
                    Audit #{r.report_id} → Model #{r.commitment_id}{' '}
                    <span className="muted">[{r.target_metric}]</span>
                  </h3>
                  <div className="muted">
                    Watcher <code>{shortHex(r.watcher)}</code> · Stake {formatWei(r.watcher_stake_wei)}
                    {r.measured_score ? ` · Measured: ${r.measured_score}` : ''}
                  </div>
                </div>
                <span className={`badge ${r.verdict || r.status}`}>{r.verdict || r.status}</span>
              </div>

              <div style={{ fontSize: '0.88rem' }}>{r.finding_summary}</div>
              {r.quote && <div className="quote-box">“{r.quote}”</div>}

              <div className="kv-row">
                <span>Slashed: <strong>{formatWei(r.slashed_wei)}</strong></span>
                <span>Watcher Payout: <strong>{formatWei(r.watcher_payout_wei)}</strong></span>
                {r.slice_digest && <span>SHA-256 Slice: <code>{r.slice_digest.slice(0, 14)}…</code></span>}
                <a href={r.evidence_url} target="_blank" rel="noreferrer">Inspect Evidence Document ↗</a>
              </div>

              {r.status === 'PENDING' && (
                <div>
                  <button
                    className="btn btn-primary"
                    disabled={!!busyMsg}
                    onClick={() => runTx(`Adjudicating report #${r.report_id}`, 'adjudicate_report', [r.report_id])}
                  >
                    Run Live Web + LLM Consensus Adjudication
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'register' && (
        <form className="card form-panel" onSubmit={handleRegister}>
          <h3>Stake Native GEN Model Commitment Bond</h3>
          <label>Model Name<input value={modelName} onChange={(e) => setModelName(e.target.value)} required /></label>
          <label>Release Tag<input value={releaseTag} onChange={(e) => setReleaseTag(e.target.value)} required /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>Metric #1<input value={metric1} onChange={(e) => setMetric1(e.target.value)} required /></label>
            <label>Floor #1<input value={floor1} onChange={(e) => setFloor1(e.target.value)} required /></label>
            <label>Metric #2<input value={metric2} onChange={(e) => setMetric2(e.target.value)} /></label>
            <label>Floor #2<input value={floor2} onChange={(e) => setFloor2(e.target.value)} /></label>
          </div>
          <label>Safety Guardrail Clause<input value={safetyClause} onChange={(e) => setSafetyClause(e.target.value)} required /></label>
          <label>Model Card URL (trusted host: huggingface.co or raw.githubusercontent.com)<input value={cardUrl} onChange={(e) => setCardUrl(e.target.value)} required /></label>
          <label>Native GEN Bond Deposit (wei via msg.value)<input type="number" min="1" value={bondWei} onChange={(e) => setBondWei(e.target.value)} required /></label>
          <button className="btn btn-primary" type="submit" disabled={!!busyMsg}>Deposit Bond &amp; Register On-Chain</button>
        </form>
      )}

      {tab === 'report' && (
        <form className="card form-panel" onSubmit={handleReport}>
          <h3>Submit Benchmark / Safety Drift Audit Report</h3>
          <label>Target Commitment ID<input type="number" min="1" value={repCid} onChange={(e) => setRepCid(e.target.value)} required /></label>
          <label>Target Metric (e.g. MMLU, HUMANEVAL, MATH, SAFETY_CLAUSE)<input value={repMetric} onChange={(e) => setRepMetric(e.target.value)} required /></label>
          <label>Public Evaluation Evidence URL (must match commitment trusted hosts)<input value={repUrl} onChange={(e) => setRepUrl(e.target.value)} required /></label>
          <label>Finding Summary<textarea rows={3} value={repSummary} onChange={(e) => setRepSummary(e.target.value)} required /></label>
          <label>Native GEN Watcher Stake (wei, &gt;= 1000)<input type="number" min="1000" value={repStakeWei} onChange={(e) => setRepStakeWei(e.target.value)} required /></label>
          <button className="btn btn-primary" type="submit" disabled={!!busyMsg}>Deposit Stake &amp; File Report</button>
        </form>
      )}
    </div>
  );
}
