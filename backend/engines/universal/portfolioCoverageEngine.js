"use strict";

import { randomInt } from "node:crypto";

import {
    getLotteryPrizeRules,
    normalizeLotteryNumbers,
} from "../../domain/lotteryPrizeRules.js";

const mathCache = new Map();

function choose(n, k) {
    if (k < 0 || k > n) return 0;

    k = Math.min(k, n - k);

    let result = 1;

    for (let i = 1; i <= k; i++) {
        result *= (n - k + i) / i;
    }

    return result;
}

function makeEvents(rules) {
    const events = rules.prizeRanges
        .filter((hits) => hits > 0)
        .sort((a, b) => b - a)
        .map((threshold) => ({
            label: `${threshold}+`,
            accepts: (hits) => hits >= threshold,
        }));

    if (rules.prizeRanges.includes(0)) {
        events.push({
            label: "0 OU 15+",
            accepts: (hits) =>
                rules.prizeRanges.includes(hits),
        });
    }

    return events;
}

function getMath(lotteryKey) {
    if (mathCache.has(lotteryKey)) {
        return mathCache.get(lotteryKey);
    }

    const rules = getLotteryPrizeRules(lotteryKey);
    const events = makeEvents(rules);

    const N = rules.universeSize;
    const B = rules.betSize;
    const D = rules.drawSize;

    const denominator = choose(N, D);

    const combinations = Array.from(
        { length: N + 1 },
        (_, n) =>
            Array.from(
                { length: D + 1 },
                (_, k) => choose(n, k),
            ),
    );

    const C = (n, k) =>
        k < 0 || k > D || k > n
            ? 0
            : combinations[n][k];

    const single = events.map((event) => {
        let total = 0;

        for (let hits = 0; hits <= D; hits++) {
            if (!event.accepts(hits)) continue;

            total +=
                C(B, hits) *
                C(N - B, D - hits);
        }

        return total / denominator;
    });

    const jointCache = new Map();

    function joint(common) {
        if (
            !Number.isInteger(common) ||
            common < Math.max(0, 2 * B - N) ||
            common > B
        ) {
            throw new Error(
                "Sobreposicao entre apostas invalida.",
            );
        }

        if (jointCache.has(common)) {
            return jointCache.get(common);
        }

        const shared = common;
        const exclusive = B - common;
        const neither = N - 2 * B + common;

        const totals = Array(events.length).fill(0);

        for (
            let x = 0;
            x <= Math.min(shared, D);
            x++
        ) {
            for (
                let y = 0;
                y <= Math.min(exclusive, D - x);
                y++
            ) {
                for (
                    let z = 0;
                    z <= Math.min(exclusive, D - x - y);
                    z++
                ) {
                    const w = D - x - y - z;

                    if (w < 0 || w > neither) {
                        continue;
                    }

                    const hitsA = x + y;
                    const hitsB = x + z;

                    const count =
                        C(shared, x) *
                        C(exclusive, y) *
                        C(exclusive, z) *
                        C(neither, w);

                    for (
                        let i = 0;
                        i < events.length;
                        i++
                    ) {
                        if (
                            events[i].accepts(hitsA) &&
                            events[i].accepts(hitsB)
                        ) {
                            totals[i] += count;
                        }
                    }
                }
            }
        }

        const probabilities = totals.map(
            (count) => count / denominator,
        );

        jointCache.set(common, probabilities);

        return probabilities;
    }

    const result = {
        rules,
        events,
        single,
        joint,
    };

    mathCache.set(lotteryKey, result);

    return result;
}

export function getPairPrizeOverlap(
    lotteryKey,
    commonNumbers,
) {
    const model = getMath(lotteryKey);

    const values = model.joint(commonNumbers);

    return model.events.map((event, index) => ({
        faixa: event.label,
        probability: values[index],
    }));
}

function validateAmount(amount) {
    if (
        !Number.isInteger(amount) ||
        amount < 1 ||
        amount > 100
    ) {
        throw new Error(
            "Quantidade de apostas deve estar entre 1 e 100.",
        );
    }
}

