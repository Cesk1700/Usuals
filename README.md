# Usuals😘🌹

Runs on Node 18 or newer. No database, no keys, no accounts.

    npm install
    npm start

## Putting it on Render

1. Put every file from this folder in a GitHub repo (not the zip itself, and not `node_modules`). `deep.js` is about 17 MB, which GitHub's website accepts.
2. On Render choose New, then Blueprint, and pick the repo. `render.yaml` fills in the rest. Or choose New, then Web Service, with build command `npm install`, start command `npm start` and health check path `/healthz`.
   It has to be a **Web Service** (or Blueprint), never a **Static Site**. A static site shows the page but runs no server, so nobody can join anybody and every table is you against bots. The home page says so in a red box when that happens.
3. Open the address Render gives you, start a table and send the invite.

To update a site that is already running: upload the new files over the old ones in GitHub. Render redeploys by itself. Games in progress carry on afterwards.

The free plan goes to sleep when nobody has used it for a while, so the first visitor waits for it to wake up. A paid instance stays awake and is quicker.

## Settings (environment variables, all optional)

- `DATA_DIR`: a folder on a Render disk, for example `/data`. Looks, nicknames, match history and daily scores are then saved there. Without it they live in memory, and each browser hands its own copy back after a restart.
- `LOOKUP=off`: stops the server asking Wikidata and iTunes about answers that aren't in its lists.
- `PORT`: Render sets this itself.

## Answers it didn't know

`/missing` on your site lists every answer nobody could place, with the question and how often it came up. It has no names in it. Copy it out from time to time to grow the lists; it empties on a restart unless `DATA_DIR` is set.

## Joining, leaving and coming back

- A table can be joined at any moment. In a running game the newcomer takes over a bot's seat with whatever it had. With no bot, they sit down straight away in the games where everyone plays at once and in poker (fresh 1,500 chips); in World Beef and Usual Island they watch until the next game.
- Leaving, losing signal or changing phone keeps the seat: chips, cards, lands and points. The home page shows "Your seat is waiting". The seat belongs to the friend, not to the device.
- While someone is away: in poker they are not dealt in and their chips don't move; on the two boards their turn does the minimum and never attacks, builds or trades. If everybody leaves, the game waits for up to a day.
- If the server sleeps or is redeployed mid-game, the phones hand the game back to it, encrypted, so it carries on from the same hand. `TABLE_KEY` is the password for that. The Blueprint makes one; a Web Service made by hand uses Render's own service id unless you set it.

## The look

The pictures in `img/` are 3D renders made for this site. `live.js` draws the moving light, smoke and petals behind everything, coloured by the game being played. **The `img` folder has to be uploaded to GitHub with the rest**, or the site falls back to plain colours.

## Files

`server.js` and `lookup.js` run on the server only. `social.js` holds the leaderboards, awards and nicknames: change the award names there. `games.js`, `more.js` and `daily.js` hold the rules, `deep.js` the answer lists, the rest is the site.
