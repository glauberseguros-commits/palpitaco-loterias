import { useMemo, useState, useRef } from "react";

import {
  LOTTERY_CATALOG,
} from "../../data/lotteries";

import {
  getLatestLotteryResult,
  getLotteryResultByContest,
} from "../../services/lotteryResultsService";

import {
  MAX_GAMES,
  PAGE_SIZE,
  PRIZE_HITS,
  formatNumber,
  parseGames,
  validateDraw,
  checkGames,
} from "./conference.logic";

import "./Conferencia.css";

const fmt = value =>
  Number(value).toLocaleString("pt-BR");

function formatDate(value) {
  const text = String(value || "");
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : text;
}

export default function Conferencia() {
  const [lotteryKey, setLotteryKey] = useState("lotofacil");
  const [contest, setContest] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState([]);
  const [report, setReport] = useState(null);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);

  const lock = useRef(false);

  const lottery = LOTTERY_CATALOG.find(
    item => item.key === lotteryKey
  );

  const betSize = lottery.betSize ?? lottery.drawSize;

  function resetReport() {
    setReport(null);
    setError("");
    setInvalid([]);
    setPage(1);
    setFilter("all");
  }

  async function handleCheck(event) {
    event.preventDefault();

    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    resetReport();

    try {
      const parsed = parseGames(text, lottery);

      if (parsed.invalid.length) {
        setInvalid(parsed.invalid);

        throw new Error(
          `${parsed.invalid.length} jogo(s) inválido(s). ` +
          "Corrija as linhas indicadas antes de conferir."
        );
      }

      const rawContest = contest.trim();

      const selectedContest = rawContest
        ? Number(rawContest)
        : null;

      if (
        selectedContest !== null &&
        (
          !/^\d+$/.test(rawContest) ||
          !Number.isSafeInteger(selectedContest) ||
          selectedContest < 1
        )
      ) {
        throw new Error("Informe um concurso válido.");
      }

      const result = selectedContest === null
        ? await getLatestLotteryResult(lotteryKey)
        : await getLotteryResultByContest(
            lotteryKey,
            selectedContest
          );

      const drawNumbers = validateDraw(
        result,
        lottery,
        selectedContest
      );

      const checked = checkGames(
        parsed.games,
        drawNumbers,
        lottery
      );

      setReport({
        ...checked,
        official: result,
        drawNumbers,
        duplicates: parsed.duplicates,
      });

    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível conferir os jogos."
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const filtered = useMemo(() => {
    if (!report) return [];

    if (filter === "all") {
      return report.results;
    }

    if (filter === "prize") {
      return report.results.filter(game => game.prizeBand);
    }

    return report.results.filter(
      game => game.hits === Number(filter)
    );
  }, [report, filter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE)
  );

  const visible = filtered.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const drawn = new Set(
    report?.drawNumbers || []
  );

  function changeFilter(value) {
    setFilter(value);
    setPage(1);
  }

  function Pagination() {
    if (totalPages <= 1) return null;

    return (
      <nav className="conf-pagination" aria-label="Paginação">
        <button
          type="button"
          disabled={page === 1}
          onClick={() => setPage(1)}
        >
          Início
        </button>

        <button
          type="button"
          disabled={page === 1}
          onClick={() => setPage(p => p - 1)}
        >
          Anterior
        </button>

        <span>{page} / {totalPages}</span>

        <button
          type="button"
          disabled={page === totalPages}
          onClick={() => setPage(p => p + 1)}
        >
          Próxima
        </button>

        <button
          type="button"
          disabled={page === totalPages}
          onClick={() => setPage(totalPages)}
        >
          Última
        </button>
      </nav>
    );
  }

  return (
    <section className="page conference-page">
      <header className="page-header">
        <h1>Conferência</h1>
        <p>Compare seus jogos com os concursos oficiais da CAIXA.</p>
      </header>

      <form className="conf-card" onSubmit={handleCheck}>
        <h2>Selecione a modalidade</h2>

        <div className="conf-lotteries">
          {LOTTERY_CATALOG.map(item => (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              aria-pressed={item.key === lotteryKey}
              className={
                item.key === lotteryKey ? "conf-active" : ""
              }
              onClick={() => {
                if (item.key === lotteryKey) return;
                setLotteryKey(item.key);
                setContest("");
                setText("");
                resetReport();
              }}
            >
              <strong>{item.name}</strong>
              <small>
                {item.betSize ?? item.drawSize} dezenas por jogo
              </small>
            </button>
          ))}
        </div>

        <label className="conf-label" htmlFor="conf-contest">
          Concurso
        </label>

        <input
          id="conf-contest"
          type="text"
          inputMode="numeric"
          value={contest}
          disabled={busy}
          placeholder="Em branco: último concurso"
          onChange={event => {
            setContest(event.target.value);
            resetReport();
          }}
        />

        <label className="conf-label" htmlFor="conf-games">
          Jogos para conferência
        </label>

        <textarea
          id="conf-games"
          rows={9}
          value={text}
          disabled={busy}
          placeholder="Cole aqui os jogos, um por linha."
          spellCheck={false}
          onChange={event => {
            setText(event.target.value);
            resetReport();
          }}
        />

        <small className="conf-hint">
          Até {fmt(MAX_GAMES)} jogos, com {betSize} dezenas cada.
          Cole os jogos do Gerador ou digite um jogo por linha.
        </small>

        <div className="conf-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setText("");
              resetReport();
            }}
          >
            Limpar
          </button>

          <button
            type="submit"
            className="conf-primary"
            disabled={busy || !text.trim()}
          >
            {busy ? "Conferindo..." : "Conferir jogos"}
          </button>
        </div>

        {error && (
          <div className="conf-error" role="alert">
            <strong>{error}</strong>

            {invalid.slice(0, 15).map(item => (
              <p key={item.line}>
                Linha {item.line}: {item.reason}
              </p>
            ))}

            {invalid.length > 15 && (
              <p>
                Mais {invalid.length - 15} linha(s) inválida(s).
              </p>
            )}
          </div>
        )}
      </form>

      {report && (
        <>
          <section className="conf-card">
            <div className="conf-heading">
              <div>
                <h2>Resultado oficial</h2>
                <p>
                  {lottery.name} — Concurso {report.official.contest}
                </p>
              </div>

              <strong>
                {formatDate(report.official.drawDate)}
              </strong>
            </div>

            <div className="conf-numbers">
              {report.drawNumbers.map(number => (
                <span className="conf-hit" key={number}>
                  {formatNumber(number)}
                </span>
              ))}
            </div>

            <small className="conf-hint">
              Fonte: resultados oficiais das Loterias CAIXA.
            </small>
          </section>

          <section className="conf-card">
            <h2>Resumo da conferência</h2>

            <div className="conf-metrics">
              <div>
                <small>Jogos conferidos</small>
                <strong>{fmt(report.total)}</strong>
              </div>

              <div>
                <small>Nas faixas atuais de premiação</small>
                <strong>{fmt(report.eligible)}</strong>
              </div>

              <div>
                <small>Maior número de acertos</small>
                <strong>{report.maxHits}</strong>
              </div>
            </div>

            {report.duplicates > 0 && (
              <p className="conf-hint">
                {fmt(report.duplicates)} jogo(s) repetido(s)
                entre as linhas informadas. Todas as linhas
                válidas foram conferidas.
              </p>
            )}

            <h3>Faixas atuais de premiação</h3>

            <div className="conf-distribution">
              {PRIZE_HITS[lotteryKey].map(hits => (
                <button
                  key={hits}
                  type="button"
                  className={
                    filter === String(hits) ? "conf-active" : ""
                  }
                  onClick={() => changeFilter(String(hits))}
                >
                  <small>{hits} acertos</small>
                  <strong>
                    {fmt(report.distribution[hits])}
                  </strong>
                </button>
              ))}
            </div>

            <p className="conf-hint">
              Faixas conforme as regras atuais. A conferência
              não comprova o registro da aposta nem o valor do prêmio.
              Concursos históricos podem ter regras diferentes.
            </p>
          </section>

          <section className="conf-card">
            <div className="conf-heading">
              <div>
                <h2>Jogos conferidos</h2>
                <p>
                  {fmt(filtered.length)} de {fmt(report.total)} jogos
                </p>
              </div>

              <select
                aria-label="Filtrar jogos por acertos"
                value={filter}
                onChange={event => changeFilter(event.target.value)}
              >
                <option value="all">Todos os jogos</option>
                <option value="prize">Nas faixas atuais de premiação</option>

                {report.distribution.map((count, hits) => (
                  <option key={hits} value={String(hits)}>
                    {hits} acertos ({fmt(count)})
                  </option>
                ))}
              </select>
            </div>

            <Pagination />

            {visible.length === 0 && (
              <p className="conf-hint">
                Nenhum jogo nesta faixa de acertos.
              </p>
            )}

            <div className="conf-game-list">
              {visible.map(game => (
                <article className="conf-game" key={game.id}>
                  <div className="conf-game-heading">
                    <strong>{game.label}</strong>

                    <span className={
                      game.prizeBand ? "conf-prize" : "conf-score"
                    }>
                      {game.hits} {game.hits === 1 ? "acerto" : "acertos"}
                    </span>
                  </div>

                  <div className="conf-numbers">
                    {game.numbers.map(number => (
                      <span
                        className={
                          drawn.has(number) ? "conf-hit" : ""
                        }
                        key={number}
                      >
                        {formatNumber(number)}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>

            <Pagination />
          </section>
        </>
      )}
    </section>
  );
}