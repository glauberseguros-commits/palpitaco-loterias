import fs from "node:fs";
import { spawnSync } from "node:child_process";

import {
  LOTTERY_KEYS,
  getLotteryDefinition,
} from "../domain/lotteryCatalog.js";

import {
  fetchLatestCaixaResult,
} from "../services/caixaLotteryClient.js";

import {
  getLatestOfficialResult,
} from "../services/officialResultsService.js";

const project = "palpitaco-loterias-app";

if (
  process.env.FIREBASE_PROJECT_ID !== project ||
  process.env.FIRESTORE_EMULATOR_HOST
) {
  throw new Error("Invalid production environment.");
}

fs.mkdirSync("tmp", { recursive: true });
fs.accessSync("tmp", fs.constants.W_OK);

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function fetchLatestWithRetry(lottery) {
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fetchLatestCaixaResult(lottery);
    } catch (error) {
      lastError = error;

      if (attempt < 3) {
        await sleep(1500 * attempt);
      }
    }
  }

  throw lastError;
}

const failures = [];

for (const key of LOTTERY_KEYS) {
  try {
    const lottery = getLotteryDefinition(key);

    const stored =
      await getLatestOfficialResult(key);

    const official =
      await fetchLatestWithRetry(lottery);

    const current = Number(stored?.contest);
    const latest = Number(official?.numero);

    if (
      !Number.isInteger(current) ||
      !Number.isInteger(latest) ||
      current < 1 ||
      latest < current
    ) {
      throw new Error(`Invalid contest range: ${key}`);
    }

    if (current === latest) {
      console.log(
        `[UP_TO_DATE] ${key} contest=${current}`
      );
      continue;
    }

    console.log(
      `[SYNC] ${key} start=${current + 1} end=${latest}`
    );

    const execution = spawnSync(
      process.execPath,
      [
        "backend/scripts/importCaixaHistory.js",
        `--lottery=${key}`,
        `--start=${current + 1}`,
        `--end=${latest}`,
        "--batch-size=100",
        "--delay-ms=300",
        "--retries=5",
        "--write"
      ],
      { stdio: "inherit" }
    );

    if (execution.error || execution.status !== 0) {
      throw new Error(`Import failed: ${key}`);
    }

    const confirmed =
      await getLatestOfficialResult(key);

    if (Number(confirmed?.contest) < latest) {
      throw new Error(`Incomplete synchronization: ${key}`);
    }

    console.log(
      `[SYNC_OK] ${key} contest=${confirmed.contest}`
    );

  } catch (error) {
    failures.push(key);

    console.error(
      `[SYNC_ERROR] ${key}`,
      error.message
    );
  }
}

if (failures.length > 0) {
  console.error("[FAILED]", failures.join(", "));
  process.exitCode = 1;
} else {
  console.log(
    "[SUCCESS] All official results synchronized."
  );
}