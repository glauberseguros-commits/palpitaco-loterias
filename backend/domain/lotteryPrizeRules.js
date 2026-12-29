"use strict";

import {
    LOTTERY_CATALOG,
    getLotteryDefinition,
} from "./lotteryCatalog.js";

/*
 * PALPITACO LOTERIAS
 * MOTOR UNIVERSAL DE EFICIENCIA DE PREMIACAO
 *
 * Regras para apostas simples.
 * Nenhuma vantagem preditiva e presumida.
 */

const PRIZE_RULES = Object.freeze({
    lotofacil: Object.freeze({
        betSize: 15,
        prizeRanges: Object.freeze([11, 12, 13, 14, 15]),
        mainPrizeHits: 15,
    }),

    "mega-sena": Object.freeze({
        betSize: 6,
        prizeRanges: Object.freeze([4, 5, 6]),
        mainPrizeHits: 6,
    }),

    quina: Object.freeze({
        betSize: 5,
        prizeRanges: Object.freeze([2, 3, 4, 5]),
        mainPrizeHits: 5,
    }),

    lotomania: Object.freeze({
        betSize: 50,
        prizeRanges: Object.freeze([0, 15, 16, 17, 18, 19, 20]),
        mainPrizeHits: 20,
    }),
});

export function getLotteryPrizeRules(lotteryKey) {
    const definition = getLotteryDefinition(lotteryKey);
    const rules = PRIZE_RULES[definition.key];

    if (!rules) {
        throw new Error(
            `Regras de premiacao nao cadastradas: ${lotteryKey}`,
        );
    }

    return {
        lotteryKey: definition.key,
        name: definition.name,

        minNumber: definition.minNumber,
        maxNumber: definition.maxNumber,

        universeSize:
            definition.maxNumber - definition.minNumber + 1,

        drawSize: definition.drawSize,
        betSize: rules.betSize,

        minimumPossibleHits: Math.max(
            0,
            rules.betSize + definition.drawSize -
                (definition.maxNumber - definition.minNumber + 1),
        ),

        maximumPossibleHits: Math.min(
            rules.betSize,
            definition.drawSize,
        ),

        prizeRanges: [...rules.prizeRanges],
        mainPrizeHits: rules.mainPrizeHits,
    };
}

export function getSupportedPrizeRules() {
    return Object.keys(LOTTERY_CATALOG)
        .filter((key) => Object.hasOwn(PRIZE_RULES, key))
        .map((key) => getLotteryPrizeRules(key));
}

export function normalizeLotteryNumbers(
    values,
    rules,
    expectedSize,
    label,
) {
    if (!Array.isArray(values)) {
        throw new Error(`${label}: lista invalida.`);
    }

    if (values.length !== expectedSize) {
        throw new Error(
            `${label}: esperadas ${expectedSize} dezenas.`,
        );
    }

    const numbers = values.map((value) => {
        const validType =
            typeof value === "number" ||
            (
                typeof value === "string" &&
                /^\d+$/.test(value.trim())
            );

        if (!validType) {
            throw new Error(`${label}: dezena invalida.`);
        }

        const number = Number(value);

        if (
            !Number.isInteger(number) ||
            number < rules.minNumber ||
            number > rules.maxNumber
        ) {
            throw new Error(
                `${label}: dezena fora do universo: ${value}`,
            );
        }

        return number;
    });

    if (new Set(numbers).size !== numbers.length) {
        throw new Error(`${label}: dezenas duplicadas.`);
    }

    return numbers.sort((a, b) => a - b);
}

export function evaluateLotteryPrize(
    lotteryKey,
    betInput,
    drawInput,
) {
    const rules = getLotteryPrizeRules(lotteryKey);

    const bet = normalizeLotteryNumbers(
        betInput,
        rules,
        rules.betSize,
        "Aposta",
    );

    const draw = normalizeLotteryNumbers(
        drawInput,
        rules,
        rules.drawSize,
        "Resultado",
    );

    const drawSet = new Set(draw);

    const matchedNumbers = bet.filter(
        (number) => drawSet.has(number),
    );

    const unmatchedNumbers = bet.filter(
        (number) => !drawSet.has(number),
    );

    const hits = matchedNumbers.length;
    const isPrize = rules.prizeRanges.includes(hits);

    return {
        lotteryKey: rules.lotteryKey,

        bet,
        draw,

        hits,
        misses: bet.length - hits,

        isPrize,

        prizeRange: isPrize ? hits : null,

        isMainPrize: hits === rules.mainPrizeHits,

        matchedNumbers,
        unmatchedNumbers,

        classification: isPrize
            ? "PREMIADA"
            : "NAO_PREMIADA",
    };
}