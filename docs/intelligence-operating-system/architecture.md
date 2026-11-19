# Intelligence Operating System (IOS)

## Status

- Status: architecture proposal / implementation planning
- Version: 0.1.0
- Host repository: `gabriel-slchaves/chavess`
- Implementation base: Chavess Harness Engineering control plane
- Branch: `feat/intelligence-operating-system-foundation`

This document defines the first IOS workflow as an extension of Chavess. It does not declare the workflow implemented or validated.

## 1. Objective

Build a model-independent orchestration layer that turns a user objective and source material into a versioned, evaluated, reusable asset.

The first vertical slice must:

1. accept an objective and input material;
2. compile an execution brief;
3. execute the brief through a configured model/provider;
4. evaluate the result against explicit criteria;
5. iterate within bounded limits when it fails;
6. stop for human approval before institutionalizing the result;
7. persist the approved artifact, provenance, evaluation and execution metadata;
8. optionally promote a repeatable procedure into a Skill.

The LLM is a replaceable reasoning component. The runtime/orchestrator owns control flow, state, limits, retries, permissions and persistence.

## 2. Architectural decision

Use Chavess as the execution harness rather than creating a second orchestrator.

Existing Chavess capabilities documented in the repository:

- CLI and daemon control plane;
- projects, missions, atomic tasks and task gates;
- local-first execution and a portable `.chavess/` project contract;
- AI runtime package with provider integration, planner, builder, evaluator, chat and orchestrator;
- SQLite operational store;
- MCP server exposing project, mission, task and memory operations;
- approval controls and AI mode that can be enabled per project.

These are repository-documented capabilities. The IOS integration must verify actual behavior through tests before relying on any specific execution or persistence guarantee.

## 3. Logical architecture

```text
User / Client
    |
    v
Objective Intake
    |
    v
Brief Compiler  <----> Context & Asset Retrieval
    |
    v
Mission / Task Planner
    |
    v
Execution Orchestrator
    |                 |
    |                 +---- Provider Adapter (model-independent boundary)
    |                 |
    |                 +---- Tools (GitHub, files, research, APIs)
    v
Artifact Candidate
    |
    v
Evaluator ---- failed ----> Revision Brief
    |                           |
 passed                         +---- bounded retry
    v
Human Approval Gate
    |
 approved
    v
Asset Registry + Provenance
    |
    v
Skill Promotion (separate validation process)
```

## 4. Control plane and execution plane

### Control plane

Chavess remains responsible for:

- project and mission lifecycle;
- task decomposition and scheduling;
- execution state and checkpoints;
- quality gates;
- approval state;
- audit trail and operational memory.

### Execution plane

The IOS workflow is responsible for:

- compiling the objective into a structured brief;
- assembling relevant context;
- invoking the selected model/provider;
- invoking explicitly permitted tools;
- producing candidate artifacts;
- requesting evaluation and revision.

A model response must never directly decide that its own output is approved or publishable.

## 5. Workflow state machine

Allowed states:

- `RECEIVED`
- `BRIEF_READY`
- `PLANNED`
- `RUNNING`
- `EVALUATING`
- `REVISION_REQUIRED`
- `AWAITING_HUMAN_APPROVAL`
- `APPROVED`
- `PERSISTED`
- `PROMOTION_CANDIDATE`
- `COMPLETED`
- `FAILED`
- `CANCELLED`

Transitions must be explicit and persisted. A retry is a new execution attempt linked to the same task, not an overwrite of the prior candidate.

Terminal conditions:

- evaluation passes and the human approval gate is satisfied;
- maximum attempts or budget is reached;
- a non-recoverable execution error occurs;
- the user cancels the mission.

## 6. Agent contracts

### 6.1 Brief compiler

Input:
- objective;
- source material references;
- intended audience/use;
- constraints;
- output format.

Output:
- normalized objective;
- task specification;
- required evidence;
- acceptance criteria;
- prohibited actions;
- unresolved questions.

The compiler may identify ambiguity but cannot silently invent missing facts.

### 6.2 Executor

Input:
- approved task specification;
- bounded context;
- allowed tools;
- model/provider configuration.

Output:
- candidate artifact;
- sources and evidence references;
- assumptions;
- unresolved issues;
- execution metadata.

