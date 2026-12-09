import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

/** A tool-selected worker stays on the parent's provider and inside its session scope. */
export function spawnModels(ctx: ExtensionContext) {
  const models = ctx.scopedModels.length
    ? ctx.scopedModels.map(({ model }) => model)
    : ctx.modelRegistry.getAvailable();
  return models.filter((model) => model.provider === ctx.model?.provider);
}
