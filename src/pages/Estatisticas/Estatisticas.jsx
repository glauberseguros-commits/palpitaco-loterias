import {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  LOTTERY_CATALOG
} from "../../data/lotteries";

import {
  getLotteryApiBaseUrl as getApiBase
} from "../../services/lotteryResultsService";

import {
  loadHistory,
  summarizeStatistics
} from "./statistics.logic.js";

import "./Estatisticas.css";

const fmt = n => Number(n).toLocaleString("pt-BR");

const fmtNumber = n => String(n).padStart(2, "0");

const percent = (part, total) =>
  (total ? part / total * 100 : 0)
    .toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + "%";

function dateLabel(value) {
  return typeof value === "string"
    ? value.split("-").reverse().join("/")
    : "";
}

async function requestPage(key, cursor, signal) {

  const params = new URLSearchParams({ limit: "100" });

  if (cursor !== null) {
    params.set("cursor", String(cursor));
  }

  const base = String(getApiBase()).replace(/\/+$/, "");

  const controller = new AbortController();

  const abort = () => controller.abort();

  signal.addEventListener("abort", abort, { once: true });

  if (signal.aborted) abort();

  const timeout = setTimeout(abort, 30000);

  try {

    const response = await fetch(
      base +
      "/api/lotteries/" +
      encodeURIComponent(key) +
      "/history?" +
      params.toString(),
      {
        signal: controller.signal,
        cache: "no-cache"
      }
    );

    if (!response.ok) {
      throw new Error("Não foi possível consultar os resultados.");
    }

    return await response.json();

  } finally {

    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

function Distribution({
  title,
  rows,
  total,
  label,
  latest
}) {
  return (
    <section className="stats-card">
      <h2>{title}</h2>

      {latest !== null && latest !== undefined && (
        <p className="stats-note">
          {latest} {latest === 1 ? "dezena repetida" : "dezenas repetidas"} no último concurso
        </p>
      )}

      <div className="stats-distribution">
        {rows.map((count, index) => count > 0 && (
          <div className="stats-distribution-row" key={index}>
            <div>
              <span>{label(index)}</span>
              <strong>{fmt(count)} · {percent(count, total)}</strong>
            </div>
            <div className="stats-bar">
              <span style={{
                width: (count / total * 100) + "%"
              }} />
            </div>
          </div>
        ))}

        {!total && (
          <p className="stats-note">
            Nenhuma comparação disponível.
          </p>
        )}
      </div>
    </section>
  );
}

export default function Estatisticas() {

  const [lotteryKey, setLotteryKey] = useState("lotofacil");
  const [period, setPeriod] = useState(100);
  const [sort, setSort] = useState("frequency");
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState([0, 0]);
  const [retry, setRetry] = useState(0);

  const cache = useRef(new Map());

  const lottery = LOTTERY_CATALOG.find(
    item => item.key === lotteryKey
  );

  useEffect(() => {

    const controller = new AbortController();

    setBusy(true);
    setError("");
    setReport(null);
    setProgress([0, 0]);

    const selected = LOTTERY_CATALOG.find(
      item => item.key === lotteryKey
    );

    loadHistory(
      selected,
      period,
      cache.current,
      requestPage,
      controller.signal,
      (done, total) => {
        if (!controller.signal.aborted) {
          setProgress([done, total]);
        }
      }
    )
      .then(draws => {
        if (!controller.signal.aborted) {
          setReport(summarizeStatistics(draws, selected));
          setBusy(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(
            "Não foi possível concluir a consulta do período."
          );
          setBusy(false);
        }
      });

    return () => controller.abort();

  }, [lotteryKey, period, retry]);

  const sorted = useMemo(() => {

    if (!report) return [];

    const rows = report.numbers.slice();

    rows.sort((a, b) => {

      if (sort === "number") {
        return a.number - b.number;
      }

      if (sort === "delay") {
        return (
          (b.delay ?? report.count) -
          (a.delay ?? report.count)
        ) || a.number - b.number;
      }

      return b.count - a.count || a.number - b.number;
    });

    return rows;

  }, [report, sort]);

  return (
    <section className="page stats-page">

      <header className="page-header">
        <h1>Estatísticas</h1>
      </header>

      <div className="stats-card stats-controls">

        <label>
          Modalidade
          <select
            value={lotteryKey}
            onChange={event => {
              setReport(null);
              setBusy(true);
              setLotteryKey(event.target.value);
            }}
          >
            {LOTTERY_CATALOG.map(item => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Período
          <select
            value={period}
            onChange={event => {

              setReport(null);
              setBusy(true);

              setPeriod(
                event.target.value === "all"
                  ? "all"
                  : Number(event.target.value)
              );
            }}
          >
            {[10, 30, 50, 100, 500].map(n => (
              <option key={n} value={n}>
                Últimos {n} concursos
              </option>
            ))}
            <option value="all">Histórico completo</option>
          </select>
        </label>

      </div>

      {busy && (
        <div className="stats-card" role="status">
          Consultando resultados oficiais
          {progress[1] > 0
            ? " — " + fmt(progress[0]) + " de " + fmt(progress[1])
            : "..."}
        </div>
      )}

      {error && (
        <div className="stats-card" role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetry(n => n + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {report && !busy && (
        <>

          <div className="stats-summary">
            <strong>
              {lottery.name} · {fmt(report.count)} concursos
            </strong>

            <span>
              Concursos {report.oldest.contest} a {report.newest.contest}
              {" · "}
              Último: {dateLabel(report.newest.drawDate)}
            </span>
          </div>

          <div className="stats-grid">

            <section className="stats-card">

              <div className="stats-heading">
                <h2>Frequência e atrasos</h2>

                <label>
                  Ordenar por
                  <select
                    value={sort}
                    onChange={event => setSort(event.target.value)}
                  >
                    <option value="frequency">Frequência</option>
                    <option value="delay">Atraso</option>
                    <option value="number">Dezena</option>
                  </select>
                </label>
              </div>

              <div className="stats-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Dezena</th>
                      <th>Ocorrências</th>
                      <th>Frequência</th>
                      <th>Atraso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map(item => (
                      <tr key={item.number}>
                        <td>
                          <span className="stats-number">
                            {fmtNumber(item.number)}
                          </span>
                        </td>
                        <td>{fmt(item.count)}</td>
                        <td>{percent(item.count, report.count)}</td>
                        <td>
                          {item.delay === null
                            ? "≥ " + fmt(report.count)
                            : fmt(item.delay)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="stats-note">
                Frequência: percentual de concursos com a dezena.
                Atraso: concursos consecutivos sem ocorrência.
                O símbolo ≥ indica ausência em todo o período consultado.
              </p>
            </section>

            <div className="stats-charts">

              <Distribution
                title="Repetições entre concursos"
                rows={report.repetitions}
                total={report.comparisons}
                label={n => n + (n === 1 ? " dezena" : " dezenas")}
                latest={report.latestRepetitions}
              />

              <Distribution
                title="Pares e ímpares"
                rows={report.parity}
                total={report.count}
                label={n =>
                  n + " pares / " + (lottery.drawSize - n) + " ímpares"
                }
              />

            </div>

          </div>

          <p className="stats-note">
            Fonte: Loterias CAIXA. Estatísticas históricas não
            garantem resultados futuros.
          </p>

        </>
      )}

    </section>
  );
}
