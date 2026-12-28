# spotmv

Move every song by an artist from one Spotify playlist to another in one drag.

- Open up to six playlists side by side, or two on a phone.
- Gather an artist's songs from your whole library.
- Sort a playlist, remove duplicates, or move and copy every song in it.
- Compare two playlists, and see what one is made of.

Nothing is saved until you've seen what will change and applied it, and you can
undo it afterwards.

**[Try the demo](https://spotmv.vercel.app/demo)**. It uses mock playlists. To
edit your own, run it on your computer with the steps below.
[docs/PLAN.md](docs/PLAN.md) lists what was built and why.

spotmv started as a command-line tool. Its
[last version](https://github.com/johnruge/spotmv/tree/432926e/legacy) is still in
the history.

## Use it with your own playlists

Spotify only opens an app to everyone when a registered business runs it. For
everyone else, the way to use it is with a Spotify app of your own, which takes
about ten minutes and needs Spotify Premium. The
[set-up page](https://spotmv.vercel.app/setup) has more detail, and what to know first.

1. Create an app in the [Spotify dashboard](https://developer.spotify.com/dashboard).
   Choose "Web API", and add this redirect address exactly:
   `http://127.0.0.1:8888/callback`
2. Install [Node 24](https://nodejs.org), then:

   ```bash
   git clone https://github.com/johnruge/spotmv.git
   cd spotmv
   npm ci
   cp .env.example .env
   ```

3. Put the app's client ID in `.env`. You don't need the client secret.
4. Run `npm run mine`, open http://127.0.0.1:8888 and connect Spotify.

Already have a `.env` from the command-line version? It works as it is.

To get a newer version later, stop it with Ctrl+C, then:

```bash
git pull
npm ci
npm run mine
```

Your sign-in and history are encrypted in `.spotmv/`, which git ignores, and the
key is in `~/.config/spotmv/`. The app only answers to your own computer.

**History** can go back to before any save from the last 30 days, even after a
restart. Older ones are deleted, because Spotify doesn't let apps keep its data for
good. Disconnecting deletes the sign-in and the history.
If the sign-in ended by itself, delete `.spotmv/` to clear the history sooner.

Try it on a small playlist first. Spotify also limits how much an app can ask
for. If you reach that, spotmv stops and says when to come back.

## Finding your way around

- `lib/music/`: the rules, as plain functions with no screen or network.
  `staging.ts` works out what a list of changes will do, `apply.ts` sends them and
  takes the backup, and `fake.ts` stands in for Spotify.
- `lib/spotify/`: signing in and talking to the real Spotify, on the server only.
- `components/desk/`: the editing screen. Start at `desk.tsx`. `drag.tsx` and
  `swarm.ts` do the dragging.
- `components/landing/`: the moving picture of the app on the home page.
- `app/`: the pages. The pointer that guides you through the demo is in
  `app/demo/guide.tsx`.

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
