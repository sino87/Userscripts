const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');
const {DOMParser} = require('linkedom');

const source = readFileSync(`${__dirname}/Bluesky Link Card Helper.user.js`, 'utf8');
const target = 'https://on.soundcloud.com/track';
const endpoint = `https://cardyb.bsky.app/v1/extract?url=${encodeURIComponent(target)}`;
const resolvedUrl = 'https://soundcloud.com/artist/track';
const imageUrl = 'https://cdn.soundcloud.com/cover.png';
const metadata = {error: '', url: resolvedUrl, title: 'Track', description: 'Description', image: imageUrl};
const flush = () => new Promise(resolve => setImmediate(resolve));
const htmlPage = (head = '') => `<!doctype html><html><head>${head}</head><body></body></html>`;
const recoveredHtml = htmlPage('<meta property="og:title" content="Recovered"><meta property="og:image" content="cover.png">');

function load({fetch = async () => Response.json({...metadata, title: ''}), external, Parser = DOMParser, Url = URL} = {}) {
  const requests = [];
  const nativeRequests = [];
  const page = {
    Response,
    fetch(input, init) {
      nativeRequests.push({input, init});
      return fetch(input, init);
    },
  };
  const context = {
    unsafeWindow: page, URL: Url, DOMException, TextEncoder, Uint8Array, AbortController, AbortSignal,
    setTimeout, clearTimeout, Date, location: {href: 'https://bsky.app/'},
    console: {info() {}, debug() {}},
    DOMParser: Parser,
    GM_xmlhttpRequest(options) {
      const request = {options, aborted: false};
      requests.push(request);
      queueMicrotask(() => {
        if (request.aborted) return;
        if (external) external(options, requests.length);
        else options.onload({
          status: 200, responseHeaders: '',
          responseText: recoveredHtml,
        });
      });
      return {abort() {request.aborted = true; options.onabort();}};
    },
  };
  vm.runInNewContext(source, context);
  return {page, requests, nativeRequests};
}

test('preserves the resolved URL when filling missing metadata', async () => {
  const app = load();
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'Recovered');
  assert.equal(result.description, metadata.description);
  assert.equal(result.image, metadata.image);
  assert.equal(result.url, resolvedUrl);
});

test('reserves time for fallback within the caller timeout', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date']});
  const caller = new AbortController();
  setTimeout(() => caller.abort(), 15_000);
  const app = load({fetch: (_, {signal}) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once: true});
  })});
  const pending = app.page.fetch(endpoint, {signal: caller.signal});
  t.mock.timers.tick(3_000);
  await flush();
  assert.equal(app.requests.length, 1);
  const result = await (await pending).json();
  assert.equal(result.title, 'Recovered');
  assert.equal(caller.signal.aborted, false);
  assert.equal(app.nativeRequests[0].init.signal.aborted, true);
});

test('follows validated relative redirects and resolves images against the final URL', async () => {
  const app = load({
    fetch: async () => Response.json({error: 'Unavailable'}),
    external(options, count) {
      if (count === 1) options.onload({status: 302, responseHeaders: 'Location: /article/page\r\n'});
      else options.onload({status: 200, responseHeaders: '', responseText: recoveredHtml});
    },
  });
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(app.requests.length, 2);
  assert.equal(app.requests[0].options.redirect, 'manual');
  assert.equal(app.requests[1].options.url, 'https://on.soundcloud.com/article/page');
  assert.equal(result.image, 'https://on.soundcloud.com/article/cover.png');
  assert.equal(result.url, 'https://on.soundcloud.com/article/page');
});

test('passes through unrelated requests and complete metadata', async () => {
  const response = Response.json(metadata);
  const app = load({fetch: async () => response});
  assert.equal(await app.page.fetch('https://bsky.app/unrelated'), response);
  assert.equal(await app.page.fetch(endpoint), response);
  assert.equal(app.requests.length, 0);
});

test('honors cancellation before the native request', async () => {
  const controller = new AbortController();
  controller.abort();
  const app = load();
  await assert.rejects(app.page.fetch(endpoint, {signal: controller.signal}), {name: 'AbortError'});
  assert.equal(app.nativeRequests.length, 0);
  assert.equal(app.requests.length, 0);
});

test('honors cancellation while the native request is pending', async () => {
  const controller = new AbortController();
  const app = load({fetch: (_, {signal}) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once: true});
  })});
  const pending = app.page.fetch(endpoint, {signal: controller.signal});
  controller.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  assert.equal(app.requests.length, 0);
});

test('honors cancellation during fallback', async () => {
  const controller = new AbortController();
  const app = load({external() {}});
  const pending = app.page.fetch(endpoint, {signal: controller.signal});
  await flush();
  controller.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  assert.equal(app.requests[0].aborted, true);
});