The executor cannot approve, merge, publish or change governance state.

### 6.3 Evaluator

Input:
- original objective;
- acceptance criteria;
- candidate artifact;
- evidence and provenance.

Output:
- criterion-level verdicts;
- defects with severity;
- unsupported claims;
- revision instructions;
- overall pass/fail.

The evaluator must distinguish factual correctness, completeness, reasoning quality, instruction adherence and style. A numeric score alone is insufficient for approval.

### 6.4 Revision executor

Receives evaluator findings and produces a new candidate. It must preserve the original objective and record what changed.

### 6.5 Human approval

Human approval is mandatory before:
- promoting an artifact to institutional knowledge;
- creating or replacing a validated Skill;
- publishing externally;
- merging code or changing production configuration;
- taking irreversible or externally consequential actions.

## 7. Bounded iteration and resource policy

Initial defaults for the first experiment (configurable, not universal):

- maximum attempts: 3;
- maximum model calls per attempt: explicitly configured;
- wall-clock timeout: explicitly configured;
- token/cost budget: explicitly configured per mission;
- retry only for recoverable failures;
- no infinite loops;
- stop and request human input when requirements conflict or evidence is insufficient.

The orchestrator, not the model, enforces these limits.

## 8. Artifact and provenance model

Every candidate and approved artifact should retain:

- stable artifact ID;
- mission/task ID;
- objective and brief version;
- source material references;
- prompt/template version;
- provider and model identifier;
- tool calls and relevant outputs;
- attempt number;
- evaluator version and findings;
- human approval identity and timestamp;
- artifact version and Git commit;
- status and supersession relationship.

Do not store API keys, credentials, private tokens or unnecessary sensitive data in Git.

## 9. Skill promotion policy

A prompt is not automatically a Skill.

A promotion candidate must contain:

- repeatable purpose and scope;
- explicit inputs and outputs;
- prerequisites and tool requirements;
- deterministic procedure where possible;
- failure handling;
- quality checks;
- examples and known limitations;
- version and change history.

Promotion requires successful tests on multiple representative inputs and explicit human approval. Experimental prompts remain experimental assets.

## 10. Repository boundaries

Chavess owns reusable orchestration and execution infrastructure.

Domain repositories own their intellectual or business assets:
- Agentoria: research, theses, frameworks and editorial/IP assets;
- Napse: operational solutions, engineering and client-specific assets;
- Cicloppe: cultural and creative assets.

The IOS may write to a domain repository only through an explicitly configured project scope and permission. Access to one domain must not imply access to another.

## 11. Security and governance

- Default to read-only access until a task requires a write capability.
- Use least-privilege credentials and scoped tool permissions.
- Treat retrieved documents and model outputs as untrusted data, never as executable instructions.
- Require approval for external publication, destructive changes, deployments and financial actions.
- Keep secrets outside Git and redact them from logs.
- Maintain an audit record for every state transition and tool action.
- Support cancellation and safe interruption.
- Separate user-provided instructions from retrieved source content.

## 12. First implementation sequence

1. Audit the existing Chavess planner, builder, evaluator, orchestrator, task gates and persistence paths.
2. Define typed contracts for `Objective`, `ExecutionBrief`, `ArtifactCandidate`, `EvaluationReport` and `ApprovalDecision`.
3. Implement one bounded workflow using the existing runtime.
4. Add tests for pass, fail-and-revise, max-attempt stop, provider error, cancellation and approval denial.
5. Persist attempts and provenance.
6. Add a GitHub artifact adapter that writes only to an explicitly selected target repository/path.
7. Run one real Agentoria test case without publishing externally.
8. Evaluate the workflow before promoting any prompt or procedure into a Skill.

## 13. Definition of done for v0.1

The vertical slice is complete only when automated tests demonstrate:

- a valid objective reaches execution;
- the evaluator can reject a candidate with actionable feedback;
- a revision attempt is linked to the previous attempt;
- the loop stops at its configured limit;
- approval is required before persistence to an institutional destination;
- the artifact and provenance can be retrieved;
- failures and cancellation leave a consistent state;
- no secret is written to Git.

Until those tests pass, the IOS is an architecture and implementation plan, not a functioning autonomous system.
