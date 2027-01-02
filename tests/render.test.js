// Run: node tests/render.test.js
// Fixtures are inline. The final check reads data/posts.json only when the reported ids are still there,
// and never writes it.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const R = require("../app.js");

const P = (o) => Object.assign({
  id: "1", username: "a", name: "A", text: "", kind: "post", urls: [], metrics: {},
  created_at: "2026-10-15T12:00:00.000Z", url: "https://x.com/a/status/1",
}, o);
const following = [{ username: "elonmusk", name: "Elon Musk" }];
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };
const count = (html, s) => html.split(s).length - 1;
function idsOf(html) {
  const out = [];
  const re = /\sid="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}
function uniqueControls(html, label) {
  const ids = idsOf(html);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  eq(dup.join(), "", label + " duplicate id " + dup.join());
  const re = /\saria-controls="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) ok(ids.indexOf(m[1]) >= 0, label + " aria-controls " + m[1]);
}
function hrefsOf(html) {
  const out = [];
  const re = /href\s*=\s*(["'])([\s\S]*?)\1/gi;
  let m;
  while ((m = re.exec(html))) {
    out.push(m[2].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  }
  return out;
}
function isXHref(h) {
  let host = "";
  try { host = new URL(h).hostname.toLowerCase().replace(/\.+$/g, ""); }
  catch (e) { return /(?:^|\/\/|@)(?:[\w.-]+\.)?(?:x\.com|twitter\.com|t\.co)(?:[:/]|$)/i.test(h); }
  return host === "x.com" || host === "twitter.com" || host === "t.co" ||
    host.endsWith(".x.com") || host.endsWith(".twitter.com") || host.endsWith(".t.co");
}
function assertNoX(html, label) {
  const bad = hrefsOf(html).filter(isXHref);
  eq(bad.join(" "), "", label + " X href " + bad.join(" "));
}
// Revealed parents: the reader already clicked Show parent. The closed feed does not pass shown.
function open(list, archive, opts) {
  const shown = (list || []).filter(Boolean).map((p) => p.id);
  return R.renderList(list, archive, following, Object.assign({ shown: shown }, opts || {}));
}

const PARENT_TEXT = "“Best way to sandbox an AI,” said Musk. “Put it on a Delta flight: No escape is possible.”";
const QUOTE_TEXT = "be Greg Brockman\ngo to White House dinner to beg your enemies for compute\n\n> \"h-hey Elon... got any spare compute bro?\"\n\nElon calls you out in front of the entire room: \"DUDE, you stole my charity! You can't be a huge dick then ask for favors, hello?\"\n\nSergey Brin: “He was asking me for compute too. How many grown men do you know that keep a diary? If I did I’d burn it.”\n\nLMAOOOOOOOO";
const REPLY_TEXT = "38,000 foot air gap!";
const PHOTO_A = "https://pbs.twimg.com/media/HWDuTByXwAAZCrE.jpg";
const PHOTO_B = "https://pbs.twimg.com/media/HWDuTCAWsAAtyqk.jpg";
const PARENT_ID = "2116968674590441904";
const REPLY_ID = "2116969019303432203";
const QUOTE_ID = "2116955860073414760";

const parent = P({
  id: PARENT_ID, username: "elonmusk", name: "Elon Musk", kind: "quote", text: PARENT_TEXT,
  created_at: "2026-11-01T19:00:38.000Z", url: "https://x.com/elonmusk/status/" + PARENT_ID,
  ref: {
    id: QUOTE_ID, username: "ns123abc", name: "NIK", created_at: "2026-11-01T18:09:42.000Z", text: QUOTE_TEXT,
    media: [{ type: "photo", url: PHOTO_A, width: 1200, height: 800 }, { type: "photo", url: PHOTO_B, width: 1053, height: 1200 }],
  },
});
const reply = P({
  id: REPLY_ID, username: "elonmusk", name: "Elon Musk", kind: "reply", text: REPLY_TEXT,
  created_at: "2026-11-01T19:02:00.000Z", url: "https://x.com/elonmusk/status/" + REPLY_ID,
  reply_to: { id: PARENT_ID, username: "elonmusk" },
});
const quotedArchiveCopy = P({
  id: QUOTE_ID, username: "ns123abc", name: "NIK", text: "SENTINEL_archive_copy_of_quoted_post",
  url: "https://x.com/ns123abc/status/" + QUOTE_ID,
});

ok(String(2116968674590441904) !== PARENT_ID, "snowflake does not round-trip through Number");

function assertPreview(html, label) {
  ok(html.includes(PARENT_TEXT), label + " parent text");
  ok(html.includes("be Greg Brockman"), label + " embedded quote text");
  ok(html.includes("LMAOOOOOOOO"), label + " rest of embedded quote");
  ok(html.includes(REPLY_TEXT), label + " reply text");
  ok(!html.includes("SENTINEL_archive_copy_of_quoted_post"), label + " does not swap in the archive copy of the quote");
  ok(!html.includes("Original post isn't in this archive."), label + " parent is loaded");
  ok(!html.includes("View original post"), label + " no missing-parent link");
  ok(html.includes('class="quote parent"'), label + " parent card");
  eq(count(html, 'class="quote parent"'), 1, label + " one parent card");
  ok(html.includes("❝ Quoting"), label + " quote marker");
  ok(html.includes('<span class="handle">@ns123abc</span>'), label + " quote author is text");
  ok(!html.includes('href="https://x.com/ns123abc"'), label + " quote author is not an x.com link");
  ok(html.includes('href="#/u/elonmusk"'), label + " followed parent author links in-site");
  ok(html.includes('<span title="2026-11-01T19:00:38.000Z">'), label + " parent date is plain text");
  ok(!/<a\b[^>]*title="2026-11-01T19:00:38.000Z"/.test(html), label + " parent date is not a link");
  assertNoX(html, label);
  ok(html.includes("Show full post"), label + " long quote can expand");
  ok(html.includes('class="full" hidden'), label + " full quote text stays in the page");
  ok(html.includes("Show 2 photos"), label + " media stays behind a label");
  ok(!html.includes(PHOTO_A) && !html.includes(PHOTO_B), label + " media URLs stay out of the DOM");
  ok(html.includes('aria-expanded="false"'), label + " media and text start collapsed");
  const marker = html.indexOf("Replying to");
  const parentAt = html.indexOf(PARENT_TEXT);
  const quoteAt = html.indexOf("be Greg Brockman");
  const replyAt = html.indexOf(REPLY_TEXT);
  ok(marker >= 0 && marker < parentAt && parentAt < quoteAt && quoteAt < replyAt, label + " reads parent, then quote, then reply");
  uniqueControls(html, label);
}

// Reported reply. The parent is a quote and is not in the visible rows (filter / search results).
assertPreview(open([reply], [reply, parent, quotedArchiveCopy]), "filtered");
{
  const closed = R.renderList([reply], [reply, parent, quotedArchiveCopy], following);
  ok(closed.includes("Show parent") && !closed.includes(PARENT_TEXT), "archive parent stays behind the button");
  ok(!closed.includes("workers.dev") && !closed.includes("/parent"), "closed reply does not point at the relay");
  eq(R.parentClick(reply, [reply, parent], { posts: [], missing: [] }, Date.now(), false).effect, "reveal", "click on an archived parent does not enqueue");
}

// Same lookup when the parent sits past the first page of 50.
{
  const fillers = [];
  for (let i = 0; i < 60; i++) fillers.push(P({ id: String(3000 + i), username: "elonmusk", name: "Elon Musk", text: "page filler " + i }));
  const visible = [reply].concat(fillers).slice(0, 50);
  eq(visible.length, 50, "page size");
  ok(!visible.some((p) => p.id === PARENT_ID), "parent is off the page");
  const html = open(visible, [reply, parent, quotedArchiveCopy].concat(fillers));
  assertPreview(html, "paged");
  ok(html.includes("page filler 0") && html.includes("page filler 48"), "visible fillers render");
  ok(!html.includes("page filler 49") && !html.includes("page filler 59"), "off-page fillers stay off the page");
}

// Parent lives only in a saved search, which is part of the loaded archive.
{
  const archive = R.combinedArchive([reply], { sandbox: { posts: [parent, quotedArchiveCopy] } });
  ok(archive.some((p) => p.id === PARENT_ID), "saved search parent is in the archive");
  assertPreview(open([reply], archive), "saved-search parent");
  const dup = R.combinedArchive([Object.assign({}, parent, { text: "MAIN_COPY" })], { sandbox: { posts: [Object.assign({}, parent, { text: "SAVED_COPY" })] } });
  const html = open([reply], dup);
  ok(html.includes("MAIN_COPY") && !html.includes("SAVED_COPY"), "first archive copy wins");
}

// Both the reply and the parent are on screen: preview plus the parent post, with unique ids.
{
  const html = open([reply, parent], [reply, parent, quotedArchiveCopy]);
  ok(count(html, PARENT_TEXT) >= 2, "parent text in the card and in its own post");
  ok(!html.includes(PHOTO_A), "media URL still withheld when the parent post is also visible");
  uniqueControls(html, "reply and parent together");
  ok(!idsOf(html).some((id) => id === PARENT_ID || id === REPLY_ID), "post ids are not element ids");
}

// Parent not loaded yet: a button and the status link. No invented text, no relay URL.
{
  const html = R.renderList([reply], [reply, quotedArchiveCopy], following);
  ok(html.includes("Show parent"), "uncached parent offers a button");
  ok(!html.includes("Original post isn't in this archive."), "uncached is not described as already missing");
  ok(!html.includes("View original post"), "no original-post link");
  assertNoX(html, "uncached parent");
  ok(!html.includes(PARENT_TEXT) && !html.includes("be Greg Brockman"), "missing parent has no invented text");
  ok(!html.includes("workers.dev"), "button does not prefetch");
  ok(html.includes(REPLY_TEXT), "reply still renders");
  const bare = R.renderList([P({ id: "77", kind: "reply", username: "elonmusk", name: "Elon Musk", text: "id only", reply_to: { id: "88" } })], [], following);
  ok(bare.includes("Show parent") && !bare.includes("View original post"), "id-only reply has a button and no status link");
  assertNoX(bare, "id-only reply");
  const noId = R.renderList([P({ id: "78", kind: "reply", username: "zoe", name: "Zoe", text: "no id", reply_to: { username: "bob" } })], [], []);
  ok(noId.includes("Original post isn't in this archive.") && !noId.includes("Show parent"), "no id means no fetch button");
  ok(noId.includes('<span class="handle">@bob</span>'), "unfollowed handle is plain text");
  assertNoX(noId, "handle-only reply");
  const cached = P({ id: PARENT_ID, username: "outsider", name: "Outside", text: "CACHED_PARENT_TEXT", url: "https://x.com/outsider/status/" + PARENT_ID });
  const fromCache = open([reply], [reply], { parents: { posts: [cached], missing: [] } });
  ok(fromCache.includes("CACHED_PARENT_TEXT") && count(fromCache, "<li") === 1, "cache parent is context, not a feed row");
  eq(R.parentClick(reply, [reply], { posts: [cached], missing: [] }, Date.now(), false).effect, "reveal", "cache hit does not enqueue");
  const old = new Date(Date.now() - 48 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const fresh = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const unavailable = open([reply], [reply], { parents: { posts: [], missing: [{ id: PARENT_ID, at: fresh, reason: "unavailable" }] } });
  ok(unavailable.includes("This post isn't available.") && !unavailable.includes("Try again"), "fresh negative cache has no retry yet");
  const retry = open([reply], [reply], { parents: { posts: [], missing: [{ id: PARENT_ID, at: old, reason: "unavailable" }] } });
  ok(retry.includes("This post isn't available.") && retry.includes("Try again"), "stale negative cache can be retried explicitly");
  eq(R.parentClick(reply, [reply], { posts: [], missing: [{ id: PARENT_ID, at: fresh, reason: "unavailable" }] }, Date.now(), true).effect, "unavailable", "retry click inside the window does not enqueue");
}

// Loaded parent with no text of its own still shows the author and an honest empty-text line.
{
  const empty = P({ id: "60", username: "elonmusk", name: "Elon Musk", text: "", url: "https://x.com/elonmusk/status/60" });
  const row = P({ id: "61", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "ack", reply_to: { id: "60", username: "elonmusk" } });
  const html = open([row], [row, empty]);
  ok(html.includes("Text not available.") && html.includes("Elon Musk") && !html.includes("isn't in this archive"), "empty loaded parent");
}

// Media with no caption is only the toggle. "Text not available." stays when there is neither text nor media.
{
  const PHOTO = { type: "photo", url: "https://pbs.twimg.com/media/only-photo.jpg", width: 100, height: 80 };
  const VIDEO = { type: "video", url: "https://video.twimg.com/tweet_video/only-clip.mp4" };
  function hiddenMedia(html, label) {
    ok(html.includes('aria-expanded="false"'), label + " media starts hidden");
    ok(!html.includes("pbs.twimg.com") && !html.includes("video.twimg.com") && !html.includes("only-photo") && !html.includes("only-clip"), label + " media URL stays out of the page");
    assertNoX(html, label);
  }

  const photoOnly = R.renderList([P({ id: "801", text: "", media: [PHOTO] })], [], following);
  ok(!photoOnly.includes("Text not available.") && photoOnly.includes("Show photo"), "post with media and no text has no missing line");
  ok(!photoOnly.includes('class="text"'), "post with media and no text omits the text block");
  hiddenMedia(photoOnly, "photo-only post");

  const videoReply = R.renderList([P({ id: "806", kind: "reply", text: "", media: [VIDEO], reply_to: { username: "bob" } })], [], following);
  ok(!videoReply.includes("Text not available.") && videoReply.includes("Show video"), "reply with media and no text has no missing line");
  hiddenMedia(videoReply, "video reply");

  const bare = R.renderList([P({ id: "802", text: "" })], [], following);
  ok(bare.includes("Text not available."), "post with no text and no media still says text is missing");
  ok(!bare.includes("Show photo") && !bare.includes("Show video") && !bare.includes("Show GIF"), "empty post has no media toggle");
  assertNoX(bare, "empty post");
  const emptyList = R.renderList([P({ id: "803", text: "", media: [] })], [], following);
  ok(emptyList.includes("Text not available."), "an empty media array is not media");
  const badMedia = R.renderList([P({ id: "804", text: "", media: "https://pbs.twimg.com/media/x.jpg" })], [], following);
  ok(badMedia.includes("Text not available.") && !badMedia.includes("Show photo") && !badMedia.includes("pbs.twimg.com"), "non-array media does not hide the missing line");

  const quoted = {
    id: "811", username: "bob", name: "Bob", created_at: "2026-11-01T00:00:00.000Z", text: "", media: [PHOTO],
  };
  const quote = P({ id: "810", kind: "quote", username: "elonmusk", name: "Elon Musk", text: "OUTER_QUOTE_TEXT", ref: quoted });
  const quoteHtml = R.renderList([quote], [quote], following);
  ok(quoteHtml.includes("OUTER_QUOTE_TEXT") && quoteHtml.includes("❝ Quoting") && quoteHtml.includes("Bob"), "quoted photo still shows the quote");
  ok(quoteHtml.includes("Show photo") && !quoteHtml.includes("Text not available."), "quoted original with media and no text has no missing line");
  hiddenMedia(quoteHtml, "quoted photo");

  const emptyQuoted = { id: "813", username: "bob", name: "Bob", text: "" };
  const emptyQuote = P({ id: "812", kind: "quote", text: "OUTER_STILL", ref: emptyQuoted });
  const emptyQuoteHtml = R.renderList([emptyQuote], [emptyQuote], following);
  ok(emptyQuoteHtml.includes("Text not available.") && emptyQuoteHtml.includes("OUTER_STILL") && emptyQuoteHtml.includes("Bob"), "quoted original with no text and no media still says text is missing");
  assertNoX(emptyQuoteHtml, "empty quote");

  const nestedMedia = { id: "821", username: "cara", name: "Cara", text: "", media: [VIDEO] };
  const mid = { id: "822", username: "bob", name: "Bob", text: "NEST_MID", quote: nestedMedia };
  const nest = P({ id: "820", kind: "quote", text: "NEST_OUTER", ref: mid });
  const nestHtml = R.renderList([nest], [nest], following);
  ok(nestHtml.includes("NEST_OUTER") && nestHtml.includes("NEST_MID") && nestHtml.includes("Cara"), "nested quote still shows both authors");
  ok(nestHtml.includes("Show video") && !nestHtml.includes("Text not available."), "nested quote with media and no text has no missing line");
  hiddenMedia(nestHtml, "nested video");

  const nestedEmpty = { id: "824", username: "cara", name: "Cara", text: "" };
  const midEmpty = { id: "825", username: "bob", name: "Bob", text: "NEST_MID_TEXT", quote: nestedEmpty };
  const nestEmpty = P({ id: "823", kind: "quote", text: "NEST_OUTER_TEXT", ref: midEmpty });
  const nestEmptyHtml = R.renderList([nestEmpty], [nestEmpty], following);
  eq(count(nestEmptyHtml, "Text not available."), 1, "nested quote with no text and no media still says text is missing");
  ok(nestEmptyHtml.includes("NEST_OUTER_TEXT") && nestEmptyHtml.includes("NEST_MID_TEXT"), "nested empty quote keeps the posts that have text");

  const repost = P({
    id: "830", kind: "repost", username: "elonmusk", name: "Elon Musk", text: "",
    media: [PHOTO],
    ref: { id: "831", username: "bob", name: "Bob", created_at: "2026-11-01T00:00:00.000Z" },
  });
  const repostHtml = R.renderList([repost], [repost], following);
  ok(repostHtml.includes("reposted") && repostHtml.includes("Bob") && repostHtml.includes("Show photo") && !repostHtml.includes("Text not available."), "reposted original with media and no text has no missing line");
  hiddenMedia(repostHtml, "photo repost");

  const repostEmpty = P({
    id: "832", kind: "repost", username: "elonmusk", name: "Elon Musk", text: "",
    ref: { id: "833", username: "bob", name: "Bob" },
  });
  const repostEmptyHtml = R.renderList([repostEmpty], [repostEmpty], following);
  ok(repostEmptyHtml.includes("Text not available.") && repostEmptyHtml.includes("Bob") && repostEmptyHtml.includes("reposted"), "reposted original with no text and no media still says text is missing");
  assertNoX(repostEmptyHtml, "empty repost");

  const ownMedia = P({
    id: "840", kind: "quote", text: "", media: [VIDEO],
    ref: { id: "841", username: "bob", name: "Bob", text: "QUOTED_WORDS" },
  });
  const ownHtml = R.renderList([ownMedia], [ownMedia], following);
  ok(ownHtml.includes("QUOTED_WORDS") && ownHtml.includes("Show video") && !ownHtml.includes("Text not available."), "quote with media and no commentary has no missing line");
  hiddenMedia(ownHtml, "quote commentary");

  const mediaParent = P({
    id: "850", username: "elonmusk", name: "Elon Musk", text: "", media: [PHOTO],
    url: "https://x.com/elonmusk/status/850",
  });
  const mediaReply = P({
    id: "851", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "ack",
    reply_to: { id: "850", username: "elonmusk" },
  });
  const parentHtml = open([mediaReply], [mediaReply, mediaParent]);
  ok(parentHtml.includes("ack") && parentHtml.includes("Elon Musk") && parentHtml.includes("Show photo") && !parentHtml.includes("Text not available."), "parent with media and no text has no missing line");
  hiddenMedia(parentHtml, "media parent");

  const quotedOnly = { id: "862", username: "bob", name: "Bob", text: "", media: [VIDEO] };
  const parentQuote = P({
    id: "860", username: "elonmusk", name: "Elon Musk", kind: "quote", text: "PARENT_QUOTE",
    ref: quotedOnly, url: "https://x.com/elonmusk/status/860",
  });
  const quoteChild = P({
    id: "861", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "child ack",
    reply_to: { id: "860", username: "elonmusk" },
  });
  const parentQuoteHtml = open([quoteChild], [quoteChild, parentQuote]);
  ok(parentQuoteHtml.includes("PARENT_QUOTE") && parentQuoteHtml.includes("Show video") && !parentQuoteHtml.includes("Text not available."), "quoted original inside a parent with media and no text has no missing line");
  hiddenMedia(parentQuoteHtml, "parent quote media");

  const repostParent = P({
    id: "870", username: "elonmusk", name: "Elon Musk", kind: "repost", text: "",
    media: [PHOTO], url: "https://x.com/elonmusk/status/870",
    ref: { id: "871", username: "bob", name: "Bob", created_at: "2026-11-01T00:00:00.000Z" },
  });
  const repostChild = P({
    id: "872", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "saw it",
    reply_to: { id: "870", username: "elonmusk" },
  });
  const repostParentHtml = open([repostChild], [repostChild, repostParent]);
  ok(repostParentHtml.includes("saw it") && repostParentHtml.includes("Bob") && repostParentHtml.includes("Show photo") && !repostParentHtml.includes("Text not available."), "repost parent with media and no text has no missing line");
  hiddenMedia(repostParentHtml, "repost parent");

  const blankRepost = P({
    id: "873", username: "elonmusk", name: "Elon Musk", kind: "repost", text: "",
    url: "https://x.com/elonmusk/status/873",
    ref: { id: "874", username: "bob", name: "Bob" },
  });
  const blankChild = P({
    id: "875", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "where",
    reply_to: { id: "873", username: "elonmusk" },
  });
  const blankParentHtml = open([blankChild], [blankChild, blankRepost]);
  ok(blankParentHtml.includes("Text not available.") && blankParentHtml.includes("Bob") && blankParentHtml.includes("where"), "repost parent with no text and no media still says text is missing");
  assertNoX(blankParentHtml, "empty repost parent");
}

// Parent is a repost: show the embedded original, and do not replace it with another archive post.
{
  const original = P({ id: "8", username: "rocketco", name: "Rocket Co", text: "DO_NOT_PULL_ARCHIVE_ORIGINAL" });
  const repost = P({
    id: "7", username: "elonmusk", name: "Elon Musk", kind: "repost", text: "embedded repost text",
    url: "https://x.com/elonmusk/status/7", ref: { id: "8", username: "rocketco", name: "Rocket Co", created_at: "2026-11-01T00:00:00.000Z" },
  });
  const row = P({ id: "6", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "nice repost", reply_to: { id: "7", username: "elonmusk" } });
  const html = open([row], [row, repost, original]);
  ok(html.includes("embedded repost text") && html.includes("reposted") && html.includes("Rocket Co"), "repost parent context");
  ok(!html.includes("DO_NOT_PULL_ARCHIVE_ORIGINAL"), "repost parent does not expand to the archive original");
  eq(count(html, 'class="quote parent"'), 1, "one card around a repost parent");
}

// Parent is itself a reply: show that post, and stop before the grandparent.
{
  const grand = P({ id: "3", username: "granduser", name: "Grand", text: "GRAND_TEXT" });
  const mid = P({
    id: "4", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "PARENT_REPLY_TEXT",
    reply_to: { id: "3", username: "granduser" }, url: "https://x.com/elonmusk/status/4",
  });
  const row = P({ id: "5", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "CHILD_REPLY_TEXT", reply_to: { id: "4", username: "elonmusk" } });
  const html = open([row], [row, mid, grand]);
  ok(html.includes("PARENT_REPLY_TEXT") && html.includes("@granduser"), "parent reply text and marker");
  ok(!html.includes("GRAND_TEXT"), "grandparent text is not pulled in");
  eq(count(html, 'class="quote parent'), 1, "no nested parent card");
  ok(html.includes('class="show-thread" data-thread="5"') && html.includes('class="quote parent threadable" data-thread="5"'), "a parent that is a reply offers the thread");
}

// Two replies that point at each other stay one level deep.
{
  const a = P({ id: "21", username: "ann", name: "Ann", kind: "reply", text: "AAA_TEXT", reply_to: { id: "22", username: "bob" } });
  const b = P({ id: "22", username: "bob", name: "Bob", kind: "reply", text: "BBB_TEXT", reply_to: { id: "21", username: "ann" } });
  const html = open([a, b], [a, b]);
  eq(count(html, "AAA_TEXT"), 2, "A text is the post plus B's parent card");
  eq(count(html, "BBB_TEXT"), 2, "B text is the post plus A's parent card");
  eq(count(html, 'class="quote parent'), 2, "cycle does not nest parent cards");
  uniqueControls(html, "cycle");
}

// Self-reference is not a parent preview of the reply's own text.
{
  const row = P({ id: "15", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "SELF_TEXT", reply_to: { id: "15", username: "elonmusk" } });
  const html = R.renderList([row], [row], following);
  eq(count(html, "SELF_TEXT"), 1, "self reply text once");
  ok(html.includes("Original post isn't in this archive."), "self reference uses the fallback");
  ok(!html.includes("View original post"), "self reference has no status link");
  assertNoX(html, "self reference");
  ok(!html.includes("Show parent"), "self reference is not a fetch");
}

// Malformed reply_to, quote cycles, bad media, and unsafe URLs.
{
  const chain3 = {
    id: "9", username: "quser", name: "Q", text: "LEVEL1",
    quote: { id: "8", username: "ruser", name: "R", text: "LEVEL2", quote: { id: "7", username: "suser", name: "S", text: "LEVEL3_SHOULD_NOT" } },
  };
  const loop = { id: "31", username: "quser", name: "Q", text: "LOOP_TEXT" };
  loop.quote = loop;
  const a = { id: "41", username: "a", name: "A", text: "CYCLE_A" };
  const b = { id: "42", username: "b", name: "B", text: "CYCLE_B", quote: a };
  a.quote = b;
  const cases = [
    P({ id: "101", kind: "reply", text: "string ref", reply_to: PARENT_ID }),
    P({ id: "102", kind: "reply", text: "array ref", reply_to: [PARENT_ID] }),
    P({ id: "103", kind: "reply", text: "number ref", reply_to: { id: 2116968674590441904, username: "elonmusk" } }),
    P({ id: "104", kind: "reply", text: "bad id", reply_to: { id: '12"><script>', username: "elonmusk" } }),
    P({ id: "105", kind: "reply", text: "bad user", reply_to: { id: "42", username: 'a" onmouseover="alert(1)' } }),
    P({ id: "106", kind: "quote", text: "depth", ref: chain3 }),
    P({ id: "107", kind: "quote", text: "loop", ref: loop }),
    P({ id: "108", kind: "quote", text: "obj cycle", ref: a }),
    null,
    undefined,
  ];
  const html = R.renderList(cases, cases.concat([parent]), following);
  ok(!html.includes(PARENT_TEXT), "malformed reply_to does not attach the real parent");
  ok(!html.includes(String(2116968674590441904)), "imprecise numeric id is not written into a link");
  ok(!html.includes("<script") && !html.includes('onmouseover="'), "malformed reply_to cannot open a tag or attribute");
  ok(html.includes("onmouseover=&quot;"), "quote in a handle is escaped");
  ok(html.includes("LEVEL1") && html.includes("LEVEL2") && !html.includes("LEVEL3_SHOULD_NOT"), "quote chain stops after one nested post");
  eq(count(html, "LOOP_TEXT"), 1, "self-quote renders once");
  eq(count(html, "CYCLE_A"), 1, "object cycle renders A once");
  eq(count(html, "CYCLE_B"), 1, "object cycle renders B once");
  assertNoX(html, "malformed rows");
  ok(!html.includes("View original post"), "malformed rows have no status link");
  ok(html.includes("string ref") && html.includes("array ref"), "malformed rows still render");

  const nastyParent = P({
    id: "10", username: "elonmusk", name: "</div><script>alert(1)</script>", kind: "quote",
    text: '<img src=x onerror="alert(1)">&', article_title: "<script>",
    url: "javascript:alert(1)", created_at: "not-a-date", media: "https://evil.example/pwnd.jpg",
    ref: { id: "11", username: "q<script>", name: "<b>Name</b>", text: "<svg onload=alert(1)>" },
  });
  const nastyReply = P({
    id: "12", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "plain reply",
    reply_to: { id: "10", username: "elonmusk" },
    media: [{ type: "photo", url: "https://pbs.twimg.com/media/reply-only.jpg" }, { type: "photo", url: "https://x.com/a.jpg" }],
  });
  const unsafe = open([nastyReply], [nastyReply, nastyParent]);
  ok(!/<\/(script|img|svg|b)\b/i.test(unsafe), "names and text are escaped: " + unsafe.slice(0, 400));
  ok(unsafe.includes("&lt;img") && unsafe.includes("&amp;") && unsafe.includes("&lt;svg") && unsafe.includes("&lt;script&gt;"), "escaped text is present");
  ok(!unsafe.includes("javascript:"), "javascript URL is dropped");
  ok(unsafe.includes('title="not-a-date"'), "invalid parent date stays a tooltip");
  assertNoX(unsafe, "unsafe parent");
  ok(!unsafe.includes("View original post"), "unsafe parent has no status link");
  ok(!unsafe.includes("evil.example") && !unsafe.includes("reply-only.jpg") && !unsafe.includes("https://x.com/a.jpg"), "media URLs stay out of the HTML");
  ok(unsafe.includes("Show 2 photos"), "reply media label still renders");
  ok(unsafe.includes("plain reply"), "reply text remains");
  const plain = R.renderList([P({ id: "1", text: "ordinary post", created_at: "nope" })], [], []);
  ok(plain.includes("ordinary post") && !plain.includes("quote parent"), "a normal post has no parent card");
}

// Long parent text uses the existing preview control. The full text remains in the page.
{
  const long = ("alpha ").repeat(80).trim();
  const rowParent = P({ id: "70", username: "elonmusk", name: "Elon Musk", text: long, url: "https://x.com/elonmusk/status/70" });
  const row = P({ id: "71", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "short reply", reply_to: { id: "70", username: "elonmusk" } });
  const html = open([row], [row, rowParent]);
  ok(html.includes("Show full post") && html.includes('class="full" hidden') && html.includes(long), "long parent expands inline");
  ok(html.includes("…"), "preview ellipsis");
  uniqueControls(html, "long parent");
}

// Live archive: the reported posts, when they are still published. Skips once they age out.
{
  const file = path.join(__dirname, "..", "data", "posts.json");
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const posts = doc.posts || [];
  const liveReply = posts.find((p) => p.id === REPLY_ID);
  const liveParent = posts.find((p) => p.id === PARENT_ID);
  if (liveReply && liveParent) {
    const closed = R.renderList([liveReply], posts, following);
    ok(closed.includes("Show parent") && !closed.includes(PARENT_TEXT), "live parent is closed until click");
    const html = open([liveReply], posts);
    ok(html.includes(PARENT_TEXT), "live parent text");
    ok(html.includes(REPLY_TEXT), "live reply text");
    ok(html.includes('class="quote parent"'), "live parent card");
    ok(html.includes("be Greg Brockman"), "live embedded quote");
    ok(!html.includes(PHOTO_A) && !html.includes(PHOTO_B), "live media URLs withheld");
    ok(html.includes("Show 2 photos") && html.includes("Show full post"), "live quote media and long text");
    assertNoX(html, "live reply");
    ok(!html.includes("View original post"), "live parent card has no status link");
    uniqueControls(html, "live");
    const gone = R.renderList([liveReply], posts.filter((p) => p.id !== PARENT_ID), following);
    assertNoX(gone, "live reply without its parent");
    ok(!gone.includes("View original post"), "live reply has no status link");
    ok(!gone.includes(PARENT_TEXT), "removed live parent is not invented");
    ok(gone.includes("Show parent"), "removed live parent can be requested later");
  } else ok(true, "reported posts aged out of data/posts.json; fixture coverage remains");
}

// No href to X anywhere: reply to someone outside the following list, short links, user heading, parent card.
{
  const extReply = P({
    id: "601", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "plain reply body",
    created_at: "2026-11-01T19:02:00.000Z", url: "https://x.com/elonmusk/status/601",
    reply_to: { id: "600", username: "notfollowed" },
  });
  const extHtml = R.renderList([extReply], [extReply], following);
  ok(extHtml.includes("Replying to") && extHtml.includes('<span class="handle">@notfollowed</span>'), "reply handle is plain text");
  ok(!extHtml.includes('href="https://x.com/notfollowed"') && !extHtml.includes("#/u/notfollowed"), "unfollowed handle is not a link");
  ok(extHtml.includes('href="#/u/elonmusk"'), "followed author stays in-site");
  ok(extHtml.includes('<span title="2026-11-01T19:02:00.000Z">'), "reply timestamp keeps its tooltip");
  ok(!/<a\b[^>]*title="2026-11-01T19:02:00.000Z"/.test(extHtml), "reply timestamp is not a link");
  ok(extHtml.includes("Show parent") && !extHtml.includes("View original post"), "show parent stays, original link is gone");
  assertNoX(extHtml, "reply to someone not followed");

  const mediaPost = P({
    id: "502", username: "elonmusk", name: "Elon Musk", text: "Look https://t.co/media1234567",
    media: [{ type: "photo", url: "https://pbs.twimg.com/media/abc.jpg", width: 100, height: 100 }],
    entities: { urls: [{ url: "https://t.co/media1234567", expanded_url: "https://x.com/elonmusk/status/502/photo/1", media_key: "3" }] },
  });
  const mediaHtml = R.renderList([mediaPost], [mediaPost], following);
  ok(mediaHtml.includes("Look") && !mediaHtml.includes("t.co") && !mediaHtml.includes("/photo/1"), "media short link is omitted");
  ok(mediaHtml.includes("Show photo") && !mediaHtml.includes("pbs.twimg.com"), "photo stays behind its button");
  assertNoX(mediaHtml, "post with a media short link");

  const bareMedia = P({
    id: "503", username: "elonmusk", name: "Elon Musk", text: "Clip https://t.co/noEntityMed",
    media: [{ type: "video", url: "https://video.twimg.com/tweet_video/v.mp4" }],
  });
  const bareMediaHtml = R.renderList([bareMedia], [bareMedia], following);
  ok(bareMediaHtml.includes("https://t.co/noEntityMed") && bareMediaHtml.includes("Show video"), "short link without a destination stays text");
  assertNoX(bareMediaHtml, "media post without an expanded URL");

  const article = P({
    id: "501", username: "elonmusk", name: "Elon Musk",
    text: "Read this https://t.co/abcDEF1234 today",
    entities: { urls: [{ url: "https://t.co/abcDEF1234", expanded_url: "https://example.com/story", display_url: "example.com/story" }] },
  });
  const articleHtml = R.renderList([article], [article], following);
  ok(articleHtml.includes('href="https://example.com/story"'), "article short link uses the expanded destination");
  ok(articleHtml.includes('rel="noopener noreferrer nofollow"'), "external link keeps nofollow");
  ok(articleHtml.includes(">example.com/story</a>") && articleHtml.includes("Read this ") && articleHtml.includes(" today"), "destination is the visible link text");
  ok(!articleHtml.includes("t.co"), "article short link is not left in the text");
  assertNoX(articleHtml, "post with an article short link");

  const mixed = P({
    id: "504", username: "elonmusk", name: "Elon Musk",
    text: 'plain https://x.com/someone/status/1 and https://twitter.com/someone/status/2 plus https://example.com/a?b=1&c=2 end',
  });
  const mixedHtml = R.renderList([mixed], [mixed], following);
  ok(mixedHtml.includes("https://x.com/someone/status/1") && mixedHtml.includes("https://twitter.com/someone/status/2"), "X URLs stay visible as text");
  ok(mixedHtml.includes('href="https://example.com/a?b=1&amp;c=2"'), "a non-X URL is still linked");
  eq(hrefsOf(mixedHtml).filter((h) => h.indexOf("example.com") >= 0).length, 1, "only the safe URL is an anchor");
  assertNoX(mixedHtml, "post that mentions X by URL");

  const blockedExpand = P({
    id: "505", username: "elonmusk", name: "Elon Musk", text: "see https://t.co/toXstatus1",
    entities: { urls: [{ url: "https://t.co/toXstatus1", expanded_url: "https://twitter.com/someone/status/9" }] },
  });
  const blockedHtml = R.renderList([blockedExpand], [blockedExpand], following);
  ok(blockedHtml.includes("https://t.co/toXstatus1") && !blockedHtml.includes("twitter.com/someone"), "an expanded X URL is not written out as a link");
  assertNoX(blockedHtml, "short link that expands onto X");

  const outsider = P({
    id: "700", username: "outsider", name: "Outside Person", created_at: "2026-11-02T01:02:03.000Z",
    text: "PARENT_BLOCK_TEXT https://t.co/parentTco1", url: "https://x.com/outsider/status/700",
    entities: { urls: [{ url: "https://t.co/parentTco1", expanded_url: "https://example.com/parent-article" }] },
  });
  const child = P({
    id: "701", username: "elonmusk", name: "Elon Musk", kind: "reply", text: "CHILD_BLOCK_TEXT",
    created_at: "2026-11-02T02:00:00.000Z", url: "https://x.com/elonmusk/status/701",
    reply_to: { id: "700", username: "outsider" },
  });
  const closedParent = R.renderList([child], [child, outsider], following);
  ok(closedParent.includes("Show parent") && !closedParent.includes("PARENT_BLOCK_TEXT") && !closedParent.includes("View original post"), "closed parent block");
  ok(closedParent.includes('<span class="handle">@outsider</span>'), "closed reply names the outsider in plain text");
  assertNoX(closedParent, "closed parent block");
  const openParent = open([child], [child, outsider]);
  ok(openParent.includes("PARENT_BLOCK_TEXT") && openParent.includes('href="https://example.com/parent-article"'), "open parent shows its article");
  ok(openParent.includes('<span title="2026-11-02T01:02:03.000Z">'), "parent timestamp is plain text");
  ok(openParent.includes('<span class="handle">@outsider</span>') && openParent.includes('href="#/u/elonmusk"'), "parent handle is plain, reply author stays in-site");
  ok(!openParent.includes("View original post") && !openParent.includes("Show parent"), "open parent has no outbound status link");
  assertNoX(openParent, "open parent block");

  const header = R.userHeader({
    username: "elonmusk", name: "Elon Musk",
    description: "bio https://t.co/BioShort01 and https://twitter.com/elonmusk",
    entities: { description: { urls: [{ url: "https://t.co/BioShort01", expanded_url: "https://example.com/about" }] } },
  }, "elonmusk", 4, following);
  ok(header.startsWith("Elon Musk ") && header.includes('href="#/u/elonmusk"') && header.includes(" · 4 saved posts"), "user page header");
  ok(header.includes('href="https://example.com/about"') && header.includes("https://twitter.com/elonmusk") && !header.includes("t.co"), "bio expands only the safe short link");
  assertNoX(header, "user page header");
  const plainBio = R.userHeader({ username: "elonmusk", name: "Elon Musk", description: "https://t.co/ZdBx5WABYx" }, "elonmusk", 1, following);
  ok(plainBio.includes("https://t.co/ZdBx5WABYx"), "bio short link without a destination stays text");
  assertNoX(plainBio, "user bio without an expanded URL");
  const stranger = R.userHeader({ name: "Nope", description: "https://x.com/nope" }, "nope", 0, following);
  ok(stranger.includes('<span class="handle">@nope</span>') && !stranger.includes("#/u/"), "unknown account header is plain text");
  ok(stranger.includes("https://x.com/nope"));
  assertNoX(stranger, "unknown user page header");
}

// Published JSON, read only: every rendered post, parent card, and account header.
{
  const dir = path.join(__dirname, "..", "data");
  const posts = JSON.parse(fs.readFileSync(path.join(dir, "posts.json"), "utf8"));
  const parents = JSON.parse(fs.readFileSync(path.join(dir, "parents.json"), "utf8"));
  const users = JSON.parse(fs.readFileSync(path.join(dir, "following.json"), "utf8")).users || [];
  const list = posts.posts || [];
  const html = R.renderList(list, list, users, { shown: list.map((p) => p.id), parents: parents });
  assertNoX(html, "published archive");
  ok(!html.includes("View original post"), "published archive has no original-post link");
  users.forEach((u) => assertNoX(R.userHeader(u, u.username, 1, users), "published header " + u.username));
  ok(!html.includes("video.twimg.com") && !html.includes("pbs.twimg.com"), "published media URLs stay out of the DOM");
}

// The page source must not build an outbound X URL. The host blocklist is a bare name, not a URL.
{
  const files = ["app.js", "search.js", "parent.js", "index.html", "style.css"];
  const src = files.map((f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n");
  ok(!/https?:\/\/(?:[\w.-]+\.)?(?:x\.com|twitter\.com|t\.co)\b/i.test(src), "site files do not contain an X URL");
  ok(!/href\s*=\s*["'][^"']*(?:x\.com|twitter\.com|t\.co)/i.test(src), "site files do not write an X href");
}

// Show video / Show GIF: smallest variant that covers the screen, then the relay URL. Items with only url stay on url.
{
  const S = require("../search.js");
  const RELAY = "https://x-text-relay.johnlichtenberg.workers.dev";
  const VID = "2118592599363817491";
  const PLAIN = "https://video.twimg.com/tweet_video/OnlyUrlFile.mp4";
  const POSTER = "https://pbs.twimg.com/amplify_video_thumb/" + VID + "/img/Abcdefghij.jpg";
  function V(w, h, br, query) {
    const name = "w" + w + "b" + String(br).replace("-", "n");
    const url = "https://video.twimg.com/amplify_video/" + VID + "/vid/avc1/" + w + "x" + h + "/" + name + ".mp4" + (query || "");
    return { url: url, w: w, h: h, br: br };
  }
  const wide = [V(480, 270, 256000), V(640, 360, 832000), V(1280, 720, 2176000), V(1920, 1080, 10368000, "?tag=16"), V(3840, 2160, 25128000)];
  const u1920 = wide[3].url, u3840 = wide[4].url;
  function clip(variants, fields) {
    const base = variants && variants.length ? variants.filter((v) => v && v.w === 1920)[0] : null;
    return Object.assign({ type: "video", url: base ? base.url : PLAIN, width: 3840, height: 2160, poster: POSTER }, fields || {}, { variants: variants });
  }
  const smallBox = { clientWidth: 200 };
  const saved = {};
  ["window", "screen", "document", "HTMLVideoElement"].forEach((k) => { saved[k] = global[k]; });
  function el(tag) {
    return {
      tagName: tag, children: [], attrs: {}, style: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      appendChild(c) { this.children.push(c); return c; },
      removeAttribute(k) { delete this.attrs[k]; },
    };
  }
  function withView(opts, fn) {
    if (opts.dpr || opts.screen) global.window = { devicePixelRatio: opts.dpr || 1, screen: opts.screen || null };
    else delete global.window;
    if (opts.screen) global.screen = opts.screen;
    else delete global.screen;
    if (opts.fullscreen === "webkit") {
      delete global.document;
      global.HTMLVideoElement = { prototype: { webkitEnterFullscreen: function () {} } };
    } else if (opts.fullscreen === "document" || opts.dom) {
      global.document = {
        createElement: function (tag) {
          const node = el(tag);
          if (opts.fullscreen === "document" && tag === "video") node.requestFullscreen = function () {};
          return node;
        },
      };
      delete global.HTMLVideoElement;
    } else {
      delete global.document;
      delete global.HTMLVideoElement;
    }
    try { return fn(); }
    finally {
      ["window", "screen", "document", "HTMLVideoElement"].forEach((k) => {
        if (saved[k] === undefined) delete global[k];
        else global[k] = saved[k];
      });
    }
  }
  function noTwimg(src, label) {
    ok(typeof src === "string" && src.indexOf(RELAY + "/m/video/") === 0, label + " relay " + src);
    ok(src.indexOf("twimg") < 0 && src.indexOf("x.com") < 0 && src.indexOf("t.co") < 0, label + " host " + src);
  }
  const steps = [V(480, 270, 1), V(640, 360, 2), V(960, 540, 10), V(960, 540, 80), V(1280, 720, 999999999), V(1920, 1080, 4), V(3840, 2160, 1), V(3840, 2160, 50)];
  const stepClip = clip(steps, { url: steps[4].url, width: 1280, height: 720 });

  withView({ dpr: 2, screen: { width: 2560, height: 1440 } }, () => {
    const chosen = R.pickVideoURL(stepClip, { clientWidth: 500 });
    eq(chosen, steps[3].url, "smallest width at or above 95% of a 1000 device-px target");
    noTwimg(S.mediaURL(chosen, "video"), "target");
    eq(R.pickVideoURL(stepClip, { clientWidth: 0, parentElement: { clientWidth: 500 } }), steps[3].url, "hidden .media uses the card width");
    eq(R.pickVideoURL(Object.assign({}, stepClip, { width: 8000 }), { clientWidth: 500 }), steps[3].url, "a measured card beats m.width");
    eq(R.pickVideoURL(Object.assign({}, stepClip, { width: 500 }), { clientWidth: 0 }), steps[3].url, "m.width is the last resort");
    eq(R.pickVideoURL(clip([steps[4], steps[6], steps[7]], { url: steps[4].url }), { clientWidth: 8000 }), steps[7].url, "target above every variant uses the largest width, higher bitrate on a tie");
  });
  withView({ dpr: 1 }, () => {
    const tight = clip([V(1899, 1080, 1), V(1900, 1080, 1), V(3840, 2160, 2)], { url: PLAIN, width: 1900, height: 1080 });
    eq(R.pickVideoURL(tight, { clientWidth: 2000 }), V(1900, 1080, 1).url, "1900 covers a 2000 target within 5%; 1899 does not");
  });

  const phone = { dpr: 3, screen: { width: 375, height: 812 }, fullscreen: "document" };
  withView(phone, () => {
    const item = clip(wide);
    eq(R.pickVideoURL(item, smallBox), u1920, "16:9 on a 1125x2436 screen picks 1920, not 1280 or 3840");
    eq(R.pickVideoURL(clip(wide.slice().reverse()), smallBox), u1920, "variant order does not change the 1920 pick");
    const src = S.mediaURL(u1920, "video");
    eq(src, RELAY + "/m/video/amplify_video/" + VID + "/vid/avc1/1920x1080/w1920b10368000.mp4?tag=16", "chosen 1920 URL is rewritten onto the relay");
    noTwimg(src, "1920");
    const fig = R.mediaEl(item, 0, 1, "ada", smallBox);
    const video = fig.children[0];
    eq(video.src, src, "Show video assigns the relay URL");
    eq(video.poster, S.mediaURL(POSTER, "poster"), "poster still uses the relay");
    ok(video.controls === true && video.autoplay === false && video.preload === "none", "video still waits for a tap to play");
    ok(JSON.stringify(video.attrs).indexOf("twimg") < 0 && String(video.poster).indexOf("twimg") < 0, "the video element has no twimg URL");
    const gif = R.mediaEl(clip(wide, { type: "animated_gif" }), 0, 1, "ada", smallBox);
    eq(gif.children[0].src, src, "Show GIF uses the same 1920 relay file");
    ok(gif.children[0].loop === true && gif.children[0].muted === true, "GIF stays looped and muted");
  });

  const desk = { dpr: 2, screen: { width: 2560, height: 1440 }, fullscreen: "document" };
  withView(desk, () => {
    const item = clip(wide);
    eq(R.pickVideoURL(item, smallBox), u3840, "2560x1440 at 2x picks 3840");
    const src = S.mediaURL(R.pickVideoURL(item, smallBox), "video");
    eq(src, RELAY + "/m/video/amplify_video/" + VID + "/vid/avc1/3840x2160/w3840b25128000.mp4", "chosen 3840 URL is rewritten onto the relay");
    noTwimg(src, "3840");
    eq(R.mediaEl(item, 0, 1, "ada", smallBox).children[0].src, src, "Show video on a large screen assigns the 3840 relay URL");
  });
  withView({ dpr: 2, screen: { width: 2560, height: 1440 }, fullscreen: "webkit" }, () => {
    eq(R.pickVideoURL(clip(wide), smallBox), u3840, "webkitEnterFullscreen also sizes for the screen");
  });

  withView({ dpr: 3, screen: { width: 375, height: 812 }, fullscreen: "document" }, () => {
    const bare = { type: "video", url: PLAIN, width: 1920, height: 1080 };
    eq(R.pickVideoURL(bare, smallBox), PLAIN, "a video with only url keeps that url");
    eq(R.pickVideoURL({ type: "animated_gif", url: PLAIN }, smallBox), PLAIN, "a GIF with only url keeps that url");
    eq(R.pickVideoURL({ type: "video", url: PLAIN, variants: [] }, smallBox), PLAIN, "an empty variant list keeps url");
    const junk = { type: "video", url: PLAIN, width: 1920, height: 1080, variants: [
      null, "nope", { url: 12, w: 3840, h: 2160 }, { w: 3840, h: 2160, br: 9 },
      { url: "https://evil.example/x.mp4", w: 8000, h: 4500, br: 9 },
      { url: "https://video.twimg.com/not/a/video.mp4", w: 3840, h: 2160, br: 9 },
      { url: u3840, w: 0, h: 2160 }, { url: u3840, w: 3840, h: -1 }, { url: u3840, h: 2160 },
    ] };
    eq(R.pickVideoURL(junk, smallBox), PLAIN, "invalid variants fall back to url");
    const src = S.mediaURL(R.pickVideoURL(junk, smallBox), "video");
    eq(src, RELAY + "/m/video/tweet_video/OnlyUrlFile.mp4", "fallback url is rewritten onto the relay");
    noTwimg(src, "fallback");
    eq(R.mediaEl(bare, 0, 1, "ada", smallBox).children[0].src, src, "Show video on an old item assigns the relay URL");
    eq(R.mediaEl({ type: "video", url: "https://evil.example/nope.mp4" }, 0, 1, "ada", smallBox), null, "a rejected video still renders nothing");
    const photo = R.mediaEl({ type: "photo", url: "https://pbs.twimg.com/media/abc.jpg", width: 100, height: 80 }, 0, 1, "ada");
    eq(photo.children[0].src, S.mediaURL("https://pbs.twimg.com/media/abc.jpg", "photo"), "photos ignore variants and stay on the relay");
    const oneGood = clip([junk.variants[4], V(1280, 720, 3)], { url: PLAIN });
    eq(R.pickVideoURL(oneGood, { clientWidth: 400 }), V(1280, 720, 3).url, "one valid variant is used and the invalid ones are ignored");
  });

  const hiddenClip = clip(wide);
  const hiddenGif = clip(wide, { type: "animated_gif" });
  const hiddenHtml = R.renderList([
    P({ id: "881", username: "elonmusk", name: "Elon Musk", text: "a clip", media: [hiddenClip] }),
    P({ id: "882", username: "elonmusk", name: "Elon Musk", text: "a gif", media: [hiddenGif] }),
  ], [], following);
  ok(hiddenHtml.includes("Show video") && hiddenHtml.includes("Show GIF"), "variants stay behind the label");
  ok(!hiddenHtml.includes("twimg") && !hiddenHtml.includes(VID) && !hiddenHtml.includes("workers.dev"), "variant URLs are not in the page");
  ok(hiddenHtml.includes('aria-expanded="false"'), "variant media starts collapsed");
  assertNoX(hiddenHtml, "post with video variants");

  // Full-screen photo viewer: the viewer URL asks the relay for the original size; inline photos keep the stored URL.
  {
    const RELAY = "https://x-text-relay.johnlichtenberg.workers.dev/m/pbs/";
    eq(R.photoFullURL(RELAY + "media/abc.jpg"), RELAY + "media/abc.jpg?name=orig", "viewer asks the relay for name=orig");
    eq(R.photoFullURL(RELAY + "media/abc.png"), RELAY + "media/abc.png?name=orig", "png photos get name=orig too");
    eq(R.photoFullURL(RELAY + "media/abc.jpg?format=jpg&name=small"), RELAY + "media/abc.jpg?format=jpg&name=orig", "a smaller stored size is replaced by orig");
    eq(R.photoFullURL(RELAY + "media/abc.jpg?name=orig"), RELAY + "media/abc.jpg?name=orig", "orig stays orig");
    eq(R.photoFullURL("https://pbs.twimg.com/media/abc.jpg"), "https://pbs.twimg.com/media/abc.jpg", "a non-relay URL is not rewritten");
    eq(R.photoFullURL(RELAY + "tweet_video_thumb/abc.jpg"), RELAY + "tweet_video_thumb/abc.jpg", "video posters are not rewritten");
    eq(R.photoFullURL(""), "", "empty src stays empty");
    const hidden = R.renderList([P({ id: "891", username: "elonmusk", name: "Elon Musk", text: "pic",
      media: [{ type: "photo", url: "https://pbs.twimg.com/media/abc.jpg", width: 3000, height: 2000 }] })], [], following);
    ok(hidden.includes("Show photo") && !hidden.includes("<img") && !hidden.includes("workers.dev"), "photos stay hidden until tapped; no image before the tap");
    ok(!hidden.includes("lightbox"), "no viewer markup before a photo is opened");
    const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
    const clickAt = src.indexOf('closest(".media img")');
    ok(clickAt > 0 && src.slice(clickAt, clickAt + 200).includes("stopPropagation()"), "photo clicks stop propagation so cards behind do not react");
    const escAt = src.indexOf('e.key === "Escape" || e.key === "Esc"');
    ok(escAt > 0 && src.slice(escAt, escAt + 160).includes("closeLightbox()"), "Escape closes the viewer");
    ok(src.includes("if (t === el) closeLightbox();"), "backdrop click closes the viewer");
    const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
    ok(css.includes(".media img.photo { cursor: zoom-in; }"), "revealed photos show a zoom-in cursor");
    ok(css.includes(".lightbox .lb-img {") && css.slice(css.indexOf(".lightbox .lb-img {")).split("}")[0].includes("object-fit: contain;"), "viewer image uses object-fit contain");
  }

  function eachMedia(node, fn) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((item) => eachMedia(item, fn)); return; }
    if ((node.type === "video" || node.type === "animated_gif") && typeof node.url === "string") fn(node);
    Object.keys(node).forEach((k) => { if (k !== "variants") eachMedia(node[k], fn); });
  }
  // Quoted post photo (Techmeme-style rewritten quote): hidden Show photo on the quoted card, URL kept out of the DOM.
  {
    const chart = "https://pbs.twimg.com/media/Ha5xD6YbUAAIwnw.jpg";
    const quoted = { id: "2138771189162287371", username: "andrew_n_carr", name: "Andrew Carr",
      created_at: "2026-12-31T22:56:02.000Z", text: "This may be the most impressive figure of the bunch.",
      media: [{ type: "photo", url: chart, width: 1080, height: 1307 }] };
    const quote = P({ id: "2139066448525865413", kind: "quote", username: "elonmusk", name: "Elon Musk",
      text: "All super intelligence companies are experiencing the same curve", ref: quoted });
    const html = R.renderList([quote], [quote], following);
    const card = html.slice(html.indexOf('class="quote"'));
    ok(card.includes("Show photo") && card.includes('aria-expanded="false"'), "quoted post photo stays behind Show photo");
    ok(!card.includes("<img") && !html.includes("Ha5xD6YbUAAIwnw"), "quoted post photo URL stays out of the page until tapped");
    ok(!/x\.com|t\.co/.test(html.replace(/https:\/\/x\.com\/[^"\s]*/g, "")), "quoted card adds no x.com or t.co link");
    const nested = { id: "nq", username: "deep", name: "Deep", text: "nested", media: [{ type: "video", url: "https://video.twimg.com/ext_tw_video/1/pu/vid/640x360/a.mp4" }] };
    const outer = { id: "oq", username: "bob", name: "Bob", text: "outer", quote: nested };
    const repost = P({ id: "rp", kind: "repost", username: "elonmusk", name: "Elon Musk", text: "outer", ref: outer });
    const rhtml = R.renderList([repost], [repost], following);
    ok(rhtml.includes("Show video"), "nested quoted video stays behind Show video");
    ok(!rhtml.includes("video.twimg.com"), "nested quoted video URL stays out of the page");
  }

  const published = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "posts.json"), "utf8")).posts || [];
  let checked = 0, saw4k = 0, sawPlain = 0;
  function pickedWidth(m, chosen) {
    const vars = Array.isArray(m.variants) ? m.variants : [];
    const hit = vars.filter((v) => v && v.url === chosen)[0];
    return hit ? hit.w : 0;
  }
  withView(phone, () => {
    eachMedia(published, (m) => {
      const chosen = R.pickVideoURL(m, smallBox);
      const vars = Array.isArray(m.variants) ? m.variants : [];
      const usable = vars.filter((v) => v && S.mediaURL(v.url, "video") && v.w > 0 && v.h > 0);
      if (!vars.length) { sawPlain++; eq(chosen, m.url, "published item without variants keeps url"); }
      if (S.mediaURL(m.url, "video") || usable.length) noTwimg(S.mediaURL(chosen, "video"), "published");
      const big = usable.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.br > a.br) ? b : a), usable[0]);
      if (big && big.w === 3840 && big.h === 2160 && usable.some((v) => v.w === 1920)) {
        saw4k++;
        eq(pickedWidth(m, chosen), 1920, "published 16:9 clip on a phone stays at 1920");
      }
      checked++;
    });
  });
  ok(checked > 0, "published videos were checked");
  if (!saw4k) ok(true, "no 3840x2160 clip with a 1920 variant in posts.json; fixture coverage remains");
  withView(desk, () => {
    eachMedia(published, (m) => {
      const vars = Array.isArray(m.variants) ? m.variants : [];
      const usable = vars.filter((v) => v && S.mediaURL(v.url, "video") && v.w > 0 && v.h > 0);
      const big = usable.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.br > a.br) ? b : a), usable[0]);
      if (!(big && big.w === 3840 && big.h === 2160 && usable.some((v) => v.w === 1920))) return;
      eq(pickedWidth(m, R.pickVideoURL(m, smallBox)), 3840, "published 16:9 clip on a 2560x1440@2 screen picks 3840");
    });
  });
  if (!sawPlain) ok(true, "every published video in posts.json has variants; url-only coverage is the fixture");
}

// All shows every row. Posts keeps posts, quotes, and self-replies, and hides replies to others and reposts.
{
  const rows = [
    P({ id: "2", username: "Ada", name: "Ada", kind: "reply", text: "SELF_THREAD", reply_to: { id: "1", username: "ada" } }),
    P({ id: "3", username: "Ada", name: "Ada", kind: "reply", text: "REPLY_OTHER", reply_to: { id: "9", username: "Bob" } }),
    P({ id: "4", username: "ada", name: "Ada", kind: "post", text: "PLAIN_POST" }),
    P({ id: "5", username: "ada", name: "Ada", kind: "quote", text: "QUOTE_BODY", reply_to: { username: "bob" }, ref: { username: "bob", name: "Bob", text: "QUOTED_ORIG" } }),
    P({ id: "6", username: "ada", name: "Ada", kind: "repost", text: "REPOST_BODY", ref: { username: "bob", name: "Bob", text: "REPOST_BODY" } }),
    P({ id: "7", username: "ada", name: "Ada", kind: "reply", text: "REPLY_BARE" }),
    P({ id: "8", username: "ada", name: "Ada", kind: "repost", text: "REPOST_OF_REPLY", reply_to: { username: "bob" }, ref: { username: "bob", name: "Bob", text: "REPOST_OF_REPLY", kind: "reply" } }),
    P({ id: "11", username: "ada", name: "Ada", kind: "repost", text: "SELF_REPOST", reply_to: { username: "ada" }, ref: { username: "ada", name: "Ada", text: "SELF_REPOST" } }),
  ];
  const posts = R.applyView(rows, "posts");
  eq(posts.map((p) => p.id).join(), "2,4,5", "Posts keeps the self-reply, the post, and the quote");
  const postsHtml = R.renderList(posts, rows, following);
  ok(postsHtml.includes("SELF_THREAD") && postsHtml.includes("PLAIN_POST") && postsHtml.includes("QUOTE_BODY"), "Posts renders the kept rows");
  ok(!postsHtml.includes("REPLY_OTHER") && !postsHtml.includes("REPLY_BARE") && !postsHtml.includes("REPOST_BODY") && !postsHtml.includes("REPOST_OF_REPLY") && !postsHtml.includes("SELF_REPOST"), "Posts drops other replies and every repost");
  const all = R.applyView(rows, "all");
  eq(all.length, rows.length, "All keeps every row");
  eq(R.applyView(rows, "ALL").length, rows.length, "an unknown view is All");
  const allHtml = R.renderList(all, rows, following);
  ok(allHtml.includes("REPLY_OTHER") && allHtml.includes("REPOST_BODY") && allHtml.includes("SELF_REPOST") && allHtml.includes("REPOST_OF_REPLY"), "All renders replies and reposts");
  assertNoX(postsHtml, "posts view");
  assertNoX(allHtml, "all view");

  const ordered = [];
  for (let i = 0; i < 50; i++) ordered.push(P({ id: String(1000 + i), kind: "reply", username: "a", name: "A", text: "HIDE_REPLY_" + i, reply_to: { username: "z" } }));
  for (let i = 0; i < 10; i++) ordered.push(P({ id: String(2000 + i), kind: "repost", username: "a", name: "A", text: "HIDE_REPOST_" + i, ref: { username: "z", text: "HIDE_REPOST_" + i } }));
  ordered.push(P({ id: "900", kind: "post", username: "a", name: "A", text: "KEPT_POST" }));
  ordered.push(P({ id: "901", kind: "quote", username: "a", name: "A", text: "KEPT_QUOTE", ref: { username: "z", text: "q" } }));
  const visible = R.applyView(ordered, "posts");
  eq(visible.map((p) => p.text).join(), "KEPT_POST,KEPT_QUOTE", "filtering runs before paging, so a page of replies is not an empty page");
  eq(visible.slice(0, 50).length, 2, "the first page is the kept rows");
  ok(R.postsViewEmpty("posts", ordered.length, visible.length) === false, "a non-empty Posts list is not the empty state");
  ok(R.postsViewEmpty("posts", 4, 0) === true, "Posts with only replies and reposts is empty");
  ok(R.postsViewEmpty("posts", 0, 0) === false, "a list that was already empty stays the ordinary empty state");
  ok(R.postsViewEmpty("all", 4, 0) === false, "All does not use the Posts empty state");
  eq(R.POSTS_EMPTY, "No posts here. Switch to All to see replies and reposts.", "empty Posts copy names replies and reposts");
  eq(R.VIEW_KEY, "xtext.view", "the view is stored under xtext.view");

  function box(initial) {
    return {
      v: initial,
      getItem(k) { eq(k, "xtext.view", "storage key"); return this.v; },
      setItem(k, val) { eq(k, "xtext.view", "storage key"); this.v = val; },
    };
  }
  const saved = box(null);
  const mem = { view: "all" };
  eq(R.writeView(saved, "POSTS", mem), "posts", "writing normalizes the choice");
  eq(saved.v, "posts", "a working store keeps Posts");
  eq(R.readView(saved, { view: "all" }), "posts", "a later load reads Posts back");
  eq(R.readView(box("nope"), { view: "posts" }), "all", "a junk stored value falls back to All");
  eq(R.readView(box(null), { view: "posts" }), "posts", "missing storage keeps the in-memory choice");

  const blocked = {
    v: "all",
    getItem() { return this.v; },
    setItem() { throw new Error("storage blocked"); },
  };
  const held = { view: "all" };
  eq(R.readView(blocked, held), "all", "a readable store still supplies All");
  eq(R.writeView(blocked, "posts", held), "posts", "a failed write still returns Posts");
  eq(blocked.v, "all", "the failed write does not change storage");
  eq(R.readView(blocked, held), "posts", "after a failed write the choice stays in memory");

  const throwing = {
    getItem() { throw new Error("storage blocked"); },
    setItem() { throw new Error("storage blocked"); },
  };
  const soft = { view: "all" };
  eq(R.readView(throwing, soft), "all", "a store that throws on read falls back to All");
  eq(R.writeView(throwing, "posts", soft), "posts", "a store that throws on write still accepts Posts");
  eq(R.readView(throwing, soft), "posts", "the in-memory choice survives a later read");

  const page = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  ok(page.includes(R.POSTS_EMPTY), "the empty message is on the page");
  ok(page.includes('id="viewBtn"') && page.includes('aria-haspopup="menu"') && page.includes('role="menuitemradio"'), "the All / Posts menu is on the page");
  ok(page.includes('data-view="all"') && page.includes('data-view="posts"'), "both choices are in the menu");
  ok(css.includes(".viewmenu") && css.includes(".viewbtn"), "the switch uses the page stylesheet");
}

// Thread view: tapping a parent that is itself a reply shows every saved ancestor, oldest first.
{
  const root = P({ id: "90", username: "willcb", name: "Will", text: "ROOT_TEXT" });
  const a2 = P({ id: "91", username: "willcb", name: "Will", kind: "reply", text: "A2_TEXT", reply_to: { id: "90", username: "willcb" } });
  const a1 = P({ id: "92", username: "willcb", name: "Will", kind: "reply", text: "A1_TEXT", reply_to: { id: "91", username: "willcb" } });
  const row = P({ id: "93", username: "elonmusk", name: "Elon", kind: "reply", text: "ELON_TEXT", conversation_id: "90", reply_to: { id: "92", username: "willcb" } });
  const full = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], parents: { posts: [a1, a2, root], missing: [] } });
  const iRoot = full.indexOf("ROOT_TEXT"), iA2 = full.indexOf("A2_TEXT"), iA1 = full.indexOf("A1_TEXT"), iRow = full.indexOf("ELON_TEXT");
  ok(iRoot > 0 && iRoot < iA2 && iA2 < iA1 && iA1 < iRow, "oldest at top, direct parent last, then the reply");
  eq(count(full, 'class="quote parent"'), 3, "one card per ancestor");
  ok(!full.includes("Load earlier posts") && !full.includes("isn't available") && full.includes("hide-thread"), "root reached: no status line");
  eq(count(full, "Replying to"), 3, "each reply card keeps its own Replying to line (2 ancestors + the reply)");
  ok(!/x\.com|t\.co\//.test(full), "no x.com or t.co links in the thread");

  const partial = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], parents: { posts: [a1, root], missing: [] } });
  ok(partial.includes("ROOT_TEXT") && partial.includes("A1_TEXT") && !partial.includes("A2_TEXT"), "gap: root and saved ancestors still show");
  ok(partial.includes('class="show-thread" data-thread="93">Load earlier posts'), "gap offers Load earlier posts");
  ok(partial.indexOf("ROOT_TEXT") < partial.indexOf("Load earlier posts") && partial.indexOf("Load earlier posts") < partial.indexOf("A1_TEXT"), "gap sits between the root and the saved ancestors");
  const loading = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], threadLoading: ["93"], parents: { posts: [a1], missing: [] } });
  ok(loading.includes("Loading earlier posts") && !loading.includes("Load earlier posts<"), "loading state");
  const noted = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], threadNotes: { "93": "NOTE_X" }, parents: { posts: [a1], missing: [] } });
  ok(noted.includes("NOTE_X") && noted.includes("Load earlier posts"), "a failed fetch shows its note and the button");

  const gone = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], parents: { posts: [a1], missing: [{ id: "91", at: "2099-01-01T00:00:00Z", reason: "protected" }] } });
  ok(gone.includes("protected account") && !gone.includes("Load earlier posts") && !gone.includes("Try again"), "protected ancestor state");
  const deleted = R.renderList([row], [row], [], { shown: ["93"], thread: ["93"], parents: { posts: [a1], missing: [{ id: "91", at: "2020-01-01T00:00:00Z", reason: "deleted" }] } });
  ok(deleted.includes("was deleted") && deleted.includes('data-retry="1"'), "a stale miss can be retried");

  const closed = R.renderList([row], [row], [], { shown: ["93"], parents: { posts: [a1, a2, root], missing: [] } });
  ok(closed.includes("A1_TEXT") && !closed.includes("A2_TEXT") && closed.includes("Show earlier posts"), "closed thread shows only the parent");

  const media = P({ id: "94", username: "willcb", name: "Will", kind: "reply", text: "MEDIA_ANC", reply_to: { id: "90", username: "willcb" },
    media: [{ type: "photo", url: "https://pbs.twimg.com/media/abc.jpg", width: 10, height: 10 }] });
  const r2 = P({ id: "95", username: "elonmusk", name: "Elon", kind: "reply", text: "R2", reply_to: { id: "94", username: "willcb" } });
  const withMedia = R.renderList([r2], [r2], [], { shown: ["95"], thread: ["95"], parents: { posts: [media, root], missing: [] } });
  ok(!/<img[^>]+src=/.test(withMedia), "ancestor media stays hidden until tapped");
}

