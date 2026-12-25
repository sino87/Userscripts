// ==UserScript==
// @name         YouTube Release Playlist Link
// @name:ja      YouTube Release Playlist Link
// @namespace    https://greasyfork.org/ja/users/1492018-sino87
// @version      1.0.1
// @description  Add a View full playlist link to each release on YouTube channel release tabs.
// @description:ja YouTubeのチャンネルのリリースタブで、各リリースに「再生リストの全体を見る」リンクを追加します。
// @author       sino
// @license      MIT
// @icon         https://www.youtube.com/favicon.ico
// @match        https://www.youtube.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
    'use strict';

    const linkClass = 'yt-release-playlist-link';
    const releasePath = /^\/(?:@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)\/releases\/?$/;
    let frame = 0;

    const style = document.createElement('style');
    style.textContent = `
        .${linkClass} {
            display: block;
            width: fit-content;
            margin-top: 4px;
            color: var(--yt-sys-color-baseline--text-secondary);
            font-size: 12px;
            font-weight: 500;
            line-height: 18px;
            text-decoration: none;
        }
        .${linkClass}:hover {
            color: var(--yt-sys-color-baseline--text-primary);
        }
    `;
    document.head.append(style);

    function openPlaylist(event) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

        const link = event.currentTarget;
        const playlistId = new URL(link.href).searchParams.get('list');
        event.preventDefault();
        link.dispatchEvent(new CustomEvent('yt-navigate', {
            bubbles: true,
            composed: true,
            detail: {
                endpoint: {
                    commandMetadata: {
                        webCommandMetadata: {
                            url: link.getAttribute('href'),
                            webPageType: 'WEB_PAGE_TYPE_PLAYLIST',
                            rootVe: 5754,
                            apiUrl: '/youtubei/v1/browse',
                        },
                    },
                    browseEndpoint: { browseId: `VL${playlistId}` },
                },
            },
        }));
    }

    function updateLinks() {
        frame = 0;
        if (!releasePath.test(location.pathname)) return;
        const label = window.yt.msgs_.VIEW_FULL_PLAYLIST;

        for (const card of document.querySelectorAll('ytd-browse ytd-rich-grid-media')) {
            const title = card.querySelector('a#video-title-link[href]');
            const metadata = card.querySelector('#meta');
            const existing = card.querySelector(`.${linkClass}`);
            const playlistId = title && new URL(title.href).searchParams.get('list');
            const nativeLink = card.querySelector(`a[href^="/playlist?"]:not(.${linkClass})`);

            if (!playlistId || !metadata || nativeLink) {
                existing?.remove();
                continue;
            }

            const href = `/playlist?${new URLSearchParams({ list: playlistId })}`;
            if (existing) {
                if (existing.getAttribute('href') !== href) existing.setAttribute('href', href);
                if (existing.textContent !== label) existing.textContent = label;
                continue;
            }

            const link = document.createElement('a');
            link.className = linkClass;
            link.href = href;
            link.textContent = label;
            link.addEventListener('click', openPlaylist);
            metadata.append(link);
        }
    }

    function scheduleUpdate() {
        if (!frame) frame = requestAnimationFrame(updateLinks);
    }

    const observer = new MutationObserver(scheduleUpdate);

    function stop() {
        observer.disconnect();
        cancelAnimationFrame(frame);
        frame = 0;
        document.querySelectorAll(`.${linkClass}`).forEach(link => link.remove());
    }

    function start() {
        stop();
        if (!releasePath.test(location.pathname)) return;
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['href'],
        });
        scheduleUpdate();
    }

    document.addEventListener('yt-navigate-start', stop);
    document.addEventListener('yt-navigate-finish', start);
    start();
})();
