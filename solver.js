/* Nonograms: the rules and the solver. Works as a plain <script> (window.NonogramSolver) and in Node.

   An n × n picture. Each row and column has a clue: the lengths of its runs of
   filled squares, in order, with at least one empty square between runs. An
   empty clue means a line with nothing filled.

   rows, cols: n lists of numbers each (rows top to bottom, columns left to right).
   A picture is n * n numbers, row by row: 1 filled, 0 empty. */
(function (root) {
  "use strict";

  const SIZES = [5, 10, 15, 20];
  const UNKNOWN = 0, FILLED = 1, EMPTY = 2;

  /** The squares a clue needs at the least: its runs, and a gap between each two. */
  const need = (clue) => (clue.length ? clue.reduce((a, b) => a + b, 0) + clue.length - 1 : 0);

  /** The clue a line of 0s and 1s gives. */
  function clueOf(line) {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out;
  }

  /** Does a picture keep every clue? */
  function check(rows, cols, pic) {
    const n = rows.length;
    if (!pic || pic.length !== n * n) return false;
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    for (let r = 0; r < n; r++) if (!same(clueOf(pic.slice(r * n, r * n + n)), rows[r])) return false;
    for (let c = 0; c < n; c++) if (!same(clueOf(Array.from({ length: n }, (_, r) => pic[r * n + c])), cols[c])) return false;
    return true;
  }

  /** Clues that can't work on sight: lines whose clue doesn't fit. Returns { rows: [...], cols: [...] } of line numbers. */
  function clashes(rows, cols) {
    const n = rows.length;
    return {
      rows: rows.map((c, i) => (need(c) > n ? i : -1)).filter((i) => i >= 0),
      cols: cols.map((c, i) => (need(c) > n ? i : -1)).filter((i) => i >= 0),
    };
  }

  /**
   * One line: given what's known (UNKNOWN, FILLED or EMPTY for each square),
   * what every way of laying out the clue agrees on. Returns the line with
   * those squares filled in, or null if no layout fits. Works square by square:
   * ok(p, b) says whether squares p on can hold runs b on.
   */
  function line(clue, known) {
    const n = known.length, k = clue.length;
    // nextEmpty[p]: the first square from p on known to be EMPTY (n if none).
    const blockedUntil = new Int32Array(n + 1);
    blockedUntil[n] = n;
    for (let p = n - 1; p >= 0; p--) blockedUntil[p] = known[p] === EMPTY ? p : blockedUntil[p + 1];
    const memo = new Int8Array((n + 2) * (k + 1)).fill(-1);
    const fits = (p, b) => {
      // Run b can start at p: no EMPTY square inside it, and the square after it isn't FILLED.
      const L = clue[b];
      return p + L <= n && blockedUntil[p] >= p + L && (p + L === n || known[p + L] !== FILLED);
    };
    function ok(p, b) {
      if (p >= n) return b === k;
      const key = p * (k + 1) + b;
      if (memo[key] >= 0) return memo[key] === 1;
      let yes = false;
      if (b === k) {
        yes = known[p] !== FILLED && ok(p + 1, b);
      } else {
        if (known[p] !== FILLED && ok(p + 1, b)) yes = true;
        else if (fits(p, b) && ok(p + clue[b] + 1, b + 1)) yes = true;
      }
      memo[key] = yes ? 1 : 0;
      return yes;
    }
    if (!ok(0, 0)) return null;
    // Walk every way that works, noting which squares can be filled and which empty.
    const canFill = new Uint8Array(n), canEmpty = new Uint8Array(n);
    const seen = new Uint8Array((n + 2) * (k + 1));
    (function walk(p, b) {
      if (p >= n) return;
      const key = p * (k + 1) + b;
      if (seen[key]) return;
      seen[key] = 1;
      if (b === k) {
        for (let q = p; q < n; q++) canEmpty[q] = 1;
        return;
      }
      if (known[p] !== FILLED && ok(p + 1, b)) { canEmpty[p] = 1; walk(p + 1, b); }
      if (fits(p, b) && ok(p + clue[b] + 1, b + 1)) {
        for (let q = p; q < p + clue[b]; q++) canFill[q] = 1;
        if (p + clue[b] < n) canEmpty[p + clue[b]] = 1;
        walk(p + clue[b] + 1, b + 1);
      }
    })(0, 0);
    const out = known.slice();
    for (let q = 0; q < n; q++) {
      if (canFill[q] && !canEmpty[q]) out[q] = FILLED;
      else if (!canFill[q] && canEmpty[q]) out[q] = EMPTY;
      else if (!canFill[q] && !canEmpty[q]) return null;
    }
    return out;
  }

  /**
   * Up to `limit` pictures, as a list with a `gaveUp` flag (true if it stopped
   * after `maxMs` without finishing). Each line is worked out as far as its
   * clue allows, over and over, until nothing changes. Then each unknown square
   * is tried both ways: a way that leads to a clash forces the other, and
   * squares both ways agree on are settled. Only when that finds nothing does
   * the search guess a square in the row with the fewest unknown squares.
   */
  function solveAll(rows, cols, limit = 2, maxMs = Infinity) {
    const n = rows.length;
    const answers = Object.assign([], { gaveUp: false });
    if (cols.length !== n || clashes(rows, cols).rows.length || clashes(rows, cols).cols.length) return answers;
    const total = (cs) => cs.reduce((t, c) => t + c.reduce((a, b) => a + b, 0), 0);
    if (total(rows) !== total(cols)) return answers;
    const getRow = (g, r) => g.slice(r * n, r * n + n);
    const getCol = (g, c) => Array.from({ length: n }, (_, r) => g[r * n + c]);

    function settle(g, todo) {
      while (todo.size) {
        const [key] = todo;
        todo.delete(key);
        const isRow = key < n, k = isRow ? key : key - n;
        const known = isRow ? getRow(g, k) : getCol(g, k);
        const got = line(isRow ? rows[k] : cols[k], known);
        if (!got) return false;
        for (let q = 0; q < n; q++) {
          if (got[q] === known[q]) continue;
          const i = isRow ? k * n + q : q * n + k;
          g[i] = got[q];
          todo.add(isRow ? n + q : q); // the crossing line
        }
      }
      return true;
    }

    const until = Date.now() + maxMs;
    let nodes = 0;
    (function go(g, todo) {
      if (answers.gaveUp || answers.length >= limit) return;
      if ((++nodes & 15) === 0 && Date.now() > until) { answers.gaveUp = true; return; }
      if (!settle(g, todo)) return;
      // Probe: try each unknown square both ways. A way that can't work forces the
      // other; if both can't, this branch is dead. Repeat until nothing is forced.
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < n * n; i++) {
          if (g[i] !== UNKNOWN) continue;
          const r = Math.floor(i / n), c = i % n;
          const a = g.slice(); a[i] = FILLED;
          const okA = settle(a, new Set([r, n + c]));
          const b = g.slice(); b[i] = EMPTY;
          const okB = settle(b, new Set([r, n + c]));
          if (!okA && !okB) return;
          if (okA && okB) {
            // Squares both ways agree on are settled too.
            for (let j = 0; j < n * n; j++) if (g[j] === UNKNOWN && a[j] !== UNKNOWN && a[j] === b[j]) { g[j] = a[j]; again = true; }
            continue;
          }
          g.set(okA ? a : b);
          again = true;
        }
        if ((++nodes & 15) === 0 && Date.now() > until) { answers.gaveUp = true; return; }
      }
      // Guess in the row with the fewest unknown squares left.
      let best = -1, fewest = Infinity;
      for (let r = 0; r < n; r++) {
        let u = 0;
        for (let c = 0; c < n; c++) if (g[r * n + c] === UNKNOWN) u++;
        if (u && u < fewest) { fewest = u; best = r; }
      }
      if (best < 0) {
        const pic = Array.from(g, (v) => (v === FILLED ? 1 : 0));
        if (check(rows, cols, pic)) answers.push(pic);
        return;
      }
      let c = 0;
      while (g[best * n + c] !== UNKNOWN) c++;
      for (const v of [FILLED, EMPTY]) {
        if (answers.gaveUp || answers.length >= limit) return;
        const next = g.slice();
        next[best * n + c] = v;
        go(next, new Set([best, n + c]));
      }
    })(new Uint8Array(n * n), new Set([...Array(2 * n).keys()]));
    return answers;
  }

  function solve(rows, cols) {
    return solveAll(rows, cols, 1)[0] || null;
  }

  /**
   * The next line to look at, for someone solving a step at a time: { line, got,
   * why }, or null when every filled square is known. Lines are numbered rows
   * first, then columns; `known` is what's settled so far (UNKNOWN, FILLED or
   * EMPTY for each square), `answer` the picture, and `got` the squares it
   * settles as [square, FILLED or EMPTY]. It picks the line whose clue settles
   * the most squares by itself. If none settles any, it's the row with the
   * fewest squares left, shown whole, and `why` is empty.
   */
  function next(rows, cols, known, answer) {
    const n = rows.length;
    if (answer.every((v, i) => !v || known[i] === FILLED)) return null;
    let best = null, row = -1, fewest = Infinity;
    for (let k = 0; k < 2 * n; k++) {
      const at = Array.from({ length: n }, (_, j) => (k < n ? k * n + j : j * n + k - n));
      const now = at.map((i) => known[i]), left = now.filter((v) => v === UNKNOWN).length;
      if (k < n && left && left < fewest) { fewest = left; row = k; }
      const after = line(k < n ? rows[k] : cols[k - n], now);
      if (!after) continue;
      const got = at.map((i, j) => [i, after[j]]).filter(([, v], j) => v !== now[j]);
      if (got.length && (!best || got.length > best.got.length)) best = { line: k, got, why: got.length === left ? "Its clue settles the whole line." : `Its clue settles ${got.length} ${got.length === 1 ? "square" : "squares"}.` };
    }
    if (best) return best;
    const got = [];
    for (let i = row * n; i < row * n + n; i++) if (known[i] === UNKNOWN) got.push([i, answer[i] ? FILLED : EMPTY]);
    return { line: row, got, why: "" };
  }

  /** Clues from a picture. */
  function cluesOf(n, pic) {
    return {
      rows: Array.from({ length: n }, (_, r) => clueOf(pic.slice(r * n, r * n + n))),
      cols: Array.from({ length: n }, (_, c) => clueOf(Array.from({ length: n }, (_, r) => pic[r * n + c]))),
    };
  }

  /** Read a clue typed by hand: numbers split by anything else ("3 1 2", "3,1,2"); 0s are dropped. */
  const readClue = (text) => (String(text).match(/\d+/g) || []).map(Number).filter((v) => v > 0);

  /** Puzzles as text: "rows|cols", lines split by ",", numbers in a line by "." ("" for an empty line). */
  function parse(text) {
    const [r, c] = text.split("|");
    const readLines = (s) => s.split(",").map((l) => (l ? l.split(".").map(Number) : []));
    const rows = readLines(r), cols = readLines(c);
    return { size: rows.length, rows, cols };
  }

  function write(p) {
    const join = (ls) => ls.map((l) => l.join(".")).join(",");
    return `${join(p.rows)}|${join(p.cols)}`;
  }

  const api = { SIZES, UNKNOWN, FILLED, EMPTY, need, clueOf, check, clashes, line, solveAll, solve, next, cluesOf, readClue, parse, write };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NonogramSolver = api;
})(typeof window !== "undefined" ? window : this);