test('keeps thumbnail response bodies linked to caller cancellation', async () => {
  const caller = new AbortController();
  const app = load({fetch: async (input, {signal}) => {
    if (input === endpoint) return Response.json(metadata);
    return new Response(new ReadableStream({start(controller) {
      signal.addEventListener('abort', () => controller.error(signal.reason), {once: true});
    }}), {headers: {'content-type': 'image/png'}});
  }});
  await app.page.fetch(endpoint);
  const response = await app.page.fetch(imageUrl, {signal: caller.signal});
  caller.abort();
  assert.equal(app.nativeRequests.at(-1).init.signal.aborted, true);
  await assert.rejects(response.arrayBuffer(), {name: 'AbortError'});
});

test('includes metadata body reading in the original timeout', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date']});
  const app = load({fetch: async (_, {signal}) => ({
    ok: true,
    clone() {
      return {json: () => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), {once: true});
      })};
    },
  })});
  const pending = app.page.fetch(endpoint);
  await flush();
  t.mock.timers.tick(3_000);
  await flush();
  assert.equal((await (await pending).json()).title, 'Recovered');
});

test('allows init.signal null to override the signal on a Request', async () => {
  const caller = new AbortController();
  caller.abort();
  const request = new Request(endpoint, {signal: caller.signal});
  const app = load();
  assert.equal((await (await app.page.fetch(request, {signal: null})).json()).title, 'Recovered');
});

for (const location of ['http://localhost/path', 'http://127.0.0.1/path', 'file:///path', 'https://user:pass@site.com/']) {
  test(`rejects a redirect to ${location}`, async () => {
    const response = Response.json({error: 'Unavailable'});
    const app = load({fetch: async () => response, external(options) {
      options.onload({status: 302, responseHeaders: `Location: ${location}\r\n`});
    }});
    assert.equal(await app.page.fetch(endpoint), response);
    assert.equal(app.requests.length, 1);
  });
}

test('limits redirect chains to five hops', async () => {
  const response = Response.json({error: 'Unavailable'});
  const app = load({fetch: async () => response, external(options, count) {
    options.onload({status: 302, responseHeaders: `Location: /redirect/${count}\r\n`});
  }});
  assert.equal(await app.page.fetch(endpoint), response);
  assert.equal(app.requests.length, 6);
});

test('uses one fallback deadline across redirects', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date']});
  const response = Response.json({error: 'Unavailable'});
  const app = load({fetch: async () => response, external(options) {
    setTimeout(() => options.onload({status: 302, responseHeaders: 'Location: /next\r\n'}), 6_000);
  }});
  const pending = app.page.fetch(endpoint);
  await flush();
  t.mock.timers.tick(6_000);
  await flush();
  t.mock.timers.tick(4_000);
  await flush();
  assert.equal(app.requests.at(-1).aborted, true);
  assert.equal(await pending, response);
});

test('restores the original fetch error if fallback also fails', async () => {
  const error = new TypeError('Network unavailable');
  const app = load({fetch: async () => {throw error;}, external(options) {options.onerror();}});
  await assert.rejects(app.page.fetch(endpoint), value => value === error);
});

test('recovers thumbnail data through a validated redirect', async () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer;
  const app = load({
    fetch: async input => input === endpoint ? Response.json(metadata) : new Response('', {status: 403}),
    external(options, count) {
      if (count === 1) options.onload({status: 307, responseHeaders: 'Location: /final.png\r\n'});
      else options.onload({status: 200, responseHeaders: '', response: png});
    },
  });
  await app.page.fetch(endpoint);
  const response = await app.page.fetch(imageUrl);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.deepEqual(await response.arrayBuffer(), png);
  assert.equal(app.requests.length, 2);
});

const embedUrl = 'https://metadata.site.com/oembed?url=https%3A%2F%2Fsite.com%2Fpost&format=json';
const embedLink = `<link rel="alternate" type="application/json+oembed" href="${embedUrl}">`;
const embedData = {version: '1.0', type: 'link', title: 'oEmbed title', thumbnail_url: imageUrl};

function oembedPage({html = htmlPage(), headers = '', body = JSON.stringify(embedData), status = 200} = {}) {
  return load({
    fetch: async () => Response.json({error: 'Unavailable'}, {status: 400}),
    external(options, count) {
      options.onload(count === 1
        ? {status: 200, responseHeaders: headers, responseText: html}
        : {status, responseHeaders: 'Content-Type: application/json', responseText: body});
    },
  });
}

test('fills missing fields from discovered JSON oEmbed without replacing page metadata', async () => {
  const app = oembedPage({html: htmlPage(`<title>Page title</title><meta name="description" content="Page description">${embedLink}`)});
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'Page title');
  assert.equal(result.description, 'Page description');
  assert.equal(result.image, imageUrl);
  assert.equal(app.requests.length, 2);
  assert.equal(app.requests[1].options.url, embedUrl);
  assert.equal(app.requests[1].options.headers.Accept, 'application/json');
  await app.page.fetch(endpoint);
  assert.equal(app.requests.length, 2);
});

