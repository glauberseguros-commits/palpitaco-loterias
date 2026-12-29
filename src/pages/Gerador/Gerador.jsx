import {
  useMemo,
  useState,
} from "react";

import {
  LOTTERY_CATALOG,
} from "../../data/lotteries";

import {
  getLotofacilAnalyticalGames, getUniversalCoverageGames,
} from "../../services/lotteryResultsService";

const MIN_GAMES = 1;
const DEFAULT_MAX_GAMES = 5000;
const LOTOFACIL_MAX_GAMES = 5000;
const GAMES_PER_PAGE = 100;

function getGameSize(lottery) {
  return lottery.betSize ?? lottery.drawSize;
}

function getSecureRandomIndex(
  maximum,
) {
  if (
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues ===
      "function"
  ) {
    const values =
      new Uint32Array(1);

    globalThis.crypto.getRandomValues(
      values,
    );

    return values[0] % maximum;
  }

  return Math.floor(
    Math.random() * maximum,
  );
}

function formatNumber(
  number,
) {
  return String(number).padStart(
    2,
    "0",
  );
}

function generateSingleGame(
  lottery,
) {
  const pool = [];

  for (
    let number = lottery.minNumber;
    number <= lottery.maxNumber;
    number += 1
  ) {
    pool.push(number);
  }

  for (
    let index = pool.length - 1;
    index > 0;
    index -= 1
  ) {
    const randomIndex =
      getSecureRandomIndex(
        index + 1,
      );

    [
      pool[index],
      pool[randomIndex],
    ] = [
      pool[randomIndex],
      pool[index],
    ];
  }

  return pool
    .slice(0, getGameSize(lottery))
    .sort(
      (first, second) =>
        first - second,
    )
    .map(formatNumber);
}

function generateGames(
  lottery,
  amount,
) {
  const uniqueGames =
    new Map();

  let attempts = 0;
  const maximumAttempts =
    amount * 100;

  while (
    uniqueGames.size < amount &&
    attempts < maximumAttempts
  ) {
    const game =
      generateSingleGame(
        lottery,
      );

    uniqueGames.set(
      game.join("-"),
      game,
    );

    attempts += 1;
  }

  return Array.from(
    uniqueGames.values(),
  );
}

