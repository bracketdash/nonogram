/* Nonogram Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.NonogramSolver;
  const STORAGE_KEY = "nonogram";
  const HISTORY_LIMIT = 200;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const colCluesEl = $("col-clues");
  const rowCluesEl = $("row-clues");
  const pictureEl = $("picture");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");
  const clueIn = $("clue");

  const fresh = (n) => ({ size: n, rows: Array.from({ length: n }, () => []), cols: Array.from({ length: n }, () => []) });

  /** A saved puzzle, or a fresh 10 × 10: whatever comes in, a good state comes out. A clue may be too long for its line: it shows red. */
  function normalize(s) {
    const n = s && S.SIZES.includes(s.size) ? s.size : 10;
    const good = (ls) => Array.isArray(ls) && ls.length === n &&
      ls.every((l) => Array.isArray(l) && l.length <= n && l.every((v) => Number.isInteger(v) && v >= 1 && v <= 99));
    if (!s || !good(s.rows) || !good(s.cols)) return { ...fresh(n), solved: false, shown: null };
    // What the steps so far have settled, square by square, or null when the answer isn't being shown that way.
    const shown = Array.isArray(s.shown) && s.shown.length === n * n && s.shown.every((v) => v === S.UNKNOWN || v === S.FILLED || v === S.EMPTY) ? s.shown.slice() : null;
    return { size: n, rows: s.rows.map((l) => l.slice()), cols: s.cols.map((l) => l.slice()), solved: !!s.solved, shown };
  }

  let state = normalize(null);
  let history = Playset.store.history(HISTORY_LIMIT);
  let line = 0; // the line being edited: rows are 0 to n − 1, columns n to 2n − 1
  let answer = null;
  let pending = 0;
  let again = false; // Auto goes on to another puzzle

  const clueAt = (k) => (k < state.size ? state.rows[k] : state.cols[k - state.size]);
  const nameOf = (k) => (k < state.size ? `Row ${k + 1}` : `Column ${k - state.size + 1}`);

  function load() {
    const saved = Playset.store.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = Playset.store.history(HISTORY_LIMIT, saved.history, normalize);
    again = saved.again === true;
    if (Number.isInteger(saved.line) && saved.line >= 0 && saved.line < 2 * state.size) line = saved.line;
  }

  function save() {
    Playset.store.write(STORAGE_KEY, { state, line, history: history.list, again }, { shrink: () => history.halve() });
  }

  function change(next) {
    history.push(state);
    state = normalize({ ...next, solved: false, shown: null });
    if (line >= 2 * state.size) line = 0;
    forget();
    update();
  }

  function forget() {
    answer = null;
    latest = null;
    pending++;
    show("");
  }

  /* ---------- the board ---------- */

  let builtFor = 0;
  let squares = [], rowEls = [], colEls = [];

  function build() {
    const n = state.size;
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
      const el = document.createElement("span");
      const r = Math.floor(i / n), c = i % n;
      el.className = "sq" + (c % 5 === 4 && c < n - 1 ? " c5" : "") + (r % 5 === 4 && r < n - 1 ? " r5" : "");
      return pictureEl.appendChild(el);
    });
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  const rate = () => window.AnimationSpeed?.rate() ?? 1;

  function draw() {
    build();
    const n = state.size;
    const bad = S.clashes(state.rows, state.cols);
    // Room for the clues: as many numbers as the longest one has.
    const rk = Math.max(1, ...state.rows.map((l) => l.length)), ck = Math.max(1, ...state.cols.map((l) => l.length));
    const across = n + rk * 0.72, down = n + ck * 0.62;
    boardEl.style.gridTemplateColumns = `${rk * 0.72}fr ${n}fr`;
    boardEl.style.gridTemplateRows = `${ck * 0.62}fr ${n}fr`;
    boardEl.style.aspectRatio = `${across} / ${down}`;
    boardEl.style.setProperty("--units", across);
    const fill = (el, k, clue, wrong) => {
      el.textContent = "";
      for (const v of clue) el.appendChild(document.createElement("span")).textContent = v;
      el.classList.toggle("is-current", k === line);
      el.classList.toggle("is-error", wrong);
      el.classList.toggle("is-blank", !clue.length);
      el.setAttribute("aria-label", `${nameOf(k)}: ${clue.length ? clue.join(" ") : "blank"}`);
    };
    rowEls.forEach((el, r) => fill(el, r, state.rows[r], bad.rows.includes(r)));
    colEls.forEach((el, c) => fill(el, n + c, state.cols[c], bad.cols.includes(c)));
    squares.forEach((el, i) => {
      const r = Math.floor(i / n), c = i % n;
      const v = !answer ? S.UNKNOWN : state.shown ? state.shown[i] : answer[i] ? S.FILLED : S.UNKNOWN;
      el.classList.toggle("is-on", v === S.FILLED);
      el.classList.toggle("is-off", v === S.EMPTY);
      const order = latest ? latest.indexOf(i) : -1;
      el.classList.toggle("is-new", order >= 0);
      if (order >= 0) el.style.animationDelay = `${Math.round((order * 24) / rate())}ms`;
      el.classList.toggle("is-lit", line < n ? r === line : c === line - n);
    });
    const names = { [S.UNKNOWN]: "not known yet", [S.FILLED]: "filled", [S.EMPTY]: "empty" };
    const known = answer && (state.shown || answer.map((v) => (v ? S.FILLED : S.EMPTY)));
    pictureEl.setAttribute("aria-label", known ? `The picture, row by row: ${Array.from({ length: n }, (_, r) => known.slice(r * n, r * n + n).map((v) => names[v]).join(" ")).join("; ")}` : "The picture, not solved yet");
    $("line-name").textContent = nameOf(line);
    if (document.activeElement !== clueIn) clueIn.value = clueAt(line).join(" ");
    clueIn.classList.toggle("is-invalid", line < n ? bad.rows.includes(line) : bad.cols.includes(line - n));
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = !state.rows.some((l) => l.length) && !state.cols.some((l) => l.length);
    $("solve").disabled = $("clear").disabled;
    $("step").disabled = $("solve").disabled || (!!answer && !state.shown); // all of it is up already
  }

  function update() {
    draw();
    if (!auto.on || state.solved) save(); // (it saves when it stops, too)
  }

  function show(how, words) {
    bar.className = "ps-status-bar" + (how ? " " + how : "");
    note.hidden = !words;
    note.textContent = words || "";
    said.textContent = auto.on && how !== "is-done" ? "" : how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No picture fits these clues." : words || "";
  }

  let several = false; // whether the answer found is one of several
  let latest = null;   // what the last step showed, to point it out

  /** Show the next step of the answer and how it's known, or after a reload, just the steps shown before. */
  function takeStep(resume) {
    const n = state.size;
    state.shown = state.shown || new Array(state.size * state.size).fill(S.UNKNOWN);
    latest = null;
    let words = "";
    const s = resume ? null : S.next(state.rows, state.cols, state.shown, answer);
    if (s) {
      for (const [i, v] of s.got) state.shown[i] = v;
      latest = s.got.map(([i]) => i);
      line = s.line; // so it's lit on the board
      words = `${nameOf(s.line)}. ${s.why || "No clue settles anything by itself here, so this is the whole row."}`;
      if (several) words += " (This puzzle has more than one answer. These steps lead to one of them.)";
    }
    if (answer.every((v, i) => !v || state.shown[i] === S.FILLED)) {
      state.shown = null;
      state.solved = true;
      show("is-done", words);
    } else show("", words);
    update();
  }

  /**
   * Find the answer and show it all, or with `step`, only its next step ("resume" shows the steps
   * shown before). Undo goes back to what was shown, unless this only brings back what was up (`again`).
   */
  function solve(step = false, again = false) {
    if (step && answer && state.shown) {
      history.push(normalize(state));
      takeStep();
      return;
    }
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const before = answer && !state.shown ? null : normalize(state); // null: all of the answer is up already
      if (!step) state.shown = null;
      latest = null;
      const { rows, cols } = state;
      const bad = S.clashes(rows, cols);
      const sum = (ls) => ls.reduce((t, l) => t + l.reduce((a, b) => a + b, 0), 0);
      let found = [];
      answer = null;
      state.solved = false;
      if (bad.rows.length || bad.cols.length) {
        const k = bad.rows.length ? bad.rows[0] : state.size + bad.cols[0];
        show("is-error", `${nameOf(k)}'s clue is too long to fit.`);
      } else if (sum(rows) !== sum(cols)) {
        show("is-error", `The rows fill ${sum(rows)} squares but the columns fill ${sum(cols)}. One of the clues is off.`);
      } else {
        found = S.solveAll(rows, cols, 2, MAX_MS);
        answer = found[0] || null;
        state.solved = !!answer && !found.gaveUp;
        if (!answer && found.gaveUp) show("is-error", "This one was taking too long, so it stopped. Check the clues.");
        else if (!answer) show("is-error", "No picture fits these clues.");
        else if (found.length > 1) show("is-done", "More than one picture fits these clues. Here's one.");
        else if (found.gaveUp) show("is-done", "Here's one answer. It ran out of time to check for a second.");
        else show("is-done");
      }
      if (answer && before && !again) history.push(before);
      if (step && answer) {
        several = found.length > 1;
        state.solved = false;
        takeStep(step === "resume");
        return;
      }
      update();
    }, 30);
  }

  /** Fill in a puzzle of this size, one with exactly one answer. */
  let lastPuzzle = null;
  function random() {
    const text = Playset.random.another(NonogramPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    line = 0;
    change(S.parse(text));
    clueIn.value = clueAt(line).join(" ");
  }

  let next = 0;
  const auto = Autoplay($("auto"), {
    rate,
    step() {
      if (bar.classList.contains("is-busy")) return 60;
      if (answer && !state.shown) return undefined;
      const n = state.size;
      solve(true);
      if (bar.classList.contains("is-busy")) return 60;
      if (!state.solved) return 260 + n * 24;
      if (again) {
        clearTimeout(next);
        next = setTimeout(function go() {
          if (document.querySelector("dialog[open]")) { next = setTimeout(go, 500); return; }
          random();
          auto.start();
        }, 3000);
      }
      return undefined;
    },
    onChange(on) {
      if (on) clearTimeout(next); // (it also stops by itself at the end, with the next one on its way)
      // With nothing to solve, or with it solved already, start on a new one.
      if (on && ($("solve").disabled || (answer && !state.shown))) random();
      if (!on) update();
    },
  });

  function goTo(k) {
    line = (k + 2 * state.size) % (2 * state.size);
    clueIn.value = clueAt(line).join(" ");
    update();
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".line");
    if (!b) return;
    auto.stop();
    goTo(+b.dataset.line);
    if (e.detail !== 0) clueIn.focus({ preventScroll: true });
  });

  clueIn.addEventListener("focus", () => auto.stop());
  clueIn.addEventListener("input", () => {
    const clue = S.readClue(clueIn.value).map((v) => Math.min(v, 99));
    const n = state.size, now = clueAt(line);
    if (clue.join() === now.join()) return;
    // A clue can't have more numbers than squares; anything past that is dropped.
    const changed = { ...state, rows: state.rows.slice(), cols: state.cols.slice() };
    const keep = clue.slice(0, n);
    if (line < n) changed.rows[line] = keep; else changed.cols[line - n] = keep;
    if (keep.join() === now.join()) return;
    change(changed);
  });

  clueIn.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); goTo(line + 1); }
  });
  clueIn.addEventListener("blur", () => { clueIn.value = clueAt(line).join(" "); });

  $("prev").addEventListener("click", () => goTo(line - 1));
  $("next").addEventListener("click", () => goTo(line + 1));
  $("solve").addEventListener("click", () => { auto.stop(); solve(); });
  $("step").addEventListener("click", () => { auto.stop(); solve(true); });

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    clearTimeout(next);
    line = 0;
    change(fresh(n));
    if (auto.on) random();
  });

  /** Is this the same puzzle, whatever is shown of its answer? */
  const samePuzzle = (a, b) => JSON.stringify({ ...a, solved: 0, shown: 0 }) === JSON.stringify({ ...b, solved: 0, shown: 0 });

  /** After a reload or an Undo: show as much of the answer as was up then. */
  function showAgain() {
    if (state.solved) solve(false, true);
    else if (state.shown) solve("resume", true);
  }

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    clearTimeout(next);
    auto.stop();
    const was = state;
    state = normalize(history.undo());
    if (line >= 2 * state.size) line = 0;
    clueIn.value = clueAt(line).join(" ");
    if (answer && state.shown && samePuzzle(state, was)) { // a step or two back, or the steps from before Solve
      pending++;
      takeStep("resume");
      return;
    }
    forget();
    update();
    showAgain();
  });

  $("clear").addEventListener("click", () => { clearTimeout(next); auto.stop(); line = 0; change(fresh(state.size)); clueIn.value = ""; });

  $("random").addEventListener("click", () => { clearTimeout(next); random(); });
  $("again").addEventListener("change", (e) => { again = e.target.checked; if (!again) clearTimeout(next); save(); });
  addEventListener("pagehide", save);

  window.NonogramApp = { get state() { return state; }, auto };
  load();
  $("again").checked = again;
  draw();
  showAgain();
})();
