# Nonogram

A nonogram (also called Picross, Griddlers or paint by numbers) hides a picture in a grid. Each row and column has a clue: the lengths of its runs of filled squares, in order, with at least one empty square between runs.

Play it by hand, get the next step with its reason, or put in a puzzle from somewhere else and see the answer.

1. Go here: https://bracketdash.github.io/nonogram/
2. Pick a size, 5 × 5, 10 × 10, 15 × 15 or 20 × 20, and there's a puzzle waiting. Tap a square to fill it, again to mark it empty with a dot, and once more to clear it. Drag to paint several at once. The page says so when you've solved it. Undo takes back a move, *Start over* clears yours, and *New puzzle* brings another, one with exactly one answer.
3. Stuck? *Show one line* gives the next line that can be worked out from what's on the board, and how. If something you put in isn't right, it takes that off first. **Solve** shows the whole answer.
4. **Auto** keeps showing lines until it's solved. Turn on *Auto goes on to another puzzle* to keep it going, and use the arrow at the top right to speed it up.
5. Turn off *Show hints* to play without any of that. Auto is still there for watching.
6. To copy in a puzzle from a book or a newspaper, pick **Set up**. Type each line's clue in the box: numbers in order, split by spaces, dots or commas (`3 1 2`). Enter goes on to the next line: the rows top to bottom, then the columns left to right. Tap a clue beside the board to jump to it. A clue too long for its line turns red. Then pick **Play** to work it out yourself, or tap **Solve**. If it has more than one answer, it shows one and says so; if it has none, the bar turns red.

What the puzzle gives can't be changed while you play, and what the solver shows is in a different color from what you put in. It's all saved in your browser.

## How it works

The solver works a line at a time. For one line, it finds every way the clue's runs could be laid out over what's already known (filled, empty or not yet known), quickly, by working out square by square whether the rest of the line can still hold the rest of the runs. A square that's filled in every layout is filled; one that's empty in every layout is empty. A change in a row means its columns get looked at again, and so on until nothing changes.

Most puzzles are solved by that alone. When it stalls, each unknown square is tried both ways: if one way leads to a line no layout fits, the square must be the other way, and squares both ways agree on are settled too. Only when that finds nothing does the solver guess, and look for a second answer, which is how it knows there's more than one.

Real puzzles take milliseconds. Clues from a random scatter of squares can have so many answers that the search can't finish, so the solver stops after four seconds and says so rather than freeze the page.

The puzzles (12 of each size, in `puzzles.js`) were made from random scatters of squares, smoothed into blobs for the bigger sizes; any whose clues fit more than one picture were thrown away.

Showing one line at a time picks the row or column whose clue settles the most squares by itself. When no clue settles any, it shows the row with the fewest squares left, from the full answer, and says so.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the help window and the light / dark / system switch. Its utils plugin saves the puzzle with its undo history and picks the puzzles. All of it loads from jsDelivr, and the switch for how fast Auto goes comes from [Hatchlings](https://github.com/bracketdash/hatchlings), so the folder is just the page, `app.js` (the page's code), `play.js` (the moves, hints, Undo and saving, the same in all nine of these puzzle pages), `solver.js` (the rules and the solver), `puzzles.js` (the puzzles) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/solver.test.js` checks the clue reading and writing, the one-line logic against listing every filling of the line (3,000 lines, some with wrong clues or wrong squares), the whole solver against every picture of 3 × 3, 4 × 4 and 5 × 5 boards (every answer and only those, on 460 boards), that each puzzle in `puzzles.js` has exactly one answer, and that the time limit holds. It also shows every puzzle a step at a time to the end, and checks that a step which gives a reason holds in every answer that fits what's shown, on puzzles with several answers. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
