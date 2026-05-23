#!/usr/bin/env node
import {
  ensureStateShape,
  fetchPrice,
  formatAlertText,
  formatAlertXml,
  loadState,
  nowIso,
  relationFor,
  saveState,
  sendManager,
  sendTelegram
} from "./lib.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const healthcheck = args.includes("--healthcheck");

export const runCheck = async ({ dryRun = false, healthcheck = false } = {}) => {
  const state = ensureStateShape(loadState());
  const alerts = state.alerts.filter((alert) => alert.enabled !== false);
  const now = nowIso();
  const results = [];

  for (const alert of alerts) {
    const runtime = state.runtime[alert.id] || {};
    try {
      const quote = await fetchPrice(alert);
      const relation = relationFor(quote.price, alert);
      const previousRelation = runtime.lastRelation || null;
      const triggered =
        relation === "above" && (previousRelation === null || previousRelation !== "above");

      state.runtime[alert.id] = {
        ...runtime,
        lastCheckedAt: now,
        lastPrice: quote.price,
        lastRelation: relation,
        lastError: null,
        lastProvider: quote.provider
      };

      if (triggered) {
        const text = formatAlertText({
          alert,
          price: quote.price,
          previousRelation,
          now
        });
        const xml = formatAlertXml({ alert, price: quote.price, now });
        if (!dryRun && !healthcheck) {
          sendTelegram(text);
          sendManager(xml);
          state.runtime[alert.id].lastAlertAt = now;
        }
      }

      results.push({
        id: alert.id,
        symbol: alert.symbol,
        threshold: alert.threshold,
        direction: alert.direction,
        price: quote.price,
        relation,
        previousRelation,
        triggered
      });
    } catch (error) {
      state.runtime[alert.id] = {
        ...runtime,
        lastCheckedAt: now,
        lastError: String(error)
      };
      results.push({
        id: alert.id,
        symbol: alert.symbol,
        error: String(error)
      });
    }
  }

  saveState(state);

  if (healthcheck) {
    const failed = results.find((r) => r.error);
    if (failed) {
      console.error(failed.error);
      process.exit(1);
    }
    console.log(`stocks ok (${results.length} alerts)`);
    return;
  }

  console.log(JSON.stringify({ checkedAt: now, dryRun, results }, null, 2));
};

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  await runCheck({ dryRun, healthcheck });
}
