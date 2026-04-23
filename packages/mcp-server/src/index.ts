import { randomUUID, timingSafeEqual } from "node:crypto";
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { fileURLToPath } from "node:url";
import {
  McpServer,
  ResourceTemplate,
  StdioServerTransport,
  WebStandardStreamableHTTPServerTransport,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  type CallToolResult,
  type Root,
} from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import {
  auditProjectAction,
  classifyCliInvocation,
  createMissionAction,
  createRuntime,
  createTaskAction,
  evaluateTaskAction,
  getProjectDashboard,
  initializeProject,
  invokeChavessCli,
  listMissionsAction,
  listRegisteredProjects,
  listTasksAction,
  listWorkspaceRoots,
  parseAdapterType,
  parseAgentRole,
  planTasksAction,
  readProjectContractDocument,
  resolveProjectResourceList,
  runGatesAction,
  runTaskAction,
  syncMemoryAction,
  type ChavessMcpRuntime,
} from "./core.js";

export interface CreateChavessMcpServerOptions {
  dbPath?: string;
  repoRoot?: string;
}

export interface StartChavessMcpHttpServerOptions extends CreateChavessMcpServerOptions {
  host?: string;
  port?: number;
  path?: string;
  apiKey?: string;
  stateless?: boolean;
  jsonResponse?: boolean;
  allowedHosts?: string[];
}

export interface StartedChavessMcpHttpServer {
  url: string;
  close: () => Promise<void>;
}

export const DEFAULT_MCP_HTTP_HOST = "127.0.0.1";
export const DEFAULT_MCP_HTTP_PORT = 4310;
export const DEFAULT_MCP_HTTP_PATH = "/mcp";

