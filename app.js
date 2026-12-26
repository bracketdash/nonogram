/* Nonogram: the page. The rules and the solver live in solver.js; play.js has the moves, hints, Auto and saving. */
(() => {
  "use strict";
  const S = window.NonogramSolver;
  const { UNKNOWN, FILLED, EMPTY } = S;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board"), colCluesEl = $("col-clues"), rowCluesEl = $("row-clues"), pictureEl = $("picture"), clueIn = $("clue");

  let line = 0; // the line lit up, and the one being edited in Set up: rows are 0 to n − 1, columns n to 2n − 1

  const fresh = (n) => ({ size: n, rows: Array.from({ length: n }, () => []), cols: Array.from({ length: n }, () => []) });
  const clueAt = (p, k) => (k < p.size ? p.rows[k] : p.cols[k - p.size]);
  const nameOf = (k, n) => (k < n ? `Row ${k + 1}` : `Column ${k - n + 1}`);
  const lineOf = (n, k) => Array.from({ length: n }, (_, j) => (k < n ? k * n + j : j * n + k - n));
  const picture = (marks) => marks.map((m) => (m === FILLED ? 1 : 0));

  /* ---------- the board ---------- */

  let builtFor = 0;
  let squares = [], rowEls = [], colEls = [];

  function build(n) {
    if (builtFor === n) return;
    builtFor = n;
    boardEl.style.setProperty("--n", n);
    for (const el of [colCluesEl, rowCluesEl, pictureEl]) el.textContent = "";
    const clueButton = (k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ps-plain line " + (k < n ? "line--row" : "line--col");
      b.dataset.line = k;
      return b;
    };
    colEls = Array.from({ length: n }, (_, c) => colCluesEl.appendChild(clueButton(n + c)));
    rowEls = Array.from({ length: n }, (_, r) => rowCluesEl.appendChild(clueButton(r)));
    squares = Array.from({ length: n * n }, (_, i) => {
      const el = document.createElement("button");
      const r = Math.floor(i / n), c = i % n;
      el.type = "button";
      el.className = "ps-plain sq" + (c % 5 === 4 && c < n - 1 ? " c5" : "") + (r % 5 === 4 && r < n - 1 ? " r5" : "");
      el.dataset.i = i;
      return pictureEl.appendChild(el);
    });
  }

  const rate = () => window.AnimationSpeed?.rate() ?? 1;

  function draw(page) {
    const p = page.puzzle, n = p.size, { setup } = page;
    build(n);
    if (line >= 2 * n) line = 0;
    const bad = S.clashes(p.rows, p.cols), marks = setup ? [] : page.marks;
    // Room for the clues: as many numbers as the longest one has.
    const rk = Math.max(1, ...p.rows.map((l) => l.length)), ck = Math.max(1, ...p.cols.map((l) => l.length));
    const across = n + rk * 0.72, down = n + ck * 0.62;
    boardEl.style.gridTemplateColumns = `${rk * 0.72}fr ${n}fr`;
    boardEl.style.gridTemplateRows = `${ck * 0.62}fr ${n}fr`;
    boardEl.style.aspectRatio = `${across} / ${down}`;
    boardEl.style.setProperty("--units", across);
    boardEl.classList.toggle("is-playing", !setup);
    const fill = (el, k, wrong) => {
      const clue = clueAt(p, k);
      const done = !setup && clue.length > 0 && S.clueOf(lineOf(n, k).map((i) => (marks[i] === FILLED ? 1 : 0))).join() === clue.join();
      el.textContent = "";
      for (const v of clue) el.appendChild(document.createElement("span")).textContent = v;
      el.classList.toggle("is-current", k === line);
      el.classList.toggle("is-error", wrong);
      el.classList.toggle("is-full", done);
      el.classList.toggle("is-blank", !clue.length);
      el.setAttribute("aria-label", `${nameOf(k, n)}: ${clue.length ? clue.join(" ") : "blank"}${done ? ", matches" : ""}`);
    };
    rowEls.forEach((el, r) => fill(el, r, bad.rows.includes(r)));
    colEls.forEach((el, c) => fill(el, n + c, bad.cols.includes(c)));
    const latest = [...page.latest];
    squares.forEach((el, i) => {
      const r = Math.floor(i / n), c = i % n, v = marks[i] || UNKNOWN, order = latest.indexOf(i);
      el.classList.toggle("is-on", v === FILLED);
      el.classList.toggle("is-off", v === EMPTY);
      el.classList.toggle("is-new", order >= 0);
      el.style.animationDelay = order >= 0 ? `${Math.round((order * 24) / rate())}ms` : "";
      el.classList.toggle("is-lit", line < n ? r === line : c === line - n);
      el.disabled = setup;
      el.tabIndex = i === page.selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${["not marked", "filled", "empty"][v]}`);
    });
    $("line-name").textContent = nameOf(line, n);
    if (document.activeElement !== clueIn) clueIn.value = clueAt(p, line).join(" ");
    clueIn.classList.toggle("is-invalid", line < n ? bad.rows.includes(line) : bad.cols.includes(line - n));
  }

  const page = window.PuzzlePage({
    key: "nonogram",
    most: EMPTY,
    things: "squares",
    none: "No picture fits these clues.",
    how: {
      play: "Tap a square to fill it, again to mark it empty, and once more to clear it. Drag to do several at once.",
      setup: "Numbers in order, split by spaces or dots: 3 1 2. Enter goes to the next line, and a tap on a clue jumps to it.",
    },
    /** A clue may be too long for its line: it shows red. */
    read(s) {
      const n = s.size;
      if (!S.SIZES.includes(n)) return null;
      const good = (ls) => Array.isArray(ls) && ls.length === n && ls.every((l) => Array.isArray(l) && l.length <= n && l.every((v) => Number.isInteger(v) && v >= 1 && v <= 99));
      return good(s.rows) && good(s.cols) ? { size: n, rows: s.rows.map((l) => l.slice()), cols: s.cols.map((l) => l.slice()) } : fresh(n);
    },
    random(size = 10, last) {
      line = 0;
      const p = S.parse(Playset.random.another(NonogramPuzzles[size], last && last.size === size ? S.write(last) : null));
      return { size, rows: p.rows, cols: p.cols };
    },
    clear: (p) => fresh(p.size),
    blank: (p) => ![...p.rows, ...p.cols].some((l) => l.length),
    resize: (p, n) => fresh(n),
    count: (p) => p.size * p.size,
    solve({ size, rows, cols }) {
      const none = (why) => Object.assign([], { why });
      const bad = S.clashes(rows, cols), sum = (ls) => ls.flat().reduce((a, b) => a + b, 0);
      if (bad.rows.length || bad.cols.length) return none(`${nameOf(bad.rows.length ? bad.rows[0] : size + bad.cols[0], size)}'s clue is too long to fit.`);
      if (sum(rows) !== sum(cols)) return none(`The rows fill ${sum(rows)} squares but the columns fill ${sum(cols)}. One of the clues is off.`);
      return S.solveAll(rows, cols, 2, MAX_MS);
    },
    right: (mark, answer) => !mark || (mark === FILLED) === (answer === 1),
    next(p, marks, answer) {
      const s = S.next(p.rows, p.cols, marks, answer);
      if (!s) return null;
      line = s.line; // so it's lit on the board
      return { got: s.got, words: `${nameOf(s.line, p.size)}. ${s.why || "No clue settles anything by itself here, so this is the whole row."}` };
    },
    finished: (p, marks) => S.check(p.rows, p.cols, picture(marks)),
    pace: (p) => 260 + p.size * 24,
    name: (i, v, p) => `${v === FILLED ? "Filling" : "Marking empty"} row ${Math.floor(i / p.size) + 1}, column ${(i % p.size) + 1}`,
    focus: (i) => { if (pictureEl.contains(document.activeElement)) squares[i].focus(); },
    draw,
    key(e, page) {
      if (page.setup || !(e.key === "Backspace" || e.key === "Delete")) return;
      page.mark([[page.selected, UNKNOWN]]);
    },
  });

  function goTo(k) {
    line = (k + 2 * page.puzzle.size) % (2 * page.puzzle.size);
    clueIn.value = clueAt(page.puzzle, line).join(" ");
    draw(page);
  }

  /* ---------- drawing ---------- */

  let brush = null; // while a finger or the mouse is down: { v: the mark it makes, over: the mark it covers, id }

  pictureEl.addEventListener("pointerdown", (e) => {
    const sq = e.target.closest(".sq");
    if (!sq || page.setup || e.button > 0) return;
    const i = page.selected = +sq.dataset.i, over = page.marks[i];
    brush = { over, v: (over + 1) % 3, id: `stroke ${Date.now()}` };
    if (sq.hasPointerCapture?.(e.pointerId)) sq.releasePointerCapture(e.pointerId); // so other squares hear about it
    page.mark([[i, brush.v]], brush.id);
  });
  pictureEl.addEventListener("pointermove", (e) => {
    if (!brush) return;
    const sq = document.elementFromPoint(e.clientX, e.clientY)?.closest(".sq");
    if (!sq || !pictureEl.contains(sq)) return;
    const i = +sq.dataset.i;
    if (page.marks[i] === brush.over) page.mark([[i, brush.v]], brush.id); // only over squares like the first
  });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => { brush = null; });
  // Enter and Space on the keyboard come as a click with no pointer behind it.
  pictureEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".sq");
    if (sq && e.detail === 0 && !page.setup) page.mark([[+sq.dataset.i, (page.marks[+sq.dataset.i] + 1) % 3]]);
  });

  /* ---------- the clues ---------- */

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".line");
    if (!b) return;
    goTo(+b.dataset.line);
    if (page.setup && e.detail !== 0) clueIn.focus({ preventScroll: true });
  });

  clueIn.addEventListener("input", () => {
    const p = page.puzzle, n = p.size;
    const keep = S.readClue(clueIn.value).map((v) => Math.min(v, 99)).slice(0, n); // a clue can't have more numbers than squares
    if (keep.join() === clueAt(p, line).join()) return;
    const next = { size: n, rows: p.rows.slice(), cols: p.cols.slice() };
    if (line < n) next.rows[line] = keep; else next.cols[line - n] = keep;
    page.change(next);
  });
  clueIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); goTo(line + 1); } });
  clueIn.addEventListener("blur", () => { clueIn.value = clueAt(page.puzzle, line).join(" "); });
  $("prev").addEventListener("click", () => goTo(line - 1));
  $("next").addEventListener("click", () => goTo(line + 1));

  window.NonogramApp = page;
})();
