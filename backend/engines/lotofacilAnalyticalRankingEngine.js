"use strict";

/*
 * PALPITACO LOTERIAS
 * LOTOFÁCIL — ANALYTICAL RANKING ENGINE
 *
 * Estratégia baseline validada em:
 * 3.453 concursos walk-forward
 * 255 combinações de camadas
 *
 * Melhor estratégia:
 *
 * historicalFrequency
 * +
 * lowRelativeDelayNonZero
 *
 * Objetivo:
 * selecionar 15 dezenas visando maximizar
 * ocorrências de 13, 14 ou 15 acertos.
 *
 * NÃO EXISTE:
 * - aleatoriedade
 * - regra de diversidade
 * - bloqueio de repetição
 * - penalização porque uma dezena já apareceu
 */

const LOTOFACIL_UNIVERSE = 25;
const LOTOFACIL_DRAW_SIZE = 15;

function average(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return 0;
  }

  return values.reduce(
    (sum, value) => sum + value,
    0,
  ) / values.length;
}

function normalizeHistory(history = []) {
  return history
    .map((contest) => {
      const numbers = Array.from(
        new Set(
          (Array.isArray(contest?.numbers)
            ? contest.numbers
            : []
          )
            .map(Number)
            .filter(
              (number) =>
                Number.isInteger(number) &&
                number >= 1 &&
                number <= LOTOFACIL_UNIVERSE,
            ),
        ),
      );

      return {
        ...contest,
        numbers,
        numberSet: new Set(numbers),
      };
    })
    .filter(
      (contest) =>
        contest.numbers.length === LOTOFACIL_DRAW_SIZE,
    );
}

function historicalFrequency(history, number) {
  let appearances = 0;

  for (const contest of history) {
    if (contest.numberSet.has(number)) {
      appearances += 1;
    }
  }

  return history.length > 0
    ? appearances / history.length
    : 0;
}

function currentDelay(history, number) {
  for (
    let index = history.length - 1;
    index >= 0;
    index -= 1
  ) {
    if (history[index].numberSet.has(number)) {
      return history.length - 1 - index;
    }
  }

  return history.length;
}

function averageInterval(history, number) {
  const positions = [];

  for (
    let index = 0;
    index < history.length;
    index += 1
  ) {
    if (history[index].numberSet.has(number)) {
      positions.push(index);
    }
  }

  if (positions.length < 2) {
    return 0;
  }

  const intervals = [];

  for (
    let index = 1;
    index < positions.length;
    index += 1
  ) {
    intervals.push(
      positions[index] -
      positions[index - 1],
    );
  }

  return average(intervals);
}

function buildHistoricalFrequencyRanking(history) {
  return Array.from(
    { length: LOTOFACIL_UNIVERSE },
    (_, index) => index + 1,
  )
    .map((number) => ({
      number,
      value: historicalFrequency(
        history,
        number,
      ),
    }))
    .sort(
      (a, b) =>
        b.value - a.value ||
        a.number - b.number,
    )
    .map(
      (item, index) => ({
        number: item.number,
        rank: index + 1,
      }),
    );
}

function buildLowRelativeDelayRanking(history) {
  return Array.from(
    { length: LOTOFACIL_UNIVERSE },
    (_, index) => index + 1,
  )
    .map((number) => {
      const delay =
        currentDelay(
          history,
          number,
        );

      const interval =
        averageInterval(
          history,
          number,
        );

      /*
       * Delay zero não ganha vantagem
       * nesta camada.
       */
      const relativeDelay =
        delay === 0 || interval <= 0
          ? Number.POSITIVE_INFINITY
          : delay / interval;

      return {
        number,
        value: relativeDelay,
      };
    })
    .sort(
      (a, b) =>
        a.value - b.value ||
        a.number - b.number,
    )
    .map(
      (item, index) => ({
        number: item.number,
        rank: index + 1,
      }),
    );
}

function rankingMap(ranking) {
  return Object.fromEntries(
    ranking.map(
      (item) => [
        String(item.number),
        item.rank,
      ],
    ),
  );
}

export function rankLotofacilNumbers(historyInput = []) {
  const history =
    normalizeHistory(
      historyInput,
    );

  if (history.length === 0) {
    throw new Error(
      "Histórico da Lotofácil vazio.",
    );
  }

  const historicalRanking =
    rankingMap(
      buildHistoricalFrequencyRanking(
        history,
      ),
    );

  const relativeDelayRanking =
    rankingMap(
      buildLowRelativeDelayRanking(
        history,
      ),
    );

  return Array.from(
    { length: LOTOFACIL_UNIVERSE },
    (_, index) => index + 1,
  )
    .map((number) => {
      const historicalRank =
        historicalRanking[
          String(number)
        ];

      const relativeDelayRank =
        relativeDelayRanking[
          String(number)
        ];

      return {
        number,

        historicalFrequencyRank:
          historicalRank,

        lowRelativeDelayNonZeroRank:
          relativeDelayRank,

        /*
         * Consenso exatamente igual ao
         * método vencedor da auditoria.
         *
         * Não é score de negócio.
         * É somente posição média entre
         * os dois rankings.
         */
        consensusRank:
          (
            historicalRank +
            relativeDelayRank
          ) / 2,
      };
    })
    .sort(
      (a, b) =>
        a.consensusRank -
          b.consensusRank ||
        a.number -
          b.number,
    );
}

export function generateLotofacilAnalyticalGame(
  historyInput = [],
) {
  return rankLotofacilNumbers(
    historyInput,
  )
    .slice(
      0,
      LOTOFACIL_DRAW_SIZE,
    )
    .map(
      (item) =>
        item.number,
    )
    .sort(
      (a, b) =>
        a - b,
    );
}

export const LOTOFACIL_ANALYTICAL_STRATEGY = {
  contract:
    "PALPITACO_LOTERIAS_LOTOFACIL_ANALYTICAL_STRATEGY_V1",

  objective:
    "13_14_15",

  randomSelection:
    false,

  diversityRule:
    false,

  repetitionPenalty:
    false,

  layers: [
    "historicalFrequency",
    "lowRelativeDelayNonZero",
  ],

  combinationMethod:
    "rank_consensus",

  validation: {
    contestsEvaluated:
      3453,

    strategiesEvaluated:
      255,

    count13:
      10,

    count14:
      1,

    count15:
      0,

    count13Plus:
      11,
  },
};

export default {
  rankLotofacilNumbers,
  generateLotofacilAnalyticalGame,
  LOTOFACIL_ANALYTICAL_STRATEGY,
};
