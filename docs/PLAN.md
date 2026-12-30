# spotmv web: the plan

Turn spotmv from a Python CLI into a web app: open playlists side by side,
drag songs or a whole artist between them, review the changes, confirm, undo.

This file is the source of truth for what gets built and in what order. Each
task below is one pull request. To change direction, edit this file.

Every task so far is done. Ideas for what could come next are at the end.

## Decisions

| Question | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language, one set of types from the Spotify response to the screen, one deploy |
| Framework | Next.js (React) | Screen and server live in one app, and every PR gets its own preview link on Vercel |
| Who can use it with real playlists? | Anyone who runs it on their own computer, with their own Spotify app | Spotify only opens an app to everyone if a registered business runs it, and otherwise allows five invited people. The website is the demo and the set-up guide |
| Do we need a backend? | Yes, but not a separate one | Spotify tokens must stay out of the browser, so Next.js server routes hold them and make every Spotify call |
| Do we need a database? | No | One person uses each copy. Sign-in and the history of saves are files in a folder git ignores |
| Python CLI | Removed | The web app replaces it. The rules it taught us are below, and its [last version](https://github.com/johnruge/spotmv/tree/432926e/legacy) stays in the history |

## How it fits together

```
browser  ->  Next.js server routes  ->  MusicService  ->  Spotify
                                                      ->  fake Spotify (demo, tests)
```

`MusicService` is one TypeScript interface with two implementations. The demo
and the tests use the fake one. The real one only exists in a copy running on
someone's own computer with their own Spotify app. The website never has it.

## Rules carried over from the CLI

1. Nothing is written until the user confirms the exact changes shown.
2. Add to the destination before removing from the source. A failure halfway
   leaves a duplicate, never a lost song.
3. Tracks are the same only if their Spotify URI is the same.
4. Save a backup before any write, and offer undo from it.
5. Batch writes: 100 tracks for playlists, 40 for Liked Songs.
6. Refuse to sort playlists that contain local files, because Spotify can't add
   them back. Undo leaves local files where they are and works around them.
7. On `QUOTA_EXCEEDED`, stop. Don't retry. Tell the user when to come back.
8. Match an artist by exact name, ignoring case, anywhere in a track's artist list.
9. Moving removes every copy of a track from the source but adds it only once.
10. Leave podcast episodes, local files and unplayable tracks alone when moving.
11. Spotify can't remove one copy of a repeated track, only all of them. To drop
    duplicates, remove the track, then add one copy back where the first one was,
    working from the top down. Those tracks get today's date as their date added.
12. Sorting replaces the first 100 tracks, then appends the rest in batches. That
    can fail halfway, which is why rule 4 matters.
13. Liked Songs isn't a playlist: it has its own endpoints and can't be sorted.

New for the web: just before writing, check the playlist's `snapshot_id`. If it
changed since the user reviewed the changes, stop and ask them to review again.

## Tasks

Do them in order unless a task says it can run alongside another. "By hand" marks
steps that happen outside the code.

### Stage 1: a demo anyone can open

- [x] **01 Set up the app.** Move the Python code to `legacy/`. Create the
  Next.js app at the root with strict TypeScript, linting, unit tests, one
  browser test and security headers. Add them to the PR checks.
  *By hand: connect the repo to Vercel.*
- [x] **02 Fake Spotify.** Define `MusicService` and an in-memory version with
  invented playlists, artists and songs. It pages results and can be told to
  fail partway through a write.
- [x] **03 Move and copy rules.** Moving, copying and collecting an artist, as
  pure functions. (needs 02)
- [x] **04 Sort and duplicate rules.** Sorting and removing duplicates, as
  pure functions. (needs 02, can run alongside 03)
- [x] **05 Playlist screen.** Playlists on the left, two open side by side,
  running on the fake data at `/demo`. (needs 02)
- [x] **06 Drag and drop.** Up to six playlists at once, and a search across all
  of them. Drag one song, several, or a whole artist. Changes collect in a tray.
  Everything also works by keyboard. Includes drawn artwork
  instead of real covers. (needs 03, 05)
- [x] **07 Review, confirm, undo.** Show exact before and after counts, apply,
  save the backup, undo. Test a failure halfway through. (needs 06)
- [x] **08 Landing page.** Explains the project, leads with the demo, and says
  how it was built. (can run alongside 06 and 07)
- [x] **08b Lighter design.** A white, plainer look, search along the top, and
  the waiting changes along the bottom. (needs 06, 08)
- [x] **08c Artists and backdrop.** Show each playlist as songs or as artists,
  see every song while dragging, view controls in the top middle, and a frosted
  look over slowly moving dots. (needs 08b)
- [x] **08d Real artists.** The demo still uses mock playlists, but the songs in
  them are real, with titles from MusicBrainz. Covers stay drawn. (needs 08c)
- [x] **08e Graphite glass.** Closer to a music app: mid-grey glass, a header
  coloured by each playlist's cover, round controls, and a brighter green.
  Its own colours, font and logo, so nobody takes it for Spotify. (needs 08d)

- [x] **08f Artist grid and sorting.** Playlists open as a grid of artists, and
  searching a playlist shows the artists found as the same cards. A sort button
  on every playlist, with album and release date added. (needs 08d)

### Stage 2: your own Spotify, on your own computer

- [x] **09 Connect Spotify.** Sign in from a copy running locally, with PKCE so
  no secret is needed. Tokens stay on the server side and never reach the
  browser. Reads and writes with the rules above, at most a few at a time, and
  a full stop when the quota runs out. A disconnect button clears everything. The
  website has no Spotify app, so none of this is switched on there.
  *By hand: try it on a throwaway playlist before using it on real ones.*
- [x] **10 Version history.** Every save is kept in an encrypted local file for
  30 days, so any of them can be gone back to, even after a restart. Going back is a save too, so it can
  be undone. (needs 09)
- [x] **11 Ask to edit at Apply.** Connecting only lets spotmv look. The first
  time a change is applied, Spotify asks to allow editing, and the reviewed
  changes are then made. (needs 10)
- [x] **12 Set-up guide.** A page on the website and a section in the README:
  how to run it with your own Spotify app, and what Spotify limits. (needs 10)

### Stage 3: finish the demo

- [x] **13 Guided demo.** A pointer that acts out the next thing to try: dragging
  an artist, reviewing, then undoing. It gets out of the way when the mouse, touch or
  keyboard is used. (needs 08f)
- [x] **14 Review fixes.** Problems found by reading tasks 09 to 13 again as a
  whole: safer saves, a safer way back from Spotify, and clearer wording.
  (needs 13)
- [x] **15 Plainer words.** A shorter, clearer home page and README.
- [x] **16 Easier sorting.** A button that says Sort, column headings you can click to
  sort, and a sorting step in the demo. (needs 04, 13)
- [x] **17 Compare, stats and whole playlists.** More from the command-line
  tool: what two playlists share, what a playlist is made of, and
  moving or copying every song in one go. (needs 07)
- [x] **18 Bigger preview.** The home page shows the whole app at work: dragging an
  artist, gathering one from every playlist, sorting, saving and undoing. (needs 16)
- [x] **19 Easier on a phone.** Two playlists at a time with smaller cards, and every
  playlist within reach along the top while something is being dragged. (needs 08f)
- [x] **20 Quicker pointer.** The demo shows what to do as soon as it opens. (needs 13)
- [x] **21 Docs up to date.** The README covers everything the app does now, and it
  and the set-up page say how to get a newer version.
- [x] **22 Two or four.** Two playlists to move between, or four to sort into. One, three
  and six are gone: they were rarely useful. (needs 08f)

### Later, not planned yet

- Plain-English edits with AI. Spotify's policy forbids putting its content into
  AI models, so the model would only turn the user's sentence into a command.
  Recheck the policy first.
- Copying from other people's playlists, if one test request shows it works.