function makeRandomBet(rules, randomIndex) {
    const pool = Array.from(
        { length: rules.universeSize },
        (_, index) => rules.minNumber + index,
    );

    for (let i = 0; i < rules.betSize; i++) {
        const maximum = pool.length - i;
        const offset = randomIndex(maximum);

        if (
            !Number.isInteger(offset) ||
            offset < 0 ||
            offset >= maximum
        ) {
            throw new Error("Indice aleatorio invalido.");
        }

        const j = i + offset;

        [pool[i], pool[j]] =
            [pool[j], pool[i]];
    }

    return pool
        .slice(0, rules.betSize)
        .sort((a, b) => a - b);
}

function makeCandidates(
    rules,
    quantity,
    randomIndex,
) {
    const result = [];
    const seen = new Set();

    let attempts = 0;

    while (result.length < quantity) {
        attempts++;

        if (attempts > quantity * 100) {
            throw new Error(
                "Nao foi possivel formar candidatos distintos.",
            );
        }

        const bet = makeRandomBet(
            rules,
            randomIndex,
        );

        const key = bet.join("-");

        if (seen.has(key)) continue;

        seen.add(key);
        result.push(bet);
    }

    return result;
}

function countOverlap(first, secondSet) {
    let total = 0;

    for (const number of first) {
        if (secondSet.has(number)) total++;
    }

    return total;
}

function compareRisk(first, second) {
    for (let i = 0; i < first.length; i++) {
        const a = first[i];
        const b = second[i];

        const tolerance =
            Math.max(Math.abs(a), Math.abs(b)) *
            1e-12;

        if (Math.abs(a - b) > tolerance) {
            return a < b ? -1 : 1;
        }
    }

    return 0;
}

export function generateRandomPortfolio(
    lotteryKey,
    amount = 1,
    options = {},
) {
    validateAmount(amount);

    const rules = getLotteryPrizeRules(
        lotteryKey,
    );

    return makeCandidates(
        rules,
        amount,
        options.randomIndex || randomInt,
    );
}

export function generateCoveragePortfolio(
    lotteryKey,
    amount = 1,
    options = {},
) {
    validateAmount(amount);

    const model = getMath(lotteryKey);
    const rules = model.rules;

    const candidateCount =
        options.candidateCount ??
        Math.max(300, amount * 12);

    if (
        !Number.isInteger(candidateCount) ||
        candidateCount < amount ||
        candidateCount > 2400
    ) {
        throw new Error(
            "Quantidade de candidatos invalida.",
        );
    }

    const randomIndex =
        options.randomIndex || randomInt;

    const historicalScore =
        options.historicalScore || (() => 0);

    const candidates = makeCandidates(
        rules,
        candidateCount,
        randomIndex,
    ).map((bet, index) => {
        const score = historicalScore(
            [...bet],
        );

        if (
            typeof score !== "number" ||
            !Number.isFinite(score)
        ) {
            throw new Error(
                "Pontuacao historica invalida.",
            );
        }

        return {
            bet,
            index,
            score,
            risk: Array(model.events.length).fill(0),
            selected: false,
        };
    });

    const selected = [];

    while (selected.length < amount) {
        let best = null;

        for (const candidate of candidates) {
            if (candidate.selected) continue;

            if (!best) {
                best = candidate;
                continue;
            }

            const comparison = compareRisk(
                candidate.risk,
                best.risk,
            );

            if (
                comparison < 0 ||
                (
                    comparison === 0 &&
                    candidate.score > best.score
                )
            ) {
                best = candidate;
            }
        }

        if (!best) {
            throw new Error(
                "Carteira incompleta.",
            );
        }

        best.selected = true;
        selected.push(best.bet);

        const selectedSet = new Set(best.bet);

        for (const candidate of candidates) {
            if (candidate.selected) continue;

            const common = countOverlap(
                candidate.bet,
                selectedSet,
            );

            const joint = model.joint(common);

            for (
                let i = 0;
                i < joint.length;
                i++
            ) {
                candidate.risk[i] += joint[i];
            }
        }
    }

    return selected;
}

