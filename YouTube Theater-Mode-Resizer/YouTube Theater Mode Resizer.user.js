// ==UserScript==
// @name         YouTube Theater mode Resizer
// @name:ja      YouTubeシアターモードサイズ変更
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      2.1.3
// @description  You can change the height of the video in theater mode by dragging.
// @description:ja  YouTubeのシアターモードで動画の高さをドラッグ調整するスクリプト
// @author       sino
// @license      MIT
// @icon         https://www.youtube.com/s/desktop/db7db827/img/favicon.ico
// @match        https://www.youtube.com/*
// @noframes
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// ==/UserScript==

(function() {
'use strict';

const MIN_RATIO = 0.2;
const MAX_RATIO = 0.8;
const KEY_RATIO = 'yt_theater_h_ratio';
const KEY_LOCK = 'yt_theater_lock';

const Storage = {
    getRatio() {
        const value = GM_getValue(KEY_RATIO, null);
        if (value === null || value === undefined) return null;

        const ratio = Number.parseFloat(value);
        return Number.isFinite(ratio)
            ? Math.max(MIN_RATIO, Math.min(MAX_RATIO, ratio))
            : null;
    },

    setRatio(value) {
        if (!Number.isFinite(value)) return;
        GM_setValue(KEY_RATIO, Math.max(MIN_RATIO, Math.min(MAX_RATIO, value)));
    },

    getLock() {
        return Boolean(GM_getValue(KEY_LOCK, false));
    },

    setLock(value) {
        GM_setValue(KEY_LOCK, Boolean(value));
    }
};

const PLAYER_SELECTOR = '#full-bleed-container';
const VIDEO_SELECTOR = 'video.video-stream';
const CHAT_SELECTOR = 'ytd-live-chat-frame#chat';
const VERTICAL_CHAT_ACTIVE = 'data-yvc-active';
const RESIZE_WATCH_SELECTOR = `ytd-watch-flexy[theater]:not([fullscreen]):not([${VERTICAL_CHAT_ACTIVE}])`;
const WATCH_PARTS = [PLAYER_SELECTOR, VIDEO_SELECTOR, CHAT_SELECTOR].join(', ');

function installStyles() {
    const style = document.createElement('style');
    style.id = 'yt-theater-resizer';
    style.textContent = `
        ${PLAYER_SELECTOR}[data-yt-theater-position] {
            position: relative;
        }
        ytd-watch-flexy[theater]:not([fullscreen]) ${PLAYER_SELECTOR}[data-yt-theater-lock] {
            position: sticky !important;
            z-index: 100 !important;
            background: var(--yt-spec-base-background, black) !important;
            top: var(--ytd-masthead-height, 56px) !important;
        }
        ${RESIZE_WATCH_SELECTOR} ${PLAYER_SELECTOR}[data-yt-theater-size] {
            height: var(--yt-theater-height) !important;
            min-height: var(--yt-theater-height) !important;
        }
        ${RESIZE_WATCH_SELECTOR} ${PLAYER_SELECTOR}[data-yt-theater-size] #movie_player > .html5-video-container {
            width: var(--yt-theater-width) !important;
            height: var(--yt-theater-height) !important;
            margin: 0 auto !important;
            position: relative !important;
        }
        ${RESIZE_WATCH_SELECTOR} ${PLAYER_SELECTOR}[data-yt-theater-size] #movie_player > .html5-video-container > video {
            width: 100% !important;
            height: 100% !important;
            left: 0 !important;
            top: 0 !important;
            transform: none !important;
            position: absolute !important;
        }
        ytd-watch-flexy[${VERTICAL_CHAT_ACTIVE}] .yt-theater-resize-handle {
            display: none;
        }`;
    document.head.appendChild(style);
}

function isTheater(watch) {
    return watch?.hasAttribute('theater') && !watch.hasAttribute('fullscreen');
}

function canResize(watch) {
    return isTheater(watch) && !watch.hasAttribute(VERTICAL_CHAT_ACTIVE);
}

function getVideoAspect(video) {
    return video.videoWidth && video.videoHeight
        ? video.videoWidth / video.videoHeight
        : null;
}

function clampHeight(height, aspect, chatWidth) {
    const min = window.innerHeight * MIN_RATIO;
    const max = Math.max(min, Math.min(
        (window.innerWidth - chatWidth) / aspect,
        window.innerHeight * MAX_RATIO
    ));
    return Math.max(min, Math.min(max, height));
}

class DragResize {
    #handle;
    #player;
    #onResize;
    #onEnd;
    #ac = new AbortController();
    #startY = 0;
    #startH = 0;
    #pointerId = null;
    #rafId = null;
    #pendingY = 0;
    #previousCursor = '';

    constructor(player, onResize, onEnd) {
        this.#player = player;
        this.#onResize = onResize;
        this.#onEnd = onEnd;
        this.#handle = this.#createHandle();
        this.#mount();
    }

    get isDragging() {
        return this.#pointerId !== null;
    }

    #createHandle() {
        const el = document.createElement('div');
        el.className = 'yt-theater-resize-handle';

        Object.assign(el.style, {
            position: 'absolute',
            bottom: '0',
            left: '0',
            right: '0',
            height: '10px',
            background: 'transparent',
            cursor: 'ns-resize',
            zIndex: '2000',
            transform: 'translateY(50%)',
            transition: 'background 0.2s',
            touchAction: 'none'
        });

        const opt = { signal: this.#ac.signal };

        el.addEventListener('mouseenter', () => {
            el.style.background = 'rgba(255,255,255,0.5)';
        }, opt);

        el.addEventListener('mouseleave', () => {
            if (!this.isDragging) {
                el.style.background = 'transparent';
            }
        }, opt);

        el.addEventListener('pointerdown', e => this.#onDown(e), opt);
        el.addEventListener('pointermove', e => this.#onMove(e), opt);
        el.addEventListener('pointerup', e => this.#onUp(e), opt);
        el.addEventListener('pointercancel', e => this.#onUp(e), opt);
        el.addEventListener('lostpointercapture', e => this.#onUp(e), opt);

        return el;
    }

    #mount() {
        if (getComputedStyle(this.#player).position === 'static') {
            this.#player.setAttribute('data-yt-theater-position', '');
        }

        this.#player.appendChild(this.#handle);
    }

    #onDown(e) {
        if (e.button !== 0 || this.isDragging) return;

        e.preventDefault();
        e.stopPropagation();

        this.#pointerId = e.pointerId;
        this.#startY = e.clientY;
        this.#startH = this.#player.getBoundingClientRect().height;
        this.#pendingY = e.clientY;
        this.#previousCursor = document.body.style.cursor;

        this.#handle.setPointerCapture(e.pointerId);
        this.#handle.style.background = 'rgba(255,0,0,0.5)';
        document.body.style.cursor = 'ns-resize';
    }

    #onMove(e) {
        if (!this.isDragging || e.pointerId !== this.#pointerId) return;

        e.preventDefault();
        this.#pendingY = e.clientY;

        if (this.#rafId !== null) return;

        this.#rafId = requestAnimationFrame(() => {
            this.#rafId = null;

            this.#onResize(
                this.#startH + (this.#pendingY - this.#startY)
            );
        });
    }

    #onUp(e) {
        if (!this.isDragging || e.pointerId !== this.#pointerId) return;

        e.preventDefault();

        const applyFinalPosition = this.#rafId !== null || e.clientY !== this.#pendingY;
        if (this.#rafId !== null) {
            cancelAnimationFrame(this.#rafId);
            this.#rafId = null;
        }

        if (e.type === 'pointerup' && applyFinalPosition) {
            this.#onResize(this.#startH + e.clientY - this.#startY);
        }

        this.#pointerId = null;
        if (this.#handle.hasPointerCapture(e.pointerId)) {
            this.#handle.releasePointerCapture(e.pointerId);
        }
        this.#handle.style.background = 'transparent';
        document.body.style.cursor = this.#previousCursor;
        this.#previousCursor = '';

        this.#onEnd();
    }

    updateWidth(chatWidth) {
        this.#handle.style.right = `${chatWidth}px`;
    }

    destroy() {
        if (this.#rafId !== null) {
            cancelAnimationFrame(this.#rafId);
            this.#rafId = null;
        }

        if (this.isDragging) {
            document.body.style.cursor = this.#previousCursor;
            this.#previousCursor = '';
        }

        this.#ac.abort();
        this.#handle.remove();
        this.#player.removeAttribute('data-yt-theater-position');
    }
}

class LockController {
    #player = null;
    #locked = Storage.getLock();

    get label() {
        return this.#locked
            ? '✅ Lock Video Position: ON'
            : '❌ Lock Video Position: OFF';
    }

    toggle() {
        this.#locked = !this.#locked;
        Storage.setLock(this.#locked);
        this.#apply();
    }

    attach(player) {
        if (player === this.#player) return;
        this.#player?.removeAttribute('data-yt-theater-lock');
        this.#player = player;
        this.#apply();
    }

    #apply() {
        this.#player?.toggleAttribute('data-yt-theater-lock', this.#locked);
        if (this.#locked && this.#player) {
            window.addEventListener('yt-action', this.#onScrollAction, true);
        } else {
            window.removeEventListener('yt-action', this.#onScrollAction, true);
        }
    }

    #onScrollAction = event => {
        const action = event.detail;
        if (
            action?.actionName !== 'yt-scroll-to-comment-element' &&
            action?.actionName !== 'yt-scroll-to-watch-element'
        ) return;

        const element = action.args[0];
        const watch = this.#player?.closest('ytd-watch-flexy');
        if (!(element instanceof Element) || !isTheater(watch) || !watch.contains(element)) return;

        // YouTube reads these coordinates synchronously while routing the scroll action.
        const height = this.#player.getBoundingClientRect().height;
        const isComment = action.actionName === 'yt-scroll-to-comment-element';
        const property = isComment ? 'getBoundingClientRect' : 'offsetTop';
        const descriptor = Object.getOwnPropertyDescriptor(element, property);
        const margin = element.style.getPropertyValue('scroll-margin-top');
        const priority = element.style.getPropertyPriority('scroll-margin-top');

        if (isComment) {
            const getRect = element.getBoundingClientRect.bind(element);
            const scrollMargin = Number.parseFloat(getComputedStyle(element).scrollMarginTop);
            Object.defineProperty(element, property, {
                configurable: true,
                value: () => {
                    const rect = getRect();
                    return new DOMRect(rect.x, rect.y - height, rect.width, rect.height + height);
                }
            });
            element.style.setProperty('scroll-margin-top', `${scrollMargin + height}px`, 'important');
        } else {
            const offset = element.offsetTop;
            Object.defineProperty(element, property, { configurable: true, get: () => offset - height });
        }

        queueMicrotask(() => {
            if (descriptor) {
                Object.defineProperty(element, property, descriptor);
            } else {
                delete element[property];
            }
            if (isComment) {
                if (margin) {
                    element.style.setProperty('scroll-margin-top', margin, priority);
                } else {
                    element.style.removeProperty('scroll-margin-top');
                }
            }
        });
    };
}

class TheaterController {
    #player = null;
    #video = null;
    #chat = null;
    #chatWidth = 0;
    #drag = null;
    #listeners = null;
    #restoreFrame = null;
    #chatObserver = new ResizeObserver(() => this.#updateChatWidth());

    sync(watch) {
        const player = canResize(watch) ? watch.querySelector(PLAYER_SELECTOR) : null;
        const video = player?.querySelector(VIDEO_SELECTOR);

        if (!video) {
            this.#detach();
            return;
        }

        const chat = watch.querySelector(CHAT_SELECTOR);
        if (player === this.#player && video === this.#video) {
            this.#observeChat(chat);
            return;
        }

        this.#detach();
        this.#player = player;
        this.#video = video;
        this.#drag = new DragResize(
            player,
            height => this.#applySize(height),
            () => this.#saveSize()
        );

        this.#listeners = new AbortController();
        const options = { signal: this.#listeners.signal };
        video.addEventListener('loadedmetadata', this.#onVideoResize, options);
        video.addEventListener('resize', this.#onVideoResize, options);
        window.addEventListener('resize', this.#scheduleRestore, options);

        this.#observeChat(chat);
        this.#scheduleRestore();
    }

    #observeChat(chat) {
        if (chat !== this.#chat) {
            this.#chatObserver.disconnect();
            this.#chat = chat;
            if (chat) this.#chatObserver.observe(chat, { box: 'border-box' });
        }

        this.#updateChatWidth();
    }

    #updateChatWidth() {
        const width = this.#chat && !this.#chat.hasAttribute('collapsed') ? this.#chat.offsetWidth : 0;
        if (width === this.#chatWidth) return;

        this.#chatWidth = width;
        this.#drag.updateWidth(width);
        this.#scheduleRestore();
    }

    #scheduleRestore = () => {
        if (this.#restoreFrame !== null) return;

        this.#restoreFrame = requestAnimationFrame(() => {
            this.#restoreFrame = null;
            this.#restoreSize();
        });
    };

    #onVideoResize = () => {
        if (this.#drag.isDragging) return;

        const height = Number.parseFloat(this.#player.style.getPropertyValue('--yt-theater-height'));
        if (Number.isFinite(height)) {
            this.#applySize(height);
        } else {
            this.#restoreSize();
        }
    };

    #restoreSize() {
        if (this.#drag.isDragging) return;

        const ratio = Storage.getRatio();
        if (ratio !== null) this.#applySize(window.innerHeight * ratio);
    }

    #applySize(height) {
        if (!canResize(this.#player.closest('ytd-watch-flexy'))) return;

        const aspect = getVideoAspect(this.#video);
        if (!aspect) return;

        const safeHeight = clampHeight(height, aspect, this.#chatWidth);
        const style = this.#player.style;
        const heightValue = `${safeHeight}px`;
        const widthValue = `${safeHeight * aspect}px`;
        if (style.getPropertyValue('--yt-theater-height') !== heightValue) {
            style.setProperty('--yt-theater-height', heightValue);
        }
        if (style.getPropertyValue('--yt-theater-width') !== widthValue) {
            style.setProperty('--yt-theater-width', widthValue);
        }
        this.#player.toggleAttribute('data-yt-theater-size', true);
    }

    #saveSize() {
        const height = Number.parseFloat(this.#player.style.getPropertyValue('--yt-theater-height'));
        if (height > 0) Storage.setRatio(height / window.innerHeight);
    }

    #detach() {
        if (!this.#player) return;

        this.#listeners.abort();
        this.#chatObserver.disconnect();
        if (this.#restoreFrame !== null) {
            cancelAnimationFrame(this.#restoreFrame);
            this.#restoreFrame = null;
        }
        this.#drag.destroy();
        this.#player.removeAttribute('data-yt-theater-size');
        this.#player.style.removeProperty('--yt-theater-height');
        this.#player.style.removeProperty('--yt-theater-width');
        this.#player = null;
        this.#video = null;
        this.#chat = null;
        this.#chatWidth = 0;
        this.#drag = null;
        this.#listeners = null;
    }
}

class SiteObserver {
    #watch = null;
    #onChange;
    #frame = null;
    #bodyObserver = new MutationObserver(() => {
        const watch = document.querySelector('ytd-watch-flexy');
        if (watch) this.#observe(watch);
    });
    #watchObserver = new MutationObserver(records => {
        if (!records.some(record => this.#affectsPlayer(record))) return;
        if (this.#frame !== null) return;

        this.#frame = requestAnimationFrame(() => {
            this.#frame = null;
            this.#onChange(this.#watch);
        });
    });

    constructor(onChange) {
        this.#onChange = onChange;
        window.addEventListener('yt-navigate-finish', this.#connect);
        this.#connect();
    }

    #connect = () => {
        this.#observe(document.querySelector('ytd-watch-flexy'));
    };

    #observe(watch) {
        if (this.#frame !== null) {
            cancelAnimationFrame(this.#frame);
            this.#frame = null;
        }
        this.#bodyObserver.disconnect();
        this.#watchObserver.disconnect();
        this.#watch = watch;

        if (watch) {
            this.#watchObserver.observe(watch, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['theater', 'fullscreen', 'collapsed', VERTICAL_CHAT_ACTIVE]
            });
        } else {
            this.#bodyObserver.observe(document.body, { childList: true, subtree: true });
        }
        this.#onChange(watch);
    }

    #affectsPlayer(record) {
        if (record.type === 'attributes') {
            return record.target === this.#watch || record.target.matches(CHAT_SELECTOR);
        }
        return [...record.addedNodes, ...record.removedNodes].some(node =>
            node instanceof Element && (node.matches(WATCH_PARTS) || node.querySelector(WATCH_PARTS))
        );
    }
}

class MenuManager {
    #id = null;

    register(label, onClick) {
        if (typeof GM_registerMenuCommand === 'undefined') return;

        if (this.#id !== null) {
            GM_unregisterMenuCommand(this.#id);
        }

        this.#id = GM_registerMenuCommand(label, onClick);
    }
}

function main() {
    installStyles();

    const lock = new LockController();
    const theater = new TheaterController();
    const menu = new MenuManager();

    const updateMenu = () => {
        menu.register(lock.label, () => {
            lock.toggle();
            updateMenu();
        });
    };

    updateMenu();
    new SiteObserver(watch => {
        lock.attach(isTheater(watch) ? watch.querySelector(PLAYER_SELECTOR) : null);
        theater.sync(watch);
    });
}

main();
})();
