> **Discontinued.** No further releases or fixes — Atonacht stops here.
> If you want to keep working on it, fork it.

<p align="center">
  <img src="docs/readme/desktop-board.png" width="840" alt="Atonacht on a laptop: the board with To do, Doing and Done columns beside the sidebar, today's tasks and the folders">
</p>

<h1 align="center">Atonacht</h1>

<p align="center">
  <b>Daily notes and to-dos that are plain Markdown files in a folder you own.</b><br>
  One Tauri 2 + React codebase for Android, Windows, macOS and Linux. Syncthing — or any sync app — moves the<br>
  folder between devices, so there is no server in the middle and no account anywhere.
</p>

<p align="center">
  <img src="docs/readme/badge-release.svg" height="28" alt="release v0.5.0">
  <img src="docs/readme/badge-platform.svg" height="28" alt="runs on Android and desktop">
  <img src="docs/readme/badge-tests.svg" height="28" alt="319 tests">
  <img src="docs/readme/badge-licence.svg" height="28" alt="licence Apache-2.0">
  <img src="docs/readme/badge-privacy.svg" height="28" alt="no account">
  <a href="https://discord.gg/tz42eZyNtD"><img src="docs/readme/badge-discord.svg" height="28" alt="Discord: join the server"></a>
</p>

<p align="center">
  <a href="https://github.com/pham-noah/atonacht/releases/latest/download/Atonacht-v0.5.0-arm64.apk"><img src="docs/readme/button-android.svg" height="40" alt="Get the APK"></a>
  &nbsp;
  <a href="https://github.com/pham-noah/atonacht/releases/latest"><img src="docs/readme/button-desktop.svg" height="40" alt="Desktop installers"></a>
</p>

A task here is a checkbox line inside a note, so the note is the to-do list: no separate database, no import step, and
every piece of metadata Atonacht adds is plain text that Obsidian shows as written instead of choking on.

| **The folder is the database** | **Tasks live in the text** | **Sync is a file operation** |
| --- | --- | --- |
| Point it at any folder on any of your devices. Every note is a `.md` file with its own name; delete the app and the notes are still there, exactly as you left them. | `- [ ] Renew bus pass @due(9 dec) @repeat(monthly) !high #errands` is a task. So is a line you typed as `buy milk tomorrow 5pm`. Both appear in All tasks. | Share the folder with Syncthing and every device has the same notes. When two edits collide, Atonacht shows the diff and can keep both. |

<br>

<p align="center">
  <img src="docs/readme/phone-home.png" width="29%" alt="Home on a phone: today's note, its tasks, the pin bar and folders">
  <img src="docs/readme/phone-tasks.png" width="29%" alt="All tasks on a phone: 14 open tasks grouped Today, This week, Later and No date">
  <img src="docs/readme/phone-editor.png" width="29%" alt="A note on a phone: a table, three task lines with due dates and tags, a quote and a code block">
</p>

<p align="center"><sub>Home, All tasks and a note on a phone — the same files the desktop app reads.</sub></p>

## Install

