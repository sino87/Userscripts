// ==UserScript==
// @name         Bluesky Link Card Helper
// @name:ja      Bluesky URLカード補完
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.0
// @description  Recover missing Bluesky link-card metadata and thumbnails.
// @description:ja BlueskyのURLカードで欠けているメタデータとサムネイルを補完します。
// @author       sino
// @match        https://bsky.app/*
// @icon         https://web-cdn.bsky.app/static/favicon-32x32.png
// @license      MIT
// @run-at       document-start
// @sandbox      raw
// @connect      *
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// ==/UserScript==

(() => {
  'use strict';

  const page = unsafeWindow;
  const originalFetch = page.fetch;
  if (typeof originalFetch !== 'function' || originalFetch.__blueskyLinkCardHelper) return;

  const originalTimeoutMs = 3_000;
  const timeoutMs = 10_000;
  const maxRedirects = 5;
  const maxHtmlBytes = 5_000_000;
  const maxOembedBytes = 1_000_000;
  const maxImageBytes = 10_000_000;
  const cacheLimit = 50;
  const successTtlMs = 5 * 60_000;
  const failureTtlMs = 30_000;
  const metadataCache = new Map();
  const thumbnailUrls = new Map();
  const prefix = '[Bluesky Link Card Helper]';

  function publicUrl(value, base) {
    if (typeof value !== 'string' || !value.trim()) return '';

    try {
      const url = new URL(value, base);
      const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
      const blockedName = /(?:^|\.)(?:localhost|local|lan|internal|test|invalid|example|home|corp|localdomain)$/;

      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return '';
      if (!hostname.includes('.') || hostname.startsWith('[') || /^[\d.]+$/.test(hostname)) return '';
      if (blockedName.test(hostname) || hostname.endsWith('.home.arpa')) return '';

      return url.href;
    } catch {
      return '';
    }
  }

  function requestUrl(input) {
    const value = typeof input === 'string' ? input : input?.url ?? input?.href;
    if (typeof value !== 'string') return null;

    try {
      return new URL(value, location.href);
    } catch {
      return null;
    }
  }

  function cardTarget(request) {
    if (request?.origin !== 'https://cardyb.bsky.app' || request.pathname !== '/v1/extract') return '';
    return publicUrl(request.searchParams.get('url'));
  }

  function thumbnailTarget(url) {
    const expiry = thumbnailUrls.get(url);
    if (!expiry) return '';
    if (expiry > Date.now()) return url;
    thumbnailUrls.delete(url);
    return '';
  }

  function rememberThumbnail(image) {
    const url = publicUrl(image);
    if (!url) return;

    thumbnailUrls.delete(url);
    thumbnailUrls.set(url, Date.now() + successTtlMs);
    if (thumbnailUrls.size > cacheLimit) thumbnailUrls.delete(thumbnailUrls.keys().next().value);
  }

  function rememberMetadata(url, value, ttl) {
    metadataCache.delete(url);
    metadataCache.set(url, {value, expires: Date.now() + ttl});
    if (metadataCache.size > cacheLimit) metadataCache.delete(metadataCache.keys().next().value);
  }

  function abortError() {
    return new DOMException('The request was aborted', 'AbortError');
  }

  async function fetchOriginal(input, init, signal, context, readBody) {
    if (signal?.aborted) throw abortError();

    const controller = new AbortController();
    const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    const timer = setTimeout(() => controller.abort(), originalTimeoutMs);
    let response;

    try {
      response = await Reflect.apply(originalFetch, context, [input, {...init, signal: combinedSignal}]);
      const data = response.ok && readBody ? await readBody(response) : null;
      return {response, data};
    } catch (error) {
      return {response, error};
    } finally {
      clearTimeout(timer);
    }
  }

  function headerValues(headers, name) {
    return Array.from(headers.matchAll(new RegExp(`^${name}:[ \\t]*(.*)$`, 'gim')), match => match[1].trim());
  }

  async function requestExternal(url, {deadline = Date.now() + timeoutMs, ...options}) {
    let destination = publicUrl(url);

    for (let redirects = 0; ; redirects++) {
      if (!destination) throw new Error('Blocked external URL');
      const result = await requestExternalOnce(destination, {...options, timeout: deadline - Date.now()});
      if (!result.location) return {...result, url: destination};
      if (redirects >= maxRedirects) throw new Error('Too many redirects');
      destination = publicUrl(result.location, destination);
    }
  }

  function requestExternalOnce(url, {binary = false, maxBytes, accept, signal, timeout}) {
    if (signal?.aborted) return Promise.reject(abortError());
    if (timeout <= 0) return Promise.reject(new Error('Request timed out'));

    return new Promise((resolve, reject) => {
      let handle;
      let settled = false;
      let timer;

      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        if (error) reject(error);
        else resolve(result);
      };

      const stop = error => {
        finish(error);
        try {
          handle?.abort();
        } catch {}
      };

      const cancel = () => stop(abortError());
      signal?.addEventListener('abort', cancel, {once: true});
      timer = setTimeout(() => stop(new Error('Request timed out')), timeout);

      try {
        handle = GM_xmlhttpRequest({
          method: 'GET',
          url,
          anonymous: false,
          redirect: 'manual',
          ...(binary ? {responseType: 'arraybuffer'} : {}),
          headers: {Accept: accept},
          onprogress(event) {
            if (event.loaded > maxBytes) stop(new Error('Response exceeds size limit'));
          },
          onload(response) {
            if (settled) return;
            const headers = response.responseHeaders || '';
            if ([301, 302, 303, 307, 308].includes(response.status)) {
              const location = headerValues(headers, 'location')[0];
              if (location) finish(null, {location});
              else finish(new Error('Redirect has no location'));
              return;
            }

            if (response.status < 200 || response.status >= 300) {
              finish(new Error(`HTTP ${response.status}`));
              return;
            }

            const declaredSize = Number(headerValues(headers, 'content-length')[0]);
            const body = binary ? response.response : response.responseText;
            const bodySize = binary
              ? body?.byteLength
              : typeof body === 'string' ? new TextEncoder().encode(body).byteLength : 0;

            if (declaredSize > maxBytes || !bodySize || bodySize > maxBytes) {
              finish(new Error('Empty or oversized response'));
              return;
            }

            finish(null, {body, headers});
          },
          onerror: () => finish(new Error('External request failed')),
          onabort: () => finish(new Error('External request aborted')),
          ontimeout: () => finish(new Error('External request timed out')),
        });
      } catch (error) {
        finish(error);
      }

      if (signal?.aborted) cancel();
    });
  }

  function textValue(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  }

  function structuredText(value, depth = 0) {
    if (depth > 5) return '';
    if (typeof value === 'string') return textValue(value);
    if (Array.isArray(value)) {
      for (const item of value) {
        const text = structuredText(item, depth + 1);
        if (text) return text;
      }
      return '';
    }
    if (value && typeof value === 'object') {
      return structuredText(value.url || value.contentUrl || value['@id'] || value.name, depth + 1);
    }
    return '';
  }

  function metadataBase(document, pageUrl) {
    return publicUrl(document.querySelector('base[href]')?.getAttribute('href'), pageUrl) || pageUrl;
  }

  function discoverOembed(document, headers, pageUrl) {
    const candidates = [];
    const add = (href, rel, type, base) => {
      const url = publicUrl(href, base);
      if (!url || !textValue(rel).toLowerCase().split(' ').includes('alternate')) return;
      candidates.push({url, type: textValue(type).split(';')[0].trim().toLowerCase()});
    };
    const base = metadataBase(document, pageUrl);

    for (const link of document.querySelectorAll('link[href]')) {
      add(link.getAttribute('href'), link.getAttribute('rel'), link.getAttribute('type'), base);
    }
    for (const header of headerValues(headers, 'link')) {
      for (const link of header.matchAll(/<([^<>]*)>((?:[^",]|"(?:[^"\\]|\\.)*")*)/g)) {
        const parameters = new Map();
        for (const parameter of link[2].matchAll(/(?:^|;)\s*([^=;\s]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s]+))/g)) {
          parameters.set(parameter[1].toLowerCase(), (parameter[2] ?? parameter[3]).replace(/\\(.)/g, '$1'));
        }
        add(link[1], parameters.get('rel'), parameters.get('type'), pageUrl);
      }
    }
    return candidates.find(candidate => candidate.type === 'application/json+oembed') ||
      candidates.find(candidate => candidate.type === 'text/xml+oembed');
  }

  function extractOembed(body, type, base) {
    let data;
    if (type === 'application/json+oembed') {
      data = JSON.parse(body);
    } else {
      const root = new DOMParser().parseFromString(body, 'application/xml').documentElement;
      if (root?.nodeName !== 'oembed') return null;
      data = Object.fromEntries(Array.from(root.children, element => [element.localName, element.textContent]));
    }
    if (!data || Array.isArray(data) || !['1.0', 1].includes(data.version) ||
        !['photo', 'video', 'link', 'rich'].includes(data.type)) return null;

    const title = textValue(data.title).slice(0, 1000);
    const description = textValue(data.description).slice(0, 4000);
    const image = publicUrl(data.thumbnail_url, base) || (data.type === 'photo' ? publicUrl(data.url, base) : '');
    return title || description || image ? {title, description, image} : null;
  }

  function extractMetadata(document, pageUrl) {
    const metas = new Map();

    for (const element of document.querySelectorAll('meta')) {
      const key = (element.getAttribute('property') || element.getAttribute('name') || '').toLowerCase();
      const value = textValue(element.getAttribute('content'));
      if (key && value) {
        const values = metas.get(key) || [];
        values.push(value);
        metas.set(key, values);
      }
    }

    const meta = (keys, normalize = textValue) => {
      for (const key of keys) {
        for (const value of metas.get(key) || []) {
          const result = normalize(value);
          if (result) return result;
        }
      }
      return '';
    };
    let entities;
    const structured = key => {
      if (!entities) {
        entities = [];
        const visit = (value, depth = 0) => {
          if (!value || depth > 5 || entities.length >= 100) return;
          if (Array.isArray(value)) {
            value.slice(0, 30).forEach(item => visit(item, depth + 1));
          } else if (typeof value === 'object') {
            entities.push(value);
            visit(value['@graph'], depth + 1);
            visit(value.mainEntity, depth + 1);
          }
        };
        for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
          try {
            visit(JSON.parse(script.textContent));
          } catch {
            continue;
          }
        }
      }
      for (const item of entities) {
        const text = structuredText(item[key]);
        if (text) return text;
      }
      return '';
    };

    const title = meta(['og:title', 'twitter:title']) || structured('headline') ||
      structured('name') || textValue(document.title) || textValue(document.querySelector('h1')?.textContent);
    const description = meta(['og:description', 'twitter:description', 'description']) || structured('description');
    const base = metadataBase(document, pageUrl);
    const image = meta(['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'], value => publicUrl(value, base)) ||
      publicUrl(structured('image'), base) || publicUrl(structured('thumbnailUrl'), base) ||
      publicUrl(document.querySelector('link[rel~="image_src"]')?.getAttribute('href'), base);

    if (!title && !description && !image) return null;
    return {url: pageUrl, title: title.slice(0, 1000), description: description.slice(0, 4000), image};
  }

  async function fallbackMetadata(url, signal, original) {
    const cached = metadataCache.get(url);
    const fresh = cached && cached.expires > Date.now();
    let page = fresh ? cached.value : null;
    if (fresh && !page) return null;
    if (cached && !fresh) metadataCache.delete(url);

    try {
      const deadline = Date.now() + timeoutMs;
      if (!page) {
        const {body, headers, url: finalUrl} = await requestExternal(url, {
          maxBytes: maxHtmlBytes,
          accept: 'text/html,application/xhtml+xml',
          signal, deadline,
        });
        const contentType = headerValues(headers, 'content-type')[0]?.split(';')[0].trim().toLowerCase();
        if (contentType && !['text/html', 'application/xhtml+xml'].includes(contentType)) throw new Error('Unsupported page content type');
        const document = new DOMParser().parseFromString(body, 'text/html');
        const value = extractMetadata(document, finalUrl);
        page = {url: finalUrl, value, endpoint: completeMetadata(value) ? null : discoverOembed(document, headers, finalUrl)};
        rememberMetadata(url, page, value ? successTtlMs : failureTtlMs);
      }

      if (page.endpoint && !completeMetadata(original, page.value)) {
        const endpoint = page.endpoint;
        try {
          const result = await requestExternal(endpoint.url, {
            maxBytes: maxOembedBytes,
            accept: endpoint.type === 'application/json+oembed' ? 'application/json' : 'text/xml,application/xml',
            signal, deadline,
          });
          const extra = extractOembed(result.body, endpoint.type, result.url);
          if (extra) page.value = {url: page.url, ...cardFields(page.value, extra)};
        } catch (error) {
          if (signal?.aborted) throw abortError();
          console.debug(prefix, 'oEmbed unavailable:', endpoint.url, error);
        }
        page.endpoint = null;
        rememberMetadata(url, page, page.value ? successTtlMs : failureTtlMs);
      }
      if (signal?.aborted) throw abortError();
      return page.value;
    } catch (error) {
      if (signal?.aborted) throw abortError();
      rememberMetadata(url, null, failureTtlMs);
      console.debug(prefix, 'Metadata unavailable:', url, error);
      return null;
    }
  }

  function cardFields(...sources) {
    const pick = (key, normalize = textValue) => {
      for (const source of sources) {
        const value = normalize(source?.[key]);
        if (value) return value;
      }
      return '';
    };
    return {title: pick('title'), description: pick('description'), image: pick('image', publicUrl)};
  }

  function mergeMetadata(original, fallback, url) {
    const fields = cardFields(original, fallback);
    return {
      ...(original && typeof original === 'object' && !Array.isArray(original) ? original : {}),
      ...fields,
      error: '',
      url: publicUrl(original?.url) || fallback.url || url,
      title: fields.title || new URL(url).hostname,
    };
  }

  function completeMetadata(...sources) {
    return Object.values(cardFields(...sources)).every(Boolean);
  }

  async function fetchMetadata(input, init, url, signal, context) {
    const {response, data: original, error: originalError} = await fetchOriginal(
      input, init, signal, context, response => response.clone().json().catch(() => null),
    );
    if (signal?.aborted) throw abortError();
    rememberThumbnail(original?.image);
    if (response?.ok && (original?.error === '' || original?.error == null) && completeMetadata(original)) return response;

    const fallback = await fallbackMetadata(url, signal, original);
    if (signal?.aborted) throw abortError();

    if (fallback) {
      const merged = mergeMetadata(original, fallback, url);
      rememberThumbnail(merged.image);

      if (!response?.ok || !original || ['url', 'title', 'description', 'image'].some(key => merged[key] !== original[key]) || original.error) {
        console.info(prefix, 'Recovered metadata:', url);
        return new page.Response(JSON.stringify(merged), {
          status: 200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        });
      }
    }

    if (originalError) throw originalError;
    return response;
  }

  function imageType(bytes) {
    const b = new Uint8Array(bytes);
    const ascii = (start, count) => String.fromCharCode(...b.slice(start, start + count));
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return 'image/png';
    if (ascii(0, 4) === 'GIF8') return 'image/gif';
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
    if (ascii(0, 2) === 'BM') return 'image/bmp';
    if (ascii(4, 4) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 4))) return 'image/avif';
    return '';
  }

  async function fetchThumbnail(input, init, url, signal, context) {
    const {response, error: originalError} = await fetchOriginal(input, init, signal, context);
    if (signal?.aborted) throw abortError();
    if (response?.ok && /^image\//i.test(response.headers.get('content-type') || '')) return response;

    try {
      const {body} = await requestExternal(url, {
        binary: true,
        maxBytes: maxImageBytes,
        accept: 'image/*',
        signal,
      });
      if (signal?.aborted) throw abortError();
      const type = imageType(body);
      if (!type) throw new Error('Unsupported image data');

      console.info(prefix, 'Recovered thumbnail:', url);
      return new page.Response(body, {status: 200, headers: {'content-type': type}});
    } catch (error) {
      if (signal?.aborted) throw abortError();
      console.debug(prefix, 'Thumbnail unavailable:', url, error);
    }

    if (originalError) throw originalError;
    return response;
  }

  function wrappedFetch(input, init) {
    const request = requestUrl(input);
    const target = cardTarget(request);
    const thumbnail = target ? '' : thumbnailTarget(request?.href);
    if (!target && !thumbnail) return Reflect.apply(originalFetch, this, [input, init]);

    const signal = init?.signal === undefined ? input?.signal : init.signal;
    return target
      ? fetchMetadata(input, init, target, signal, this)
      : fetchThumbnail(input, init, thumbnail, signal, this);
  }

  Object.defineProperty(wrappedFetch, '__blueskyLinkCardHelper', {value: true});
  page.fetch = wrappedFetch;
  console.info(prefix, 'Ready');
})();
