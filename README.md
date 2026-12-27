# spotmv

Move songs between your Spotify playlists in bulk. Open up to six playlists side
by side, search for an artist, and drag all their songs onto a playlist. Review
the changes, apply them, and undo them if you change your mind.

**[Try the demo](https://spotmv.vercel.app/demo)**. It runs on made-up playlists,
so it needs no Spotify account. Using your own playlists, from a copy running on
your own computer, is the next step: [docs/PLAN.md](docs/PLAN.md) says what is
being built and in what order.

spotmv started as a command-line tool. Its
[last version](https://github.com/johnruge/spotmv/tree/432926e/legacy) is still in
the history.

## Finding your way around

- `lib/music/`: the rules, as plain functions with no screen or network.
  `staging.ts` works out what a list of changes will do, `apply.ts` sends them and
  takes the backup, and `fake.ts` stands in for Spotify.
- `components/desk/`: the editing screen. Start at `desk.tsx`. `drag.tsx` and
  `swarm.ts` do the dragging.
- `app/`: the pages.

## Development

Needs Node 24 (`.nvmrc`).

```bash
npm ci
npm run dev
```

The demo is at `/demo`.

The checks, which also run on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # once
npm run test:browser              # uses the build from the step before
```

## Licence

[MIT](LICENSE)