export function createChavessMcpServer(options: CreateChavessMcpServerOptions = {}): {
  server: McpServer;
  runtime: ChavessMcpRuntime;
} {
  const runtime = createRuntime(options);
  const server = new McpServer(
    { name: "chavess-mcp", version: "0.1.0" },
    {
      instructions:
        "Chavess MCP exposes the local Harness Engineering control plane. Prefer the structured project_*, mission_*, task_* and memory_* tools over chavess_cli. Audit a project before mutating it. Pass cwd or projectId when multiple projects are available. After task_run, prefer task_gates and then task_evaluate. Use chavess_cli only for supported CLI flows not covered by the structured tools.",
    },
  );

  server.registerTool(
    "list_registered_projects",
    {
      title: "List Registered Projects",
      description: "List Chavess projects already registered in the shared SQLite store.",
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (): Promise<CallToolResult> => okResult({ projects: listRegisteredProjects(runtime) }, "Registered projects"),
  );

  server.registerTool(
    "list_workspace_roots",
    {
      title: "List Workspace Roots",
      description: "List MCP client workspace roots when available.",
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (): Promise<CallToolResult> => okResult({ roots: listWorkspaceRoots(await getRootsSafe(server)) }, "Workspace roots"),
  );

  server.registerTool(
    "project_audit",
    {
      title: "Audit Project",
      description: "Audit an existing project for Chavess adoption or inspect a registered project.",
      inputSchema: projectLocatorSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          auditProjectAction(runtime, args, await getRootsSafe(server)),
          "Project audit completed",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "project_init",
    {
      title: "Initialize Project",
      description: "Create or refresh the .chavess contract and register the project in SQLite.",
      inputSchema: projectLocatorSchema.extend({
        name: z.string().min(1).optional(),
        description: z.string().min(1).optional(),
        force: z.boolean().optional(),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          initializeProject(runtime, args, await getRootsSafe(server)),
          "Project initialized",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "project_dashboard",
    {
      title: "Project Dashboard",
      description: "Return the Chavess dashboard state for a registered project.",
      inputSchema: projectLocatorSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { dashboard: getProjectDashboard(runtime, args, await getRootsSafe(server)) },
          "Project dashboard",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "mission_list",
    {
      title: "List Missions",
      description: "List missions for a registered project.",
      inputSchema: projectLocatorSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult({ missions: listMissionsAction(runtime, args, await getRootsSafe(server)) }, "Missions");
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "mission_create",
    {
      title: "Create Mission",
      description: "Create a new mission with a Definition of Done path in the .chavess contract.",
      inputSchema: projectLocatorSchema.extend({
        title: z.string().min(1),
        objective: z.string().min(1),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { mission: createMissionAction(runtime, args, await getRootsSafe(server)) },
          "Mission created",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_list",
    {
      title: "List Tasks",
      description: "List tasks for a registered project.",
      inputSchema: projectLocatorSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
      },
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult({ tasks: listTasksAction(runtime, args, await getRootsSafe(server)) }, "Tasks");
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_create",
    {
      title: "Create Task",
      description: "Create a task for the project or for a specific mission.",
      inputSchema: projectLocatorSchema.extend({
        title: z.string().min(1),
        missionIdentifier: z.string().optional(),
        assigneeRole: z.enum(["planner", "generator", "evaluator", "fix", "review"]).optional(),
        body: z.string().optional(),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          {
            task: createTaskAction(
              runtime,
              {
                ...args,
                ...(args.assigneeRole ? { assigneeRole: parseAgentRole(args.assigneeRole) } : {}),
              },
              await getRootsSafe(server),
            ),
          },
          "Task created",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_plan",
    {
      title: "Plan Tasks",
      description: "Generate the first atomic task for a mission when no tasks exist yet.",
      inputSchema: projectLocatorSchema.extend({
        missionIdentifier: z.string().optional(),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { tasks: planTasksAction(runtime, args, await getRootsSafe(server)) },
          "Planned tasks",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_run",
    {
      title: "Run Task",
      description: "Checkout and execute a task through a local adapter.",
      inputSchema: projectLocatorSchema.extend({
        taskIdentifier: z.string().min(1),
        adapter: z.enum(["process", "codex_local", "claude_local", "opencode_local"]).optional(),
        agentRole: z.enum(["planner", "generator", "evaluator", "fix", "review"]).optional(),
        command: z.string().optional(),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          {
            result: await runTaskAction(
              runtime,
              {
                ...args,
                ...(args.adapter ? { adapter: parseAdapterType(args.adapter) } : {}),
                ...(args.agentRole ? { agentRole: parseAgentRole(args.agentRole) } : {}),
              },
              await getRootsSafe(server),
            ),
          },
          "Task run completed",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_gates",
    {
      title: "Run Gates",
      description: "Run configured quality gates for a project or task.",
      inputSchema: projectLocatorSchema.extend({
        taskIdentifier: z.string().optional(),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { result: await runGatesAction(runtime, args, await getRootsSafe(server)) },
          "Quality gates completed",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "task_evaluate",
    {
      title: "Evaluate Task",
      description: "Evaluate latest task gate results and mark the task done or blocked.",
      inputSchema: projectLocatorSchema.extend({
        taskIdentifier: z.string().min(1),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { result: evaluateTaskAction(runtime, args, await getRootsSafe(server)) },
          "Task evaluation completed",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "memory_sync",
    {
      title: "Sync Memory",
      description: "Index LEARNINGS and project memory files into SQLite.",
      inputSchema: projectLocatorSchema,
    },
    async (args): Promise<CallToolResult> => {
      try {
        return okResult(
          { learnings: syncMemoryAction(runtime, args, await getRootsSafe(server)) },
          "Project memory synced",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "chavess_cli",
    {
      title: "Invoke Chavess CLI",
      description:
        "Invoke a safe allow-listed Chavess CLI command. Use this only when a structured MCP tool does not cover the needed command.",
      inputSchema: projectLocatorSchema.extend({
        argv: z.array(z.string().min(1)).min(1),
      }),
    },
    async (args): Promise<CallToolResult> => {
      try {
        classifyCliInvocation(args.argv);
        return okResult(
          { result: await invokeChavessCli(runtime, args, args.argv, await getRootsSafe(server)) },
          "Chavess CLI command finished",
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerResource(
    "projects",
    "chavess://projects",
    {
      title: "Registered Projects",
      description: "JSON list of registered Chavess projects.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify({ projects: listRegisteredProjects(runtime) }, null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    "project-dashboard",
    new ResourceTemplate("chavess://project/{projectId}/dashboard", {
      list: async () => ({
        resources: resolveProjectResourceList(runtime)
          .filter((resource) => resource.uri.endsWith("/dashboard"))
          .map((resource) => ({
            uri: resource.uri,
            name: resource.name,
          })),
      }),
    }),
    {
      title: "Project Dashboard",
      description: "Dashboard snapshot for a registered project.",
      mimeType: "application/json",
    },
    async (uri, { projectId }) => {
      const resolvedProjectId = requireTemplateValue(projectId, "projectId");
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ dashboard: getProjectDashboard(runtime, { projectId: resolvedProjectId }) }, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "project-contract",
    new ResourceTemplate("chavess://project/{projectId}/contract/{doc}", {
      list: async () => ({
        resources: resolveProjectResourceList(runtime).map((resource) => ({
          uri: resource.uri,
          name: resource.name,
        })),
      }),
    }),
    {
      title: "Project Contract Document",
      description: "Contract files from the .chavess directory (AGENTS, progress, learnings).",
      mimeType: "text/markdown",
    },
    async (uri, { projectId, doc }) => {
      const resolvedProjectId = requireTemplateValue(projectId, "projectId");
      const parsedDoc = parseContractDoc(requireTemplateValue(doc, "doc"));
      const document = readProjectContractDocument(runtime, { projectId: resolvedProjectId }, parsedDoc);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: document.text,
          },
        ],
      };
    },
  );

  server.registerPrompt(
    "bootstrap_project",
    {
      title: "Bootstrap Project Into Chavess",
      description: "Guide an agent through auditing and initializing a project under Harness Engineering.",
      argsSchema: projectLocatorSchema,
    },
    ({ cwd, projectId }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text:
              `Bootstrap this project into Chavess.\n` +
              `Project locator: ${projectId ?? cwd ?? "(use the single workspace root if available)"}\n\n` +
              `Preferred workflow:\n` +
              `1. Call project_audit.\n` +
              `2. If .chavess is missing, call project_init.\n` +
              `3. Inspect project_dashboard and mission_list.\n` +
              `4. Create a mission if none exists.\n` +
              `5. Plan the first atomic task with task_plan.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "execute_task_workflow",
    {
      title: "Execute Task Workflow",
      description: "Guide an agent through running a task end to end with Chavess tools.",
      argsSchema: projectLocatorSchema.extend({
        taskIdentifier: z.string().min(1),
      }),
    },
    ({ cwd, projectId, taskIdentifier }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text:
              `Execute ${taskIdentifier} with Chavess.\n` +
              `Project locator: ${projectId ?? cwd ?? "(use the single workspace root if available)"}\n\n` +
              `Preferred workflow:\n` +
              `1. Read project_dashboard and the contract resources.\n` +
              `2. Confirm the task exists with task_list.\n` +
              `3. Call task_run.\n` +
              `4. Call task_gates.\n` +
              `5. Call task_evaluate.\n` +
              `6. If patterns emerged, call memory_sync.`,
          },
        },
      ],
    }),
  );

  return { server, runtime };
}

export async function startChavessMcpServer(options: CreateChavessMcpServerOptions = {}): Promise<McpServer> {
  const { server } = createChavessMcpServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return server;
}

export async function startChavessMcpHttpServer(
  options: StartChavessMcpHttpServerOptions = {},
): Promise<StartedChavessMcpHttpServer> {
  const host = options.host ?? DEFAULT_MCP_HTTP_HOST;
  const port = options.port ?? DEFAULT_MCP_HTTP_PORT;
  const path = normalizeHttpPath(options.path);
  const apiKey = options.apiKey?.trim() || undefined;
  const allowedHosts = resolveAllowedHosts(host, options.allowedHosts);
  const sessions = new Map<string, HttpSession>();
  const stateless = options.stateless ?? false;
  const jsonResponse = options.jsonResponse ?? stateless;
  const statelessSession = stateless
    ? await createHttpSession(options, sessions, {
        stateless: true,
        jsonResponse,
      })
    : undefined;

  const httpServer = createHttpServer(async (req, res) => {
    try {
      await handleHttpRequest(req, res, {
        options,
        host,
        port,
        path,
        apiKey,
        allowedHosts,
        sessions,
        statelessSession,
        jsonResponse,
      });
    } catch (error) {
      await sendJsonResponse(res, 500, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  await new Promise<void>((resolvePromise, rejectPromise) => {
    httpServer.once("error", rejectPromise);
    httpServer.listen(port, host, () => {
      httpServer.off("error", rejectPromise);
      resolvePromise();
    });
  });

  const address = httpServer.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to resolve the MCP HTTP server address.");
  }
  const addressInfo = address as AddressInfo;
  const baseUrl = `http://${formatHttpListenHost(host, addressInfo)}:${addressInfo.port}${path}`;

  return {
    url: baseUrl,
    close: async () => {
      for (const session of [...sessions.values()]) {
        await closeHttpSession(session, sessions);
      }
      if (statelessSession) {
        await closeHttpSession(statelessSession, sessions);
      }
      const closePromise = new Promise<void>((resolvePromise, rejectPromise) => {
        httpServer.close((error) => {
          if (error) {
            rejectPromise(error);
            return;
          }
          resolvePromise();
        });
      });
      httpServer.closeIdleConnections?.();
      httpServer.closeAllConnections?.();
      await closePromise;
    },
  };
}

function okResult(payload: Record<string, unknown>, heading: string): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: `${heading}\n\n${JSON.stringify(payload, null, 2)}`,
      },
    ],
    structuredContent: payload,
  };
}

function errorResult(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

async function getRootsSafe(server: McpServer): Promise<Root[]> {
  const capabilities = server.server.getClientCapabilities();
  if (!capabilities?.roots) {
    return [];
  }
  try {
    const result = await server.server.listRoots();
    return result.roots;
  } catch {
    return [];
  }
}

function parseContractDoc(value: string): "agents" | "progress" | "learnings" {
  if (value === "agents" || value === "progress" || value === "learnings") {
    return value;
  }
  throw new Error(`Unsupported contract document: ${value}`);
}

function requireTemplateValue(value: string | string[] | undefined, name: string): string {
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  if (Array.isArray(value) && value[0]?.trim()) {
    return value[0];
  }
  throw new Error(`Missing resource template value: ${name}`);
}

const projectLocatorSchema = z.object({
  cwd: z.string().min(1).optional().describe("Absolute project directory or workspace root."),
  projectId: z.string().min(1).optional().describe("Registered Chavess project id."),
});

interface HttpSession {
  id: string | null;
  server: McpServer;
  transport: WebStandardStreamableHTTPServerTransport;
}

interface HttpRequestContext {
  options: StartChavessMcpHttpServerOptions;
  host: string;
  port: number;
  path: string;
  apiKey?: string | undefined;
  allowedHosts?: string[] | undefined;
  sessions: Map<string, HttpSession>;
  statelessSession?: HttpSession | undefined;
  jsonResponse: boolean;
}

async function handleHttpRequest(req: IncomingMessage, res: ServerResponse, context: HttpRequestContext): Promise<void> {
  const requestUrl = new URL(req.url ?? "/", buildBaseUrl(req, context.host, context.port));

  if (requestUrl.pathname === "/health" || requestUrl.pathname === `${context.path}/health`) {
    await sendJsonResponse(res, 200, {
      ok: true,
      service: "chavess-mcp",
      transport: context.statelessSession ? "http-stateless" : "http",
      path: context.path,
    });
    return;
  }

  if (requestUrl.pathname !== context.path) {
    await sendJsonResponse(res, 404, {
      error: `Unknown MCP path: ${requestUrl.pathname}`,
    });
    return;
  }

  const request = toWebRequest(req, requestUrl);

  if (!isAuthorizedRequest(request, context.apiKey)) {
    await sendWebResponse(
      res,
      Response.json(
        {
          error: "Unauthorized",
        },
        {
          status: 401,
          headers: {
            "WWW-Authenticate": 'Bearer realm="chavess-mcp"',
          },
        },
      ),
    );
    return;
  }

  if (context.allowedHosts && context.allowedHosts.length > 0) {
    const hostValidation = hostHeaderValidationResponse(request, context.allowedHosts);
    if (hostValidation) {
      await sendWebResponse(res, hostValidation);
      return;
    }
  }

  if (context.statelessSession) {
    await sendWebResponse(res, await context.statelessSession.transport.handleRequest(request));
    return;
  }

  const sessionId = request.headers.get("mcp-session-id");
  if (sessionId) {
    const session = context.sessions.get(sessionId);
    if (!session) {
      await sendJsonResponse(res, 404, {
        error: "Session not found.",
      });
      return;
    }
    await sendWebResponse(res, await session.transport.handleRequest(request));
    return;
  }

  const session = await createHttpSession(context.options, context.sessions, {
    stateless: false,
    jsonResponse: context.jsonResponse,
  });
  try {
    const response = await session.transport.handleRequest(request);
    await sendWebResponse(res, response);
    if (!session.id) {
      await closeHttpSession(session, context.sessions);
    }
  } catch (error) {
    await closeHttpSession(session, context.sessions);
    throw error;
  }
}

async function createHttpSession(
  options: CreateChavessMcpServerOptions,
  sessions: Map<string, HttpSession>,
  config: {
    stateless: boolean;
    jsonResponse: boolean;
  },
): Promise<HttpSession> {
  const { server } = createChavessMcpServer(options);
  const session: HttpSession = {
    id: null,
    server,
    transport: undefined as unknown as WebStandardStreamableHTTPServerTransport,
  };
  const transportOptions: ConstructorParameters<typeof WebStandardStreamableHTTPServerTransport>[0] = {
    enableJsonResponse: config.jsonResponse,
    onsessioninitialized: (sessionId) => {
      session.id = sessionId;
      sessions.set(sessionId, session);
    },
    onsessionclosed: async (sessionId) => {
      const registered = sessions.get(sessionId);
      if (registered) {
        sessions.delete(sessionId);
        await registered.server.close();
      }
    },
  };
  if (!config.stateless) {
    transportOptions.sessionIdGenerator = () => randomUUID();
  }
  const transport = new WebStandardStreamableHTTPServerTransport(transportOptions);
  session.transport = transport;
  await server.connect(transport);
  return session;
}

async function closeHttpSession(session: HttpSession, sessions: Map<string, HttpSession>): Promise<void> {
  if (session.id) {
    sessions.delete(session.id);
  }
  await Promise.allSettled([session.transport.close(), session.server.close()]);
}

function toWebRequest(req: IncomingMessage, requestUrl: URL): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
      continue;
    }
    if (typeof value === "string") {
      headers.set(key, value);
    }
  }

  const method = req.method ?? "GET";
  const init: RequestInit & { duplex?: "half" } = {
    method,
    headers,
  };

  if (method !== "GET" && method !== "HEAD") {
    init.body = Readable.toWeb(req) as ReadableStream;
    init.duplex = "half";
  }

  return new Request(requestUrl, init);
}

async function sendWebResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  res.statusMessage = response.statusText;

  const setCookies = response.headers.getSetCookie?.() ?? [];
  if (setCookies.length > 0) {
    res.setHeader("set-cookie", setCookies);
  }

  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie" && setCookies.length > 0) {
      return;
    }
    res.setHeader(key, value);
  });

  if (!response.body) {
    const text = await response.text();
    res.end(text);
    return;
  }

  const body = Readable.fromWeb(response.body as unknown as NodeReadableStream);
  await new Promise<void>((resolvePromise, rejectPromise) => {
    body.once("error", rejectPromise);
    res.once("error", rejectPromise);
    res.once("finish", resolvePromise);
    body.pipe(res);
  });
}

async function sendJsonResponse(res: ServerResponse, status: number, payload: Record<string, unknown>): Promise<void> {
  await sendWebResponse(
    res,
    Response.json(payload, {
      status,
    }),
  );
}

function normalizeHttpPath(value: string | undefined): string {
  const raw = (value ?? DEFAULT_MCP_HTTP_PATH).trim();
  if (!raw) {
    return DEFAULT_MCP_HTTP_PATH;
  }
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function resolveAllowedHosts(host: string, configured: string[] | undefined): string[] | undefined {
  if (configured && configured.length > 0) {
    return configured;
  }
  if (host === "127.0.0.1" || host === "localhost" || host === "::1") {
    return localhostAllowedHostnames();
  }
  return undefined;
}

function buildBaseUrl(req: IncomingMessage, host: string, port: number): string {
  return `http://${req.headers.host ?? `${host}:${port}`}`;
}

function formatHttpListenHost(host: string, address: AddressInfo): string {
  if (host === "0.0.0.0") {
    return "127.0.0.1";
  }
  if (host === "::") {
    return "[::1]";
  }
  if (address.family === "IPv6" && !host.startsWith("[")) {
    return `[${host}]`;
  }
  return host;
}

function isAuthorizedRequest(request: Request, apiKey: string | undefined): boolean {
  if (!apiKey) {
    return true;
  }

  const bearer = request.headers.get("authorization");
  const headerToken = bearer?.startsWith("Bearer ") ? bearer.slice(7).trim() : undefined;
  const apiKeyHeader = request.headers.get("x-api-key")?.trim();
  return hasMatchingSecret(headerToken, apiKey) || hasMatchingSecret(apiKeyHeader, apiKey);
}

function hasMatchingSecret(candidate: string | undefined, expected: string): boolean {
  if (!candidate) {
    return false;
  }

  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  if (candidateBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return timingSafeEqual(candidateBuffer, expectedBuffer);
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : "";
const modulePath = fileURLToPath(import.meta.url);

if (entryPath === modulePath) {
  void startChavessMcpServer().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
