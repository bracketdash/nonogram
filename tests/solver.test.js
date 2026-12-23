// Nonogram Solver checks. Run with: npm test, or node tests/solver.test.js
// The solver is checked against plain searches written here from scratch: every
// way to fill a line, and every picture of a small board.
const { check, eq, section, done } = require("./check.js").suite();
const S = require("../solver.js");
const P = require("../puzzles.js");
const Random = require("playset/utils").random;
const { UNKNOWN: U, FILLED: F, EMPTY: E } = S;

/** Every line of length n (as 0s and 1s). */
function everyLine(n) {
  return Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, i) => (m >> i) & 1));
}

/** The plain answer for one line: keep the fillings that match the clue and what's known, and see what they agree on. */
function plainLine(clue, known) {
  const n = known.length;
  const ways = everyLine(n).filter((l) =>
    S.clueOf(l).join() === clue.join() && l.every((v, i) => known[i] === U || (known[i] === F) === (v === 1)));
  if (!ways.length) return null;
  return known.map((_, i) => (ways.every((l) => l[i]) ? F : ways.every((l) => !l[i]) ? E : U));
}

/** Every picture of an n × n board that keeps the clues (n up to 5). */
function plainAll(rows, cols) {
  const n = rows.length;
  const fits = rows.map((clue) => everyLine(n).filter((l) => S.clueOf(l).join() === clue.join()));
  const out = [];
  (function go(r, pic) {
    if (r === n) { if (S.check(rows, cols, pic)) out.push(pic.join("")); return; }
    for (const l of fits[r]) go(r + 1, pic.concat(l));
  })(0, []);
  return out.sort();
}

section("The rules", () => {
  eq("a line's clue", S.clueOf([1, 1, 0, 1, 0, 0, 1, 1, 1]), [2, 1, 3]);
  eq("an empty line's clue is empty", S.clueOf([0, 0, 0]), []);
  eq("the room a clue needs", [S.need([2, 1, 3]), S.need([]), S.need([5])], [8, 0, 5]);
  eq("typed clues", [S.readClue("3 1 2"), S.readClue(" 3,1, 2 "), S.readClue("0"), S.readClue("")], [[3, 1, 2], [3, 1, 2], [], []]);
  const pic = [1, 0, 1, 1];
  const { rows, cols } = S.cluesOf(2, pic);
  eq("clues from a picture", [rows, cols], [[[1], [2]], [[2], [1]]]);
  check("the picture keeps them", S.check(rows, cols, pic) && !S.check(rows, cols, [1, 1, 0, 1]));
  const q = S.parse("1.1,,3|2,1,1.1");
  eq("reading a puzzle", [q.size, q.rows, q.cols], [3, [[1, 1], [], [3]], [[2], [1], [1, 1]]]);
  eq("and back again", S.write(q), "1.1,,3|2,1,1.1");
  eq("a clue too long for its line is flagged", S.clashes([[3, 1], [1]], [[1], [4]]), { rows: [0], cols: [1] });
});

