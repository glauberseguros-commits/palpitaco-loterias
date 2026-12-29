"use strict";

import { randomInt } from "node:crypto";
import { Worker } from "node:worker_threads";

import {
    getLotteryPrizeRules,
} from "../../domain/lotteryPrizeRules.js";

import {
    generateCoveragePortfolio,
    getPairPrizeOverlap,
} from "./portfolioCoverageEngine.js";

export const MAXIMUM_PORTFOLIO_GAMES = 5000;

const INITIAL_PORTFOLIO = 100;
const CANDIDATES_PER_SELECTION = 8;

const WORKER_TIMEOUT_MS = 90000;

let largePortfolioRunning = false;

function validateAmount(amount) {
    if (
        !Number.isInteger(amount) ||
        amount < 1 ||
        amount > MAXIMUM_PORTFOLIO_GAMES
    ) {
        throw new Error(
            "Quantidade deve estar entre 1 e 5000.",
        );
    }
}

function popcount(value) {
    value -= (value >>> 1) & 0x55555555;

    value =
        (value & 0x33333333) +
        ((value >>> 2) & 0x33333333);

    value =
        (value + (value >>> 4)) & 0x0F0F0F0F;

    return Math.imul(
        value,
        0x01010101,
    ) >>> 24;
}

function makeMask(bet, rules) {
    const mask = new Uint32Array(
        Math.ceil(rules.universeSize / 32),
    );

    for (const number of bet) {
        const offset = number - rules.minNumber;

        mask[offset >>> 5] |=
            1 << (offset & 31);
    }

    return mask;
}

function randomBet(rules, randomIndex) {
    const values = Array.from(
        { length: rules.universeSize },
        (_, index) => rules.minNumber + index,
    );

    for (let i = 0; i < rules.betSize; i++) {
        const maximum = values.length - i;
        const offset = randomIndex(maximum);

        if (
            !Number.isInteger(offset) ||
            offset < 0 ||
            offset >= maximum
        ) {
            throw new Error("Indice aleatorio invalido.");
        }

        const j = i + offset;

        [values[i], values[j]] =
            [values[j], values[i]];
    }

    return values
        .slice(0, rules.betSize)
        .sort((a, b) => a - b);
}

function compareVectors(first, second) {
    for (let i = 0; i < first.length; i++) {
        const a = first[i];
        const b = second[i];

        const tolerance =
            Math.max(
                Math.abs(a),
                Math.abs(b),
            ) * 1e-12;

        if (Math.abs(a - b) > tolerance) {
            return a < b ? -1 : 1;
        }
    }

    return 0;
}

function candidateRisk(
    mask,
    selectedMasks,
    selectedCount,
    words,
    pairRisks,
    betSize,
) {
    const histogram = new Uint32Array(
        betSize + 1,
    );

    for (
        let selected = 0;
        selected < selectedCount;
        selected++
    ) {
        let overlap = 0;
        const offset = selected * words;

        for (let word = 0; word < words; word++) {
            overlap += popcount(
                mask[word] &
                selectedMasks[offset + word],
            );
        }

        histogram[overlap]++;
    }

    const dimension = pairRisks[betSize].length;

    const risk = new Float64Array(
        dimension,
    );

    for (
        let common = 0;
        common < histogram.length;
        common++
    ) {
        const count = histogram[common];

        if (!count) continue;

        const probabilities = pairRisks[common];

        if (!probabilities) {
            throw new Error(
                "Sobreposicao matematica impossivel.",
            );
        }

        for (let j = 0; j < dimension; j++) {
            risk[j] += count * probabilities[j];
        }
    }

    return risk;
}

