"use strict";

import {
    parentPort,
    workerData,
} from "node:worker_threads";

import {
    generateScalableCoveragePortfolio,
} from "./scalablePortfolioEngine.js";

try {
    const games =
        generateScalableCoveragePortfolio(
            workerData.lotteryKey,
            workerData.amount,
        );

    parentPort.postMessage({
        ok: true,
        games,
    });
} catch (error) {
    parentPort.postMessage({
        ok: false,
        error: error.message,
    });
}