section("One line, against every filling", () => {
  const rng = Random.seeded(11);
  let same = true, tried = 0;
  for (let t = 0; t < 3000 && same; t++) {
    const n = 1 + Math.floor(rng() * 9);
    const truth = Array.from({ length: n }, () => (rng() < 0.5 ? 1 : 0));
    let clue = S.clueOf(truth);
    if (rng() < 0.15) clue = clue.concat([1 + Math.floor(rng() * 2)]); // now and then a clue that's wrong
    const known = truth.map((v) => (rng() < 0.3 ? (v ? F : E) : rng() < 0.05 ? (v ? E : F) : U));
    const want = plainLine(clue, known), got = S.line(clue, known);
    tried++;
    if (JSON.stringify(want) !== JSON.stringify(got)) {
      same = false;
      check(`clue ${clue} on ${known}`, false, `${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    }
  }
  check(`the same as listing every filling, on ${tried} lines`, same);
});

section("Whole boards, against every picture", () => {
  for (const [n, trials] of [[3, 200], [4, 200], [5, 60]]) {
    const rng = Random.seeded(n * 13);
    let same = true, none = 0, one = 0, many = 0;
    for (let t = 0; t < trials && same; t++) {
      const pic = Array.from({ length: n * n }, () => (rng() < 0.5 ? 1 : 0));
      const { rows, cols } = S.cluesOf(n, pic);
      if (rng() < 0.15) rows[Math.floor(rng() * n)] = [1 + Math.floor(rng() * 2)]; // and some that are wrong
      const plain = plainAll(rows, cols);
      const mine = S.solveAll(rows, cols, 1e9).map((p) => p.join("")).sort();
      if (plain.join("|") !== mine.join("|")) {
        same = false;
        check(`${n} × ${n}: ${S.write({ rows, cols })}`, false, `${plain.length} answers, solver found ${mine.length}`);
      }
      if (!plain.length) none++; else if (plain.length === 1) one++; else many++;
    }
    check(`${n} × ${n}: every answer, and only those, on ${trials} boards`, same);
    check(`${n} × ${n}: some with no answer, one, and many (${none}, ${one}, ${many})`, none > 3 && one > 3 && many > 3);
  }
});

section("The puzzles", () => {
  for (const n of S.SIZES) {
    const list = P[n] || [];
    let ok = true;
    for (const text of list) {
      const p = S.parse(text);
      const answers = S.solveAll(p.rows, p.cols, 2);
      if (p.size !== n || p.cols.length !== n || answers.length !== 1 || !S.check(p.rows, p.cols, answers[0])) {
        ok = false;
        check(`${n} × ${n}: ${text}`, false, `${answers.length} answers`);
      }
    }
    check(`${n} × ${n}: ${list.length} puzzles, each with exactly one answer`, ok && list.length >= 10);
    check(`${n} × ${n}: all different`, new Set(list).size === list.length);
  }
});

section("Hard cases", () => {
  // A checkerboard's clues, 20 × 20: every line "1 1 1 ...", two answers.
  const n = 20, alt = Array.from({ length: n * n }, (_, i) => (Math.floor(i / n) + (i % n)) % 2);
  const { rows, cols } = S.cluesOf(n, alt);
  const t0 = Date.now();
  const got = S.solveAll(rows, cols, 2, 4000);
  check("a 20 × 20 checkerboard finds its two answers fast", got.length === 2 && Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
  // Noise with very many answers: the time limit stops it.
  const rng = Random.seeded(3);
  const t1 = Date.now();
  for (let k = 0; k < 5; k++) {
    const pic = Array.from({ length: n * n }, () => (rng() < 0.5 ? 1 : 0));
    const c = S.cluesOf(n, pic);
    S.solveAll(c.rows, c.cols, 2, 200);
  }
  check("the time limit is kept", Date.now() - t1 < 5 * 200 + 1500, `${Date.now() - t1} ms`);
  eq("clues that add up differently have no answer", S.solveAll([[1], [1]], [[2], [1]]).length, 0);
});

section("A step at a time", () => {
  // Every puzzle can be shown whole, one step at a time. Then with clues taken out, so there
  // are several answers: a step that says why must be right in every one that fits what's shown.
  const start = (p) => new Array(p.size * p.size).fill(S.UNKNOWN);
  const as = (v) => (v ? S.FILLED : S.EMPTY);
  const holds = (shown, a) => shown.every((v, i) => !v || v === as(a[i]));
  const fresh = (shown, s) => s.got.length > 0 && s.got.every(([i]) => !shown[i]);
  const agrees = (s, a) => s.got.every(([i, v]) => v === as(a[i]));
  const add = (shown, s) => { const out = shown.slice(); for (const [i, v] of s.got) out[i] = v; return out; };
  const complete = (shown, a) => a.every((v, i) => !v || shown[i] === S.FILLED);
  const read = (n, text) => S.parse(text);
  const answers = (p, limit, ms) => S.solveAll(p.rows, p.cols, limit, ms);
  const step = (p, shown, answer) => S.next(p.rows, p.cols, shown, answer);
  // Another picture's clues, often with several answers.
  const thin = (p, rng) => ({ size: p.size, ...S.cluesOf(p.size, Array.from({ length: p.size * p.size }, () => (rng() < 0.5 ? 1 : 0))) });
  let steps = 0, reasoned = 0, ok = true;
  const walk = (p, all) => {
    const answer = all[0];
    let shown = start(p), left = 2000;
    for (let s; ok && (s = step(p, shown, answer)) && left--;) {
      steps++;
      if (s.why) reasoned++;
      const fits = all.filter((a) => holds(shown, a));
      const wrong = !fresh(shown, s) || !agrees(s, answer) || (s.why && !fits.every((a) => agrees(s, a)));
      if (wrong) { ok = false; check("a good step", false, `${S.write ? S.write(p) : p.cells} ${JSON.stringify(s)}`); }
      shown = add(shown, s);
    }
    if (ok && !complete(shown, answer)) { ok = false; check("it ends with the whole answer", false, S.write ? S.write(p) : p.cells); }
  };
  for (const n of S.SIZES) for (const text of P[n]) walk(read(n, text), answers(read(n, text), 1, Infinity));
  check(`every puzzle, to the end: ${steps} steps, ${reasoned} with a reason`, ok && reasoned / steps > 0.6, `${reasoned} of ${steps}`);
  const rng = Random.seeded(12);
  let several = 0;
  for (let t = 0; t < 80; t++) {
    const n = S.SIZES[t % 2], list = P[n];
    const p = thin(read(n, list[Math.floor(rng() * list.length)]), rng);
    const all = answers(p, 60, 1000);
    if (all.gaveUp || all.length < 2 || all.length >= 60) continue;
    several++;
    walk(p, all);
  }
  check(`and ${several} with several answers: no step claims too much`, ok && several >= 10, several);
});

done();
