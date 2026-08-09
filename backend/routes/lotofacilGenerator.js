"use strict";

import express from "express";

import {
  generateCurrentLotofacilGame,
} from "../services/lotofacilGeneratorService.js";

const router =
  express.Router();

router.get(
  "/lotofacil/generate",
  async (_request, response, next) => {
    try {
      const result =
        await generateCurrentLotofacilGame();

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
