import { describe, expect, it } from "vitest";
import { classifyCommandRisk } from "./safety.js";

describe("classifyCommandRisk", () => {
  it("allows known verification commands", () => {
    expect(classifyCommandRisk("pnpm test").level).toBe("safe");
    expect(classifyCommandRisk("npm run typecheck").level).toBe("safe");
  });

  it("requires approval for dependency and git mutations", () => {
    expect(classifyCommandRisk("pnpm add lodash").level).toBe("approval_required");
    expect(classifyCommandRisk("git push origin main").level).toBe("approval_required");
  });

  it("blocks destructive commands", () => {
    expect(classifyCommandRisk("rm -rf .").level).toBe("blocked");
    expect(classifyCommandRisk("git reset --hard HEAD").level).toBe("blocked");
  });
});
