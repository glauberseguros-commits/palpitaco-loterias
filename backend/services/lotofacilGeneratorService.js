"use strict";

import {
  getAdminFirestore,
} from "../repositories/lotteryResultRepository.js";

import {
  generateLotofacilAnalyticalGame,
  LOTOFACIL_ANALYTICAL_STRATEGY,
} from "../engines/lotofacilAnalyticalRankingEngine.js";

const LOTTERY_KEY = "lotofacil";
const EXPECTED_DRAW_SIZE = 15;

function normalizeNumbers(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return Array.from(
    new Set(
      values
        .map(Number)
        .filter(
          (number) =>
            Number.isInteger(number) &&
            number >= 1 &&
            number <= 25,
        ),
    ),
  ).sort(
    (first, second) =>
      first - second,
  );
}

async function loadLotofacilHistory() {
  const database =
    getAdminFirestore();

  const snapshot =
    await database
      .collection("lottery_results")
      .where(
        "lotteryKey",
        "==",
        LOTTERY_KEY,
      )
      .get();

  const history =
    snapshot.docs
      .map(
        (document) => {
          const data =
            document.data() || {};

          return {
            contest:
              Number(data.contest),

            drawDate:
              String(
                data.drawDate || "",
              ),

            numbers:
              normalizeNumbers(
                data.numbers,
              ),
          };
        },
      )
      .filter(
        (result) =>
          Number.isInteger(
            result.contest,
          ) &&
          result.contest > 0 &&
          result.numbers.length ===
            EXPECTED_DRAW_SIZE,
      )
      .sort(
        (first, second) =>
          first.contest -
          second.contest,
      );

  if (history.length === 0) {
    throw new Error(
      "Histórico oficial da Lotofácil vazio.",
    );
  }

  return history;
}

export async function generateCurrentLotofacilGame() {
  const history =
    await loadLotofacilHistory();

  const game =
    generateLotofacilAnalyticalGame(
      history,
    );

  if (
    !Array.isArray(game) ||
    game.length !== EXPECTED_DRAW_SIZE
  ) {
    throw new Error(
      "Motor analítico retornou jogo inválido.",
    );
  }

  return {
    lotteryKey:
      LOTTERY_KEY,

    game,

    history: {
      contests:
        history.length,

      firstContest:
        history[0].contest,

      lastContest:
        history.at(-1).contest,
    },

    strategy: {
      contract:
        LOTOFACIL_ANALYTICAL_STRATEGY
          .contract,

      objective:
        LOTOFACIL_ANALYTICAL_STRATEGY
          .objective,

      layers:
        LOTOFACIL_ANALYTICAL_STRATEGY
          .layers,

      combinationMethod:
        LOTOFACIL_ANALYTICAL_STRATEGY
          .combinationMethod,

      randomSelection:
        false,

      diversityRule:
        false,

      repetitionPenalty:
        false,
    },
  };
}
