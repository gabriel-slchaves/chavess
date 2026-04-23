import express from "express";
import cors from "cors";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  encryptSecret,
  executeApprovedAction,
  handleChatMessage,
  orchestrateEvaluate,
  orchestrateGates,
  orchestratePlan,
  orchestrateRun,
  stopAi,
} from "@chavess/ai-runtime";
import { ChavessDb, resolveChavessDbPath } from "@chavess/db";
import {
  evaluateTask,
  registerCurrentProject,
  requireProject,
  runGates,
  runTask,
  syncMemory,
} from "@chavess/runner";
import {
  DEFAULT_DAEMON_PORT,
  assertAdapterType,
  assertAiMode,
  assertAiModelRole,
  assertApiKeyProvider,
} from "@chavess/shared";
import {
  createSession,
  destroySession,
  getAuthUser,
  hashPassword,
  requireAuthUser,
  verifyPassword,
} from "./auth.js";

export interface StartServerOptions {
  cwd: string;
  host?: string;
  port?: number;
  dbPath?: string;
}

export interface StartedServer {
  url: string;
  close: () => Promise<void>;
}

export async function startServer(options: StartServerOptions): Promise<StartedServer> {
  const app = express();
  const port = options.port ?? DEFAULT_DAEMON_PORT;
  const host = options.host ?? "127.0.0.1";
  const dbPath = options.dbPath ?? resolveChavessDbPath();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "chavess-daemon",
      cwd: options.cwd,
    });
  });

  app.post("/api/auth/register", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      const body = req.body as { email?: string; password?: string };
      if (!body.email || !body.password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }
      if (db.getUserCredentialsByEmail(body.email)) {
        res.status(409).json({ error: "email already registered" });
        return;
      }
      const user = db.createUser({
        email: body.email,
        passwordHash: await hashPassword(body.password),
      });
      createSession(db, user.id, res);
      res.json({ user });
    });
  });

  app.post("/api/auth/login", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      const body = req.body as { email?: string; password?: string };
      if (!body.email || !body.password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }
      const credentials = db.getUserCredentialsByEmail(body.email);
      if (!credentials || !(await verifyPassword(body.password, credentials.passwordHash))) {
        res.status(401).json({ error: "invalid credentials" });
        return;
      }
      createSession(db, credentials.user.id, res);
      res.json({ user: credentials.user });
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    withDb(dbPath, (db) => {
      destroySession(db, req, res);
      res.json({ ok: true });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    withDb(dbPath, (db) => {
      db.deleteExpiredSessions();
      res.json({ user: getAuthUser(db, req) });
    });
  });

  app.get("/api/user/api-keys", (req, res) => {
    withDb(dbPath, (db) => {
      const user = requireAuthUser(db, req);
      res.json({ keys: db.listUserApiKeys(user.id) });
    });
  });

  app.post("/api/user/api-keys", (req, res) => {
    withDb(dbPath, (db) => {
      const user = requireAuthUser(db, req);
      const body = req.body as { provider?: string; key?: string };
      if (!body.provider || !body.key) {
        res.status(400).json({ error: "provider and key are required" });
        return;
      }
      const key = db.saveUserApiKey({
        userId: user.id,
        provider: assertApiKeyProvider(body.provider),
        encryptedKey: encryptSecret(body.key),
      });
      res.json({ key });
    });
  });

  app.get("/api/projects", (_req, res) => {
    withDb(dbPath, (db) => {
      res.json({ projects: db.listProjects() });
    });
  });

  app.post("/api/projects/register", (req, res) => {
    withDb(dbPath, (db) => {
      const body = req.body as { cwd?: string; name?: string; description?: string };
      const result = registerCurrentProject(db, {
        cwd: body.cwd ?? options.cwd,
        ...(body.name ? { name: body.name } : {}),
        ...(body.description ? { description: body.description } : {}),
      });
      res.json(result.project);
    });
  });

  app.get("/api/current", (req, res) => {
    withDb(dbPath, (db) => {
      const cwd = typeof req.query.cwd === "string" ? req.query.cwd : options.cwd;
      const project = requireProject(db, cwd);
      res.json(db.getDashboard(project.id));
    });
  });

  app.get("/api/projects/:projectId/dashboard", (req, res) => {
    withDb(dbPath, (db) => {
      res.json(db.getDashboard(req.params.projectId));
    });
  });

  app.get("/api/projects/:projectId/missions", (req, res) => {
    withDb(dbPath, (db) => {
      res.json({ missions: db.listMissions(req.params.projectId) });
    });
  });

  app.get("/api/projects/:projectId/tasks", (req, res) => {
    withDb(dbPath, (db) => {
      res.json({ tasks: db.listTasks(req.params.projectId) });
    });
  });

  app.get("/api/projects/:projectId/runs", (req, res) => {
    withDb(dbPath, (db) => {
      res.json({ runs: db.listRuns(req.params.projectId, 50) });
    });
  });

  app.get("/api/projects/:projectId/gates", (req, res) => {
    withDb(dbPath, (db) => {
      res.json({ gates: db.listGates(req.params.projectId, 100) });
    });
  });

  app.get("/api/projects/:projectId/memory", (req, res) => {
    withDb(dbPath, (db) => {
      res.json({ learnings: db.listLearnings(req.params.projectId) });
    });
  });

  app.get("/api/projects/:projectId/ai/settings", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      res.json({ settings: db.getAiSettings(req.params.projectId) });
    });
  });

  app.patch("/api/projects/:projectId/ai/settings", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const body = req.body as {
        mode?: string;
        requireApproval?: boolean;
        allowExecution?: boolean;
      };
      const settings = db.upsertAiSettings({
        projectId: req.params.projectId,
        ...(body.mode ? { mode: assertAiMode(body.mode) } : {}),
        ...(typeof body.requireApproval === "boolean" ? { requireApproval: body.requireApproval } : {}),
        ...(typeof body.allowExecution === "boolean" ? { allowExecution: body.allowExecution } : {}),
      });
      db.recordAiEvent({
        projectId: req.params.projectId,
        type: "ai.settings.updated",
        actor: "user",
        summary: `Modo IA: ${settings.mode}`,
        payload: { settings },
      });
      res.json({ settings });
    });
  });

  app.get("/api/projects/:projectId/ai/models", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      res.json({ models: db.ensureDefaultAiModels(req.params.projectId) });
    });
  });

  app.post("/api/projects/:projectId/ai/models", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const body = req.body as {
        provider?: string;
        model?: string;
        role?: string;
        enabled?: boolean;
      };
      if (!body.provider || !body.model || !body.role) {
        res.status(400).json({ error: "provider, model and role are required" });
        return;
      }
      const model = db.upsertAiModel({
        projectId: req.params.projectId,
        provider: assertApiKeyProvider(body.provider),
        model: body.model,
        role: assertAiModelRole(body.role),
        enabled: body.enabled ?? true,
      });
      res.json({ model });
    });
  });

  app.post("/api/projects/:projectId/ai/plan", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const body = req.body as { missionIdentifier?: string };
      res.json(
        await orchestratePlan(db, {
          projectId: req.params.projectId,
          ...(body.missionIdentifier ? { missionIdentifier: body.missionIdentifier } : {}),
        }),
      );
    });
  });

  app.post("/api/projects/:projectId/ai/run", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const body = req.body as { taskIdentifier?: string; command?: string };
      if (!body.taskIdentifier) {
        res.status(400).json({ error: "taskIdentifier is required" });
        return;
      }
      res.json(
        await orchestrateRun(db, {
          projectId: req.params.projectId,
          taskIdentifier: body.taskIdentifier,
          ...(body.command ? { command: body.command } : {}),
        }),
      );
    });
  });

  app.post("/api/projects/:projectId/ai/gates", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const body = req.body as { taskIdentifier?: string };
      res.json(
        await orchestrateGates(db, {
          projectId: req.params.projectId,
          ...(body.taskIdentifier ? { taskIdentifier: body.taskIdentifier } : {}),
        }),
      );
    });
  });

  app.post("/api/projects/:projectId/ai/evaluate", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const body = req.body as { taskIdentifier?: string };
      if (!body.taskIdentifier) {
        res.status(400).json({ error: "taskIdentifier is required" });
        return;
      }
      res.json(await orchestrateEvaluate(db, { projectId: req.params.projectId, taskIdentifier: body.taskIdentifier }));
    });
  });

  app.post("/api/projects/:projectId/ai/stop", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      res.json(stopAi(db, req.params.projectId));
    });
  });

  app.get("/api/projects/:projectId/chat/sessions", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      res.json({ sessions: db.listAiChatSessions(req.params.projectId) });
    });
  });

  app.post("/api/projects/:projectId/chat/sessions", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const body = req.body as { taskId?: string; title?: string };
      const session = db.createAiChatSession({
        projectId: req.params.projectId,
        ...(body.taskId ? { taskId: body.taskId } : {}),
        ...(body.title ? { title: body.title } : {}),
      });
      res.json({ session });
    });
  });

  app.get("/api/projects/:projectId/chat/sessions/:sessionId/messages", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const session = db.getAiChatSession(req.params.sessionId);
      if (session.projectId !== req.params.projectId) {
        res.status(404).json({ error: "session not found" });
        return;
      }
      res.json({ messages: db.listAiMessages(req.params.sessionId) });
    });
  });

  app.post("/api/projects/:projectId/chat/sessions/:sessionId/messages", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const body = req.body as { content?: string };
      if (!body.content) {
        res.status(400).json({ error: "content is required" });
        return;
      }
      res.json(await handleChatMessage(db, req.params.projectId, req.params.sessionId, body.content));
    });
  });

  app.get("/api/projects/:projectId/approvals", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const status = typeof req.query.status === "string" ? req.query.status : undefined;
      res.json({
        approvals: db.listAiActionRequests(
          req.params.projectId,
          status === "pending" || status === "approved" || status === "rejected" || status === "executed" || status === "blocked"
            ? status
            : undefined,
        ),
      });
    });
  });

  app.post("/api/projects/:projectId/approvals/:actionId/approve", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      requireAuthUser(db, req);
      const action = db.updateAiActionRequestStatus(req.params.actionId, "approved", "Aprovado pelo usuario.");
      if (action.projectId !== req.params.projectId) {
        res.status(404).json({ error: "approval not found" });
        return;
      }
      res.json(await executeApprovedAction(db, action.id));
    });
  });

  app.post("/api/projects/:projectId/approvals/:actionId/reject", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      const body = req.body as { reason?: string };
      const action = db.updateAiActionRequestStatus(req.params.actionId, "rejected", body.reason ?? "Rejeitado pelo usuario.");
      res.json({ action });
    });
  });

  app.get("/api/projects/:projectId/events", (req, res) => {
    withDb(dbPath, (db) => {
      requireAuthUser(db, req);
      res.json({ events: db.listAiEvents(req.params.projectId, 100) });
    });
  });

  app.post("/api/projects/:projectId/tasks/:identifier/run", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      const project = db.getProject(req.params.projectId);
      const body = req.body as { adapter?: string; command?: string };
      const result = await runTask(db, {
        cwd: project.cwd,
        taskIdentifier: req.params.identifier,
        ...(body.adapter ? { adapter: assertAdapterType(body.adapter) } : {}),
        ...(body.command ? { command: body.command } : {}),
      });
      res.json(result.run);
    });
  });

  app.post("/api/projects/:projectId/tasks/:identifier/gates", async (req, res) => {
    await withDbAsync(dbPath, async (db) => {
      const project = db.getProject(req.params.projectId);
      const result = await runGates(db, project.cwd, req.params.identifier);
      res.json(result);
    });
  });

  app.post("/api/projects/:projectId/tasks/:identifier/evaluate", (req, res) => {
    withDb(dbPath, (db) => {
      const project = db.getProject(req.params.projectId);
      const result = evaluateTask(db, project.cwd, req.params.identifier);
      res.json(result);
    });
  });

  app.post("/api/projects/:projectId/memory/sync", (req, res) => {
    withDb(dbPath, (db) => {
      const project = db.getProject(req.params.projectId);
      const result = syncMemory(db, project.cwd);
      res.json({ learnings: result });
    });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : String(err);
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    res.status(statusCode).json({ error: message });
  });

  const httpServer = await new Promise<import("node:http").Server>((resolvePromise) => {
    const server = app.listen(port, host, () => resolvePromise(server));
  });

  return {
    url: `http://${host}:${port}`,
    close: () =>
      new Promise((resolvePromise, reject) => {
        httpServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolvePromise();
        });
      }),
  };
}

function withDb<T>(dbPath: string, fn: (db: ChavessDb) => T): T {
  const db = new ChavessDb(dbPath);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

async function withDbAsync<T>(dbPath: string, fn: (db: ChavessDb) => Promise<T>): Promise<T> {
  const db = new ChavessDb(dbPath);
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : "";
const modulePath = fileURLToPath(import.meta.url);

if (entryPath === modulePath) {
  const portArg = process.env.PORT ? Number(process.env.PORT) : DEFAULT_DAEMON_PORT;
  void startServer({
    cwd: process.env.CHAVESS_CWD ?? process.cwd(),
    host: process.env.HOST ?? "127.0.0.1",
    port: portArg,
  }).then((server) => {
    console.log(`Chavess daemon listening at ${server.url}`);
  });
}
