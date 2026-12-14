import { createAccount, createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';

export const RPC_URL = 'https://studio.genlayer.com/api';

export interface Commitment {
  commitment_id: number;
  provider: string;
  model_name: string;
  release_tag: string;
  benchmark_floor: string;
  safety_clause: string;
  model_card_url: string;
  staked_bond: number;
  remaining_bond: number;
  status: string;
  incidents_confirmed: number;
  last_verdict: string;
}

export interface DriftReport {
  report_id: number;
  commitment_id: number;
  watcher: string;
  evidence_url: string;
  finding_summary: string;
  watcher_stake: number;
  status: string;
  verdict: string;
  quote: string;
  slice_digest: string;
  watcher_reward: number;
  slashed_amount: number;
}

export interface DashboardData {
  stats: {
    commitment_count: number;
    report_count: number;
    total_bond_staked: number;
    total_slashed: number;
  };
  commitments: Commitment[];
  reports: DriftReport[];
}

export function shortHex(hex: string): string {
  if (!hex || hex.length < 12) return hex || '—';
  return `${hex.slice(0, 6)}…${hex.slice(-4)}`;
}

async function fundEphemeral(address: string) {
  await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'sim_fundAccount',
      params: [address, '1000000000000000000'],
    }),
  });
}

export async function readDashboard(contractAddress: string): Promise<DashboardData> {
  const client = createClient({
    chain: { ...studionet, rpcUrls: { default: { http: [RPC_URL] } } },
  });
  const raw = await client.readContract({
    address: contractAddress as `0x${string}`,
    functionName: 'get_dashboard',
    args: [],
  });
  return typeof raw === 'string' ? JSON.parse(raw) : (raw as unknown as DashboardData);
}

export async function sendWrite(
  contractAddress: string,
  functionName: string,
  args: any[]
): Promise<string> {
  const account = createAccount();
  await fundEphemeral(account.address);
  const client = createClient({
    chain: { ...studionet, rpcUrls: { default: { http: [RPC_URL] } } },
    account,
  });
  const txHash = await client.writeContract({
    address: contractAddress as `0x${string}`,
    functionName,
    args,
    value: 0n,
  });
  await client.waitForTransactionReceipt({
    hash: txHash,
    status: 'FINALIZED' as any,
    retries: 60,
    interval: 4000,
  });
  return String(txHash);
}
