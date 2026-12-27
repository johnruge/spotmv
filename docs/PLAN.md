# spotmv web: the plan

Turn spotmv from a Python CLI into a web app: open playlists side by side,
drag songs or a whole artist between them, review the changes, confirm, undo.

This file is the source of truth for what gets built and in what order. Each
task below is one pull request. To change direction, edit this file.

## Decisions

| Question | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language, one set of types from the Spotify response to the screen, one deploy |
| Framework | Next.js (React) on Vercel | Screen and server live in one app, and every PR gets its own preview link |
| Do we need a backend? | Yes, but not a separate one | Spotify tokens must stay out of the browser, so Next.js server routes hold them and make every Spotify call |
| Do we need a database? | Not until task 12 | Sign-in fits in an encrypted cookie and backups fit in the browser. The first thing that needs a database is the "request a spot" form |
| Python CLI | Removed | The web app replaces it. The rules it taught us are below, and its [last version](https://github.com/johnruge/spotmv/tree/432926e/legacy) stays in the history |

## How it fits together

```
browser  ->  Next.js server routes  ->  MusicService  ->  Spotify
                                                      ->  fake Spotify (demo, tests)
```

`MusicService` is one TypeScript interface with two implementations. The demo
and the tests use the fake one. Only a signed-in person uses the
real one.

## Rules carried over from the CLI

1. Nothing is written until the user confirms the exact changes shown.
2. Add to the destination before removing from the source. A failure halfway
   leaves a duplicate, never a lost song.
3. Tracks are the same only if their Spotify URI is the same.
4. Save a backup before any write, and offer undo from it.
5. Batch writes: 100 tracks for playlists, 50 for Liked Songs.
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
- [x] **08d Real artists.** The demo's playlists stay made up, but the songs in
  them are real, with titles from MusicBrainz. Covers stay drawn. (needs 08c)
- [x] **08e Graphite glass.** Closer to a music app: mid-grey glass, a header
  coloured by each playlist's cover, round controls, and a brighter green.
  Its own colours, font and logo, so nobody takes it for Spotify. (needs 08d)

**Checkpoint:** share the demo link. Decide what to change before stage 2.

### Stage 2: real Spotify

- [ ] **09 Sign in with Spotify.** PKCE login, tokens in an encrypted cookie
  that browser code can't read, and a disconnect button that clears everything.
  *By hand: add the redirect address in Spotify's dashboard and the secrets in Vercel.*
- [ ] **10 Read real playlists.** Real `MusicService` reads, cached to protect
  the shared quota, with a friendly message when it runs out. (needs 09)
- [ ] **11 Write to real playlists.** Batched writes with the rules above.
  Keep backups in the browser so undo survives a reload.
  (needs 07, 10) *By hand: try it on a throwaway playlist before merging.*

### Stage 3: let people in

- [ ] **12 Request a spot.** A form that stores name and Spotify email, a real
  count of spots left, a version for when it's full, rate limits, and a way to
  delete an entry. Adds Postgres with a least-privilege user.
  *By hand: create the database, and add each person in Spotify's dashboard.*
- [ ] **13 Self-hosting guide.** Write up running it with your own Spotify app.
  (needs 11)

### Later, not planned yet

- Plain-English edits with AI. Spotify's policy forbids putting its content into
  AI models, so the model would only turn the user's sentence into a command.
  Recheck the policy first.
- Copying from other people's playlists, if one test request shows it works.
- Applying for Spotify's Business tier, if people ask to join.