export default function Gerador() {
  const [
    selectedLotteryKey,
    setSelectedLotteryKey,
  ] = useState(
    LOTTERY_CATALOG[0].key,
  );

  const [
    amount,
    setAmount,
  ] = useState(1);

  const [
    games,
    setGames,
  ] = useState([]);

  const [resultPage, setResultPage] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");

  const [
    copyStatus,
    setCopyStatus,
  ] = useState("");

  const selectedLottery =
    useMemo(
      () =>
        LOTTERY_CATALOG.find(
          (lottery) =>
            lottery.key ===
            selectedLotteryKey,
        ) ||
        LOTTERY_CATALOG[0],
      [selectedLotteryKey],
    );

  function clearGeneration() {
    setResultPage(1);
    setGenerationError("");
    setGames([]);
    setCopyStatus("");
  }

  function selectLottery(
    lotteryKey,
  ) {
    setSelectedLotteryKey(
      lotteryKey,
    );

    const nextMaximum =
      lotteryKey === "lotofacil"
        ? LOTOFACIL_MAX_GAMES
        : DEFAULT_MAX_GAMES;

    setAmount(
      (current) =>
        Math.min(
          current,
          nextMaximum,
        ),
    );

    clearGeneration();
  }

  function handleAmountChange(
    event,
  ) {
    const nextAmount =
      Number(event.target.value);

    if (
      !Number.isInteger(nextAmount)
    ) {
      return;
    }

    const maximum =
      selectedLotteryKey ===
      "lotofacil"
        ? LOTOFACIL_MAX_GAMES
        : DEFAULT_MAX_GAMES;

    setAmount(
      Math.min(
        maximum,
        Math.max(
          MIN_GAMES,
          nextAmount,
        ),
      ),
    );

    clearGeneration();
  }

  async function handleGenerate() {
    if (generating) return;

    setGenerating(true);
    setGenerationError("");
    setCopyStatus("");
    setGames([]);
    setResultPage(1);

    try {
      let generatedGames;

      if (
        import.meta.env.VITE_LOTTERY_GENERATOR_MODE === "legacy"
      ) {


      if (selectedLotteryKey === "lotofacil") {
        const result = await getLotofacilAnalyticalGames(amount);

        generatedGames = result.games.map(
          game => game.slice()
            .sort((a, b) => a - b)
            .map(formatNumber)
        );
      } else {
        generatedGames = generateGames(selectedLottery, amount);
      }
      } else {
        const result = await getUniversalCoverageGames(
          selectedLotteryKey,
          amount,
        );

        generatedGames = result.games.map(
          game => game.map(formatNumber)
        );
      }

      if (generatedGames.length !== amount) {
        throw new Error(
          "Quantidade solicitada nao foi gerada integralmente."
        );
      }

      setGames(generatedGames);
    } catch (error) {
      console.error("[GENERATION_ERROR]", error);

      setGenerationError(
        "Nao foi possivel gerar os jogos. " +
        (error?.message || "Tente novamente.")
      );

      setGames([]);
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (games.length === 0) {
      return;
    }

    const content =
      games
        .map(
          (game, index) =>
            `Jogo ${index + 1}: ` +
            game.join(" "),
        )
        .join("\n");

    try {
      await navigator.clipboard.writeText(
        content,
      );

      setCopyStatus(
        "Jogos copiados.",
      );
    } catch {
      setCopyStatus(
        "Não foi possível copiar automaticamente.",
      );
    }
  }

  const totalPages = Math.max(
    1,
    Math.ceil(games.length / GAMES_PER_PAGE)
  );

  const firstGameIndex = (resultPage - 1) * GAMES_PER_PAGE;

  const visibleGames = games.slice(
    firstGameIndex,
    firstGameIndex + GAMES_PER_PAGE
  );

  return (
    <section className="page generator-page">
      <header className="page-header generator-page-header">
        <span className="eyebrow">
          Combinações
        </span>

        <h1>Gerador</h1>

        
      </header>

      <section className="generator-config-panel">
        <div className="generator-panel-heading">
          <div>
            <span>
              Configuração
            </span>

            <h2>
              Monte seu jogo
            </h2>
          </div>

          <strong>
            {selectedLottery.name}
          </strong>
        </div>

        <div
          className="generator-lottery-selector"
          aria-label="Selecionar modalidade"
        >
          {LOTTERY_CATALOG.map(
            (lottery) => (
              <button
                key={lottery.key}
                type="button"
                disabled={generating}
                className={
                  selectedLotteryKey ===
                  lottery.key
                    ? "generator-lottery-button generator-lottery-button-active"
                    : "generator-lottery-button"
                }
                onClick={() =>
                  selectLottery(
                    lottery.key,
                  )
                }
              >
                <span>
                  {lottery.name}
                </span>

                <small>
                  {getGameSize(lottery)} dezenas
                </small>
              </button>
            ),
          )}
        </div>

        <div className="generator-rule-summary">
          <div>
            <span>
              Universo de dezenas
            </span>

            <strong>
              {formatNumber(
                selectedLottery.minNumber,
              )}
              {" — "}
              {formatNumber(
                selectedLottery.maxNumber,
              )}
            </strong>
          </div>

          <div>
            <span>
              Dezenas por jogo
            </span>

            <strong>
              {getGameSize(selectedLottery)}
            </strong>
          </div>

          
        </div>

        <div className="generator-controls">
          <div className="generator-amount-field">
            <label htmlFor="generator-amount">
              Quantidade de jogos
            </label>

            <div>
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => {
                  setAmount(
                    (current) =>
                      Math.max(
                        MIN_GAMES,
                        current - 1,
                      ),
                  );

                  clearGeneration();
                }}
                disabled={generating || amount <= MIN_GAMES
                }
              >
                −
              </button>

              <input
                id="generator-amount"
                disabled={generating}
                type="number"
                min={MIN_GAMES}
                max={selectedLotteryKey === "lotofacil" ? LOTOFACIL_MAX_GAMES : DEFAULT_MAX_GAMES}
                step="1"
                inputMode="numeric"
                value={amount}
                onChange={
                  handleAmountChange
                }
              />

              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => {
                  setAmount(
                    (current) =>
                      Math.min(
                        selectedLotteryKey === "lotofacil"
                          ? LOTOFACIL_MAX_GAMES
                          : DEFAULT_MAX_GAMES,
                        current + 1,
                      ),
                  );

                  clearGeneration();
                }}
                disabled={generating || amount >=
                    (
                      selectedLotteryKey === "lotofacil"
                        ? LOTOFACIL_MAX_GAMES
                        : DEFAULT_MAX_GAMES
                    )
                }
              >
                +
              </button>
            </div>

            <small>
              Limite de{" "}
              {selectedLotteryKey === "lotofacil"
                ? LOTOFACIL_MAX_GAMES
                : DEFAULT_MAX_GAMES} jogos
              por geração.
            </small>
          </div>

          <button
            type="button"
            className="generator-primary-button"
            onClick={handleGenerate}
            disabled={generating}
          >
            {generating ? "Gerando jogos..." : games.length > 0 ? "Gerar novamente" : "Gerar jogos"}
          </button>
        </div>
      </section>

      {generationError && (
        <p role="alert" style={{ color: "#ef9999" }}>
          {generationError}
        </p>
      )}

      {games.length === 0 ? (
        <section className="generator-empty-state">
          <span className="generator-empty-symbol">
            PL
          </span>

          <div>
            <strong>
              Nenhum jogo disponível
            </strong>

            <p>
              Escolha a modalidade e a
              quantidade para iniciar.
            </p>
          </div>
        </section>
      ) : (
        <section className="generator-results">
          <div className="generator-results-heading">
            <div>
              <span>
                Jogos gerados
              </span>

              <strong>
                {games.length}{" "}
                {games.length === 1
                  ? "combinação"
                  : "combinações"}
              </strong>
            </div>

            <div className="generator-result-actions">
              {copyStatus && (
                <small>
                  {copyStatus}
                </small>
              )}

              <button
                type="button"
                onClick={handleCopy}
              >
                Copiar todos
              </button>
            </div>
          </div>

          {totalPages > 1 && (
            <div
              className="generator-result-actions"
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                margin: "16px 0"
              }}
            >
              <button
                type="button"
                disabled={resultPage <= 1}
                onClick={() => setResultPage(1)}
              >
                Inicio
              </button>

              <button
                type="button"
                disabled={resultPage <= 1}
                onClick={() => setResultPage(p => p - 1)}
              >
                Anterior
              </button>

              <small>
                {resultPage} / {totalPages}
              </small>

              <button
                type="button"
                disabled={resultPage >= totalPages}
                onClick={() => setResultPage(p => p + 1)}
              >
                Proxima
              </button>

              <button
                type="button"
                disabled={resultPage >= totalPages}
                onClick={() => setResultPage(totalPages)}
              >
                Ultima
              </button>
            </div>
          )}

          <div className="generator-games-list">
            {visibleGames.map(
              (game, gameIndex) => (
                <article
                  key={`${gameIndex}-${game.join("-")}`}
                  className="generator-game-card"
                >
                  <header>
                    <span>
                      Jogo{" "}
                      {String(
                        firstGameIndex + gameIndex + 1,
                      ).padStart(
                        2,
                        "0",
                      )}
                    </span>

                    <small>
                      {selectedLottery.name}
                    </small>
                  </header>

                  <div
                    className="generator-game-numbers"
                    aria-label={
                      `Jogo ${firstGameIndex + gameIndex + 1}`
                    }
                  >
                    {game.map(
                      (number) => (
                        <span
                          key={number}
                        >
                          {number}
                        </span>
                      ),
                    )}
                  </div>
                </article>
              ),
            )}
          </div>

          
        </section>
      )}
    </section>
  );
}






