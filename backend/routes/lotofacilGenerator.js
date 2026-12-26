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
