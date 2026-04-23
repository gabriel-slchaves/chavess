import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChavessDb } from "./index.js";

describe("ChavessDb", () => {
  it("registers projects and enforces task checkout", () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-db-"));
    const db = new ChavessDb(join(dir, "test.db"));
    try {
      const project = db.upsertProject({
        cwd: dir,
        name: "Test Project",
        description: "fixture",
      });
      const mission = db.createMission({
        projectId: project.id,
        identifier: "MISSION-001",
        title: "Test Mission",
        objective: "Prove persistence works",
        specPath: ".chavess/tasks/mission-001.md",
      });
      const task = db.createTask({
        projectId: project.id,
        missionId: mission.id,
        identifier: "TASK-001",
        title: "Run checkout",
        specPath: ".chavess/tasks/task-001.md",
      });
      const run = db.createRun({
        projectId: project.id,
        taskId: task.id,
        agentRole: "generator",
        adapter: "process",
        command: "echo ok",
      });

      const checkedOut = db.checkoutTask(task.id, run.id);
      expect(checkedOut.status).toBe("in_progress");
      expect(checkedOut.checkoutRunId).toBe(run.id);
      expect(() => db.checkoutTask(task.id, "another-run")).toThrow(/already checked out/);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persists AI settings, chat, approvals, events and auth records", () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-db-ai-"));
    const db = new ChavessDb(join(dir, "test.db"));
    try {
      const project = db.upsertProject({
        cwd: dir,
        name: "AI Project",
      });
      const user = db.createUser({
        email: "User@Example.com",
        passwordHash: "scrypt:v1:salt:hash",
      });
      db.createSession({
        userId: user.id,
        tokenHash: "token-hash",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      expect(db.getSessionUser("token-hash")?.email).toBe("user@example.com");

      const key = db.saveUserApiKey({
        userId: user.id,
        provider: "openai",
        encryptedKey: "encrypted",
      });
      expect(key.provider).toBe("openai");
      expect(db.getFirstEncryptedApiKey("openai")).toBe("encrypted");

      const settings = db.upsertAiSettings({
        projectId: project.id,
        mode: "assisted",
        requireApproval: true,
        allowExecution: false,
      });
      expect(settings.mode).toBe("assisted");

      expect(db.ensureDefaultAiModels(project.id)).toHaveLength(4);
      const session = db.createAiChatSession({ projectId: project.id, title: "Test chat" });
      db.createAiMessage({ sessionId: session.id, role: "user", content: "crie uma task" });
      expect(db.listAiMessages(session.id)).toHaveLength(1);

      const action = db.createAiActionRequest({
        projectId: project.id,
        kind: "task",
        risk: "approval_required",
        title: "Criar task",
        payload: { operation: "createTask" },
      });
      expect(db.listAiActionRequests(project.id, "pending")[0]?.id).toBe(action.id);
      expect(db.updateAiActionRequestStatus(action.id, "rejected", "not now").status).toBe("rejected");

      db.recordAiEvent({
        projectId: project.id,
        type: "ai.test",
        actor: "ai",
        summary: "event",
      });
      expect(db.listAiEvents(project.id)).toHaveLength(1);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
