import assert from "node:assert/strict";
import { test } from "node:test";
import { mayAutoCallPrice, mayAutoCallTool, priceSatsForTool } from "./priceSignals.ts";
import type { PricingModelResult } from "./standardTools.ts";

const model: PricingModelResult = {
  status: "ok",
  tools: [
    { tool_id: "a", tool_name: "foliosteward_list_playbooks", price_sats: 0, category: "free", intent: "", priced: true },
    { tool_id: "b", tool_name: "foliosteward_list_properties", price_sats: 5, category: "read", intent: "", priced: true },
    { tool_id: "c", tool_name: "foliosteward_check_price", price_sats: 1, category: "free", intent: "", priced: true },
  ],
};

test("free and 1-sat fares may be called automatically", () => {
  assert.equal(mayAutoCallPrice(0), true);
  assert.equal(mayAutoCallPrice(1), true);
  assert.equal(mayAutoCallPrice(5), false);
  assert.equal(mayAutoCallPrice(null), false);
});

test("a missing price list treats every tool as priced", () => {
  assert.equal(priceSatsForTool(null, "list_properties"), null);
  assert.equal(mayAutoCallTool(undefined, "list_properties"), false);
  assert.equal(mayAutoCallTool({ status: "error" }, "list_playbooks"), false);
});

test("tool names match with or without the operator slug", () => {
  assert.equal(priceSatsForTool(model, "list_playbooks"), 0);
  assert.equal(priceSatsForTool(model, "foliosteward_list_properties"), 5);
  assert.equal(mayAutoCallTool(model, "list_playbooks"), true);
  assert.equal(mayAutoCallTool(model, "list_properties"), false);
  assert.equal(mayAutoCallTool(model, "check_price"), true);
  assert.equal(mayAutoCallTool(model, "get_property"), false);
});
