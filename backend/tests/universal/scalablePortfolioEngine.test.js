"use strict";

import test from "node:test";
import assert from "node:assert/strict";

import {
    getLotteryPrizeRules,
} from "../../domain/lotteryPrizeRules.js";

import {
    generateScalableCoveragePortfolio,
    generateScalableCoveragePortfolioAsync,
} from "../../engines/universal/scalablePortfolioEngine.js";

const modalities = [
    "lotofacil",
    "mega-sena",
    "quina",
    "lotomania",
];

for (const key of modalities) {
    test(`${key}: carteira escalavel sem duplicidades`, () => {
        const rules = getLotteryPrizeRules(key);

        const games =
            generateScalableCoveragePortfolio(
                key,
                120,
            );

        assert.equal(games.length, 120);

        assert.equal(
            new Set(
                games.map(
                    (game) => game.join("-"),
                ),
            ).size,
            120,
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
}

test("Rejeita carteira superior a 5000", () => {
    assert.throws(
        () =>
            generateScalableCoveragePortfolio(
                "lotofacil",
                5001,
            ),
    );
});

test("Carteira grande utiliza worker", async () => {
    const games =
        await generateScalableCoveragePortfolioAsync(
            "lotofacil",
            101,
        );

    assert.equal(games.length, 101);
});

test("Rejeita operacao previamente cancelada", async () => {
    const controller = new AbortController();

    controller.abort();

    await assert.rejects(
        generateScalableCoveragePortfolioAsync(
            "lotofacil",
            101,
            { signal: controller.signal },
        ),
        { code: "COVERAGE_ABORTED" },
    );
});
