import { describe, expect, it } from "vitest";
import {
  assertAdapterType,
  assertAgentRole,
  formatIdentifier,
  isTaskStatus,
  slugify,
} from "./index.js";

describe("shared contracts", () => {
  it("formats stable mission and task identifiers", () => {
    expect(formatIdentifier("MISSION", 1)).toBe("MISSION-001");
    expect(formatIdentifier("TASK", 42)).toBe("TASK-042");
  });

  it("validates public enum values", () => {
    expect(assertAgentRole("planner")).toBe("planner");
    expect(assertAdapterType("process")).toBe("process");
    expect(isTaskStatus("done")).toBe(true);
    expect(isTaskStatus("waiting")).toBe(false);
  });

  it("creates stable slugs", () => {
    expect(slugify("Harness Engineering: MVP!")).toBe("harness-engineering-mvp");
  });
});
