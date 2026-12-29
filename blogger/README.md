# Dispatch

A small app for writing and posting to Blogger from the phone. It lives at `loganchungr.github.io/blogger/` (unlinked from the site, and marked for search engines to skip). It looks like Logbook and uses Logbook's styles (`../logbook/app.css`), its theme, accent color and text size.

## Setting it up (once)

Blogger only lets an app post for you after you sign in with Google, and Google wants each app to have a client ID. Making one takes about five minutes on a computer:

1. Go to https://console.cloud.google.com/projectcreate and make a project (any name).
2. **APIs & Services → Library**: turn on **Blogger API v3** and **Google Drive API**.
3. **Google Auth Platform** (called **OAuth consent screen** in older menus): choose **External**, fill in the app's name and your email, and under **Audience → Test users** add your own Google account. Leave it in **Testing**. Then only the accounts you list can sign in, and Google doesn't need to review the app.
4. **Clients** (or **Credentials**) → **Create client** → **Web application**. Under **Authorized JavaScript origins** add `https://loganchungr.github.io`. Under **Authorized redirect URIs** add `https://loganchungr.github.io/blogger/`, with the slash at the end.
5. Copy the **Client ID** into `CLIENT_ID` near the top of `app.js` and commit it. The ID isn't secret: it only works with the addresses listed in step 4, and only for the test users in step 3. (Or paste it into the app's Settings instead, on each device.)

Then, on the phone:

1. Open `loganchungr.github.io/blogger/` in Safari, tap Share → **Add to Home Screen**, and open it from the Home Screen.
2. Tap **Sign In With Google**. Google warns that the app isn't verified; it's your own app, so tap **Continue**, and allow Blogger and Drive.
3. If the account has more than one blog, pick one in Settings.

## How it works

- **Tabs:** Drafts (posts only on this phone, then scheduled posts, then drafts), New Post, and Posted (with search). The circle-arrow button at the top left refreshes the lists.
- **Writing:** a title, labels (tap "Add labels"; labels you've used before are offered), and the post itself. **Aa** has headings, bold, italic, underline, strikethrough, lists, quotes, alignment and a divider. The chain button adds a link to the selected words, or edits the link you're in. **</>** shows the post's HTML to edit by hand.
- **Saving:** everything is saved on the phone as you type. A new post or a draft also saves to Blogger as a draft 15 seconds after you stop typing, when you go back to the list, and when the app goes to the background. A post that's already up changes on the blog only when you tap **Update**. If you leave with changes that aren't up yet, it asks whether to update the blog, keep the changes on the phone, or discard them.
- **Posting:** **Publish** asks first, then posts now, or on a date you choose: a later date schedules the post, an earlier one posts it with that date (to backdate it). The ••• menu has the rest: view or share a posted post, publish a scheduled one now or change its date, revert to draft, open the post in Blogger's own editor, and delete (which goes to Blogger's trash).
- **Photos:** Blogger's API can't take photos, so they're saved to a **Dispatch photos** folder in your Google Drive, shared as "anyone with the link", and the post shows them from Google's image server (`lh3.googleusercontent.com/d/…`). That address works well but isn't one Google promises to keep. If it ever stops, photos would need to move somewhere else. Medium (1,600 pixels on the long side) is the default; Large is 2,400; both leave out location data. Original uploads the file as it is. Tap a photo in a post to remove it, or to try a failed upload again. The app can only see files it made itself, not the rest of your Drive.
- **Things Blogger posts can hold that a phone can't edit by hand** (scripts, embedded videos and other frames, forms) show as grey lines and are kept exactly as written. **</>** edits them.
- **Signing in:** Google's sign-in for web apps lasts an hour. After that, Dispatch sends you to Google and straight back when you next open it (you may see a flash of Google's page). Whatever you were writing is kept and reopened.
- If the same post is changed somewhere else (on blogger.com) while it has unsaved changes here, the one saved last wins.

## Markdown on the blog

`markdown.js` lets you type Markdown straight into a post, in Blogger's own editor (Compose or HTML view) or in Dispatch. The post is stored as typed, and the reader's browser formats it. To turn it on, in Blogger go to **Theme → ▾ → Edit HTML** and add this line just above `</body>`:

```html
<script defer='defer' src='https://loganchungr.github.io/blogger/markdown.js'></script>
```

To turn it off, take the line out. Posts themselves are never changed.

- **Works:** `# headings`, `**bold**`, `*italic*`, `~~strikethrough~~`, `` `code` ``, `[links](https://…)`, `![photos](https://…)`, `>` quotes, `-` and `1.` lists (indent two spaces to nest), `---` or `***` dividers, and code between lines of three backticks. It mixes with formatting that's already there. Tables, footnotes and the main site's own rules (hashtags, photo grids, players) aren't included.
- **Stricter than usual, so ordinary writing stays as typed:** a list needs two items or more, emphasis has to start and end on one line, and marks inside a word (`5*3*2`, `f**k`) don't count.
- **To show a mark as typed,** put a backslash before it (`\*`), or wrap the passage in `<div class="no-md">` in the HTML view.
- **Only the blog's own pages show it formatted.** Feed readers, emails made from the feed, and link previews show the Markdown as typed.

## Files

`index.html` (the screens), `app.css` (what's added to Logbook's styles), `app.js` (the app), `google.js` (signing in, Blogger and Drive), `markdown.js` (for the blog itself, not the app; see above), `sw.js` (keeps the app's files for offline use), the icons and `manifest.webmanifest`. There's no build step. The site's build copies this folder as it is.
