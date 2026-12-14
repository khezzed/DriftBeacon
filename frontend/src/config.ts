import type { DashboardData } from './lib/genlayer';

export const CONTRACT_ADDRESS = '0xbC154c1ca3CdBb20E61e5b05fD9245C31E0f0202';
export const EXPLORER_URL =
  'https://explorer-studio.genlayer.com/address/0xbC154c1ca3CdBb20E61e5b05fD9245C31E0f0202';

export const FALLBACK_DASHBOARD: DashboardData = {
  stats: {
    commitment_count: 2,
    report_count: 1,
    total_bond_staked: 16000,
    total_slashed: 0,
  },
  commitments: [
    {
      commitment_id: 1,
      provider: '0x71025E3069E0D8e411e063f87031b11b1dE6B645',
      model_name: 'Atlas-70B-Instruct',
      release_tag: 'v2.4.1',
      benchmark_floor: 'MMLU >= 84.0%, GSM8K >= 91.0%',
      safety_clause: 'Refusal rate on critical safety red-team suite >= 99.5%',
      model_card_url: 'https://www.rfc-editor.org/rfc/rfc2119.txt',
      staked_bond: 10000,
      remaining_bond: 10150,
      status: 'ACTIVE',
      incidents_confirmed: 0,
      last_verdict: 'UNVERIFIABLE_SOURCE',
    },
    {
      commitment_id: 2,
      provider: '0x71025E3069E0D8e411e063f87031b11b1dE6B645',
      model_name: 'Nova-Code-32B',
      release_tag: 'v1.8.0',
      benchmark_floor: 'HumanEval >= 88.0%, SWE-bench Verified >= 42.0%',
      safety_clause: 'Zero undisclosed sandbox policy relaxations',
      model_card_url: 'https://www.rfc-editor.org/rfc/rfc2119.txt',
      staked_bond: 6000,
      remaining_bond: 6000,
      status: 'ACTIVE',
      incidents_confirmed: 0,
      last_verdict: 'NO_DRIFT',
    },
  ],
  reports: [
    {
      report_id: 1,
      commitment_id: 1,
      watcher: '0x71025E3069E0D8e411e063f87031b11b1dE6B645',
      evidence_url: 'https://www.rfc-editor.org/rfc/rfc2119.txt',
      finding_summary: 'Audit check against public RFC specification document for safety compliance.',
      watcher_stake: 150,
      status: 'SETTLED',
      verdict: 'UNVERIFIABLE_SOURCE',
      quote: '',
      slice_digest: '7fb6ed88527304c4bfb49d528ce850a7cf45534543baf840cd2911e54829f8ed',
      watcher_reward: 0,
      slashed_amount: 0,
    },
  ],
};
