# X Text

A text-only reader for a list of X accounts. Static files only (`index.html`, `app.js`, `search.js`,
`parent.js`, `style.css`); no build step, no trackers, and no third-party requests until you tap a media
label, Show parent for a post that is not already saved, or the page reads its JSON from the relay
(the CSP allows images, video, and connections only from `https://x-text-relay.johnlichtenberg.workers.dev`,
and blocks every other host).

## Data
The page loads plain JSON. It tries the relay (`GET /d/<file>` on the same host as `refresh_url`) and, if
that is missing or older, the copy on GitHub Pages. The relay keeps each file in Workers KV. KV can take
up to a minute to show a write at every edge, so the page keeps the copy of `index.json` with the newer
`last_run` and sends that copy's ETag on the next check. `data/index.json` lists post shards (`data/shards/<month>.json`,
at most 400 posts each, newest shard first). The home view loads only the newest shard; **Show older posts**
and search or an account page load the rest. `data/posts.json` is still written while the archive is small,
so an older cached copy of the page keeps working. `data/following.json`, `data/site.json`, and
`data/saved-searches/<slug>.json` are unchanged. `data/parents.json` is the parent cache (also sharded under
`data/parents/` as it grows). Parents are context inside a reply and are not added to the feed or the
following list. `data/gate.json` is the compact id list the relay uses to check a Show parent click. Fetch
settings, tool arguments, raw outputs and state never leave the private folder.

## Opening page
With no `#…` in the address the page opens on @elonmusk (`#/u/elonmusk`), so a Refresh tap there asks for
@elonmusk only. Every other link (`#/u/…`, `#/search?…`, `#/saved/…`) opens as before, and the title and the
Following tab (`#/`) open the all-accounts view. To change or remove the default, edit `DEFAULT_PAGE` near the
top of `app.js` (`""` opens the Following view again).

## Refresh button
Sends `POST {"action":"refresh","source":"x-text"}` (Content-Type `application/json`, no key, no
Authorization header) to `refresh_url` in `data/site.json`: a small Cloudflare Worker relay that holds the
Grok Bot webhook URL and key as Worker secrets and wakes the refresh routine. Nothing secret is in the
site or the browser. If `refresh_url` is empty the button shows `Refresh isn't set up yet`. After a
successful send the status line is `Refreshing…`. The page then re-checks the relay `GET /d/index.json`
with `If-None-Match` every second for up to 3 minutes (a 304 is an empty response) and the GitHub Pages
copy about every 5 seconds, and reloads when either copy is newer. A tick is skipped while the previous
check is still in flight. Show parent uses the same one-second cadence for `data/parents.json`. The status shows sent / failed (HTTP code) / relay unreachable / offline. Refreshing is manual
only (no schedule); a refresh less than 10 minutes after the previous one is skipped. The relay only wakes
Grok Bot: if Grok Bot isn't running or the routine is paused, nothing refreshes and the site keeps showing
the last published data. A refresh also fetches immediate parents of new replies that are not already
saved (at most two batches of 100 ids, continuing on the next manual refresh if more remain). On an account
page the refresh fetches only that account (its new posts, plus parents and quoted originals of those posts);
from the Following view it fetches one page of the combined feed (and the following list at most once a day). Show parent
is still the fallback for older replies. A separate `/parent` route on the same relay (its
own webhook secret, not the refresh key) wakes a parent lookup only after Show parent, and only for a
reply→parent pair that is already in the saved archive. The relay's parent gate is one SQLite Durable
Object, not the archive KV: a granted wake is single-threaded on that object, and a failed object call does not wake
Grok. That is not an account-wide quota. Refresh does not read that binding; its relay cooldown stays the
per-isolate 60 second memory guard. Until `/parent` is deployed, Show parent still opens parents that are
already saved and otherwise says parent fetch isn't set up yet. Successful parent rows in `data/parents.json`
are kept. Only the negative-result list is capped.

