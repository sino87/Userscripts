// ==UserScript==
// @name         YouTube Vertical Chat
// @name:ja      YouTube 縦配置チャット
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.2
// @description  Place live chat below the video with a player button to switch layouts.
// @description:ja  ライブチャットを動画の下に配置。動画内のボタンで通常配置と切り替えられます。
// @author       sino
// @license      MIT
// @icon         https://www.youtube.com/s/desktop/c52980d1/img/favicon.ico
// @match        https://www.youtube.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(() => {
    'use strict';

    const ACTIVE = 'data-yvc-active';
    const RESIZING = 'data-yvc-resizing';
    const BUTTON_ID = 'yvc-toggle';
    const RESIZER_ID = 'yvc-resizer';
    const RATIO_KEY = 'vertical-chat-player-ratio';
    // YouTube's chat app has a 320px minimum height inside its iframe.
    const CHAT_APP_MIN_HEIGHT = 320;
    const MESSAGES = {
        en: {
            normalLayout: 'Restore normal layout',
            verticalLayout: 'Place chat below video',
            videoHeight: 'Video height',
            resizeHint: 'Drag to resize (double-click to reset)',
        },
        ja: {
            normalLayout: '通常配置に戻す',
            verticalLayout: 'チャットを動画の下に配置',
            videoHeight: '動画の高さ',
            resizeHint: 'ドラッグして高さを調整（ダブルクリックで戻す）',
        },
    };
    const STRUCTURE = 'ytd-watch-flexy, #primary-inner, #below, #chat-container, ytd-live-chat-frame, #movie_player, .ytp-right-controls, .ytp-size-button';
    let enabled = GM_getValue('vertical-chat-enabled', true);
    const savedRatio = GM_getValue(RATIO_KEY, null);
    let playerRatio = typeof savedRatio === 'number' && Number.isFinite(savedRatio)
        ? Math.max(0, Math.min(1, savedRatio)) : null;
    let watch = null;
    let placement = null;
    let pending = false;
    let navigating = false;
    let playerSize = '';
    let controlsPlayer = null;
    let split = null;
    let drag = null;

    const style = document.createElement('style');
    style.id = 'yvc-style';
    style.textContent = `
        #${BUTTON_ID} svg {
            fill: none;
            stroke: currentColor;
            stroke-width: 1.8;
        }
        #${BUTTON_ID}[aria-pressed="true"] svg {
            color: #ff4e45;
        }
        ytd-watch-flexy:not([fullscreen]) #movie_player > #${BUTTON_ID} {
            display: grid;
            place-items: center;
            position: absolute;
            top: 12px;
            right: 12px;
            width: 40px;
            height: 40px;
            z-index: 100;
            background: rgba(0, 0, 0, 0.7);
            border-radius: 6px;
        }
        ytd-watch-flexy[fullscreen] #${BUTTON_ID} {
            display: none;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #columns {
            display: block !important;
            box-sizing: border-box !important;
            width: 100% !important;
            max-width: none !important;
            min-width: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #primary,
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #secondary {
            width: auto !important;
            min-width: 0 !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 12px 16px 0 !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #primary-inner {
            width: 100% !important;
            max-width: none !important;
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) {
            --yvc-panel-width: 0px;
            --yvc-side-menu-width: 0px;
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll][show-fixed-side-menu]:not([fullscreen]) {
            --yvc-side-menu-width: var(--ytd-watch-flexy-fixed-side-menu-width);
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]):is([engagement-panel-expanded], [playlist-panel-expanded], [fixed-panel-watch-next]),
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]):has(#secondary-inner > #related:not([hidden])) {
            --yvc-panel-width: var(--ytd-watch-flexy-sidebar-width);
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) #columns {
            padding-right: calc(var(--yvc-side-menu-width) + var(--yvc-panel-width)) !important;
            overflow-x: clip;
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) #secondary {
            position: fixed !important;
            top: var(--ytd-masthead-height-accounting-for-hidden);
            left: auto;
            right: var(--yvc-side-menu-width);
            width: var(--yvc-panel-width) !important;
            height: calc(100vh - var(--ytd-masthead-height-accounting-for-hidden));
            padding: 0 !important;
            pointer-events: none;
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) #secondary-split-scroll-spacer,
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) #secondary::after {
            display: none !important;
        }
        ytd-watch-flexy[${ACTIVE}][split-scroll]:not([fullscreen]) #secondary-inner {
            width: 100% !important;
            min-width: 0 !important;
            height: 100%;
            padding: 0 !important;
            overflow-y: auto;
            pointer-events: auto;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]):not([full-bleed-player]) #player,
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]):not([full-bleed-player]) #player-container-outer,
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]):not([full-bleed-player]) #player-container-inner,
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen])[full-bleed-player] #full-bleed-container {
            height: var(--yvc-player-height) !important;
            min-height: 0 !important;
            max-height: none !important;
            padding-top: 0 !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen])[full-bleed-player] #player-full-bleed-container {
            width: 100% !important;
            height: 100% !important;
            flex: none !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen])[full-bleed-player] #panels-full-bleed-container:empty {
            display: none !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #chat-container {
            position: relative !important;
            isolation: isolate;
            width: 100% !important;
            margin: 12px 0 0 !important;
        }
        #${RESIZER_ID} {
            display: none;
            position: absolute;
            top: -12px;
            left: 0;
            width: 100%;
            height: 12px;
            z-index: 10;
            cursor: ns-resize;
            touch-action: none;
            color: var(--yt-spec-text-primary);
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) #${RESIZER_ID} {
            display: block;
        }
        ytd-watch-flexy[full-bleed-player] #${RESIZER_ID} {
            top: -24px;
            height: 24px;
        }
        #${RESIZER_ID}::before {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 40px;
            height: 3px;
            border-radius: 2px;
            background: currentColor;
            opacity: 0.25;
            transform: translate(-50%, -50%);
        }
        #${RESIZER_ID}:hover::before,
        #${RESIZER_ID}:focus-visible::before,
        ytd-watch-flexy[${RESIZING}] #${RESIZER_ID}::before {
            opacity: 0.8;
        }
        ytd-watch-flexy[${RESIZING}],
        ytd-watch-flexy[${RESIZING}] * {
            cursor: ns-resize !important;
            user-select: none !important;
        }
        ytd-watch-flexy[${RESIZING}] iframe {
            pointer-events: none !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) ytd-live-chat-frame#chat {
            position: relative !important;
            inset: auto !important;
            width: 100% !important;
            height: var(--yvc-chat-height) !important;
            min-height: 0 !important;
            max-height: none !important;
            margin: 0 !important;
        }
        ytd-watch-flexy[${ACTIVE}]:not([fullscreen]) ytd-live-chat-frame#chat[collapsed] {
            display: flex !important;
            height: auto !important;
        }
    `;
    document.head.append(style);

    const sizeObserver = new ResizeObserver(schedule);
    const languageObserver = new MutationObserver(schedule);
    const watchObserver = new MutationObserver(schedule);
    const controlsObserver = new MutationObserver(schedule);
    const structureObserver = new MutationObserver(records => {
        if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
            node instanceof Element && (node.matches(STRUCTURE) || node.querySelector(STRUCTURE))
        ))) schedule();
    });

    function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            update();
            refreshPlayerSize();
        });
    }

    function getMessages() {
        const language = (document.documentElement.lang || navigator.language).toLowerCase().split('-')[0];
        return MESSAGES[language] ?? MESSAGES.en;
    }

    function refreshPlayerSize() {
        const player = watch?.querySelector('#movie_player');
        if (!player?.clientWidth || !player.clientHeight) return;
        const size = `${player.clientWidth}:${player.clientHeight}`;
        if (size === playerSize) return;
        playerSize = size;
        window.dispatchEvent(new Event('resize'));
    }

    function restoreChat() {
        endResize();
        split = null;
        if (!placement) return;
        const { container, anchor } = placement;
        container.querySelector(`#${RESIZER_ID}`)?.remove();
        if (container.isConnected && anchor.isConnected) {
            anchor.parentElement.moveBefore(container, anchor);
        }
        anchor.remove();
        placement = null;
    }

    function resetWatch() {
        watchObserver.disconnect();
        controlsObserver.disconnect();
        controlsPlayer = null;
        sizeObserver.disconnect();
        restoreChat();
        if (!watch) return;
        watch.removeAttribute(ACTIVE);
        watch.style.removeProperty('--yvc-player-height');
        watch.style.removeProperty('--yvc-chat-height');
        watch.querySelector(`#${BUTTON_ID}`)?.remove();
        watch = null;
        playerSize = '';
    }

    function createButton() {
        const button = document.createElement('button');
        button.id = BUTTON_ID;
        button.type = 'button';
        button.className = 'ytp-button';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '24');
        svg.setAttribute('height', '24');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', 'M4 3h16v9H4z M4 15h16v6H4z M8 18h8');
        svg.append(path);
        button.append(svg);
        button.addEventListener('click', () => {
            enabled = !enabled;
            GM_setValue('vertical-chat-enabled', enabled);
            schedule();
        });
        return button;
    }

    function updateButton(messages) {
        const player = watch.querySelector('#movie_player');
        if (controlsPlayer !== player) {
            controlsObserver.disconnect();
            controlsPlayer = player;
            if (player) controlsObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
        }
        const theaterButton = player?.querySelector('.ytp-size-button');
        const floating = player?.classList.contains('ytp-hide-controls');
        let button = watch.querySelector(`#${BUTTON_ID}`);
        if (!button && (floating || theaterButton)) button = createButton();
        if (!button) return;
        if (floating) {
            if (button.parentElement !== player) player.append(button);
        } else if (theaterButton && button.nextElementSibling !== theaterButton) {
            theaterButton.before(button);
        }
        const label = enabled ? messages.normalLayout : messages.verticalLayout;
        button.title = label;
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', String(enabled));
    }

    function setPlayerHeight(height) {
        if (!split) return;
        playerRatio = Math.max(split.min, Math.min(split.max, height)) / split.available;
        schedule();
    }

    function endResize() {
        if (!drag) return;
        const { handle, pointerId, changed } = drag;
        drag = null;
        watch?.removeAttribute(RESIZING);
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
        if (changed) GM_setValue(RATIO_KEY, playerRatio);
    }

    function createResizer() {
        const handle = document.createElement('div');
        handle.id = RESIZER_ID;
        handle.tabIndex = 0;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'horizontal');
        handle.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0 || drag || !split) return;
            event.preventDefault();
            handle.setPointerCapture(event.pointerId);
            drag = { handle, pointerId: event.pointerId, y: event.clientY, height: split.height, changed: false };
            watch.setAttribute(RESIZING, '');
        });
        handle.addEventListener('pointermove', event => {
            if (event.pointerId !== drag?.pointerId) return;
            setPlayerHeight(drag.height + event.clientY - drag.y);
            drag.changed = true;
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            handle.addEventListener(type, event => {
                if (event.pointerId === drag?.pointerId) endResize();
            });
        }
        handle.addEventListener('dblclick', () => {
            playerRatio = null;
            GM_setValue(RATIO_KEY, null);
            schedule();
        });
        handle.addEventListener('keydown', event => {
            if (!split || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const step = event.shiftKey ? 50 : 20;
            const height = event.key === 'Home' ? split.min : event.key === 'End' ? split.max
                : split.height + (event.key === 'ArrowUp' ? -step : step);
            setPlayerHeight(height);
            GM_setValue(RATIO_KEY, playerRatio);
        });
        return handle;
    }

    function updateSizes() {
        const primary = watch.querySelector('#primary-inner');
        if (!primary) return;
        const fullBleed = watch.hasAttribute('full-bleed-player');
        const player = watch.querySelector(fullBleed ? '#full-bleed-container' : '#player');
        if (!player) return;
        const video = watch.querySelector('video');
        const aspect = video?.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
        const masthead = document.querySelector('ytd-masthead')?.getBoundingClientRect().height ?? 56;
        const availableHeight = Math.max(0, window.innerHeight - masthead);
        const width = fullBleed ? player.clientWidth : primary.clientWidth;
        const playerRect = player.getBoundingClientRect();
        const chatRect = placement.container.getBoundingClientRect();
        const spaceOutsidePlayer = chatRect.top + window.scrollY - playerRect.height + 16;
        const available = Math.max(1, window.innerHeight - spaceOutsidePlayer);
        const min = Math.min(120, available / 2);
        const chat = placement.container.querySelector('ytd-live-chat-frame#chat');
        const chatStyle = getComputedStyle(chat);
        const minChatHeight = CHAT_APP_MIN_HEIGHT + Math.ceil(
            Number.parseFloat(chatStyle.borderTopWidth) + Number.parseFloat(chatStyle.borderBottomWidth)
        );
        const max = Math.max(min, available - minChatHeight);
        const preferred = playerRatio === null ? Math.min(width / aspect, availableHeight * 0.55)
            : available * playerRatio;
        const playerHeight = Math.round(Math.max(min, Math.min(max, preferred)));
        split = { height: playerHeight, available, min, max };
        watch.style.setProperty('--yvc-player-height', `${playerHeight}px`);
        const chatTop = placement.container.getBoundingClientRect().top + window.scrollY;
        const chatHeight = Math.max(minChatHeight, Math.floor(window.innerHeight - chatTop - 16));
        watch.style.setProperty('--yvc-chat-height', `${chatHeight}px`);
        const handle = placement.container.querySelector(`#${RESIZER_ID}`);
        handle.setAttribute('aria-valuemin', String(Math.round(min / available * 100)));
        handle.setAttribute('aria-valuemax', String(Math.round(max / available * 100)));
        handle.setAttribute('aria-valuenow', String(Math.round(playerHeight / available * 100)));
    }

    function update() {
        if (navigating) return;
        const nextWatch = location.pathname === '/watch'
            ? document.querySelector('ytd-watch-flexy:not([hidden])')
            : null;
        if (watch !== nextWatch) {
            resetWatch();
            watch = nextWatch;
            if (watch) {
                watchObserver.observe(watch, {
                    attributes: true,
                    attributeFilter: ['theater', 'full-bleed-player', 'fullscreen', 'video-id', 'live-chat-present-and-expanded', 'is-single-column', 'is-two-columns_', 'fixed-panels'],
                });
                for (const element of watch.querySelectorAll('#primary-inner, #full-bleed-container')) {
                    sizeObserver.observe(element);
                }
            }
        }
        if (!watch) return;
        const messages = getMessages();

        const chat = watch.querySelector('ytd-live-chat-frame#chat');
        const container = chat?.closest('#chat-container');
        const primary = watch.querySelector('#primary-inner');
        const below = primary?.querySelector(':scope > #below');
        if (placement && placement.container !== container) restoreChat();
        if (placement && container.parentElement !== primary) {
            container.before(placement.anchor);
        }

        if (!container || !primary || !below) {
            restoreChat();
            watch.removeAttribute(ACTIVE);
            watch.querySelector(`#${BUTTON_ID}`)?.remove();
            return;
        }
        updateButton(messages);

        const active = enabled && !watch.hasAttribute('fullscreen');
        watch.toggleAttribute(ACTIVE, active);
        if (!active) {
            restoreChat();
            return;
        }
        if (!placement) {
            const anchor = document.createTextNode('');
            container.before(anchor);
            placement = { container, anchor };
        }
        if (container.parentElement !== primary || container.nextElementSibling !== below) {
            // moveBefore preserves the live chat iframe while changing its parent.
            primary.moveBefore(container, below);
        }
        if (!container.querySelector(`#${RESIZER_ID}`)) container.prepend(createResizer());
        const handle = container.querySelector(`#${RESIZER_ID}`);
        handle.setAttribute('aria-label', messages.videoHeight);
        handle.title = messages.resizeHint;
        updateSizes();
    }

    document.addEventListener('yt-navigate-start', () => {
        navigating = true;
        resetWatch();
    });
    document.addEventListener('yt-navigate-finish', () => {
        navigating = false;
        schedule();
    });
    document.addEventListener('yt-page-data-updated', schedule);
    document.addEventListener('fullscreenchange', schedule);
    document.addEventListener('loadedmetadata', schedule, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    window.addEventListener('blur', endResize);
    structureObserver.observe(document.body, { childList: true, subtree: true });
    languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    schedule();
})();
