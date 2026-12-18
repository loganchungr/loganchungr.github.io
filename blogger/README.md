# Moving to Blogger

## Posts
`blogger-import.xml` holds all 93 posts in Blogger's import format, with titles, dates and hashtags as labels.
To rebuild it after new posts: `node build/build.js`, then `node build/blogger-export.js`.

1. Make the blog on blogger.com. To be safe, try the import on a throwaway test blog first.
2. Settings → Manage blog → Import content → choose `blogger-import.xml`. Turn off "Automatically publish all imported posts" if you want to check them first.
3. Imported posts can come in as drafts. If they do, select them all under Posts and click Publish.

Photos, videos and audio aren't uploaded to Blogger. Posts link to them in this repo
(`raw.githubusercontent.com/loganchungr/loganchungr.github.io/update-2/...`), so **keep this repo public and don't delete the
`entries/` photos or the `update-2` branch**, or the pictures in old posts will break. To use another host, run the export
with `PHOTO_BASE=https://your-host/ node build/blogger-export.js`.

## Look and players (do this once)
Layout → Add a Gadget → HTML/JavaScript → paste in `theme-gadget.html`, leave the title blank, Save. It styles every
post the same way, old or new, and turns links into players. Writing a new post:
- Photos: Insert image as usual, at any size or alignment (the gadget overrides it). A lone photo shows centered, as wide
  as the column; photos next to each other (empty lines between are fine) become a grid of squares, two side by side or
  rows of three, as on the old site. Tapping one opens it full screen, with arrows to the post's other photos. If
  Blogger's own lightbox setting is on, turn it off.
- YouTube: paste the link on its own line.
- Audio: paste the Dropbox share link on its own line, as copied. It becomes a player captioned with the file's name.
  For another caption, type it on its own line and make it a link to the file.

Keep the `<![CDATA[` and `]]>` lines at the top and bottom of the gadget's style and script: they look like comments,
but they're what lets the code go into Theme → Edit HTML if it ever moves there.

Imported posts are written the same way, and the gadget rebuilds their photo grids just as the old site had them.

## Phones
The theme (Simple) is a fixed 1080px-wide page; `phones.css` lets it fit a phone's width instead. One time:

1. **Theme → Customize → Advanced → Add CSS:** paste all of `phones.css` below what's already there, and save.
2. **Theme → ⋮ → Edit HTML:** find `name='viewport'` and replace that whole `<meta …/>` tag with
   `<meta content='width=device-width, initial-scale=1' name='viewport'/>`, and save.
3. **Theme → the arrow next to Customize → Mobile settings:** choose **Desktop**, so phones get this same theme (with the
   footer gadget's photo grids, players and lightbox) instead of Blogger's separate mobile version.

## Pages
Pages → New page → switch to HTML view (the `<>` button) and paste in:
- `lookout-page.html`: the calendar (title it "calendar"). It needs a Google Calendar API key; see below.
- `about-page.html`: about you and your selected work, one row per work (title it "about")
- `contact-page.html`: Instagram and email (title it "contact")
- `listen-page.html`: every audio track posted to the blog, newest recording first, by month, in one player (title it
  "listen"). A track whose filename has no recording date (`26.11-14-…`) goes by its post's date.
  It reads the blog's own feed, so new posts' audio shows up by itself. It needs **Settings → Site feed → Allow blog
  feed** set to **Full**.

Stay in HTML view when editing these pages; switching to Compose view can mangle their scripts.

On the about page, each work is one `<div class="work">` block: copy one to add a work, or delete one to remove it. Keep
each ↗ outside its link (`<a href="…">listen</a> ↗`), or the gadget turns a lone YouTube link into a player. All three
pages hide the sidebar for themselves only.

### The calendar's API key (one time, free)
The calendar page loads the events from Google each time it's opened, so new events show up right away. Google asks for
a key for that:

1. Go to https://console.cloud.google.com and create a project (any name; no billing needed).
2. **APIs & Services → Library**, search for **Google Calendar API**, and click **Enable**.
3. **APIs & Services → Credentials → Create credentials → API key**. Copy the key (it starts with `AIza`).
4. Click the key to edit it:
   - **Application restrictions:** Websites, then add `https://loganchung-online.blogspot.com/*`.
   - **API restrictions:** Restrict key, then tick Google Calendar API.
   - Save.
5. In the calendar page's HTML, paste the key in place of `PASTE-YOUR-KEY-HERE` and update the page.

Because of those restrictions the key only works on your blog, for reading calendars, so it's fine for it to be in the
page. The two calendars have to stay public, as they are now. To mark an event you're hosting or part of, start its
title with `*` on Google Calendar, as before.

## Calendar page, written by a script

`calendar-sync.gs` rewrites the calendar page every hour as plain HTML (a heading per day, a line per event), straight from the two Google Calendars. It replaces `lookout-page.html`: no API key, no script on the page.

1. Go to script.google.com and click **New project**. Name it "Calendar page".
2. Delete what's in the editor and paste in all of `calendar-sync.gs`.
3. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file in editor**, go back to the editor, open `appsscript.json`, and replace it with `calendar-sync.appsscript.json`.
4. Check the top of the script: `PAGE_PATH` must be your calendar page's address (open the page on the blog and copy the part from `/p/`).
5. Pick **setup** in the function menu at the top and click **Run**. Allow it to see your calendars and manage your blog. Google may warn that the app isn't verified: click **Advanced**, then **Go to Calendar page**. It's your own script.
6. Open the calendar page on the blog. It should now be the plain list. From here it updates within the hour whenever the calendars change.

Don't edit the calendar page by hand: the script overwrites it. To change the intro text, colours or how far ahead it lists (`DAYS_AHEAD`), edit the script and run **updateCalendarPage** once. If a run fails, Google emails you the error.
