// ==UserScript==
// @name         YouTube Theater Double Columns
// @name:ja      YouTubeシアターモード2カラム化
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      2.1.1
// @description  Force horizontal layout for related videos only in YouTube theater mode.
// @description:ja  YouTubeのシアターモード中のみ、関連動画を強制的に水平表示にします。
// @author       sino
// @match        https://www.youtube.com/*
// @noframes
// @icon         https://www.youtube.com/s/desktop/db7db827/img/favicon.ico
// @license      MIT
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';
    const CONFIG = {
        meta: {
            debounceMs: 500
        },
        selectors: {
            flexy: 'ytd-watch-flexy',
            secondary: '#related > ytd-watch-next-secondary-results-renderer',
            itemSections: '#related #items > ytd-item-section-renderer',
            lockupDivs: '#related #contents > yt-lockup-view-model > div',
            lockupLinks: '#related #contents > yt-lockup-view-model > div > a',
        },
        attrs: {
            singleCol: 'is-single-column',
            twoCols: 'is-two-columns_',
            smallWin: 'flexy-small-window_',
            lockupType: 'lockup-container-type',
            gridView: 'is-grid-view-enabled',
            theater: 'theater',
            verticalChat: 'data-yvc-active',
        },
        classes: {
            vert: 'ytLockupViewModelVertical',
            hor: 'ytLockupViewModelHorizontal',
        },
        constants: {
            thumbnailWidth: 'var(--ytd-watch-compact-thumbnail-width, 168px)'
        }
    };

    class TheaterDoubleColumnApp {
        constructor() {
            this.enabled = GM_getValue('enabled', true);
            this.menuId = null;
            this.observer = new LayoutObserver(() => this.apply());
            this.init();
        }

        init() {
            this.registerMenu();
            this.setupSPAEvents();
            this.updateState();
        }

        registerMenu() {
            if (this.menuId !== null) GM_unregisterMenuCommand(this.menuId);
            const label = this.enabled ? '✅ Theater Double Columns: ON' : '❌ Theater Double Columns: OFF';
            this.menuId = GM_registerMenuCommand(label, () => {
                this.enabled = !this.enabled;
                GM_setValue('enabled', this.enabled);
                this.registerMenu();
                this.updateState();
            });
        }

        setupSPAEvents() {
            document.addEventListener('yt-navigate-start', () => {
                clearTimeout(this.resizeTimer);
                this.observer.stop();
                LayoutManager.revert();
            });
            document.addEventListener('yt-navigate-finish', () => this.updateState());
            window.addEventListener('resize', () => {
                if (this.enabled && location.pathname.startsWith('/watch')) {
                    clearTimeout(this.resizeTimer);
                    this.resizeTimer = setTimeout(() => this.updateState(), 200);
                }
            });
        }

        updateState() {
            const isWatch = location.pathname.startsWith('/watch');
            if (this.enabled && isWatch) {
                this.apply();
                this.observer.start();
            } else {
                clearTimeout(this.resizeTimer);
                this.observer.stop();
                LayoutManager.revert();
            }
        }

        apply() {
            this.observer.stop();
            LayoutManager.apply();
            this.observer.start();
        }
    }

    const LayoutManager = {
        originalAttributes: new Map(),
        horizontalLockups: new Set(),
        originalWidths: new Map(),

        setAttribute(el, name, value) {
            const original = el.getAttribute(name);
            if (original === value) return;

            if (!this.originalAttributes.has(el)) this.originalAttributes.set(el, new Map());
            const attributes = this.originalAttributes.get(el);
            if (!attributes.has(name)) attributes.set(name, { original, applied: value });

            if (value === null) el.removeAttribute(name);
            else el.setAttribute(name, value);
        },

        restoreAttributes(el) {
            const attributes = this.originalAttributes.get(el);
            if (!attributes) return;
            for (const [name, { original, applied }] of attributes) {
                if (el.getAttribute(name) !== applied) continue;
                if (original === null) el.removeAttribute(name);
                else el.setAttribute(name, original);
            }
            this.originalAttributes.delete(el);
        },

        apply() {
            const flexy = document.querySelector(CONFIG.selectors.flexy);
            if (!flexy?.hasAttribute(CONFIG.attrs.theater)) {
                this.revert();
                return;
            }
            if (flexy.hasAttribute(CONFIG.attrs.verticalChat)) {
                this.restoreAttributes(flexy);
            } else if (flexy.hasAttribute(CONFIG.attrs.singleCol)) {
                this.setAttribute(flexy, CONFIG.attrs.singleCol, null);
                this.setAttribute(flexy, CONFIG.attrs.twoCols, '');
                this.setAttribute(flexy, CONFIG.attrs.smallWin, '');
            }

            const secondary = document.querySelector(CONFIG.selectors.secondary);
            if (secondary) {
                this.setAttribute(secondary, CONFIG.attrs.lockupType, '3');
                this.setAttribute(secondary, CONFIG.attrs.gridView, null);
            }
            
            document.querySelectorAll(CONFIG.selectors.itemSections).forEach(el => {
                this.setAttribute(el, CONFIG.attrs.lockupType, '3');
                this.setAttribute(el, CONFIG.attrs.gridView, null);
            });

            document.querySelectorAll(CONFIG.selectors.lockupDivs).forEach(el => {
                if (el.classList.replace(CONFIG.classes.vert, CONFIG.classes.hor)) {
                    this.horizontalLockups.add(el);
                }
            });

            document.querySelectorAll(CONFIG.selectors.lockupLinks).forEach(el => {
                if (el.style.width === CONFIG.constants.thumbnailWidth) return;
                if (!this.originalWidths.has(el)) {
                    this.originalWidths.set(el, {
                        width: el.style.width,
                        priority: el.style.getPropertyPriority('width')
                    });
                }
                el.style.width = CONFIG.constants.thumbnailWidth;
            });
        },

        revert() {
            for (const el of this.originalAttributes.keys()) {
                if (el.matches(CONFIG.selectors.flexy) && !el.hasAttribute(CONFIG.attrs.theater)) continue;
                this.restoreAttributes(el);
            }
            this.originalAttributes.clear();

            for (const el of this.horizontalLockups) {
                el.classList.replace(CONFIG.classes.hor, CONFIG.classes.vert);
            }
            this.horizontalLockups.clear();

            for (const [el, { width, priority }] of this.originalWidths) {
                if (el.style.width === CONFIG.constants.thumbnailWidth) {
                    el.style.setProperty('width', width, priority);
                }
            }
            this.originalWidths.clear();
        }
    };

    class LayoutObserver {
        constructor(callback) {
            this.callback = callback;
            this.flexyObserver = new MutationObserver(() => this.callback());
            this.isObserving = false;
            this.retryTimer = null;
        }

        start() {
            if (this.isObserving) return;
            const flexy = document.querySelector(CONFIG.selectors.flexy);
            if (flexy) {
                this.flexyObserver.observe(flexy, {
                    attributes: true,
                    attributeFilter: [CONFIG.attrs.singleCol, CONFIG.attrs.theater, CONFIG.attrs.verticalChat]
                });
                this.isObserving = true;
            } else {
                clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => this.callback(), CONFIG.meta.debounceMs);
            }
        }

        stop() {
            clearTimeout(this.retryTimer);
            this.flexyObserver.disconnect();
            this.isObserving = false;
        }
    }

    new TheaterDoubleColumnApp();
})();