// Thread view from a reposted or quoted original (or nested quote) that is itself a reply.
{
  const rp = P({ id: "300", username: "elonmusk", name: "Elon", kind: "repost", text: "KEITH_TEXT",
    ref: { id: "301", username: "kcoleman", name: "Keith", conversation_id: "299", reply_to: { id: "302", username: "willcb" },
      quote: { id: "303", username: "nikitabier", name: "Nikita", text: "@AutismCapital NIKITA_TEXT", conversation_id: "298",
        reply_to: { id: "304", username: "AutismCapital" } } } });
  const closed = R.renderList([rp], [rp], [], {});
  ok(closed.includes('class="show-thread" data-thread="r301">Show earlier posts'), "reposted original that is a reply offers its thread");
  ok(closed.includes('class="show-thread" data-thread="r303">Show earlier posts'), "nested quote that is a reply offers its thread");
  ok(closed.includes("Replying to") && closed.includes("@willcb") && closed.includes("@AutismCapital"), "originals show who they reply to");
  ok(!closed.includes('data-thread="300"') && !closed.includes("hide-thread"), "the repost itself is not a reply; threads start closed");
  ok(!/x\.com|t\.co\//.test(closed), "no x.com or t.co links on ref thread controls");

  const k2 = P({ id: "305", username: "willcb", name: "Will", kind: "reply", text: "K2_TEXT", reply_to: { id: "299", username: "willcb" } });
  const k1 = P({ id: "302", username: "willcb", name: "Will", kind: "reply", text: "K1_TEXT", reply_to: { id: "305", username: "willcb" },
    media: [{ type: "photo", url: "https://pbs.twimg.com/media/k1.jpg", width: 10, height: 10 }] });
  const kroot = P({ id: "299", username: "willcb", name: "Will", text: "KROOT_TEXT" });
  const open = R.renderList([rp], [rp], [], { thread: ["r301"], parents: { posts: [k1, k2, kroot], missing: [] } });
  const iR = open.indexOf("KROOT_TEXT"), i2 = open.indexOf("K2_TEXT"), i1 = open.indexOf("K1_TEXT"), iK = open.indexOf("KEITH_TEXT");
  ok(iR > 0 && iR < i2 && i2 < i1 && i1 < iK, "ref thread: oldest first, then the reposted original");
  ok(open.includes('class="hide-thread" data-thread="r301">Hide earlier posts'), "open ref thread offers Hide earlier posts");
  ok(!open.includes("Load earlier posts"), "root reached: no gap");
  ok(open.includes('data-thread="r303"'), "the nested quote keeps its own control while the outer thread is open");
  ok(!/<img[^>]+src=/.test(open), "ref thread media stays hidden until tapped");
  ok(!/x\.com|t\.co\//.test(open), "no x.com or t.co links in a ref thread");

  const gap = R.renderList([rp], [rp], [], { thread: ["r303"], parents: { posts: [], missing: [] } });
  ok(gap.includes('class="show-thread" data-thread="r303">Load earlier posts'), "unsaved nested-quote parent: Load earlier posts");
  const loading = R.renderList([rp], [rp], [], { thread: ["r303"], threadLoading: ["r303"], parents: { posts: [], missing: [] } });
  ok(loading.includes("Loading earlier posts"), "ref thread loading state");
  const gone = R.renderList([rp], [rp], [], { thread: ["r303"], parents: { posts: [], missing: [{ id: "304", at: "2099-01-01T00:00:00Z", reason: "protected" }] } });
  ok(gone.includes("protected account"), "ref thread unavailable state");

  // Same pair the relay and parent.py allow: (original id, its parent id).
  const d = R.threadClick({ id: "303", reply_to: { id: "304" } }, [rp], { posts: [], missing: [] }, Date.now(), false);
  ok(d.effect === "enqueue" && d.pair.reply_id === "303" && d.pair.parent_id === "304", "ref thread asks for (original, parent)");
  ok(R.isView("r303") && R.isView("303") && !R.isView("r30x") && !R.isView("x303") && !R.isView("r"), "view ids are strict");

  // A quote post whose quoted original is a reply.
  const qp = P({ id: "320", username: "elonmusk", name: "Elon", kind: "quote", text: "MY_TAKE",
    ref: { id: "321", username: "nikitabier", name: "Nikita", text: "Q_TEXT", reply_to: { id: "322" } } });
  const qh = R.renderList([qp], [qp], [], {});
  ok(qh.includes('data-thread="r321">Show earlier posts') && qh.includes("Replying to a post"), "quoted reply without a username");
  const plain = P({ id: "330", username: "a", kind: "quote", text: "x", ref: { id: "331", username: "b", text: "y" } });
  const ph = R.renderList([plain], [plain], [], {});
  ok(!ph.includes("show-thread") && !ph.includes("Replying to"), "a quoted non-reply has no thread control");
  const selfRef = P({ id: "340", username: "a", kind: "quote", text: "x", ref: { id: "341", text: "y", reply_to: { id: "341" } } });
  ok(!R.renderList([selfRef], [selfRef], [], {}).includes("show-thread"), "a ref replying to itself has no thread control");

  // Originals inside an open thread get no nested controls (no recursion).
  const ancQ = P({ id: "352", username: "w", kind: "quote", text: "ANCQ", reply_to: { id: "351" }, ref: { id: "360", text: "z", reply_to: { id: "361" } } });
  const leaf = P({ id: "353", username: "e", kind: "reply", text: "LEAF", reply_to: { id: "352" } });
  const th = R.renderList([leaf], [leaf], [], { shown: ["353"], thread: ["353"], parents: { posts: [ancQ], missing: [] } });
  ok(th.includes("ANCQ") && !th.includes('data-thread="r360"'), "no ref thread control inside an open thread");
}

// A quoted or reposted original X no longer returns: show the handle from the status URL, never "Unknown account".
{
  const gone = P({
    id: "2124600936609841396", username: "elonmusk", name: "Elon Musk", kind: "quote", text: "😂",
    ref: { id: "2124409423821205663", username: "X_Grace_G", unavailable: true },
  });
  const html = R.renderList([gone], [gone], following, {});
  ok(html.includes("😂") && html.includes("❝ Quoting") && html.includes("@X_Grace_G"), "unavailable quote names the author");
  ok(html.includes("This post is unavailable."), "unavailable quote uses the unavailable wording");
  ok(!html.includes("Unknown account") && !html.includes("Text not available."), "unavailable quote does not use the old missing wording");
  ok(!html.includes("show-thread") && !html.includes("Show earlier posts"), "unavailable quote has no thread control");
  assertNoX(html, "unavailable quote");
  ok(!/https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|t\.co)\//i.test(html), "unavailable quote has no x.com or t.co text URL");

  const noHandle = P({ id: "500", username: "a", name: "A", kind: "quote", text: "hi", ref: { id: "501", unavailable: true } });
  const nh = R.renderList([noHandle], [noHandle], [], {});
  ok(nh.includes("❝ Quoting") && nh.includes("This post is unavailable."), "unavailable quote without a handle");
  ok(!nh.includes("Unknown account") && !nh.includes("Text not available."), "no unknown account when the handle is not known");
  ok(!nh.includes("@a post") && !/Quoting\s+@/.test(nh), "unavailable quote without a handle has no @ in the quoting line");

  const stub = P({ id: "510", username: "a", name: "A", kind: "quote", text: "hi", ref: { id: "511" } });
  const sh = R.renderList([stub], [stub], [], {});
  ok(sh.includes("This post is unavailable.") && !sh.includes("Unknown account") && !sh.includes("Text not available."), "id-only ref is treated as unavailable");

  const presentEmpty = P({ id: "520", username: "a", name: "A", kind: "quote", text: "OUTER_STILL",
    ref: { id: "521", username: "bob", name: "Bob", created_at: "2026-11-01T00:00:00.000Z", text: "" } });
  const pe = R.renderList([presentEmpty], [presentEmpty], [], {});
  ok(pe.includes("Text not available.") && pe.includes("Bob") && !pe.includes("This post is unavailable."), "empty present original keeps the missing-text line");

  const rp = P({ id: "530", username: "elonmusk", name: "Elon Musk", kind: "repost", text: "",
    ref: { id: "531", username: "X_Grace_G", unavailable: true } });
  const rph = R.renderList([rp], [rp], following, {});
  ok(rph.includes("reposted") && rph.includes("Repost of") && rph.includes("@X_Grace_G") && rph.includes("This post is unavailable."), "unavailable repost names the original");
  ok(!rph.includes("Unknown account") && !rph.includes("Text not available."), "unavailable repost does not use the old wording");
  assertNoX(rph, "unavailable repost");

  const followed = P({ id: "540", username: "a", name: "A", kind: "quote", text: "x",
    ref: { id: "541", username: "elonmusk", unavailable: true } });
  const fh = R.renderList([followed], [followed], following, {});
  ok(fh.includes('href="#/u/elonmusk"') && fh.includes("@elonmusk") && fh.includes("This post is unavailable."), "followed handle on an unavailable quote stays in-app");
  assertNoX(fh, "unavailable quote of a followed account");

  const nest = P({ id: "550", username: "a", name: "A", kind: "quote", text: "OUTER",
    ref: { id: "551", username: "bob", name: "Bob", created_at: "2026-11-01T00:00:00.000Z", text: "MID",
      quote: { id: "552", username: "carol", unavailable: true } } });
  const nst = R.renderList([nest], [nest], [], {});
  ok(nst.includes("OUTER") && nst.includes("MID") && nst.includes("@carol") && nst.includes("This post is unavailable."), "unavailable nested quote");
  eq(count(nst, "This post is unavailable."), 1, "only the missing nested quote is unavailable");
  ok(!nst.includes("Unknown account"), "nested unavailable quote has no unknown account");
  assertNoX(nst, "unavailable nested quote");
}

// ---- jump to a post in its timeline, and the saved reading place
{
  const a = R.parseRoute("#/u/elonmusk?at=2126485536177045967");
  eq(a.view + "|" + a.arg + "|" + a.at, "u|elonmusk|2126485536177045967", "an account route carries the post to jump to");
  eq(R.parseRoute("#/u/elonmusk").at, "", "no at, no jump");
  eq(R.parseRoute("#/u/elonmusk?at=abc").at, "", "a non-numeric at is dropped");
  eq(R.parseRoute("#/u/elonmusk?at=1%3Cscript%3E").at, "", "an at with markup is dropped");
  eq(R.parseRoute("#/search?q=Homer&at=123").at, "", "at only counts on an account timeline");
  eq(R.parseRoute("#/u/elonmusk?q=mars&at=55").q, "mars", "q and at can be used together");
  eq(R.jumpHash("elonmusk", "2126485536177045967"), "#/u/elonmusk?at=2126485536177045967", "jump link form");
  eq(R.jumpHash("bad name", "1"), "", "a bad handle gets no link");
  eq(R.jumpHash("a", "12x"), "", "a bad id gets no link");
  const rt = R.parseRoute(R.jumpHash("elonmusk", "99"));
  eq(rt.arg + rt.at, "elonmusk99", "a jump link parses back to the same handle and id");

  const rows = []; for (let i = 0; i < 200; i++) rows.push(P({ id: String(1000 - i), username: "elonmusk" }));
  const w = R.jumpWindow(rows, "900", 50);
  eq(w.index, 100, "window finds the post");
  eq(w.start, 75, "25 posts above");
  eq(w.limit, 126, "25 posts below, and the post itself");
  const w0 = R.jumpWindow(rows, "1000", 50);
  eq(w0.start + "," + w0.limit, "0,26", "near the top the window starts at the top");
  const wz = R.jumpWindow(rows, "801", 50);
  eq(wz.limit, 200, "near the bottom the window ends at the last post");
  eq(R.jumpWindow(rows, "5", 50), null, "a post that is not saved gives no window");
  eq(R.jumpWindow([], "5", 50), null, "an empty list gives no window");

  const elon = P({ id: "2126485536177045967", username: "elonmusk", name: "Elon Musk", text: "Birth rate", url: "https://x.com/elonmusk/status/2126485536177045967" });
  const other = P({ id: "77", username: "SpaceX", name: "SpaceX", text: "Launch" });
  const plain = R.renderList([elon, other], [elon, other], following, {});
  ok(plain.includes('data-id="2126485536177045967"') && plain.includes('data-id="77"'), "every card carries its post id");
  ok(!plain.includes('class="jump"'), "no jump link unless asked for");
  const home = R.renderList([elon, other], [elon, other], following, { jump: true });
  ok(home.includes('<a class="jump" href="#/u/elonmusk?at=2126485536177045967">Show in @elonmusk\u2019s timeline</a>'), "search and Following cards link into the timeline");
  ok(home.includes('href="#/u/SpaceX?at=77"'), "the link uses the card's own handle");
  eq(count(home, 'class="jump"'), 2, "one link per card");
  const own = R.renderList([elon, other], [elon, other], following, { jump: "ElonMusk" });
  ok(!own.includes('at=2126485536177045967'), "no link on a card that is already in its own timeline");
  ok(own.includes('href="#/u/SpaceX?at=77"'), "other accounts' cards still link");
  const evil = R.renderList([P({ id: "9", username: "x<b>" })], [], [], { jump: true });
  ok(!evil.includes("<b>") && !evil.includes('class="jump"'), "a handle with markup gets no link");
  assertNoX(home, "cards with a jump link");
  assertNoX(own, "cards in their own timeline");

  // the old "Back to where you were" place is gone, and any stored copy is removed on load
  const kv = { xtext_pos_removed: 0, items: { "xtext.pos": '{"u/elonmusk":{"id":"5","t":1}}', "xtext.view": "posts" },
    removeItem(k) { delete this.items[k]; }, getItem(k) { return k in this.items ? this.items[k] : null; } };
  eq(R.OLD_POS_KEY, "xtext.pos", "the stale key is the one the old version wrote");
  ok(R.dropOldPlaces(kv), "cleanup runs");
  eq(kv.getItem("xtext.pos"), null, "the stored place is removed");
  eq(kv.getItem("xtext.view"), "posts", "other saved settings are untouched");
  ok(R.dropOldPlaces(kv), "cleanup is harmless when nothing is stored");
  ok(!R.dropOldPlaces({ removeItem() { throw new Error("denied"); } }), "blocked storage does not throw");
  ok(R.dropOldPlaces(null), "no storage does not throw");
  for (const gone of ["savePos", "loadPos", "clearPos", "nextPos", "resumeVisible", "posKey"]) eq(typeof R[gone], "undefined", gone + " is removed");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const js = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  ok(!/resume|Back to where you were/i.test(html + css), "no pill in the page or styles");
  ok(!/\$\("resume|syncResume|Back to where you were/.test(js), "no pill code in app.js");
}

console.log("render tests passed: " + n);
