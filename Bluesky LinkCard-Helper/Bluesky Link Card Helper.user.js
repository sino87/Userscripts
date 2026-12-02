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
    if (typeof value !== 'string') return '';

    try {
      return new URL(value, location.href).href;
    } catch {
      return '';
    }
  }

  function cardTarget(input) {
    const url = requestUrl(input);
    if (!url) return '';

    try {
      const request = new URL(url);
      if (request.origin !== 'https://cardyb.bsky.app' || request.pathname !== '/v1/extract') return '';
      return publicUrl(request.searchParams.get('url'));
    } catch {
      return '';
    }
  }

  function thumbnailTarget(input) {
    const url = requestUrl(input);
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

  async function requestExternal(url, options) {
    let destination = publicUrl(url);
    const deadline = Date.now() + timeoutMs;

    for (let redirects = 0; ; redirects++) {
      if (!destination) throw new Error('Blocked external URL');
      const result = await requestExternalOnce(destination, {...options, timeout: deadline - Date.now()});
      if (!result.location) return {body: result.body, url: destination};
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
          anonymous: true,
          redirect: 'manual',
          ...(binary ? {responseType: 'arraybuffer'} : {}),
          headers: {Accept: accept},
          onprogress(event) {
            if (event.loaded > maxBytes) stop(new Error('Response exceeds size limit'));
          },
          onload(response) {
            if (settled) return;
            if ([301, 302, 303, 307, 308].includes(response.status)) {
              const location = /^location:[ \t]*(.+)$/im.exec(response.responseHeaders || '')?.[1].trim();
              if (location) finish(null, {location});
              else finish(new Error('Redirect has no location'));
              return;
            }

            if (response.status < 200 || response.status >= 300) {
              finish(new Error(`HTTP ${response.status}`));
              return;
            }

            const declaredSize = Number(/^content-length:\s*(\d+)/im.exec(response.responseHeaders || '')?.[1]);
            const body = binary ? response.response : response.responseText;
            const bodySize = binary
              ? body?.byteLength
              : typeof body === 'string' ? new TextEncoder().encode(body).byteLength : 0;

            if (declaredSize > maxBytes || !bodySize || bodySize > maxBytes) {
              finish(new Error('Empty or oversized response'));
              return;
            }

            finish(null, {body});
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

  function structuredText(value) {
    if (typeof value === 'string') return textValue(value);
    if (Array.isArray(value)) return value.map(structuredText).find(Boolean) || '';
    if (value && typeof value === 'object') {
      return structuredText(value.url || value.contentUrl || value['@id'] || value.name);
    }
    return '';
  }

  function extractMetadata(html, pageUrl) {
    const document = new DOMParser().parseFromString(html, 'text/html');
    const metas = new Map();

    for (const element of document.querySelectorAll('meta')) {
      const key = (element.getAttribute('property') || element.getAttribute('name') || '').toLowerCase();
      const value = textValue(element.getAttribute('content'));
      if (key && value && !metas.has(key)) metas.set(key, value);
    }

    const meta = (...keys) => keys.map(key => metas.get(key)).find(Boolean) || '';
    const entities = [];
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

    const structured = key => entities.map(item => structuredText(item[key])).find(Boolean) || '';
    const title = meta('og:title', 'twitter:title') || structured('headline') ||
      structured('name') || textValue(document.title) || textValue(document.querySelector('h1')?.textContent);
    const description = meta('og:description', 'twitter:description', 'description') || structured('description');
    const imageValue = meta('og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src') ||
      structured('image') || structured('thumbnailUrl') ||
      document.querySelector('link[rel~="image_src"]')?.getAttribute('href') || '';
    const base = publicUrl(document.querySelector('base[href]')?.getAttribute('href'), pageUrl) || pageUrl;
    const image = publicUrl(imageValue, base);

    if (!title && !description && !image) return null;
    return {url: pageUrl, title: title.slice(0, 1000), description: description.slice(0, 4000), image};
  }

  async function fallbackMetadata(url, signal) {
    const cached = metadataCache.get(url);
    if (cached && cached.expires > Date.now()) return cached.value;
    if (cached) metadataCache.delete(url);

    try {
      const {body, url: finalUrl} = await requestExternal(url, {
        maxBytes: maxHtmlBytes,
        accept: 'text/html,application/xhtml+xml',
        signal,
      });
      const value = extractMetadata(body, finalUrl);
      rememberMetadata(url, value, value ? successTtlMs : failureTtlMs);
      return value;
    } catch (error) {
      if (signal?.aborted) throw abortError();
      rememberMetadata(url, null, failureTtlMs);
      console.debug(prefix, 'Metadata unavailable:', url, error);
      return null;
    }
  }

  function mergeMetadata(original, fallback, url) {
    return {
      ...(original && typeof original === 'object' && !Array.isArray(original) ? original : {}),
      error: '',
      url: publicUrl(original?.url) || fallback.url || url,
      title: textValue(original?.title) || fallback.title || new URL(url).hostname,
      description: textValue(original?.description) || fallback.description || '',
      image: publicUrl(original?.image) || fallback.image || '',
    };
  }

  function completeMetadata(data) {
    return data && (data.error === '' || data.error == null) &&
      textValue(data.title) && textValue(data.description) && publicUrl(data.image);
  }

  async function fetchMetadata(input, init, url, signal, context) {
    const {response, data: original, error: originalError} = await fetchOriginal(
      input, init, signal, context, response => response.clone().json().catch(() => null),
    );
    if (signal?.aborted) throw abortError();
    rememberThumbnail(original?.image);
    if (response?.ok && completeMetadata(original)) return response;

    const fallback = await fallbackMetadata(url, signal);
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
    const target = cardTarget(input);
    const thumbnail = target ? '' : thumbnailTarget(input);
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
