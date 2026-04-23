import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";
import { startChavessMcpHttpServer } from "./index.js";

describe("Chavess MCP HTTP transport", () => {
  it("serves MCP over HTTP for authenticated agent clients", async () => {
    const dir = mkdtempSync(join(tmpdir(), "chavess-mcp-http-"));
    const apiKey = "test-secret";
    const started = await startChavessMcpHttpServer({
      dbPath: join(dir, "test.db"),
      host: "127.0.0.1",
      port: 0,
      path: "/mcp",
      apiKey,
      jsonResponse: true,
    });

    try {
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({
          name: "fixture-http-project",
          scripts: {
            test: "node -e \"process.exit(0)\"",
          },
        }),
      );

      const unauthorized = await fetch(started.url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
        signal: AbortSignal.timeout(3_000),
        body: JSON.stringify(createInitializeRequest(1)),
      });
      expect(unauthorized.status).toBe(401);

      const initialize = await fetch(started.url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        signal: AbortSignal.timeout(3_000),
        body: JSON.stringify(createInitializeRequest(1)),
      });
      expect(initialize.status).toBe(200);
      const sessionId = initialize.headers.get("mcp-session-id");
      expect(sessionId).toBeTruthy();

      const initializePayload = await initialize.json();
      expect(initializePayload.result.serverInfo.name).toBe("chavess-mcp");

      const initialized = await fetch(started.url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "mcp-session-id": sessionId!,
        },
        signal: AbortSignal.timeout(3_000),
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "notifications/initialized",
        }),
      });
      expect(initialized.status).toBe(202);

      const toolsList = await fetch(started.url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "mcp-session-id": sessionId!,
        },
        signal: AbortSignal.timeout(3_000),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
        }),
      });
      expect(toolsList.status).toBe(200);
      const toolsPayload = await toolsList.json();
      const toolNames = (toolsPayload.result.tools as Array<{ name: string }>).map((tool) => tool.name);
      expect(toolNames).toContain("project_audit");

      const toolCall = await fetch(started.url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "mcp-session-id": sessionId!,
          "x-api-key": apiKey,
        },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "project_init",
            arguments: {
              cwd: dir,
              name: "Fixture HTTP Project",
            },
          },
        }),
      });
      expect(toolCall.status).toBe(200);
      const toolPayload = await toolCall.json();
      expect(toolPayload.result.structuredContent.project.name).toBe("Fixture HTTP Project");
      expect(existsSync(join(dir, ".chavess", "AGENTS.md"))).toBe(true);
    } finally {
      await Promise.race([
        started.close(),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("Timed out while closing the MCP HTTP server")), 3_000);
        }),
      ]);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 15_000);
});

function createInitializeRequest(id: number): Record<string, unknown> {
  return {
    jsonrpc: "2.0",
    id,
    method: "initialize",
    params: {
      protocolVersion: LATEST_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: {
        name: "vitest",
        version: "1.0.0",
      },
    },
  };
}
