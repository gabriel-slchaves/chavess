import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChavessDb } from "@chavess/db";
import { createMission, createTask, registerCurrentProject } from "@chavess/runner";
import { executeApprovedAction, orchestratePlan, orchestrateRun } from "./index.js";

describe("AI orchestrator modes", () => {
  it("blocks AI work in manual mode", async () => {
    const fixture = createFixture();
    try {
      const result = await orchestratePlan(fixture.db, { projectId: fixture.projectId });
      expect(result.blocked).toBe(true);
      expect(result.mode).toBe("manual");
    } finally {
      fixture.dispose();
    }
  });

  it("creates approval requests in assisted mode and executes after approval", async () => {
    const fixture = createFixture();
    try {
      fixture.db.upsertAiSettings({
        projectId: fixture.projectId,
        mode: "assisted",
        requireApproval: true,
        allowExecution: false,
      });
      const result = await orchestratePlan(fixture.db, {
        projectId: fixture.projectId,
        missionIdentifier: fixture.missionIdentifier,
      });
      expect(result.action?.status).toBe("pending");
      fixture.db.updateAiActionRequestStatus(result.action!.id, "approved", "test");
      const executed = await executeApprovedAction(fixture.db, result.action!.id);
      expect(executed.executed).toBe(true);
      expect(fixture.db.listTasks(fixture.projectId)).toHaveLength(1);
    } finally {
      fixture.dispose();
    }
  });

  it("runs safe commands autonomously when execution is allowed", async () => {
    const fixture = createFixture();
    try {
      fixture.db.upsertAiSettings({
        projectId: fixture.projectId,
        mode: "autonomous",
        requireApproval: false,
        allowExecution: true,
      });
      const task = createTask(fixture.db, fixture.dir, "Safe run", {
        missionIdentifier: fixture.missionIdentifier,
      });
      const result = await orchestrateRun(fixture.db, {
        projectId: fixture.projectId,
        taskIdentifier: task.identifier,
        command: "node -e \"process.exit(0)\"",
      });
      expect(result.executed).toBe(true);
      expect(fixture.db.listRuns(fixture.projectId)).toHaveLength(1);
    } finally {
      fixture.dispose();
    }
  });
});

function createFixture() {
  const dir = mkdtempSync(join(tmpdir(), "chavess-ai-runtime-"));
  const db = new ChavessDb(join(dir, "test.db"));
  const registered = registerCurrentProject(db, { cwd: dir, name: "AI Fixture" });
  const mission = createMission(db, dir, "AI Mission", "Prove the orchestrator modes");
  return {
    db,
    dir,
    missionIdentifier: mission.identifier,
    projectId: registered.project.id,
    dispose() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