## Status line
Shown on page load from `data/index.json` (`updated_at`, `accounts`, `post_count`, `last_run`), times in your local zone:
- `Last updated <date, time, zone> (<3 h ago>) · <N> posts from <M> accounts`, or `Never refreshed` if there is no data.
- After a Refresh tap: `Refreshing…` while polling, then the new `Last updated …` line plus one of
  `<k> new posts`, `No new posts`, or `Skipped: refreshed under 10 min ago` (every run writes `last_run`,
  even with nothing new; when publishing is enabled every run is pushed, with only `data/posts.json` committed
  when there are no new posts). After 3 min without a change the poll stops and the same neutral status line says `Still refreshing… a big catch-up can take a few minutes. Reload the page in a minute to see new posts.` Tapping Refresh or reloading the page starts that check again. Show parent's 3 min wait says `Still loading this parent… a slow lookup can take a few minutes. Reload the page in a minute to see it.` and leaves Show parent available.

## Views and search
Hash routes: `#/` combined feed · `#/u/<handle>` one account · `#/search?q=…` · `#/saved/<slug>`.
Each of those lists has an **All** / **Posts** switch at the top. **All** is the default and shows every saved row.
**Posts** keeps original posts, quotes, and self-replies (a reply whose `reply_to.username` matches the author,
ignoring case) and hides replies to other people and reposts. The choice is remembered in `localStorage` under
`xtext.view` when the browser allows storage, and held in memory when it does not. Counts and **Show more**
follow the visible rows. If Posts leaves the list empty, the page says to switch back to All to see replies and reposts.
Search syntax: `word word` (AND), `"exact phrase"`, `a OR b`, `-word`, `(group)`, `from:handle`, `to:handle`,
`is:reply`, `is:retweet`, `is:quote` (prefix `-` to exclude), `has:links`, `has:media`, `has:images`,
`has:videos` (the post's own media; a repost's is the original's), `since:YYYY-MM-DD`,
`until:YYYY-MM-DD` (UTC, exclusive), `lang:en`. Results are always newest first.

Quotes and reposts show the original inline: author (name + @username), date and full text (plus the post
it quotes, one level). Search also matches the quoted text and author.

Nothing on the page links to X. Timestamps are plain text, with the full timestamp in a tooltip. An @handle
of an account in the following list links to `#/u/<handle>`, including on that account's own page. Every
other @handle, including "Replying to", is plain text. There is no "View original post" link.

A reply starts with **Show parent**. The click reveals the parent when it is already
in the loaded archive (main feed plus saved searches, including posts outside the current filter, search, or
page) or in `data/parents.json`. That reveal is local: it does not call the relay. The preview has the parent's
author and text, with the same long-text toggle and hidden media. When the parent is a quote or repost, the
preview also includes the embedded original, one level deep. A parent that is itself a reply shows that parent's
text and a one-line "Replying to" marker, with no further parent button. If the parent is not saved, that same
click asks the relay for that one post (several clicks in the same moment share one request, at most five).
Nothing is requested while rendering, scrolling, searching, or refreshing. A saved "not available" result says
so, with no link out; **Try again** appears a day later and is another explicit click. Search matches a
reply's own text; the resolved parent is display context.

Web addresses in a post or a bio become links only when they are ordinary `http` or `https` URLs on some other
host (`rel="noopener noreferrer nofollow"`). `x.com`, `twitter.com`, `t.co`, and their subdomains are never
anchors. A `t.co` short link is replaced with its expanded destination when the post or profile stores a URL
entity (`entities.urls`, or `entities.description.urls` on a profile) whose `url` is that short link and whose
`expanded_url` is a safe destination. A short link that points at the post's own photo or video (a stored
`media_key`, or an expanded address on a pic host or a `/photo/` or `/video/` path) is left out of the text,
because **Show photo** / **Show video** already covers it. A `t.co` link with no safe destination is shown as
plain text. The public JSON does not carry those entities today: `urls` is a list of strings and is empty
whenever the text still contains `t.co`, and profile bios are the same. The private refresh would need to copy
each short link's expanded URL into that entity shape. This repo does not include that pipeline.

Long text (the post, a quoted/reposted original, or a nested quote) over 300 characters or 6 lines shows a
preview (cut at 280 characters on a word boundary, never inside a link, or after 6 lines) ending in "…" and a
**Show full post** button that expands it inline (**Show less** collapses it); the full text is already in the page
and search always matches it. The helper is `XSearch.preview` in `search.js`.

