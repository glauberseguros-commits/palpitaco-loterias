"use strict";

import test from "node:test";
import assert from "node:assert/strict";

import {
    getLotteryPrizeRules,
} from "../../domain/lotteryPrizeRules.js";

import {
    getPairPrizeOverlap,
    generateCoveragePortfolio,
    calculateCoverageBounds,
    exactLotofacilCoverage,
} from "../../engines/universal/portfolioCoverageEngine.js";

function seededIndex(seed) {
    let state = seed >>> 0;

    return (maximum) => {
        state = (
            Math.imul(state, 1664525) +
            1013904223
        ) >>> 0;

        return Math.floor(
            state / 4294967296 * maximum,
        );
    };
}

const modalities = [
    "lotofacil",
    "mega-sena",
    "quina",
    "lotomania",
];

for (const key of modalities) {
    test(`${key}: gera carteira valida e distinta`, () => {
        const rules = getLotteryPrizeRules(key);

        const games = generateCoveragePortfolio(
            key,
            10,
            {
                candidateCount: 120,
                randomIndex: seededIndex(123456),
            },
        );

        assert.equal(games.length, 10);

        assert.equal(
            new Set(
                games.map((game) => game.join("-")),
            ).size,
            10,
        );

        for (const game of games) {
            assert.equal(game.length, rules.betSize);

            assert.equal(
                new Set(game).size,
                rules.betSize,
            );

            assert.ok(
                game.every(
                    (number) =>
                        number >= rules.minNumber &&
                        number <= rules.maxNumber,
                ),
            );
        }
    });

    test(`${key}: intersecao de aposta identica`, () => {
        const rules = getLotteryPrizeRules(key);

        const overlap = getPairPrizeOverlap(
            key,
            rules.betSize,
        );

        const game = Array.from(
            { length: rules.betSize },
            (_, index) => rules.minNumber + index,
        );

        const bounds = calculateCoverageBounds(
            key,
            [game],
        );

        for (let i = 0; i < overlap.length; i++) {
            assert.ok(
                Math.abs(
                    overlap[i].probability -
                    bounds[i].singleProbability,
                ) < 1e-12,
            );
        }
    });
}

test("Lotofacil: cobertura exata de uma aposta", () => {
    const game = Array.from(
        { length: 15 },
        (_, index) => index + 1,
    );

    const coverage = exactLotofacilCoverage([game]);

    assert.deepEqual(
        coverage.map((row) => row.combinations),
        [1, 151, 4876, 59476, 346126],
    );
});

test("Lotofacil: duas apostas distintas cobrem dois resultados de 15", () => {
    const first = Array.from(
        { length: 15 },
        (_, index) => index + 1,
    );

    const second = Array.from(
        { length: 15 },
        (_, index) => index + 11,
    );

    const coverage = exactLotofacilCoverage(
        [first, second],
    );

    assert.equal(coverage[0].combinations, 2);

    const bounds = calculateCoverageBounds(
        "lotofacil",
        [first, second],
    );

    for (let i = 0; i < coverage.length; i++) {
        assert.ok(
            coverage[i].probability >=
            bounds[i].lowerBound - 1e-12,
        );

        assert.ok(
            coverage[i].probability <=
            bounds[i].upperBound + 1e-12,
        );
    }
});

test("Mega-Sena: apostas distintas nao compartilham acerto de seis", () => {
    const overlap = getPairPrizeOverlap(
        "mega-sena",
        5,
    );

    assert.equal(overlap[0].probability, 0);
});

test("Lotomania: faixas incluem zero acertos", () => {
    const first = Array.from(
        { length: 50 },
        (_, index) => index,
    );

    const bounds = calculateCoverageBounds(
        "lotomania",
        [first],
    );

    assert.equal(
        bounds.at(-1).faixa,
        "0 OU 15+",
    );

    assert.ok(
        bounds.at(-1).singleProbability >
        bounds.at(-2).singleProbability,
    );
});

test("Lotomania: complementaridade permite 20 e zero", () => {
    const overlap = getPairPrizeOverlap(
        "lotomania",
        0,
    );

    assert.equal(overlap[0].probability, 0);

    assert.ok(
        overlap.at(-1).probability > 0,
    );
});

test("Rejeita quantidade invalida", () => {
    assert.throws(
        () => generateCoveragePortfolio("lotofacil", 0),
    );

    assert.throws(
        () => generateCoveragePortfolio("lotofacil", 101),
    );
});

test("Rejeita apostas duplicadas", () => {
    const bet = Array.from(
        { length: 15 },
        (_, index) => index + 1,
    );

    assert.throws(
        () => calculateCoverageBounds(
            "lotofacil",
            [bet, bet],
        ),
    );
});

test("Geracao reproduzivel com fonte aleatoria controlada", () => {
    const first = generateCoveragePortfolio(
        "lotofacil",
        5,
        {
            candidateCount: 100,
            randomIndex: seededIndex(20261228),
        },
    );

    const second = generateCoveragePortfolio(
        "lotofacil",
        5,
        {
            candidateCount: 100,
            randomIndex: seededIndex(20261228),
        },
    );

    assert.deepEqual(first, second);
});
