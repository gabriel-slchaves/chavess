import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChavessDb } from "@chavess/db";
import {
  auditProject,
  createMission,
  ensureChavessProject,
  planNextTask,
  registerCurrentProject,
} from "./index.js";

describe("runner contract", () => {
  it("creates the .chavess contract and can plan the first task", () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-runner-"));
    const db = new ChavessDb(join(dir, "test.db"));
    try {
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }),
      );
      const ensured = ensureChavessProject({ cwd: dir, name: "Fixture" });
      expect(ensured.config.projectName).toBe("Fixture");
      expect(auditProject(dir).hasChavess).toBe(true);

      registerCurrentProject(db, { cwd: dir, name: "Fixture" });
      const mission = createMission(db, dir, "First mission", "Prove planning works");
      const tasks = planNextTask(db, dir, mission.identifier);
      expect(tasks).toHaveLength(1);
      expect(tasks[0]?.identifier).toBe("TASK-001");
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
