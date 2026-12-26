export const PERIODS = [10, 30, 50, 100, 500, "all"];

export function validateHistoryPage(
  payload,
  lottery,
  cursor = null,
  limit = 100
) {
  if (
    payload?.ok !== true ||
    payload.lotteryKey !== lottery.key
  ) {
    throw new Error("Histórico indisponível.");
  }

  const latest = Number(payload.pagination?.latestContest);

  if (!Number.isInteger(latest) || latest < 1) {
    throw new Error("Histórico indisponível.");
  }

  const start = cursor === null ? latest : cursor;

  if (start > latest || start < 1) {
    throw new Error("Histórico inconsistente.");
  }

  const expected = Math.min(limit, start);

  if (
    !Array.isArray(payload.results) ||
    payload.results.length !== expected
  ) {
    throw new Error("Existem concursos ausentes no período.");
  }

  const results = payload.results.map((draw, index) => {

    if (
      draw.lotteryKey !== lottery.key ||
      Number(draw.contest) !== start - index ||
      !Array.isArray(draw.numbers) ||
      draw.numbers.length !== lottery.drawSize
    ) {
      throw new Error("Resultado oficial inconsistente.");
    }

    if (
      draw.numbers.some(
        n => typeof n !== "number" &&
          !(typeof n === "string" && /^\d{1,2}$/.test(n))
      )
    ) {
      throw new Error("Dezenas inválidas.");
    }

    const numbers = draw.numbers.map(Number);

    if (
      numbers.some(n =>
        !Number.isInteger(n) ||
        n < lottery.minNumber ||
        n > lottery.maxNumber
      ) ||
      new Set(numbers).size !== numbers.length
    ) {
      throw new Error("Dezenas oficiais inválidas.");
    }

    return {
      contest: Number(draw.contest),
      drawDate: draw.drawDate,
      numbers
    };
  });

  const next = start - expected || null;

  if (
    (payload.pagination.nextCursor === null
      ? null
      : Number(payload.pagination.nextCursor)) !== next ||
    payload.pagination.hasMore !== (next !== null)
  ) {
    throw new Error("Paginação histórica inconsistente.");
  }

  return { latest, results };
}

export async function loadHistory(
  lottery,
  period,
  cache,
  requestPage,
  signal,
  onProgress = () => {}
) {
  if (!PERIODS.includes(period)) {
    throw new Error("Período inválido.");
  }

  function checkAbort() {
    if (signal.aborted) {
      throw new DOMException("Cancelado", "AbortError");
    }
  }

  let entry = cache.get(lottery.key);

  if (!entry) {

    checkAbort();

    const response = await requestPage(
      lottery.key, null, signal
    );

    checkAbort();

    const first = validateHistoryPage(
      response, lottery
    );

    entry = {
      latest: first.latest,
      items: first.results
    };

    cache.set(lottery.key, entry);
  }

  const target = period === "all"
    ? entry.latest
    : Math.min(period, entry.latest);

  onProgress(Math.min(entry.items.length, target), target);

  while (entry.items.length < target) {

    checkAbort();

    const cursor = entry.latest - entry.items.length;

    const response = await requestPage(
      lottery.key, cursor, signal
    );

    checkAbort();

    const page = validateHistoryPage(
      response, lottery, cursor
    );

    if (page.latest < entry.latest) {
      throw new Error("Histórico atualizado durante a consulta.");
    }

    entry.items.push(...page.results);

    onProgress(Math.min(entry.items.length, target), target);
  }

  return entry.items.slice(0, target);
}

export function summarizeStatistics(draws, lottery) {

  if (!draws.length) {
    throw new Error("Nenhum concurso encontrado.");
  }

  const frequency = new Map();
  const lastSeen = new Map();

  for (
    let n = lottery.minNumber;
    n <= lottery.maxNumber;
    n++
  ) {
    frequency.set(n, 0);
  }

  const parity = Array(lottery.drawSize + 1).fill(0);
  const repetitions = Array(lottery.drawSize + 1).fill(0);

  let latestRepetitions = null;

  draws.forEach((draw, index) => {

    for (const n of draw.numbers) {
      frequency.set(n, frequency.get(n) + 1);

      if (!lastSeen.has(n)) {
        lastSeen.set(n, index);
      }
    }

    const even = draw.numbers.filter(n => n % 2 === 0).length;

    parity[even]++;

    if (index + 1 < draws.length) {

      const previous = new Set(draws[index + 1].numbers);

      const repeated = draw.numbers
        .filter(n => previous.has(n))
        .length;

      repetitions[repeated]++;

      if (index === 0) {
        latestRepetitions = repeated;
      }
    }
  });

  const numbers = [...frequency].map(([number, count]) => ({
    number,
    count,
    frequency: count / draws.length * 100,
    delay: lastSeen.has(number) ? lastSeen.get(number) : null
  }));

  return {
    count: draws.length,
    newest: draws[0],
    oldest: draws.at(-1),
    numbers,
    parity,
    repetitions,
    latestRepetitions,
    comparisons: draws.length - 1
  };
}