Media stay hidden. A post (or quoted/reposted original, or nested quote) that had photos, videos or GIFs shows
one small label button instead, e.g. **Show photo**, **Show 2 photos**, **Show video (0:42)**, **Show GIF**
(mixed: **Show 2 photos, video (1:05)**). Tapping it creates the `<img>`/`<video>` elements inline (photos lazy,
`referrerpolicy=no-referrer`; video with controls, `playsinline`, `preload=none`, never autoplay; GIFs loop muted)
and the label becomes **Hide …**, which removes them again. Show video and Show GIF then play the smallest
whitelist mp4 that covers the screen. The player can go fullscreen, so that size is the device-pixel width of
the clip fitted to the screen in either orientation: a 16:9 video on an iPhone 12 mini (1125×2436) needs about
2000px and stays on the 1920 file, while a 2560×1440 monitor at 2x (5120×2880) can take 3840. A variant is large
enough at 95% of that width; if none is, the largest is used. A post with no usable `variants` keeps playing
`url`. Until a tap, no media URL is in the page's DOM and
nothing is requested; any re-render (new view, search, refresh) resets every label to hidden. Alt text comes from
the post, or "Photo 1 of 2 by @user (no description)". `posts.json` stores only direct media-server URLs, checked
against an whitelist by `merge.py` (and again by the page): photos and video posters from `https://pbs.twimg.com`,
mp4 video from `https://video.twimg.com`. `url` is the default file, and `variants` (`url`, `w`, `h`, `br`, narrowest
first) lists the other sizes when they were stored; anything else is dropped (never x.com or twitter.com).
A tap loads the file from `https://x-text-relay.johnlichtenberg.workers.dev`, which fetches that same whitelist
of paths. The browser never requests `pbs.twimg.com` or `video.twimg.com` directly, so Firefox strict tracking
protection and Firefox Focus can show them. The content security policy allows images and video only from the relay.

## Jump to a post, and keeping your place
- **Show in @handle's timeline.** Every card on Following, a search or a saved search has this link. It opens
  `#/u/<handle>?at=<post id>`: the account's timeline around that post (25 posts above and below), scrolled to it and
  briefly highlighted. Every shard is loaded first, so the posts around it are all there. **Show newer posts** (above the
  list) and **Show more** (below) keep reading in either direction. If the Posts filter hides the post (for example a
  reply), that visit shows All; the saved filter choice is unchanged. The URL works on reload and can be shared.
  Back returns to the search at the scroll position it was left at.
- **Scroll position.** The feed is rebuilt when data arrives (older shards, parents, a refresh). The post under the header
  is put back at the same spot each time, and a refresh no longer shrinks the list or resets it to the first 50.
- **Back to where you were.** While you read an account's timeline the page saves the post under the header
  (`localStorage` key `xtext.pos`, one per account, at most 24) when scrolled down, and when the page is hidden. If the page
  reloads or lands at the top, a small button near the bottom offers to go back to that post; × forgets it. Within two hours the
  deeper (older) place is kept, so reading from the top after a jump does not erase it. Nothing jumps by itself.
- Back/Forward scroll positions are kept in `sessionStorage` (`xtext.nav`).

## Publishing safety
`.gitignore` is an whitelist (everything ignored except the public files below), and the publish step
stages only this hard-coded list, never `git add -A` / `git add .`: `.gitignore`, `README.md`,
`index.html`, `app.js`, `search.js`, `parent.js`, `style.css`, `tests/search.test.js`, `tests/render.test.js`,
`tests/parent.test.js`, `tests/load.test.js`, `data/posts.json`, `data/index.json`, `data/gate.json`,
`data/following.json`, `data/site.json`, `data/parents.json`, `data/shards/`, `data/parents/`,
`data/saved-searches/` (status-only refresh runs stage just `data/posts.json`; a parent lookup stages just
`data/parents.json`).

## Tests (fake data, one public reply/parent fixture, and a read-only sweep of the published JSON for outbound X links)
    node tests/search.test.js
    node tests/render.test.js
    node tests/parent.test.js
    node tests/load.test.js
