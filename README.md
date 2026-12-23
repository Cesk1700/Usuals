# Usuals😘🌹

Runs on Node 18 or newer. No database, no keys, no accounts.

    npm install
    npm start

## Putting it on Render

1. Put every file from this folder in a GitHub repo (not the zip itself, and not `node_modules`). `deep.js` is about 17 MB, which GitHub's website accepts.
2. On Render choose New, then Blueprint, and pick the repo. `render.yaml` fills in the rest. Or choose New, then Web Service, with build command `npm install`, start command `npm start` and health check path `/healthz`.
3. Open the address Render gives you, start a table and send the code round.

The free plan goes to sleep when nobody has used it for a while, so the first visitor waits for it to wake up. A paid instance stays awake and is quicker.

## Settings (environment variables, all optional)

- `DATA_DIR`: a folder on a Render disk, for example `/data`. Looks, nicknames, match history and daily scores are then saved there. Without it they live in memory, and each browser hands its own copy back after a restart.
- `LOOKUP=off`: stops the server asking Wikidata and iTunes about answers that aren't in its lists.
- `PORT`: Render sets this itself.

## Answers it didn't know

`/missing` on your site lists every answer nobody could place, with the question and how often it came up. It has no names in it. Copy it out from time to time to grow the lists; it empties on a restart unless `DATA_DIR` is set.

## If the server restarts mid-game

Everyone still on the page is put back at a table with the same code. The round in progress is lost.

## Files

`server.js` and `lookup.js` run on the server only. `social.js` holds the leaderboards, awards and nicknames: change the award names there. `games.js`, `more.js` and `daily.js` hold the rules, `deep.js` the answer lists, the rest is the site.
