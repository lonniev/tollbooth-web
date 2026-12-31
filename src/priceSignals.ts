/**
 * Price signals for operator front ends.
 *
 * Free tools and 1-sat tools may be called automatically. A priced tool is
 * called only when the person asks. An unread or unknown price counts as
 * priced, so a missing price list never spends sats on load.
 */

import type { PricingModelResult, ToolPrice } from "./standardTools.ts";

/** True when a published fare is free or 1 sat. Unknown is not cheap. */
export function mayAutoCallPrice(sats: number | null | undefined): boolean {
  return sats === 0 || sats === 1;
}

function namesOf(tool: ToolPrice): string[] {
  const full = String(tool.tool_name || "");
  const short = full.includes("_") ? full.slice(full.indexOf("_") + 1) : full;
  return [full, short, String(tool.tool_id || "")].filter(Boolean);
}

/** Published api_sats for one tool, or null when the list does not say. */
export function priceSatsForTool(
  model: PricingModelResult | null | undefined,
  toolName: string,
): number | null {
  if (!model || model.status === "error" || !Array.isArray(model.tools)) return null;
  const wanted = (toolName || "").trim();
  if (!wanted) return null;
  const hit = model.tools.find((tool) => namesOf(tool).includes(wanted) || namesOf(tool).some((name) => name.endsWith(`_${wanted}`)));
  if (!hit || hit.priced === false) return null;
  return typeof hit.price_sats === "number" ? hit.price_sats : null;
}

/** True when this tool may be called on load or refresh. */
export function mayAutoCallTool(
  model: PricingModelResult | null | undefined,
  toolName: string,
): boolean {
  return mayAutoCallPrice(priceSatsForTool(model, toolName));
}
