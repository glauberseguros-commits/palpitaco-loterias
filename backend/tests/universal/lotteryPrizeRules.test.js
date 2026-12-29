"use strict";

import test from "node:test";
import assert from "node:assert/strict";

import {
    getLotteryPrizeRules,
    getSupportedPrizeRules,
    evaluateLotteryPrize,
} from "../../domain/lotteryPrizeRules.js";

const expectedRules = [
    ["lotofacil", 25, 15, 15, [11, 12, 13, 14, 15]],
    ["mega-sena", 60, 6, 6, [4, 5, 6]],
    ["quina", 80, 5, 5, [2, 3, 4, 5]],
    ["lotomania", 100, 50, 20, [0, 15, 16, 17, 18, 19, 20]],
];

test("As quatro modalidades estao cadastradas", () => {
    assert.equal(getSupportedPrizeRules().length, 4);
});

for (const [
    key,
    universe,
    betSize,
    drawSize,
    prizeRanges,
] of expectedRules) {

    test(`${key}: parametros e faixas de premiacao`, () => {
        const rules = getLotteryPrizeRules(key);

        assert.equal(rules.universeSize, universe);
        assert.equal(rules.betSize, betSize);
        assert.equal(rules.drawSize, drawSize);

        assert.deepEqual(
            rules.prizeRanges,
            prizeRanges,
        );
    });

    test(`${key}: todas as quantidades possiveis de acertos`, () => {
        const rules = getLotteryPrizeRules(key);

        const numbers = Array.from(
            { length: universe },
            (_, index) => rules.minNumber + index,
        );

        const bet = numbers.slice(0, betSize);
        const outside = numbers.slice(betSize);

        const minimumHits = Math.max(
            0,
            betSize + drawSize - universe,
        );

        const maximumHits = Math.min(
            betSize,
            drawSize,
        );

        for (
            let hits = minimumHits;
            hits <= maximumHits;
            hits += 1
        ) {
            const draw = [
                ...bet.slice(0, hits),
                ...outside.slice(0, drawSize - hits),
            ];

            const result = evaluateLotteryPrize(
                key,
                bet,
                draw,
            );

            assert.equal(result.hits, hits);

            assert.equal(
                result.isPrize,
                prizeRanges.includes(hits),
            );

            assert.equal(
                result.prizeRange,
                prizeRanges.includes(hits) ? hits : null,
            );

            assert.equal(
                result.isMainPrize,
                hits === drawSize,
            );

            assert.equal(
                result.matchedNumbers.length,
                hits,
            );

            assert.equal(
                result.unmatchedNumbers.length,
                betSize - hits,
            );
        }
    });
}

test("Lotomania: zero acertos gera premiacao", () => {
    const bet = Array.from(
        { length: 50 },
        (_, index) => index,
    );

    const draw = Array.from(
        { length: 20 },
        (_, index) => index + 50,
    );

    const result = evaluateLotteryPrize(
        "lotomania",
        bet,
        draw,
    );

    assert.equal(result.hits, 0);
    assert.equal(result.isPrize, true);
    assert.equal(result.prizeRange, 0);
});

test("Lotomania: aposta de 20 dezenas deve ser rejeitada", () => {
    const numbers = Array.from(
        { length: 20 },
        (_, index) => index,
    );

    assert.throws(
        () => evaluateLotteryPrize(
            "lotomania",
            numbers,
            numbers,
        ),
        /50 dezenas/,
    );
});

test("Mega-Sena: dezenas duplicadas sao rejeitadas", () => {
    assert.throws(
        () => evaluateLotteryPrize(
            "mega-sena",
            [1, 1, 2, 3, 4, 5],
            [1, 2, 3, 4, 5, 6],
        ),
        /duplicadas/,
    );
});

test("Dezenas fora do universo sao rejeitadas", () => {
    assert.throws(
        () => evaluateLotteryPrize(
            "mega-sena",
            [1, 2, 3, 4, 5, 61],
            [1, 2, 3, 4, 5, 6],
        ),
        /fora do universo/,
    );
});

test("Valores nulos e booleanos sao rejeitados", () => {
    for (const invalid of [null, true, false, ""]) {
        assert.throws(
            () => evaluateLotteryPrize(
                "mega-sena",
                [invalid, 2, 3, 4, 5, 6],
                [1, 2, 3, 4, 5, 6],
            ),
        );
    }
});

test("Resultado com quantidade incorreta deve ser rejeitado", () => {
    assert.throws(
        () => evaluateLotteryPrize(
            "mega-sena",
            [1, 2, 3, 4, 5, 6],
            [1, 2, 3, 4, 5],
        ),
    );
});

test("Dezenas em formato texto sao normalizadas", () => {
    const result = evaluateLotteryPrize(
        "mega-sena",
        ["01", "02", "03", "04", "05", "06"],
        [1, 2, 3, 4, 5, 6],
    );

    assert.equal(result.hits, 6);
    assert.equal(result.isPrize, true);
});

test("Modalidade desconhecida deve ser rejeitada", () => {
    assert.throws(
        () => getLotteryPrizeRules("inexistente"),
    );
});