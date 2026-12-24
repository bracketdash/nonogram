# Nonogram Solver

A nonogram (also called Picross, Griddlers or paint by numbers) hides a picture in a grid. Each row and column has a clue: the lengths of its runs of filled squares, in order, with at least one empty square between runs.

1. Go here: https://bracketdash.github.io/nonogram/
2. Pick the board size: 5 × 5, 10 × 10, 15 × 15 or 20 × 20.
3. Type each line's clue in the box: numbers in order, split by spaces, dots or commas (`3 1 2`). Enter (or the arrow beside the box) goes on to the next line: the rows top to bottom, then the columns left to right. Tap a clue beside the board to jump to it. Leave a line blank, or type 0, if nothing in it is filled.
4. A clue too long for its line turns red.
5. Tap Solve. If the rows and columns fill different numbers of squares, it says so (one of the clues was typed wrong). If no picture fits, the bar turns red. If more than one fits, it shows one and says so.
6. Or tap *Show one line* for just the next row or column worth looking at, with the squares its clue settles by itself. A dot marks a square known to be empty.
7. **Auto** keeps showing lines until the picture is done. With no puzzle in, it starts on a random one. Turn on *Auto goes on to another puzzle* to keep it going, and use the arrow at the top right to speed it up.
8. Or fill in a random puzzle, one with exactly one answer.

Undo goes back a step, whether that was Solve, one more line shown or a change to the puzzle, Clear starts the size over, and the puzzle is saved in your browser.

## How it works

The solver works a line at a time. For one line, it finds every way the clue's runs could be laid out over what's already known (filled, empty or not yet known), quickly, by working out square by square whether the rest of the line can still hold the rest of the runs. A square that's filled in every layout is filled; one that's empty in every layout is empty. A change in a row means its columns get looked at again, and so on until nothing changes.

Most puzzles are solved by that alone. When it stalls, each unknown square is tried both ways: if one way leads to a line no layout fits, the square must be the other way, and squares both ways agree on are settled too. Only when that finds nothing does the solver guess, and look for a second answer, which is how it knows there's more than one.

Real puzzles take milliseconds. Clues from a random scatter of squares can have so many answers that the search can't finish, so the solver stops after four seconds and says so rather than freeze the page.

The random puzzles (12 of each size, in `puzzles.js`) were made from random scatters of squares, smoothed into blobs for the bigger sizes; any whose clues fit more than one picture were thrown away.

Showing one line at a time picks the row or column whose clue settles the most squares by itself. When no clue settles any, it shows the row with the fewest squares left, from the full answer, and says so.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. Its utils plugin saves the puzzle with its undo history and picks the random puzzles. All of it loads from jsDelivr, and the switch for how fast Auto goes comes from [Hatchlings](https://github.com/bracketdash/hatchlings), so the folder is just the page, `app.js` (the page's code), `solver.js` (the rules and the solver), `puzzles.js` (the random puzzles), `autoplay.js` (the Auto button) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/solver.test.js` checks the clue reading and writing, the one-line logic against listing every filling of the line (3,000 lines, some with wrong clues or wrong squares), the whole solver against every picture of 3 × 3, 4 × 4 and 5 × 5 boards (every answer and only those, on 460 boards), that each puzzle in `puzzles.js` has exactly one answer, and that the time limit holds. It also shows every puzzle a step at a time to the end, and checks that a step which gives a reason holds in every answer that fits what's shown, on puzzles with several answers. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