export function generateScalableCoveragePortfolio(
    lotteryKey,
    amount = 1,
    options = {},
) {
    validateAmount(amount);

    const rules = getLotteryPrizeRules(
        lotteryKey,
    );

    const randomIndex =
        options.randomIndex || randomInt;

    if (amount <= INITIAL_PORTFOLIO) {
        return generateCoveragePortfolio(
            lotteryKey,
            amount,
            { randomIndex },
        );
    }

    const selected = generateCoveragePortfolio(
        lotteryKey,
        INITIAL_PORTFOLIO,
        { randomIndex },
    );

    const seen = new Set(
        selected.map(
            (bet) => bet.join("-"),
        ),
    );

    const words = Math.ceil(
        rules.universeSize / 32,
    );

    const selectedMasks = new Uint32Array(
        amount * words,
    );

    for (let i = 0; i < selected.length; i++) {
        selectedMasks.set(
            makeMask(selected[i], rules),
            i * words,
        );
    }

    const minimumOverlap = Math.max(
        0,
        2 * rules.betSize - rules.universeSize,
    );

    const pairRisks = Array(
        rules.betSize + 1,
    );

    for (
        let common = minimumOverlap;
        common <= rules.betSize;
        common++
    ) {
        pairRisks[common] =
            getPairPrizeOverlap(
                lotteryKey,
                common,
            ).map(
                (item) => item.probability,
            );
    }

    while (selected.length < amount) {
        let best = null;
        let attempts = 0;
        let accepted = 0;

        const roundSeen = new Set();

        while (
            accepted < CANDIDATES_PER_SELECTION
        ) {
            attempts++;

            if (attempts > 1000) {
                throw new Error(
                    "Nao foi possivel obter candidatos distintos.",
                );
            }

            const bet = randomBet(
                rules,
                randomIndex,
            );

            const key = bet.join("-");

            if (
                seen.has(key) ||
                roundSeen.has(key)
            ) {
                continue;
            }

            roundSeen.add(key);
            accepted++;

            const mask = makeMask(
                bet,
                rules,
            );

            const risk = candidateRisk(
                mask,
                selectedMasks,
                selected.length,
                words,
                pairRisks,
                rules.betSize,
            );

            if (
                !best ||
                compareVectors(risk, best.risk) < 0
            ) {
                best = {
                    bet,
                    key,
                    mask,
                    risk,
                };
            }
        }

        selectedMasks.set(
            best.mask,
            selected.length * words,
        );

        selected.push(best.bet);
        seen.add(best.key);
    }

    if (
        selected.length !== amount ||
        seen.size !== amount
    ) {
        throw new Error(
            "Carteira final invalida.",
        );
    }

    return selected;
}

function controlledError(code, message) {
    return Object.assign(
        new Error(message),
        { code },
    );
}

export async function generateScalableCoveragePortfolioAsync(
    lotteryKey,
    amount = 1,
    options = {},
) {
    validateAmount(amount);

    getLotteryPrizeRules(lotteryKey);

    const signal = options.signal;

    if (signal?.aborted) {
        throw controlledError(
            "COVERAGE_ABORTED",
            "Geracao cancelada.",
        );
    }

    if (amount <= INITIAL_PORTFOLIO) {
        return generateScalableCoveragePortfolio(
            lotteryKey,
            amount,
        );
    }

    if (largePortfolioRunning) {
        throw controlledError(
            "COVERAGE_BUSY",
            "Uma carteira grande esta sendo processada. Tente novamente.",
        );
    }

    largePortfolioRunning = true;

    let worker;

    try {
        worker = new Worker(
            new URL(
                "./scalablePortfolioWorker.js",
                import.meta.url,
            ),
            {
                workerData: {
                    lotteryKey,
                    amount,
                },
                execArgv: [],
            },
        );

        return await new Promise(
            (resolve, reject) => {
                let finished = false;

                const finish = (error, result) => {
                    if (finished) return;

                    finished = true;

                    clearTimeout(timer);

                    signal?.removeEventListener(
                        "abort",
                        onAbort,
                    );

                    if (error) {
                        reject(error);
                    } else {
                        resolve(result);
                    }
                };

                const onAbort = () => {
                    finish(
                        controlledError(
                            "COVERAGE_ABORTED",
                            "Geracao cancelada.",
                        ),
                    );
                };

                const timer = setTimeout(() => {
                    finish(
                        controlledError(
                            "COVERAGE_TIMEOUT",
                            "Tempo limite de geracao excedido.",
                        ),
                    );
                }, WORKER_TIMEOUT_MS);

                worker.once("message", (message) => {
                    if (
                        message.ok === true &&
                        Array.isArray(message.games) &&
                        message.games.length === amount
                    ) {
                        finish(null, message.games);
                    } else {
                        finish(
                            new Error(
                                message.error ||
                                "Resultado do worker invalido.",
                            ),
                        );
                    }
                });

                worker.once("error", (error) => {
                    finish(error);
                });

                worker.once("exit", (code) => {
                    if (!finished) {
                        finish(
                            new Error(
                                `Worker encerrou: ${code}`,
                            ),
                        );
                    }
                });

                signal?.addEventListener(
                    "abort",
                    onAbort,
                    { once: true },
                );

                if (signal?.aborted) {
                    onAbort();
                }
            },
        );
    } finally {
        try {
            if (worker) {
                await worker.terminate();
            }
        } finally {
            largePortfolioRunning = false;
        }
    }
}
