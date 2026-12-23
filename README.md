# Bring Light Home

A night-time puzzle on a Lagos street. The power is back, but every cable on the street is turned the wrong way. Turn the tiles so the power reaches every house, without overloading a transformer.

**Play:** https://alafedoyinsola.github.io/bring-light-home/

## How to play

- Tap or click a tile to turn it. Right-click or Shift turns it back.
- Every house and clinic needs a cable from a transformer.
- The number on a transformer is how many houses it can carry. One more, and it trips.
- Never join two transformers, and leave no loose cable ends.
- Keyboard: arrow keys move, Space turns, R restarts, M toggles sound.

Twelve streets, from a 4×3 corner to an 8×8 street with five transformers. Stars are earned against a par number of turns. Progress is saved in your browser.

## How it is made

- **Puzzle generation** (`puzzle.js`): a random forest grows from each transformer until it covers the street. Every leaf becomes a house, so each transformer's number is exactly the houses in its own tree and every level is solvable. The tiles are then turned to random angles. Levels use fixed seeds, so everyone plays the same streets.
- **Drawing** (`game.js`): canvas, no images. Houses, transformers, glowing cables and sparks are all drawn in code.
- **Sound**: made live with the Web Audio API. No recordings or third-party music. A generator hum fades as houses light up, and crickets take over when the street is lit.
- **Tests**: `node test.mjs` checks every level starts unsolved and has a valid solution. `node test2.mjs` checks that an overloaded or joined network never lights a house.
- No build step and no dependencies. Run it locally with `node serve.mjs` and open http://localhost:8095.

## AI use

The code, drawings and sound were written with Claude (Anthropic) as an AI coding tool, directed by the author. No AI-generated images, music or voices are used.

## License

MIT
