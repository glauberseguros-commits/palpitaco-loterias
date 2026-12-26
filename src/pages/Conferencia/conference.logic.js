export const MAX_GAMES = 5000;
export const PAGE_SIZE = 100;

export const PRIZE_HITS = Object.freeze({
  lotofacil: [15, 14, 13, 12, 11],
  "mega-sena": [6, 5, 4],
  quina: [5, 4, 3, 2],
  lotomania: [20, 19, 18, 17, 16, 15, 0],
});

export function formatNumber(value) {
  return String(value).padStart(2, "0");
}

export function parseGames(text, lottery) {
  const expectedSize = lottery.betSize ?? lottery.drawSize;

  const lines = String(text || "")
    .split(/\r\n|\n|\r/)
    .map((value, index) => ({
      text: value.trim(),
      line: index + 1,
    }))
    .filter(item => item.text.length > 0);

  if (lines.length === 0) {
    throw new Error("Informe pelo menos um jogo.");
  }

  if (lines.length > MAX_GAMES) {
    throw new Error(
      `Limite de ${MAX_GAMES} jogos por conferência.`
    );
  }

  const games = [];
  const invalid = [];
  const seen = new Set();

  let duplicates = 0;

  for (const item of lines) {
    const prefix = item.text.match(
      /^Jogo\s+(\d+)\s*:\s*/i
    );

    const content = prefix
      ? item.text.slice(prefix[0].length).trim()
      : item.text;

    const label = prefix
      ? `Jogo ${prefix[1]}`
      : `Jogo ${games.length + invalid.length + 1}`;

    let reason = "";

    if (!/^\d{1,2}(?:[\t ,;]+\d{1,2})*$/.test(content)) {
      reason = "Formato de dezenas inválido.";
    }

    const numbers = reason
      ? []
      : content.split(/[\t ,;]+/).map(Number);

    if (!reason && numbers.length !== expectedSize) {
      reason =
        `Esperadas ${expectedSize} dezenas; ` +
        `recebidas ${numbers.length}.`;
    }

    if (
      !reason &&
      numbers.some(n =>
        !Number.isInteger(n) ||
        n < lottery.minNumber ||
        n > lottery.maxNumber
      )
    ) {
      reason =
        `Dezena fora do intervalo ` +
        `${formatNumber(lottery.minNumber)} a ` +
        `${formatNumber(lottery.maxNumber)}.`;
    }

    if (
      !reason &&
      new Set(numbers).size !== numbers.length
    ) {
      reason = "Dezenas repetidas no mesmo jogo.";
    }

    if (reason) {
      invalid.push({
        line: item.line,
        reason,
      });

      continue;
    }

    const key = numbers
      .slice()
      .sort((a, b) => a - b)
      .join("-");

    if (seen.has(key)) {
      duplicates++;
    }

    seen.add(key);

    games.push({
      id: item.line,
      label,
      numbers,
    });
  }

  return {
    total: lines.length,
    games,
    invalid,
    duplicates,
  };
}

export function validateDraw(result, lottery, contest = null) {
  if (
    !result ||
    result.lotteryKey !== lottery.key ||
    !Number.isSafeInteger(Number(result.contest)) ||
    Number(result.contest) < 1
  ) {
    throw new Error("Resultado oficial incompatível.");
  }

  if (
    contest !== null &&
    Number(result.contest) !== contest
  ) {
    throw new Error("Concurso retornado incorretamente.");
  }

  if (
    !Array.isArray(result.numbers) ||
    result.numbers.length !== lottery.drawSize
  ) {
    throw new Error("Quantidade de dezenas sorteadas inválida.");
  }

  if (
    result.numbers.some(value =>
      !(
        typeof value === "number" ||
        (
          typeof value === "string" &&
          /^\d{1,2}$/.test(value)
        )
      )
    )
  ) {
    throw new Error("Resultado oficial contém dados inválidos.");
  }

  const numbers = result.numbers.map(Number);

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

  return numbers;
}

export function checkGames(games, drawNumbers, lottery) {
  const drawn = new Set(drawNumbers);
  const prizeHits = new Set(PRIZE_HITS[lottery.key]);

  const distribution = Array(
    lottery.drawSize + 1
  ).fill(0);

  let eligible = 0;
  let maxHits = 0;

  const results = games.map(game => {
    const matched = game.numbers.filter(
      number => drawn.has(number)
    );

    const hits = matched.length;
    const prizeBand = prizeHits.has(hits);

    distribution[hits]++;

    if (prizeBand) eligible++;
    if (hits > maxHits) maxHits = hits;

    return {
      ...game,
      hits,
      matched,
      prizeBand,
    };
  });

  return {
    results,
    distribution,
    total: results.length,
    eligible,
    maxHits,
  };
}