function validatePortfolio(lotteryKey, bets) {
    if (
        !Array.isArray(bets) ||
        bets.length === 0 ||
        bets.length > 100
    ) {
        throw new Error("Carteira invalida.");
    }

    const rules = getLotteryPrizeRules(
        lotteryKey,
    );

    const normalized = bets.map((bet) =>
        normalizeLotteryNumbers(
            bet,
            rules,
            rules.betSize,
            "Aposta",
        ),
    );

    const unique = new Set(
        normalized.map((bet) =>
            [...bet].sort((a, b) => a - b).join("-"),
        ),
    );

    if (unique.size !== normalized.length) {
        throw new Error(
            "Apostas duplicadas na carteira.",
        );
    }

    return normalized;
}

export function calculateCoverageBounds(
    lotteryKey,
    bets,
) {
    const model = getMath(lotteryKey);

    const normalized = validatePortfolio(
        lotteryKey,
        bets,
    );

    const jointTotals =
        Array(model.events.length).fill(0);

    for (let i = 0; i < normalized.length; i++) {
        const first = new Set(normalized[i]);

        for (
            let j = i + 1;
            j < normalized.length;
            j++
        ) {
            const common = countOverlap(
                normalized[j],
                first,
            );

            const probabilities =
                model.joint(common);

            for (
                let k = 0;
                k < probabilities.length;
                k++
            ) {
                jointTotals[k] += probabilities[k];
            }
        }
    }

    return model.events.map((event, index) => {
        const p = model.single[index];

        const upper = Math.min(
            1,
            normalized.length * p,
        );

        const lower = Math.min(
            upper,
            Math.max(
                p,
                normalized.length * p -
                jointTotals[index],
            ),
        );

        return {
            faixa: event.label,
            singleProbability: p,
            pairOverlap: jointTotals[index],
            lowerBound: lower,
            upperBound: upper,
        };
    });
}

function combinationsAsMasks(values, amount) {
    const result = [];

    function visit(start, remaining, mask) {
        if (remaining === 0) {
            result.push(mask);
            return;
        }

        for (
            let i = start;
            i <= values.length - remaining;
            i++
        ) {
            visit(
                i + 1,
                remaining - 1,
                mask | values[i],
            );
        }
    }

    visit(0, amount, 0);

    return result;
}

export function exactLotofacilCoverage(bets) {
    const portfolio = validatePortfolio(
        "lotofacil",
        bets,
    );

    const covered = new Uint8Array(2 ** 25);
    const counts = Array(16).fill(0);

    const totalDraws = 3268760;

    for (const bet of portfolio) {
        const set = new Set(bet);

        const included = [];
        const excluded = [];

        let base = 0;

        for (let number = 1; number <= 25; number++) {
            const bit = 1 << (number - 1);

            if (set.has(number)) {
                included.push(bit);
                base |= bit;
            } else {
                excluded.push(bit);
            }
        }

        for (let misses = 0; misses <= 4; misses++) {
            const hits = 15 - misses;

            const removals = combinationsAsMasks(
                included,
                misses,
            );

            const additions = combinationsAsMasks(
                excluded,
                misses,
            );

            for (const removal of removals) {
                const retained = base ^ removal;

                for (const addition of additions) {
                    const mask =
                        retained | addition;

                    const previous = covered[mask];

                    if (hits <= previous) continue;

                    if (previous > 0) {
                        counts[previous]--;
                    }

                    covered[mask] = hits;
                    counts[hits]++;
                }
            }
        }
    }

    const result = [];

    let cumulative = 0;

    for (let threshold = 15; threshold >= 11; threshold--) {
        cumulative += counts[threshold];

        result.push({
            faixa: `${threshold}+`,
            combinations: cumulative,
            probability: cumulative / totalDraws,
        });
    }

    return result;
}

export const COVERAGE_ENGINE = Object.freeze({
    name: "PALPITACO_UNIVERSAL_COVERAGE",
    version: "1.0",
    maximumGames: 100,
    objective: "hierarchical_pair_overlap_minimization",
    historicalScore: "optional_tiebreak",
    predictiveAdvantageAssumed: false,
});
