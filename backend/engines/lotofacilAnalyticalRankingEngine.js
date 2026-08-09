"use strict";

/*
 * PALPITACO LOTERIAS
 * LOTOFÁCIL — ANALYTICAL RANKING ENGINE
 *
 * Estratégia validada:
 *
 * historicalFrequency
 * +
 * lowRelativeDelayNonZero
 *
 * Regras:
 *
 * - todas as 25 dezenas permanecem elegíveis;
 * - nenhuma aleatoriedade;
 * - nenhuma proibição por repetição;
 * - nenhuma diversidade artificial;
 * - N jogos solicitados = N combinações distintas;
 * - as combinações são ordenadas pela própria
 *   evidência analítica do ranking.
 */

const LOTOFACIL_UNIVERSE = 25;
const LOTOFACIL_DRAW_SIZE = 15;
const LOTOFACIL_MAX_GAMES = 100;

function average(values) {
  if (
    !Array.isArray(values) ||
    values.length === 0
  ) {
    return 0;
  }

  return values.reduce(
    (sum, value) =>
      sum + value,
    0,
  ) / values.length;
}

function normalizeHistory(history = []) {
  return history
    .map((contest) => {
      const numbers =
        Array.from(
          new Set(
            (
              Array.isArray(contest?.numbers)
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
        numberSet:
          new Set(numbers),
      };
    })
    .filter(
      (contest) =>
        contest.numbers.length ===
        LOTOFACIL_DRAW_SIZE,
    );
}

function historicalFrequency(
  history,
  number,
) {
  let appearances = 0;

  for (const contest of history) {
    if (
      contest.numberSet.has(number)
    ) {
      appearances += 1;
    }
  }

  return history.length > 0
    ? appearances / history.length
    : 0;
}

function currentDelay(
  history,
  number,
) {
  for (
    let index =
      history.length - 1;
    index >= 0;
    index -= 1
  ) {
    if (
      history[index]
        .numberSet
        .has(number)
    ) {
      return (
        history.length -
        1 -
        index
      );
    }
  }

  return history.length;
}

function averageInterval(
  history,
  number,
) {
  const positions = [];

  for (
    let index = 0;
    index < history.length;
    index += 1
  ) {
    if (
      history[index]
        .numberSet
        .has(number)
    ) {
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

function buildHistoricalFrequencyRanking(
  history,
) {
  return Array.from(
    { length: LOTOFACIL_UNIVERSE },
    (_, index) =>
      index + 1,
  )
    .map((number) => ({
      number,

      value:
        historicalFrequency(
          history,
          number,
        ),
    }))
    .sort(
      (first, second) =>
        second.value -
          first.value ||
        first.number -
          second.number,
    )
    .map(
      (item, index) => ({
        number:
          item.number,

        rank:
          index + 1,
      }),
    );
}

function buildLowRelativeDelayRanking(
  history,
) {
  return Array.from(
    { length: LOTOFACIL_UNIVERSE },
    (_, index) =>
      index + 1,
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

      const relativeDelay =
        delay === 0 ||
        interval <= 0
          ? Number.POSITIVE_INFINITY
          : delay / interval;

      return {
        number,
        value:
          relativeDelay,
      };
    })
    .sort(
      (first, second) =>
        first.value -
          second.value ||
        first.number -
          second.number,
    )
    .map(
      (item, index) => ({
        number:
          item.number,

        rank:
          index + 1,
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

export function rankLotofacilNumbers(
  historyInput = [],
) {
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
    (_, index) =>
      index + 1,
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
         * Consenso das posições
         * das duas evidências.
         *
         * Não há peso arbitrário.
         */
        consensusRank:
          (
            historicalRank +
            relativeDelayRank
          ) / 2,
      };
    })
    .sort(
      (first, second) =>
        first.consensusRank -
          second.consensusRank ||
        first.number -
          second.number,
    );
}

function compareNumberArrays(
  first,
  second,
) {
  const length =
    Math.min(
      first.length,
      second.length,
    );

  for (
    let index = 0;
    index < length;
    index += 1
  ) {
    if (
      first[index] !==
      second[index]
    ) {
      return (
        first[index] -
        second[index]
      );
    }
  }

  return (
    first.length -
    second.length
  );
}

function compareCandidates(
  first,
  second,
) {
  if (
    first.totalRank !==
    second.totalRank
  ) {
    return (
      first.totalRank -
      second.totalRank
    );
  }

  return compareNumberArrays(
    first.rankingPositions,
    second.rankingPositions,
  );
}

function keepBestCandidates(
  candidates,
  limit,
) {
  return candidates
    .sort(compareCandidates)
    .slice(0, limit);
}

/*
 * Calcula exatamente as N melhores
 * combinações distintas de 15 elementos
 * do ranking das 25 dezenas.
 *
 * É programação dinâmica:
 * não sorteia combinações e não cria
 * diferença artificial.
 */
function generateBestUniqueCombinations(
  ranking,
  requestedAmount,
) {
  const amount =
    Math.min(
      LOTOFACIL_MAX_GAMES,
      Math.max(
        1,
        Number(requestedAmount) || 1,
      ),
    );

  const dp =
    Array.from(
      {
        length:
          LOTOFACIL_DRAW_SIZE + 1,
      },
      () => [],
    );

  dp[0] = [
    {
      totalRank: 0,
      rankingPositions: [],
      numbers: [],
    },
  ];

  for (
    let rankingIndex = 0;
    rankingIndex < ranking.length;
    rankingIndex += 1
  ) {
    const item =
      ranking[rankingIndex];

    const position =
      rankingIndex + 1;

    const maximumChosen =
      Math.min(
        LOTOFACIL_DRAW_SIZE,
        rankingIndex + 1,
      );

    for (
      let chosen = maximumChosen;
      chosen >= 1;
      chosen -= 1
    ) {
      const previous =
        dp[chosen - 1];

      if (
        previous.length === 0
      ) {
        continue;
      }

      const additions =
        previous.map(
          (candidate) => ({
            totalRank:
              candidate.totalRank +
              item.consensusRank,

            rankingPositions: [
              ...candidate.rankingPositions,
              position,
            ],

            numbers: [
              ...candidate.numbers,
              item.number,
            ],
          }),
        );

      dp[chosen] =
        keepBestCandidates(
          [
            ...dp[chosen],
            ...additions,
          ],
          amount,
        );
    }
  }

  const unique =
    new Map();

  for (
    const candidate of
      dp[LOTOFACIL_DRAW_SIZE]
  ) {
    const game =
      candidate.numbers
        .slice()
        .sort(
          (first, second) =>
            first - second,
        );

    const key =
      game.join("-");

    if (
      !unique.has(key)
    ) {
      unique.set(
        key,
        game,
      );
    }

    if (
      unique.size >= amount
    ) {
      break;
    }
  }

  const games =
    Array.from(
      unique.values(),
    );

  if (
    games.length !== amount
  ) {
    throw new Error(
      `Foram geradas ${games.length} combinações únicas; ` +
      `esperadas ${amount}.`,
    );
  }

  return games;
}

export function generateLotofacilAnalyticalGames(
  historyInput = [],
  amount = 1,
) {
  const ranking =
    rankLotofacilNumbers(
      historyInput,
    );

  return generateBestUniqueCombinations(
    ranking,
    amount,
  );
}

export function generateLotofacilAnalyticalGame(
  historyInput = [],
) {
  return generateLotofacilAnalyticalGames(
    historyInput,
    1,
  )[0];
}

export const LOTOFACIL_ANALYTICAL_STRATEGY = {
  contract:
    "PALPITACO_LOTERIAS_LOTOFACIL_ANALYTICAL_STRATEGY_V2_UNIQUE_GAMES",

  objective:
    "13_14_15",

  randomSelection:
    false,

  forcedDiversity:
    false,

  duplicateGamesAllowed:
    false,

  repetitionPenalty:
    false,

  maximumGames:
    LOTOFACIL_MAX_GAMES,

  layers: [
    "historicalFrequency",
    "lowRelativeDelayNonZero",
  ],

  combinationMethod:
    "rank_consensus_k_best_unique_combinations",

  validation: {
    contestsEvaluated:
      3453,

    strategiesEvaluated:
      255,

    baselineCount13:
      10,

    baselineCount14:
      1,

    baselineCount15:
      0,

    baselineCount13Plus:
      11,
  },
};

export default {
  rankLotofacilNumbers,
  generateLotofacilAnalyticalGame,
  generateLotofacilAnalyticalGames,
  LOTOFACIL_ANALYTICAL_STRATEGY,
};
