#!/usr/bin/env node
import { runCheck } from "./check.mjs";

const pollSec = Math.max(15, Number.parseInt(process.env.STOCK_ALERT_POLL_SEC || "60", 10) || 60);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

while (true) {
  try {
    await runCheck();
  } catch (error) {
    console.error(String(error));
  }
  await sleep(pollSec * 1000);
}
