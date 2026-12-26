type ToolLike = { name: string; _meta?: Record<string, unknown> };

/** A tool without `_meta.ui.visibility` is visible to both the model and apps. */
function isVisibleTo(tool: ToolLike, audience: "model" | "app"): boolean {
  const visibility = (tool._meta?.ui as { visibility?: string[] } | undefined)?.visibility;
  return visibility?.includes(audience) ?? true;
}

/** The only tools the LLM is told about, or may call. */
export function modelTools<T extends ToolLike>(tools: T[]): T[] {
  return tools.filter((tool) => isVisibleTo(tool, "model"));
}

/** Whether an app iframe may call this tool. Unknown tools are refused. */
export function canAppCall(tools: ToolLike[], name: string): boolean {
  const tool = tools.find((candidate) => candidate.name === name);
  return tool !== undefined && isVisibleTo(tool, "app");
}
