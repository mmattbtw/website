import assert from "node:assert/strict";
import test from "node:test";

const base = process.env.SITE_URL ?? "http://localhost:8787";

async function read(path, type = "text/html") {
  const response = await fetch(new URL(path, base), { redirect: "manual" });

  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.startsWith(type), path);

  return response.text();
}

test("site pages ship their content as HTML", async () => {
  for (const route of [
    "/",
    "/writing",
    "/socials",
    "/support",
    "/support/referrals",
    "/car",
    "/right/now",
    "/uses",
    "/twoobprivacypolicy",
    "/deerdirectprivacypolicy",
  ]) {
    const html = await read(route);

    assert.match(html, /<h1[ >]/, route);
    assert.doesNotMatch(html, /<astro-island\b/, route);

    if (route === "/") assert.match(html, /data-slide=/);

    if (route === "/car") assert.match(html, /<tbody>\s*<tr/);
  }
});

test("backgrounds have posters and defer video downloads until motion is allowed", async () => {
  for (const [path, name] of [
    ["/", "home"],
    ["/writing", "writing"],
  ]) {
    const html = await read(path);
    const tag = html.match(/<video\b[^>]*>/)?.[0];
    const file = "/backgrounds/" + name;

    assert.ok(tag?.includes('poster="' + file + '.png"'));
    assert.ok(tag.includes('data-loop="' + file + '.mp4"'));
    assert.doesNotMatch(tag, /\ssrc=/);
    assert.doesNotMatch(html, /<canvas\b/);

    for (const ext of ["png", "mp4"]) {
      const response = await fetch(new URL(file + "." + ext, base));

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), ext === "png" ? "image/png" : "video/mp4");
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    }
  }
});

test("the archive and RSS feed link to the same articles", async () => {
  const archive = await read("/writing");
  const feed = await read("/rss.xml", "application/xml");
  const posts = Array.from(archive.matchAll(/href="(\/post\/[^"]+)"/g), (match) => match[1]);

  assert.ok(posts.length > 0);
  assert.equal(posts.length, feed.match(/<item>/g)?.length);

  for (const path of posts) {
    assert.ok(feed.includes("https://mmatt.net" + path), path);
    const article = await read(path);

    assert.match(article, /<article[ >]/, path);
    assert.match(article, /rel="site.standard.document"/, path);
  }
});

test("legacy URLs and identity files survive the rewrite", async () => {
  for (const [path, target] of [
    ["/blog", "/writing"],
    ["/weblog", "/writing"],
    ["/devices", "/uses"],
    ["/rss", "/rss.xml"],
    ["/now", "/right/now"],
    ["/blog/gg_usb", "/post/3llrxjxkgws2s"],
    ["/weblog/mastodon", "/post/3lls3oimpf22a"],
  ]) {
    const response = await fetch(new URL(path, base), { redirect: "manual" });

    assert.equal(response.status, 301, path);
    assert.equal(new URL(response.headers.get("location"), base).pathname, target);
  }

  const did = await read("/.well-known/atproto-did", "text/plain");
  const publication = await read("/.well-known/site.standard.publication", "text/plain");

  assert.ok(publication.startsWith("at://" + did.trim() + "/site.standard.publication/"));
});