test('discovers oEmbed in Link headers with quoted commas and multiple header lines', async () => {
  const app = oembedPage({headers: `Link: </style.css>; rel=preload; title="a,b"\r\nLink: <${embedUrl}>; rel="alternate other"; type="application/json+oembed"; title="c,d"\r\n`});
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, embedData.title);
  assert.equal(result.image, imageUrl);
  assert.equal(app.requests[1].options.url, embedUrl);
});

test('resolves HTML discovery links against base href and prefers JSON over XML', async () => {
  const app = oembedPage({html: htmlPage('<base href="https://metadata.site.com/api/"><link rel="alternate" type="text/xml+oembed" href="xml"><link rel="alternate" type="application/json+oembed" href="json">')});
  assert.equal((await (await app.page.fetch(endpoint)).json()).image, imageUrl);
  assert.equal(app.requests[1].options.url, 'https://metadata.site.com/api/json');
});

test('supports XML oEmbed photo data without changing the card URL to the photo URL', async () => {
  const xml = `<oembed><version>1.0</version><type>photo</type><title>XML &amp; title</title><url>${imageUrl}</url></oembed>`;
  const app = oembedPage({
    html: htmlPage(`<link rel="alternate" type="text/xml+oembed" href="${embedUrl}">`), body: xml,
  });
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'XML & title');
  assert.equal(result.image, imageUrl);
  assert.equal(result.url, target);
  assert.equal(app.requests[1].options.headers.Accept, 'text/xml,application/xml');
});

for (const options of [{status: 404}, {body: '<html>Unavailable</html>'}, {body: JSON.stringify({...embedData, version: '2.0'})}]) {
  test(`keeps partial HTML metadata when oEmbed fails: ${JSON.stringify(options)}`, async () => {
    const app = oembedPage({html: htmlPage(`<title>Page title</title>${embedLink}`), ...options});
    const result = await (await app.page.fetch(endpoint)).json();
    assert.equal(result.title, 'Page title');
    assert.equal(result.image, '');
    assert.equal(app.requests.length, 2);
  });
}

test('does not request oEmbed when HTML already has all card fields', async () => {
  const app = oembedPage({html: htmlPage(`<title>Track</title><meta name="description" content="Description"><meta property="og:image" content="${imageUrl}">${embedLink}`)});
  assert.equal((await (await app.page.fetch(endpoint)).json()).title, metadata.title);
  assert.equal(app.requests.length, 1);
});

test('skips blocked discovery URLs', async () => {
  const app = oembedPage({html: htmlPage('<title>Page title</title><link rel="alternate" type="application/json+oembed" href="http://127.0.0.1/oembed">')});
  assert.equal((await (await app.page.fetch(endpoint)).json()).title, 'Page title');
  assert.equal(app.requests.length, 1);
});

test('uses one deadline for HTML and oEmbed together', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date']});
  const app = load({
    fetch: async () => Response.json({error: 'Unavailable'}, {status: 400}),
    external(options, count) {
      if (count === 1) setTimeout(() => options.onload({status: 200, responseHeaders: '', responseText: htmlPage(`<title>Page title</title>${embedLink}`)}), 6_000);
    },
  });
  const pending = app.page.fetch(endpoint);
  await flush();
  t.mock.timers.tick(6_000);
  await flush();
  assert.equal(app.requests.length, 2);
  t.mock.timers.tick(4_000);
  await flush();
  assert.equal(app.requests[1].aborted, true);
  assert.equal((await (await pending).json()).title, 'Page title');
});

test('honors cancellation while oEmbed is pending', async () => {
  const controller = new AbortController();
  const app = load({
    fetch: async () => Response.json({error: 'Unavailable'}, {status: 400}),
    external(options, count) {
      if (count === 1) options.onload({status: 200, responseHeaders: '', responseText: htmlPage(`<title>Page title</title>${embedLink}`)});
    },
  });
  const pending = app.page.fetch(endpoint, {signal: controller.signal});
  await flush();
  assert.equal(app.requests.length, 2);
  controller.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  assert.equal(app.requests[1].aborted, true);
});

test('tries subsequent valid image metadata when an earlier image URL is blocked', async () => {
  const app = oembedPage({html: htmlPage(`<meta property="og:image:secure_url" content="data:image/png;base64,AA=="><meta property="og:image" content="http://localhost/image"><meta property="og:image" content="${imageUrl}">`)});
  assert.equal((await (await app.page.fetch(endpoint)).json()).image, imageUrl);
});

