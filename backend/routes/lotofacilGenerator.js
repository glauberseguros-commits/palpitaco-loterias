"use strict";

import express from "express";

import {
  generateCurrentLotofacilGames,
} from "../services/lotofacilGeneratorService.js";

const router =
  express.Router();

router.get(
  "/lotofacil/generate",
  async (
    request,
    response,
    next,
  ) => {
    try {
      const amount =
        request.query.amount ===
          undefined
          ? 1
          : Number(
              request.query.amount,
            );

      if (
        !Number.isInteger(amount) ||
        amount < 1 ||
        amount > 5000
      ) {
        return response
          .status(400)
          .json({
            ok: false,

            error: {
              code:
                "INVALID_AMOUNT",

              message:
                "Quantidade deve estar entre 1 e 5000.",
            },
          });
      }

      const result =
        await generateCurrentLotofacilGames(
          amount,
        );

      return response.json({
        ok: true,

        readOnly: true,

        generatedBy:
          "analytical_engine",

        ...result,
      });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;



import {
    generateCoveragePortfolio,
    COVERAGE_ENGINE,
} from "../engines/universal/portfolioCoverageEngine.js";

import {
    getLotteryPrizeRules,
} from "../domain/lotteryPrizeRules.js";


import {
    generateScalableCoveragePortfolioAsync,
    MAXIMUM_PORTFOLIO_GAMES,
} from "../engines/universal/scalablePortfolioEngine.js";

const COVERAGE_MODALITIES = new Set([
    "lotofacil",
    "mega-sena",
    "quina",
    "lotomania",
]);

router.get(
    "/coverage/:lotteryKey/generate",
    async (request, response, next) => {
        const controller = new AbortController();

        const onClose = () => {
            if (!response.writableEnded) {
                controller.abort();
            }
        };

        response.once("close", onClose);

        try {
            const lotteryKey = request.params.lotteryKey;

            if (!COVERAGE_MODALITIES.has(lotteryKey)) {
                return response.status(400).json({
                    ok: false,
                    code: "INVALID_LOTTERY",
                    error: "Modalidade invalida.",
                });
            }

            const raw = request.query.amount;

            const amount =
                raw === undefined
                    ? 1
                    : (
                        typeof raw === "string" &&
                        /^[1-9]\d{0,3}$/.test(raw)
                            ? Number(raw)
                            : NaN
                    );

            if (
                !Number.isInteger(amount) ||
                amount < 1 ||
                amount > MAXIMUM_PORTFOLIO_GAMES
            ) {
                return response.status(400).json({
                    ok: false,
                    code: "INVALID_AMOUNT",
                    error: "Quantidade deve estar entre 1 e 5000.",
                });
            }

            const rules = getLotteryPrizeRules(
                lotteryKey,
            );

            const games =
                await generateScalableCoveragePortfolioAsync(
                    lotteryKey,
                    amount,
                    {
                        signal: controller.signal,
                    },
                );

            if (response.destroyed) return;

            response.set(
                "Cache-Control",
                "no-store, max-age=0",
            );

            return response.json({
                ok: true,
                readOnly: true,
                generatedBy: "coverage_engine",
                lotteryKey,
                amount,
                betSize: rules.betSize,
                strategy: {
                    ...COVERAGE_ENGINE,
                    version: "1.1",
                    maximumGames: 5000,
                    scalable: true,
                },
                games,
            });
        } catch (error) {
            if (response.destroyed) return;

            if (
                error.code === "COVERAGE_BUSY" ||
                error.code === "COVERAGE_TIMEOUT"
            ) {
                return response.status(503).json({
                    ok: false,
                    code: error.code,
                    error: error.message,
                });
            }

            return next(error);
        } finally {
            response.removeListener(
                "close",
                onClose,
            );
        }
    },
);

