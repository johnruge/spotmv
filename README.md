# spotmv

Move songs between your Spotify playlists. spotmv started as a command-line tool
and is becoming a web app: open two playlists side by side, drag songs or a whole
artist between them, review the changes, confirm, undo.

The web app is at an early stage. [docs/PLAN.md](docs/PLAN.md) says what is being
built and in what order. The command-line tool still works and lives in
[legacy/](legacy/README.md).

## Development

Needs Node 24 (`.nvmrc`).

```bash
npm ci
npm run dev
```

The checks, which also run on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # once
npm run test:browser              # uses the build from the step before
```

The command-line tool has its own tests:

```bash
python3 -m venv venv
./venv/bin/pip install -r legacy/requirements.txt -r legacy/requirements-dev.txt
./venv/bin/python -m pytest -q
```
