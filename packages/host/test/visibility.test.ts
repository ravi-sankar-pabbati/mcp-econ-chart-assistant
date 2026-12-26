import { describe, expect, it } from "vitest";
import { canAppCall, modelTools } from "../src/shared/visibility.js";

const tools = [
  { name: "model_only", _meta: { ui: { visibility: ["model"] } } },
  { name: "app_only", _meta: { ui: { visibility: ["app"] } } },
  { name: "both", _meta: { ui: { visibility: ["model", "app"] } } },
  { name: "unspecified" },
];

describe("tool visibility", () => {
  it("never offers app-only tools to the model", () => {
    expect(modelTools(tools).map((tool) => tool.name)).toEqual(["model_only", "both", "unspecified"]);
  });

  it("lets an app call only tools whose visibility includes app", () => {
    expect(tools.filter((tool) => canAppCall(tools, tool.name)).map((tool) => tool.name)).toEqual([
      "app_only",
      "both",
      "unspecified",
    ]);
    expect(canAppCall(tools, "missing")).toBe(false);
  });
});
