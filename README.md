# spotmv

Move songs between your Spotify playlists. spotmv started as a command-line tool
and is becoming a web app: open two playlists side by side, drag songs or a whole
artist between them, review the changes, confirm, undo.

The web app is at an early stage. [docs/PLAN.md](docs/PLAN.md) says what is being
built and in what order. The original command-line tool is no longer maintained,
but its [last version](https://github.com/johnruge/spotmv/tree/432926e/legacy)
is still in the history.

## Development

Needs Node 24 (`.nvmrc`).

```bash
npm ci
npm run dev
```

The demo is at `/demo`. It uses invented playlists, so it needs no Spotify account.

The checks, which also run on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # once
npm run test:browser              # uses the build from the step before
```
