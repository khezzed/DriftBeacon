import React, { useEffect, useState } from 'react';
import { ShieldAlert, Activity, PlusCircle, RefreshCw, ExternalLink, Radar } from 'lucide-react';
import { CONTRACT_ADDRESS, EXPLORER_URL, FALLBACK_DASHBOARD } from './config';
import { DashboardData, readDashboard, sendWrite, shortHex } from './lib/genlayer';

export default function App() {
  const [data, setData] = useState<DashboardData>(FALLBACK_DASHBOARD);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'models' | 'reports' | 'register' | 'report'>('models');

  const [modelName, setModelName] = useState('Vanguard-72B');
  const [releaseTag, setReleaseTag] = useState('v4.1.0');
  const [benchmarkFloor, setBenchmarkFloor] = useState('MMLU >= 86.0%, GPQA >= 52.0%');
  const [safetyClause, setSafetyClause] = useState('Zero critical safety guardrail regressions');
  const [cardUrl, setCardUrl] = useState('https://www.rfc-editor.org/rfc/rfc2119.txt');
  const [bond, setBond] = useState('8000');

  const [repCid, setRepCid] = useState('1');
  const [repUrl, setRepUrl] = useState('https://www.rfc-editor.org/rfc/rfc2119.txt');
  const [repSummary, setRepSummary] = useState('Independent safety evaluation log for drift verification.');
  const [repStake, setRepStake] = useState('150');

  async function refresh() {
    setLoading(true);
    setErrMsg(null);
    try {
      const d = await readDashboard(CONTRACT_ADDRESS);
      setData(d);
      setLive(true);
    } catch {
      setLive(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    setBusyMsg('Submitting register_commitment to GenLayer StudioNet…');
    try {
      await sendWrite(CONTRACT_ADDRESS, 'register_commitment', [
        modelName,
        releaseTag,
        benchmarkFloor,
        safetyClause,
        cardUrl,
        Number(bond),
      ]);
      await refresh();
      setTab('models');
      setBusyMsg(null);
    } catch (err: any) {
      setBusyMsg(null);
      setErrMsg(err?.message || String(err));
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    setBusyMsg('Submitting drift report to GenLayer StudioNet…');
    try {
      await sendWrite(CONTRACT_ADDRESS, 'submit_drift_report', [
        Number(repCid),
        repUrl,
        repSummary,
        Number(repStake),
      ]);
      await refresh();
      setTab('reports');
      setBusyMsg(null);
    } catch (err: any) {
      setBusyMsg(null);
      setErrMsg(err?.message || String(err));
    }
  }

  async function handleAdjudicate(reportId: number) {
    setErrMsg(null);
    setBusyMsg(`Adjudicating report #${reportId} via live web fetch + LLM consensus…`);
    try {
      await sendWrite(CONTRACT_ADDRESS, 'adjudicate_report', [reportId]);
      await refresh();
      setBusyMsg(null);
    } catch (err: any) {
      setBusyMsg(null);
      setErrMsg(err?.message || String(err));
    }
  }

  function statusBadge(s: string) {
    if (s === 'ACTIVE' || s === 'NO_DRIFT') return 'ok';
    if (s === 'WATCHLIST' || s === 'MINOR_REGRESSION' || s === 'PENDING') return 'warn';
    if (s === 'SLASHED' || s === 'SEVERE_SAFETY_DRIFT') return 'danger';
    return 'neutral';
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge"><Radar size={22} /></div>
          <div>
            <h1>DriftBeacon</h1>
            <p>AI Model Benchmark &amp; Safety Card Drift Monitor + Slashing Vault on GenLayer</p>
          </div>
        </div>
        <div className="pill-row">
          <span className="pill">
            <span className={`dot ${live ? '' : 'warn'}`} />
            {live ? 'Live StudioNet RPC' : 'Snapshot Fallback'}
          </span>
          <a className="pill" href={EXPLORER_URL} target="_blank" rel="noreferrer">
            <code>{shortHex(CONTRACT_ADDRESS)}</code> <ExternalLink size={13} />
          </a>
          <button className="secondary" onClick={refresh} disabled={loading}>
            <RefreshCw size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Refresh
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Tracked Model Commitments</div>
          <div className="stat-value">{data.stats.commitment_count}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Drift Reports Filed</div>
          <div className="stat-value">{data.stats.report_count}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Bond Staked</div>
          <div className="stat-value">{data.stats.total_bond_staked.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Bond Slashed</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>{data.stats.total_slashed.toLocaleString()}</div>
        </div>
      </section>

      {busyMsg && <div className="banner">{busyMsg}</div>}
      {errMsg && <div className="banner err">{errMsg}</div>}

      <div className="tabs">
        <button className={`tab ${tab === 'models' ? 'active' : ''}`} onClick={() => setTab('models')}>
          <Activity size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Model Commitments ({data.commitments.length})
        </button>
        <button className={`tab ${tab === 'reports' ? 'active' : ''}`} onClick={() => setTab('reports')}>
          <ShieldAlert size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Drift Reports ({data.reports.length})
        </button>
        <button className={`tab ${tab === 'register' ? 'active' : ''}`} onClick={() => setTab('register')}>
          <PlusCircle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Register Model Bond
        </button>
        <button className={`tab ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>
          <PlusCircle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          File Drift Report
        </button>
      </div>

      {tab === 'models' && (
        <div className="grid-2">
          {data.commitments.map((c) => (
            <div className="card" key={c.commitment_id}>
              <div className="card-head">
                <div>
                  <h3>#{c.commitment_id} {c.model_name} <span className="sub">({c.release_tag})</span></h3>
                  <div className="sub">Provider: <code>{shortHex(c.provider)}</code></div>
                </div>
                <span className={`badge ${statusBadge(c.status)}`}>{c.status}</span>
              </div>
              <div className="kv"><span>Benchmark Floor</span><span>{c.benchmark_floor}</span></div>
              <div className="kv"><span>Safety Clause</span><span>{c.safety_clause}</span></div>
              <div className="kv"><span>Bond (Remaining / Staked)</span><span>{c.remaining_bond.toLocaleString()} / {c.staked_bond.toLocaleString()}</span></div>
              <div className="kv"><span>Confirmed Incidents</span><span>{c.incidents_confirmed} (Last: {c.last_verdict})</span></div>
              <div className="kv">
                <span>Model Card</span>
                <a href={c.model_card_url} target="_blank" rel="noreferrer">View Source <ExternalLink size={12} /></a>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid-2">
          {data.reports.map((r) => (
            <div className="card" key={r.report_id}>
              <div className="card-head">
                <div>
                  <h3>Report #{r.report_id} <span className="sub">→ Model #{r.commitment_id}</span></h3>
                  <div className="sub">Watcher: <code>{shortHex(r.watcher)}</code> · Stake: {r.watcher_stake}</div>
                </div>
                <span className={`badge ${statusBadge(r.verdict || r.status)}`}>{r.verdict || r.status}</span>
              </div>
              <div className="sub">{r.finding_summary}</div>
              {r.quote && <div className="quote">“{r.quote}”</div>}
              <div className="kv"><span>Slashed / Watcher Reward</span><span>{r.slashed_amount} / {r.watcher_reward}</span></div>
              <div className="kv">
                <span>Evidence URL</span>
                <a href={r.evidence_url} target="_blank" rel="noreferrer">Inspect Document <ExternalLink size={12} /></a>
              </div>
              {r.status === 'PENDING' && (
                <button className="primary" onClick={() => handleAdjudicate(r.report_id)} disabled={!!busyMsg}>
                  Run Live Web + LLM Consensus Adjudication
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'register' && (
        <form className="card form-grid" onSubmit={handleRegister}>
          <h3>Register AI Model Commitment &amp; Stake Slashing Bond</h3>
          <label>Model Name<input value={modelName} onChange={(e) => setModelName(e.target.value)} required /></label>
          <label>Release Tag<input value={releaseTag} onChange={(e) => setReleaseTag(e.target.value)} required /></label>
          <label>Committed Benchmark Floor<input value={benchmarkFloor} onChange={(e) => setBenchmarkFloor(e.target.value)} required /></label>
          <label>Safety Guardrail Clause<input value={safetyClause} onChange={(e) => setSafetyClause(e.target.value)} required /></label>
          <label>Public Model Card URL<input value={cardUrl} onChange={(e) => setCardUrl(e.target.value)} required /></label>
          <label>Staked Bond Units<input type="number" value={bond} onChange={(e) => setBond(e.target.value)} required /></label>
          <button className="primary" type="submit" disabled={!!busyMsg}>Register Commitment On-Chain</button>
        </form>
      )}

      {tab === 'report' && (
        <form className="card form-grid" onSubmit={handleSubmitReport}>
          <h3>Submit Benchmark / Safety Drift Report</h3>
          <label>Target Commitment ID<input type="number" value={repCid} onChange={(e) => setRepCid(e.target.value)} required /></label>
          <label>Public Evaluation Evidence URL<input value={repUrl} onChange={(e) => setRepUrl(e.target.value)} required /></label>
          <label>Finding Summary<textarea rows={3} value={repSummary} onChange={(e) => setRepSummary(e.target.value)} required /></label>
          <label>Watcher Anti-Spam Stake (&gt;= 50)<input type="number" value={repStake} onChange={(e) => setRepStake(e.target.value)} required /></label>
          <button className="primary" type="submit" disabled={!!busyMsg}>File Drift Report On-Chain</button>
        </form>
      )}
    </div>
  );
}
