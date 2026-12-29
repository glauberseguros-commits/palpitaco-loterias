"use strict";

import test, {
    before,
    after,
} from "node:test";

import assert from "node:assert/strict";
import express from "express";

import router from "../../routes/lotofacilGenerator.js";

let server;
let base;

before(async () => {
    const app = express();

    app.use(
        "/api/lotteries",
        router,
    );

    await new Promise((resolve, reject) => {
        server = app.listen(
            0,
            "127.0.0.1",
            resolve,
        );

        server.on("error", reject);
    });

    base =
        `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (!server) return;

    await new Promise((resolve) => {
        server.close(resolve);
    });
});

const modalities = [
    ["lotofacil", 15, 1, 25, 5000],
    ["mega-sena", 6, 1, 60, 5000],
    ["quina", 5, 1, 80, 5000],
    ["lotomania", 50, 0, 99, 5000],
];

for (
    const [key, size, minimum, maximum, limit]
    of modalities
) {
    test(`${key}: endpoint universal valido`, async () => {
        const response = await fetch(
            `${base}/api/lotteries/coverage/${key}/generate?amount=10`,
        );

        assert.equal(response.status, 200);

        const payload = await response.json();

        assert.equal(payload.ok, true);

        assert.equal(
            payload.generatedBy,
            "coverage_engine",
        );

        assert.equal(payload.lotteryKey, key);
        assert.equal(payload.betSize, size);
        assert.equal(payload.games.length, 10);

        assert.equal(
            new Set(
                payload.games.map(
                    (game) => game.join("-"),
                ),
            ).size,
            10,
        );

        for (const game of payload.games) {
            assert.equal(game.length, size);

            assert.equal(
                new Set(game).size,
                size,
            );

            assert.ok(
                game.every(
                    (number) =>
                        Number.isInteger(number) &&
                        number >= minimum &&
                        number <= maximum,
                ),
            );
        }

        assert.ok(
            response.headers
                .get("cache-control")
                .includes("no-store"),
        );
    });

    test(`${key}: respeita limite de jogos`, async () => {
        const response = await fetch(
            `${base}/api/lotteries/coverage/${key}/generate?amount=${limit + 1}`,
        );

        assert.equal(response.status, 400);
    });
}

test("API rejeita modalidade desconhecida", async () => {
    const response = await fetch(
        `${base}/api/lotteries/coverage/inexistente/generate`,
    );

    assert.equal(response.status, 400);
});

test("API rejeita quantidade decimal", async () => {
    const response = await fetch(
        `${base}/api/lotteries/coverage/lotofacil/generate?amount=1.5`,
    );

    assert.equal(response.status, 400);
});

test("API gera um jogo quando quantidade nao informada", async () => {
    const response = await fetch(
        `${base}/api/lotteries/coverage/lotofacil/generate`,
    );

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.games.length, 1);
});

test("API rejeita quantidade duplicada", async () => {
    const response = await fetch(
        `${base}/api/lotteries/coverage/lotofacil/generate?amount=1&amount=2`,
    );

    assert.equal(response.status, 400);
});


test("API aceita carteira superior a 100 jogos", async () => {
    const response = await fetch(
        `${base}/api/lotteries/coverage/lotofacil/generate?amount=101`,
    );

    assert.equal(response.status, 200);

    const payload = await response.json();

    assert.equal(payload.games.length, 101);
    assert.equal(payload.strategy.maximumGames, 5000);

    assert.equal(
        new Set(
            payload.games.map(
                (game) => game.join("-"),
            ),
        ).size,
        101,
    );
});