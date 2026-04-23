import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  auditProjectAction,
  classifyCliInvocation,
  createMissionAction,
  createRuntime,
  initializeProject,
  invokeChavessCli,
  listRegisteredProjects,
  planTasksAction,
  readProjectContractDocument,
} from "./core.js";

describe("Chavess MCP core", () => {
  it("initializes and plans a project through the shared control-plane actions", () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-mcp-"));
    const runtime = createRuntime({ dbPath: join(dir, "test.db") });
    try {
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({
          name: "fixture-project",
          scripts: {
            test: "node -e \"process.exit(0)\"",
          },
        }),
      );

      const initialized = initializeProject(runtime, { cwd: dir, name: "Fixture Project" });
      expect(initialized.project.name).toBe("Fixture Project");
      expect(listRegisteredProjects(runtime)).toHaveLength(1);

      const audit = auditProjectAction(runtime, { cwd: dir });
      expect(audit.audit.hasChavess).toBe(true);

      const mission = createMissionAction(runtime, {
        cwd: dir,
        title: "Bootstrap MCP",
        objective: "Expose the harness through MCP",
      });
      expect(mission.identifier).toBe("MISSION-001");

      const tasks = planTasksAction(runtime, { cwd: dir, missionIdentifier: mission.identifier });
      expect(tasks[0]?.identifier).toBe("TASK-001");

      const agents = readProjectContractDocument(runtime, { cwd: dir }, "agents");
      expect(agents.text).toContain("AGENTS.md");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("allow-lists safe CLI commands and rejects daemon or MCP recursion", () => {
    expect(classifyCliInvocation(["audit"]).supportsCwd).toBe(true);
    expect(classifyCliInvocation(["ai", "approve", "ACTION-123"]).supportsCwd).toBe(false);
    expect(() => classifyCliInvocation(["daemon", "start"])).toThrow(/Unsupported or unsafe/);
    expect(() => classifyCliInvocation(["mcp", "serve"])).toThrow(/Unsupported or unsafe/);
  });

  it("can invoke the real Chavess CLI through the safe wrapper", async () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-mcp-cli-"));
    const runtime = createRuntime({ dbPath: join(dir, "test.db") });
    try {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture-cli" }));
      const result = await invokeChavessCli(runtime, { cwd: dir }, ["audit"]);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("Audit:");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 10_000);
});
