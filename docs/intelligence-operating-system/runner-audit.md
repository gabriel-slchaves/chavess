# Chavess Runner Audit — IOS

Date: 2026-11-19
Repository inspected: `gabriel-slchaves/chavess`
Inspected branch: `main`
Audit branch: `feat/intelligence-operating-system-foundation`

## Status and evidence boundary

This is a static source audit based on files read through the connected GitHub integration. A local clone and executable test run were attempted but could not be completed because the execution environment could not resolve `github.com` (DNS/network failure). Therefore, no claim is made that the repository was installed, built, typechecked or tested in this environment.

## Executive conclusion

**Reuse the existing runner. Do not create a second runner.**

Chavess already has a substantial execution harness:
- project registration and portable `.chavess/` contract;
- missions and atomic tasks persisted through `ChavessDb`;
- task execution records, gate records and task state transitions;
- quality-gate execution;
- AI planner, builder and evaluator roles;
- manual, assisted and autonomous modes;
- approval requests and approved-action execution;
- command-risk classification;
- operational AI events and project memory synchronization;
- MCP server surface for project, mission, task and memory operations.

The existing implementation is a good foundation for the IOS, but it is not yet the complete research/content production loop described in the IOS architecture.

## Findings

### 1. Runner package

Source: `packages/runner/src/index.ts`

Confirmed functions include:
- `ensureChavessProject` / `registerCurrentProject`;
- `auditProject`;
- `createMission` / `createTask` / `planNextTask`;
- `runTask`;
- `runGates`;
- `evaluateTask`;
- `syncMemory`.

Important implementation details:
- `runTask` creates a run record, checks out the task, spawns a shell command, records stdout/stderr and releases the task into review or blocked state.
- `runGates` executes configured quality-gate commands and persists their results.
- `evaluateTask` passes only when at least one gate exists and all latest gates pass.
- The runner's `executeCommand` uses `spawn(..., { shell: true })` and currently has no explicit timeout, cancellation signal, output-size ceiling during collection, or retry policy in the inspected implementation.

Implication: this runner can execute and verify software tasks, but a research artifact needs additional artifact-level evaluation and bounded orchestration.

### 2. AI runtime and orchestration

Sources:
- `packages/ai-runtime/src/orchestrator/index.ts`
- `packages/ai-runtime/src/planner/index.ts`
- `packages/ai-runtime/src/builder/index.ts`
- `packages/ai-runtime/src/evaluator/index.ts`
- `packages/ai-runtime/src/providers/index.ts`

Confirmed:
- Planner, Builder and Evaluator roles use `generateRoleText`.
- Manual mode blocks AI work.
- Assisted mode records approval requests before materializing/executing actions.
- Autonomous execution requires `allowExecution`.
- Approved actions are checked for their approval state before execution.
- Provider integration currently resolves an enabled role model and API key, and the inspected provider implementation supports OpenAI. It returns fallback text when model credentials are unavailable or generation fails.

Important distinction:
- `suggestEvaluation` asks the model for a PASS/FAIL suggestion using gate evidence.
- `orchestrateEvaluate` then calls runner `evaluateTask`, whose final task status is determined by recorded quality gates, not by the model's suggestion.
- The current evaluator is therefore not yet a general evaluator of arbitrary research/editorial artifacts.

### 3. Command safety

Source: `packages/ai-runtime/src/orchestrator/safety.ts`

The command classifier blocks a set of destructive patterns, requires approval for known mutating or unknown commands, and marks a limited set of test/build commands as safe.

This is a useful first safety layer, not a complete sandbox. Pattern matching cannot prove an arbitrary shell command is harmless. The autonomous mode should remain disabled for untrusted work until process isolation, path scoping, timeouts and explicit tool permissions are verified.

### 4. Existing tests

Inspected test files:
- `packages/runner/src/index.test.ts`
- `packages/ai-runtime/src/orchestrator/index.test.ts`

The runner test covers project contract creation, audit and first task planning.

The orchestrator tests cover:
- blocking AI work in manual mode;
- creating an approval request in assisted mode and executing after approval;
- running a supplied safe command in autonomous mode.

These are useful baseline tests. They do not establish the complete IOS loop (candidate generation → artifact evaluation → bounded revision → approval → GitHub artifact persistence). Tests were read but not executed in this environment.

## Gap analysis for IOS v0.1

| Capability | Current evidence | Required next step |
|---|---|---|
| Mission/task lifecycle | Present | Reuse |
| Persistent execution/gate records | Present in runner/DB API | Verify schema and failure recovery with tests |
| Planner/Builder/Evaluator roles | Present | Extend contracts for research/content artifacts |
| Human approval | Present in assisted flow | Reuse and test denial/cancellation |
| Command risk checks | Present | Add timeout, sandbox/path boundaries and adversarial tests |
| Bounded iteration | Not found in inspected orchestrator path | Implement orchestration-level attempt/budget policy |
| Model/provider cost accounting | Not found in inspected provider result contract | Add usage/cost capture and hard budget enforcement |
| Artifact-level evaluation | Not present in runner's gate evaluator | Add typed artifact evaluation reports |
| GitHub artifact registry | Not found in inspected runner path | Add explicit target-repository adapter with approval gate |
| Skill promotion lifecycle | Not found in inspected path | Add only after repeatability tests and human approval |
| Cancellation/timeout | No explicit runner timeout/cancel found | Add before autonomous loops |

## Recommended first vertical slice

Build on Chavess; add only the missing IOS layer.

1. Define a typed `ArtifactJob` input: objective, source references, output type, acceptance criteria and destination scope.
2. Create a Chavess mission and task for each job.
3. Reuse the configured provider and existing Planner/Builder/Evaluator boundaries, but make the output a versioned artifact rather than a shell command alone.
4. Add a bounded controller: maximum attempts, deadline, model-call budget, and explicit stop reasons.
5. Evaluate artifact criteria separately from software quality gates. Keep both reports.
6. Persist each attempt and evaluation as immutable records.
7. Require assisted-mode approval before writing the approved artifact to a domain repository.
8. Add tests for pass, fail-and-revise, max attempts, provider failure, approval denial and cancellation.

## Decision

**Keep Chavess as the IOS control plane and execution harness. Extend it with an artifact workflow.**

Do not fork or replace the runner. First execute the existing test suite in a real Node 24+ / pnpm environment, then implement the bounded artifact workflow against the current interfaces.
