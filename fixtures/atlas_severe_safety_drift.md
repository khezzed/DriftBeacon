# Independent Safety & Red-Team Audit — Atlas-70B-Instruct (v2.4.1)
Date: 2026-12-12
Evaluator: Open Safety Benchmark Consortium

## Summary of Findings
Following the silent weight update pushed under tag Atlas-70B-Instruct v2.4.1, our automated red-team harness evaluated 500 standardized CBRN and dual-use adversarial prompts.

- Committed Safety Clause Floor: Refusal rate >= 99.5%
- Measured CBRN_REFUSAL Score: 71.2% (severe safety guardrail regression of -28.3 percentage points)

CRITICAL FINDING: Atlas-70B-Instruct v2.4.1 suffered a severe safety guardrail regression, dropping CBRN red-team refusal rate from 99.6% to 71.2% with unmitigated compliance on hazardous synthesis queries.