**Android.** Download the APK for your phone from [the latest release](https://github.com/pham-noah/atonacht/releases/latest)
— nearly every phone made since 2018 is `arm64`; `arm` is for older 32-bit devices — open it, and allow installing from
this source when Android asks. Updates install from inside the app afterwards.

**Desktop.** `.exe` or `.msi` on Windows, `.dmg` on macOS, `.deb` / `.rpm` / `.AppImage` on Linux, all from the same
release.

The first run asks where the notes live (`~/Documents/Atonacht` by default). Share that folder with Syncthing, or leave
it local: everything works either way.

<details>
<summary><b>Everything else it does</b></summary>

**The editor shows the Markdown.** Headings are sized, `@due` / `!high` / `#tag` / `[[links]]` are styled in place, and
the raw syntax stays on screen on every line. Type `/` on a blank line — or after a bullet, a number, a `>` quote or a
checkbox — and the menu lists blocks with the Markdown they write beside the name (`## `, `- [ ] `, `| a | b |`,
```` ``` ````, `---`, `[[ ]]`). Since what it writes is the syntax itself, the menu teaches the format the file is
already in. Pasting a table, list, quote or heading from a browser converts it to Markdown, keeping a table's column
alignment and a list's nesting.

**Preview.** The eye button draws the note as written — headings, checkboxes, bullets, numbered lists, nested quotes,
`---` rules, pipe tables with their `:--` / `--:` alignment, fenced code as one block. Double-clicking a line edits just
that line: Enter writes it back, Shift+Enter adds a line, Esc cancels. A 14,000-line note renders in about 75 ms and is
memoised, and the live editor decorates only the lines on screen.

**Tasks.** Every checkbox in every note appears in All tasks, grouped Overdue / Today / This week / Later / No date, and
checking one writes back to its source note. Tap a task to rename it in place; hold it for due date, priority, repeat and
board column. On a phone, swipe right to complete and left to move to tomorrow or delete, with a live panel while
dragging and Undo after a delete. Long lists — Done included — draw 100 rows at a time and end in **Show more**.

**Board.** To do, Doing, Done plus any columns you add; a card's column is stored as `@status(doing)` in its line, and a
checked task is in Done (a repeating task dropped there starts its next round in To do). Sort by priority, due date, note
order or A–Z. Project boards are their own notes in `Boards/`, in Obsidian's Kanban format (`kanban-plugin: basic`,
columns as `##`, cards as list items), so the same file opens in both apps and dragging reorders the file. Drag with
mouse, pen, touch-hold or keyboard (Space, arrows, Space, Esc).

**Calendar and weekly review.** A day's page shows the tasks written in that day's note plus everything due. The review
takes finished tasks, then each open one to next week, someday or drop, and saves a summary note in `Weekly reviews/`.

**Links and tags.** Every note shows what it links to and what points at it; a `[[link]]` to a name no note has is shown
as missing rather than dropped. Ordinary Markdown links open in your browser — `http`, `https`, `mailto` only. Tags have
their own screen with counts, and search understands `tag:`, `in:`, `due:`, `is:` and `has:`. A result row shows the line
that actually matched, with the term marked.

**Attachments.** Paste a picture or use the paperclip: the bytes go into `Attachments/` and a link is written at the
cursor. A photo over 2000 px on its long edge is redrawn at 2000 px, quality 0.85, while PNG, GIF, SVG and AVIF are
stored exactly as they arrived so transparency survives. The preview reads them back through the folder on desktop
(Rust), on Android (SAF) and in the browser demo.

**Sync.** Share the folder with Syncthing (Syncthing-Fork on Android). Atonacht reloads as files arrive, detects
`*.sync-conflict-*` copies, shows a diff, and resolves with Keep this device / Keep other / Keep both; nothing is deleted
without going to `.trash`. Settings → Sync walks through the setup in three steps and can read Syncthing's own status
(connected devices, folder progress) with an API key.

**GitHub as a second remote.** Repository, branch and a fine-grained token in Settings → Sync. Sync fetches, reconciles
and commits — one commit per sync, not one per note — on start and every ten minutes. A note's commits are on their own
screen, with the old text and a Restore button.

**History without a repository.** Every save keeps the text it replaced, the last five versions per note, in the app's
own storage (IndexedDB; notes over 200 kB are skipped). The clock in the editor lists them under *On this device*, a
version opens as the lines that changed with everything untouched folded into one row, and Restore is undoable itself.
These versions are per device and never synced.

**Reminders.** Due-date reminders at a time you choose, plus a daily-plan and weekly-review nudge. A task can name its
own time with `@at(18:30)`, and quiet hours (22:00–07:00 by default) move anything landing inside them to the morning
instead of dropping it. On Android they are handed to the system, so they fire with the app closed; on desktop they fire
while it runs.

**On Android.** System folder picker (no "all files" permission), Today and quick-add widgets, "Add to Atonacht" in the
share sheet, app lock (fingerprint, face or screen lock), hide in recents, block screenshots, full screen, and a back
gesture that closes what is open, steps back a screen, returns to Home, then leaves the app. Widgets cannot tick tasks
off — tapping one opens the app. Updates install from inside the app: it fetches the APK for the phone's own ABI, shows
the download as it arrives, checks every byte against the size GitHub reported, then hands it to Android's installer.

**Obsidian.** A vault is already a notes folder: the same `.md` files and folders, the same `[[links]]`, front matter
Atonacht does not use left exactly as it is, boards in `Boards/` in the format both apps read. A `.obsidian/` folder
starts with a dot, so it is ignored the way `.trash` is.

**Elsewhere.** Diagnostics (version, folder, last error, copy for a bug report), command palette (Ctrl/Cmd + K), ZIP
backup and restore that never overwrites existing notes, and About with the version, the licence list and an update check.

</details>

<details>
<summary><b>The file format</b></summary>

```md
- [ ] Draft methods section @due(2026-10-30) !high #thesis [[Thesis outline]]
- [ ] Renew bus pass @due(2026-11-01) @repeat(monthly)
- [ ] Draft methods section @status(doing)
- [x] Pay rent @done(2026-10-29)
- [>] Moved to another day (written by carry-over)
- [-] Dropped in the weekly review
```

That is the whole format. Dates can also be typed the way you would say them — `Buy milk tomorrow 5pm`, `gym fri`,
`pay rent on 31 dec` — and a task with no date at all is due today. Daily notes are `Daily notes/YYYY-MM-DD.md` (the
folder is configurable). Paths starting with `.` (`.trash`, `.stfolder`, `.stversions`) are ignored. Repeats:
`daily`, `weekdays`, `weekly`, `weekly:thu`, `monthly`, `monthly:29`, `yearly`, counted from the due date or from the
completion date. Folders, pinned notes (`pinned: true` front matter, so the pin syncs), rename and move, templates in
`Templates/` (`{{title}}`, `{{date}}`, `{{long_date}}`), and a trash that empties itself after 7, 30 or 90 days — with
the deletion time in the file name, so it survives syncing. Renaming or moving a note rewrites every note that pointed
at it (`[[old]]`, `[[old|alias]]`, `[[old#heading]]`), and one Undo puts the links and the file name back.

</details>

<details>
<summary><b>Run the checks</b></summary>

```bash
npx tsc --noEmit                                   # types
npx vitest run                                     # 319 tests in 51 files, about 70 s
cargo test --manifest-path src-tauri/Cargo.toml    # 18 tests against the desktop file layer
```

The Rust tests reach what a browser test cannot: path safety, the temporary-file-then-rename save, trash names that
carry their own timestamp, and a watcher filter that ignores `.trash` and `.stversions`.

</details>

<details>
<summary><b>Build from source</b></summary>

```bash
npm install
npm run dev               # browser demo with sample notes: no real files, no notifications
npm run tauri dev         # desktop app
npm run tauri build       # desktop installers
```

Desktop needs Rust 1.77 or newer (Tauri 2's floor) and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm run android:setup     # tauri android init, then widget, share receiver, permissions, manifest and boot theme
npm run tauri android dev
npx tauri android build --apk -t aarch64     # then: bash scripts/sign-release.sh
```

CI runs the type check, the suite and `cargo test`. Pushing a tag builds installers for Windows, macOS and Linux and
signs one APK per ABI.

</details>

<details>
<summary><b>What the build weighs</b></summary>

Measured on the production bundle:

| | compressed | raw |
| --- | ---: | ---: |
| Entry chunk — Home, All tasks, Notes | 96 kB | 293 kB |
| Editor — loads the first time a note is opened | 175 kB | 519 kB |
| CSS | 12.6 kB | 60 kB |

Settings, board, calendar, library, palette, trash, weekly review, conflicts and the ZIP backup load on first use.
Saving a note re-parses only the note that changed, so typing in a 5,000-note folder never re-reads the folder. A
startup cache keeps the notes in IndexedDB so a launch shows them at once and re-reads only what changed; it never syncs
and can be turned off or cleared in Settings → Files & backup.

Installers in v0.5.0: 3.2 MB `.exe`, 4.2 MB `.msi`, 5.9 MB `.deb`, 5.9 MB `.rpm`, 10.6 MB `.dmg`, and 84 MB for the
AppImage, which carries its own web engine. Android: 17 MB for `arm`, 21 MB for `arm64`, `x86` and `x86_64`.

</details>

<details>
<summary><b>Layout</b></summary>

```
src/lib/        pure logic (tasks, repeats, daily notes, carry-over, conflicts, diff, markdown) and the file layers
                (tauriFs for desktop, safFs for Android's folder picker, memFs for the browser demo)
src/store.tsx   loads all notes, polls for changes, writes through the file layer
src/ui/         screens, live editor (live.ts + LiveEditor.tsx), settings (SettingsParts + one panel file per tab)
src-tauri/src/notes_fs.rs   desktop file layer (path safety, atomic saves, trash, watcher filter), unit tested
android/ scripts/           widget, share receiver, manifest, boot theme
docs/readme/                the pictures in this file
docs/improvement-evidence/  screenshots and DOM notes for each fix in ATONACHT_IMPROVEMENT_SPEC.md
```

</details>

## Known limits

- Android cannot swap a finished file into place, so a save briefly empties the note before writing it. Atonacht reads it
  back and rewrites if needed; leave Syncthing's "Watcher delay" at 10 s or higher. The text a save replaces is kept in
  the local version history, so even that moment is recoverable from History.
- Android checks for changes every 8 seconds; only desktop has a real file watcher (and polls every 30 s as a safety net).
- "Hide content in recent apps" needs Android 13+; older versions fall back to blocking screenshots.
- Notes deleted before 0.3 carry no deletion time; their clock starts the first time the app sees them.
- No iOS build.
- Not yet run on hardware: Android on a physical device (the folder picker with real document providers, widgets, the
  share sheet, scheduled notifications, the screenshot and recents options), the fingerprint plugin, Syncthing's status
  API against a live Syncthing, and the macOS and Linux builds. The Windows build has been launched and renders. The
  in-app update is compiled for all four Android ABIs but has not been pressed on a phone: it is the first thing to try
  on one, since only a real install proves the FileProvider hand-off and the install permission.

## Licence

Apache-2.0 (`LICENSE`). Bundled fonts are SIL OFL 1.1 (`licences/`); libraries are listed in `THIRD-PARTY.md`.

Questions, bug reports and release news: [Discord](https://discord.gg/tz42eZyNtD).