test('rejects non-HTML page responses instead of extracting markup from JSON', async () => {
  const response = Response.json({error: 'Unavailable'}, {status: 400});
  const app = load({fetch: async () => response, external(options) {
    options.onload({status: 200, responseHeaders: 'Content-Type: application/json', responseText: JSON.stringify({title: 'Not a page'})});
  }});
  assert.equal(await app.page.fetch(endpoint), response);
});

test('leaves forbidden pages to the original response without site-specific requests', async () => {
  const url = 'https://www.nicovideo.jp/watch/sm39795094';
  const response = Response.json({error: 'Unavailable'}, {status: 400});
  const app = load({fetch: async () => response, external(options) {
    options.onload({status: 403, responseHeaders: '', responseText: 'Forbidden'});
  }});
  assert.equal(await app.page.fetch(`https://cardyb.bsky.app/v1/extract?url=${encodeURIComponent(url)}`), response);
  assert.deepEqual(app.requests.map(request => request.options.url), [url]);
});

test('skips oEmbed once HTML fills the fields missing from the original response', async () => {
  const app = load({external(options) {
    options.onload({status: 200, responseHeaders: '', responseText: htmlPage(`<title>Recovered</title>${embedLink}`)});
  }});
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'Recovered');
  assert.equal(result.description, metadata.description);
  assert.equal(result.image, metadata.image);
  assert.equal(app.requests.length, 1);
});

test('can enrich cached HTML for later missing fields without caching original response data', async () => {
  let original = {...metadata, title: ''};
  const app = load({
    fetch: async () => Response.json(original),
    external(options, count) {
      options.onload({status: 200, responseHeaders: '', responseText: count === 1
        ? htmlPage(`<title>Recovered</title>${embedLink}`)
        : JSON.stringify(embedData)});
    },
  });
  await app.page.fetch(endpoint);
  assert.equal(app.requests.length, 1);
  original = {...original, image: ''};
  assert.equal((await (await app.page.fetch(endpoint)).json()).image, imageUrl);
  assert.equal(app.requests.length, 2);
  assert.equal(app.requests[1].options.url, embedUrl);
  original = {...original, description: ''};
  assert.equal((await (await app.page.fetch(endpoint)).json()).description, '');
  assert.equal(app.requests.length, 2);
});

test('does not read JSON-LD when Open Graph provides all fields', async () => {
  let reads = 0;
  const head = `<meta property="og:title" content="OG title"><meta property="og:description" content="OG description"><meta property="og:image" content="${imageUrl}"><script type="application/ld+json">{"headline":"Unused"}</script>`;
  class Parser extends DOMParser {
    parseFromString(body, type) {
      const document = super.parseFromString(body, type);
      const script = document.querySelector('script');
      const text = script.textContent;
      Object.defineProperty(script, 'textContent', {get() {reads++; return text;}});
      return document;
    }
  }
  const app = load({Parser, external(options) {
    options.onload({status: 200, responseHeaders: '', responseText: htmlPage(head)});
  }});
  assert.equal((await (await app.page.fetch(endpoint)).json()).title, 'OG title');
  assert.equal(reads, 0);
});

test('still reads JSON-LD when an image is missing from Open Graph', async () => {
  const app = oembedPage({html: htmlPage(`<meta property="og:title" content="OG title"><meta property="og:description" content="OG description"><script type="application/ld+json">{"image":{"contentUrl":"${imageUrl}"}}</script>`)});
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'OG title');
  assert.equal(result.image, imageUrl);
});

test('stops validating image candidates after the first usable image', async () => {
  const unusedImage = 'https://cdn.site.com/unused.png';
  let unusedChecks = 0;
  class Url extends URL {
    constructor(value, base) {
      if (value === unusedImage) unusedChecks++;
      super(value, base);
    }
  }
  const app = load({Url, external(options) {
    options.onload({status: 200, responseHeaders: '', responseText: htmlPage(`<title>Recovered</title><meta property="og:image" content="${imageUrl}"><meta property="og:image" content="${unusedImage}">`)});
  }});
  assert.equal((await (await app.page.fetch(endpoint)).json()).image, imageUrl);
  assert.equal(unusedChecks, 0);
});

test('parses an unrelated fetch URL only once', async () => {
  let parses = 0;
  class Url extends URL {
    constructor(...args) {super(...args); parses++;}
  }
  const app = load({Url, fetch: async () => new Response('unrelated')});
  assert.equal(await (await app.page.fetch('https://bsky.app/unrelated')).text(), 'unrelated');
  assert.equal(parses, 1);
});

test('does not invent an image missing from the XML response', async () => {
  const app = oembedPage({
    html: htmlPage(`<link rel="alternate" type="text/xml+oembed" href="${embedUrl}">`),
    body: '<oembed><version>1.0</version><type>photo</type><title>Title without image</title></oembed>',
  });
  const result = await (await app.page.fetch(endpoint)).json();
  assert.equal(result.title, 'Title without image');
  assert.equal(result.image, '');
});
