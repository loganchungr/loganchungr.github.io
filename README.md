# Loggin’ Chung

A personal log. Posts are Markdown files in `entries/`; GitHub turns them into pages each time something is pushed.

## Writing a post

Add a file to `entries/` named `YYYY-MM-DD-anything.md`, for example `2026-10-23-a-new-thought.md`, and its photos to `entries/images/` (the shortcut does both). Each publish then files the post in a folder for its month, `entries/2026/10/`, and its photos beside it in `entries/2026/10/images/` (see "Filing" below).

- The date comes from the filename and decides which day of the calendar the post lands on. To backdate a post, start its title with the date instead: `# 2026-10-22 after a long day` lands on October 22, and the date is trimmed from the title. Impossible dates (like `2026-20-10`) are ignored.
- The title is the first `# Heading` in the file. If there isn’t one, the title comes from the filename.
- Tag a post by typing `#hashtags` anywhere in the text. Hashtags inside code are ignored.
- Everything else is standard Markdown (the same rules GitHub's preview follows), and plain HTML works too. This site adds only a few rules of its own:
  - `## Heading 2`s are centered.
  - A photo is linked from the post's own folder: `![](images/photo.jpg)`.
  - Photos on lines next to each other (blank lines between are fine) become a grid of squares; a lone photo stays full width.
  - Outside links open in a new tab.
  - A video file written like a photo, `![](images/clip.mov)` (as Logbook writes them), plays in place. A post's cover is always its first photo, not a video.
  - A YouTube link on a line by itself (paste it from YouTube's Share button) becomes the video, full width. A YouTube link inside a sentence stays a link.
  - A link to an audio file (`.mp3`, `.m4a`, `.wav` and the like) on a line by itself becomes a player in a dotted frame, captioned with the file's name. To caption it something else, write it as a link: `[late set, second tune](https://www.dropbox.com/…/song.mp3?…)`. A Dropbox share link works as copied (it's switched to `raw=1` so it plays); keep it shared as "anyone with the link". An audio file in the post's own folder works too: `images/song.mp3`. An audio link inside a sentence stays a link.
  - Quotes written the way the shortcut writes them (a blank `>` line after every line) keep their shape: a blank line that's just `>` is a new line, and an empty line in Notes starts a new stanza. Quotes already in standard Markdown are left alone.

Commit and push. The site republishes itself in about a minute, so nothing else needs updating.

## Styles

Every page links `site.css`, which holds what they share: colors for both themes, fonts, links and nav, dotted boxes, round buttons, the lightbox, and the Pale Blue Dot background in dark mode. Each page's own `<style>` block holds only what's unique to it. To change a color or border everywhere, edit `site.css`. Each publish adds a version to every page's link to `site.css` and `theme.js` (`site.css?v=68aed297`), so a browser that saved the old copy fetches the new one; keep the links in the pages plain.

`theme.js` picks light or dark (from the device setting, or the toggle button it adds) and sets `data-theme` on the page; it has no styles of its own. A new page needs both lines in its `<head>`:

```html
<script src="theme.js"></script>
<link rel="stylesheet" href="site.css">
```

## Publishing

Every push to `update-2` runs `.github/workflows/publish.yml`, which runs `build/build.js` and puts the result on GitHub Pages. The exception is a push of nothing but photos in `entries/images/`: the shortcut sends a post's photos one at a time ahead of the post, and they go live with it, so the post's own publish starts right away instead of waiting behind one for each photo. To add a photo to a post that's already up, send it along with an edit to the post, put it straight into the post's folder (`entries/2026/11/images/`), or use "Run workflow" on the Actions tab. The build copies the pages, styles, scripts and photos (but not the posts' Markdown, `watch-notes.csv`, `mailing-list.gs`, this README or other hidden and working files) and adds:

- `posts/`: each post as its own page. The lightbox loads these one at a time, and each also works on its own at its own address.
- `posts.json`: the small index the calendar draws from (dates, titles, tags, cover photos) plus the newest missives (short notes in `missives/` that scroll past along the bottom of the home page; switched off for now with `MISSIVES = false` in `index.html`).
- `search.json`: every post's plain text, loaded only when someone uses the search box.
- `audio.json`: every audio file in the posts (newest post first), loaded only when someone picks "listen" on the media page (`media.html`).
- `archive.html`: the list of every post by year and month is filled in where the page says `<!-- archive: … -->`. The rest of the page is edited like any other.

So a visitor downloads the page, one small index, and only the posts they open, however many posts there are. Progress and any errors show on the repo's Actions tab, which also has a "Run workflow" button to republish by hand.

Before building, it files new posts and photos (below) and saves the changes, along with any new rows in `watch-notes.csv`, in a single push.

### Filing

So no folder grows too long to browse on GitHub (which lists at most 1,000 files in a folder), posts and photos are kept by month:

```
entries/2026/11/2026-11-03 tsunami.md
entries/2026/11/images/2AC5225E-….jpg
```

The shortcut keeps sending everything to the top of `entries/` and to `entries/images/`; `build/tidy.js` moves it into place at the start of each publish:

- Each post goes to its month by its date, so a backdated post goes by the date in its title. If you change a post's date, it moves to the new month on the next publish.
- Each photo a post shows goes to the `images/` folder beside it, and the link becomes `images/photo.jpg`. A photo whose post hasn't arrived yet waits in `entries/images/` until it does, so photos and posts can arrive in any order. A photo two months' posts both show is copied to both.
- Newest wins, as in one folder: a post sent again under the same name replaces the copy already filed, and a photo sent again replaces the one beside its post.
- Filenames are tidied: spaces at the start and before `.md` (the shortcut sometimes adds them) and the characters Windows can't have in a filename (`* : ? " < > | \`, which come from *italics* or a colon in a title) are removed, in `entries/` and `missives/`. So posts sort by date and the repo opens on any computer.

A post's address and title don't change when it's filed. You can also edit a filed post where it is on GitHub, or add one straight into its month folder.

This needs Settings → Pages → Source set to **GitHub Actions** (one time).

To preview locally: `node build/build.js`, then `python3 -m http.server -d _site` and open http://localhost:8000.

## Logbook

`logbook/` is a separate, private log for the phone, at `loganchungr.github.io/logbook/` and linked from nowhere. It saves entries to a private GitHub repository, not this one, and can publish an entry here when asked. See `logbook/README.md` for setup.

## Dispatch

`blogger/` is a small app for writing and posting to Blogger from the phone, at `loganchungr.github.io/blogger/` and linked from nowhere. It signs in with Google and posts straight to Blogger; nothing is saved to this repository. See `blogger/README.md` for setup.

## Lookout

`lookout.html` lists every upcoming event from the two Google Calendars, in the site's style, with "music" and "not necessarily music" filters. The build reads the calendars' public feeds (`build/calendar.js`, using `build/ical.min.js`) and writes the list into the page, about 25 events at a time; the rest load as you scroll. Each event can be added to Google Calendar or downloaded as an `.ics` file. The list refreshes whenever the site publishes and around midnight, 6am, noon and 6pm New York time, so a new event shows up within about six hours without a post. GitHub can start a scheduled publish late (sometimes by an hour) or now and then skip one; the next one catches up. To refresh it right away, use "Run workflow" on the Actions tab. Repeating events with no end date are listed up to a year ahead.

To mark an event you're hosting or part of, start its title with `*` on Google Calendar (`*Reading at the library`). The page drops the `*`, shows the title bold in coral brackets, and the "ft. me" filter shows just those.

## Media

`media.html` (which used to be `watch.html`; the old address forwards to it) plays one of two YouTube playlists, shuffled, starting on a random video. The playlists are set at the top of its script: `PLAYLISTS.tv` and `PLAYLISTS.movie` take the part after `list=` in each playlist's address (public or unlisted). Add or remove videos on YouTube and the page follows along, with no publishing needed. Your notes on the videos live in `watch-notes.csv`, a table with a row per video (`id`, `playlist`, `title`, `note`) that GitHub shows as a searchable table. Fill in the `note` column, on GitHub or in any spreadsheet app, and the note appears beside the "i" while that video plays. Each publish adds rows for new videos, refreshes titles and saves the table back; notes are never changed, and videos that leave the playlists keep their rows, marked as gone. Videos YouTube won't embed are skipped. Each video's description, view count and upload date come from YouTube's data service when the site publishes (`build/youtube.js`, saved as `watch.json`); that needs the `YOUTUBE_API_KEY` repository secret, and without it the info box shows titles only.

Under "TV" and "movie", "read" opens a Dropbox folder (`READING`, near the end of `media.html`'s script). Dropbox doesn't allow its own pages in a frame on another site, so to show the folder on the page itself it uses Dropbox's Embedder, which needs a free app key:

1. Go to https://www.dropbox.com/developers/apps and choose **Create app** (Scoped access, App folder, any name).
2. On the app's **Settings** tab, under **Chooser / Saver / Embedder domains**, add `loganchungr.github.io`.
3. Copy the **App key** from the same tab into `DROPBOX_APP_KEY` in `media.html`. The key isn't secret; it only works on the domains you list.

Until there's a key, the link simply opens the folder on Dropbox in a new tab. The folder has to stay shared as "anyone with the link"; a password-protected link won't show.

Beside it, "listen" lists every audio file posted to the log (each audio line described under "Writing a post"), newest first, grouped by month, each with a link back to its post. The newest 20 show first, and "more" at the bottom adds 20 older ones at a time. One player sits at the top of the screen as the list scrolls and goes on to the next track when one ends ("keep playing"), or in a shuffled order. A file named the way the recorder names them, `26.11-14-EMMA-OGIER-LAND.mp3`, is listed as recorded on November 14, 2026, under the rest of its name with spaces for dashes; a caption written in the post (`[Emma Ogier, live at Baby's All Right](…)`) is used instead. Nothing to set up: the build collects them each time the site publishes.

## Storage

Photos are nearly all of the site's size; posts are tiny. GitHub Pages allows a published site up to 1 GB, and the repo should ideally stay under 1 GB too. Deleting a photo takes it off the site, but git keeps it in the repo's history.

Each publish logs the site's size on the Actions tab. When the site reaches 75% of the limit, the publish opens an issue titled "STORAGE LIMIT at 75%", and GitHub emails you about it. It does the same at 90%, 95%, 96%, 97%, 98% and 99%, once per level.

When that happens, move a finished year's photos (the `images/` folders in `entries/2026/`) into their own repo (for example `loganchungr/photos-2026`) published with GitHub Pages at `loganchungr.github.io/photos-2026/`, which gets its own 1 GB, and point that year's posts at the new address.

## Mailing list

The signup on `context.html` (the "click here" after your email address) sends addresses to a Google Sheet through a small Apps Script. One-time setup:

1. Create a new Google Sheet. Name it anything.
2. Open Extensions → Apps Script. Delete the starter code, paste in the contents of `mailing-list.gs`, and save.
3. Click Deploy → New deployment. Choose type "Web app". Set "Execute as" to Me and "Who has access" to Anyone. Deploy, and approve the permissions prompt.
4. Copy the web app URL it gives you (it ends in `/exec`).
5. In `context.html`, paste that URL into `SIGNUP_URL` near the bottom of the file, then commit. Until this is filled in, the "Alternately, click here to give me your email" sentence stays hidden.

Addresses appear in the Sheet with a timestamp. Duplicates are ignored. If you later edit the script, use Deploy → Manage deployments → Edit → New version, or the change won’t go live. The Sheet stays private to your Google account. The URL only lets people add an address, not read the list.

To send to the list, you’ll need a way to send bulk email with an unsubscribe link and a postal address in each message. Don’t send to it from a personal inbox.
