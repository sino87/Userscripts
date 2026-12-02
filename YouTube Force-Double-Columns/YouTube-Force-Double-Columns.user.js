// ==UserScript==
// @name         YouTube Force Double Columns
// @name:ja      YouTube強制ダブルカラム
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      2.0.2
// @description  Force horizontal layout for related videos on YouTube watch pages.
// @description:ja  YouTube動画ページの関連動画を強制的に水平表示にします。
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
    //定数
    const CONFIG = {
        meta: {
            styleId: 'yt-force-double-columns-style',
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
        },
        classes: {
            vert: 'ytLockupViewModelVertical',
            hor: 'ytLockupViewModelHorizontal',
        },
        constants: {
            singleColMinWidth: 1016, //youtube側のブレイクポイント Polymerコンポーネント内にある
            thumbnailWidth: 'var(--ytd-watch-compact-thumbnail-width, 168px)'
        }
    };

    //メイン
    class ForceDoubleColumnApp {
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
            const label = this.enabled ? '✅ Force Double Columns: ON' : '❌ Force Double Columns: OFF';
            this.menuId = GM_registerMenuCommand(label, () => {
                this.enabled = !this.enabled;
                GM_setValue('enabled', this.enabled);
                this.registerMenu();
                this.updateState();
            });
        }

        setupSPAEvents() {
            document.addEventListener('yt-navigate-start', () => {
                this.observer.stop();
                LayoutManager.revert();
            });
            document.addEventListener('yt-navigate-finish', () => this.updateState());
            window.addEventListener('resize', () => {
                if (this.enabled && location.pathname.startsWith('/watch')) {
                    clearTimeout(this.resizeTimer);
                    this.resizeTimer = setTimeout(() => this.apply(), 200);
                }
            });
        }

        updateState() {
            const isWatch = location.pathname.startsWith('/watch');
            if (this.enabled && isWatch) {
                this.apply();
                this.observer.start();
            } else {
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

    //DOM
    const LayoutManager = {
        apply() {
            const flexy = document.querySelector(CONFIG.selectors.flexy);
            const isTheater = flexy && flexy.hasAttribute(CONFIG.attrs.theater);
            if (!isTheater && window.innerWidth < CONFIG.constants.singleColMinWidth) {
                this.revert();
                return;
            }
            if (flexy && flexy.hasAttribute(CONFIG.attrs.singleCol)) {
                flexy.removeAttribute(CONFIG.attrs.singleCol);
                flexy.setAttribute(CONFIG.attrs.twoCols, '');
                flexy.setAttribute(CONFIG.attrs.smallWin, '');
            }

            const secondary = document.querySelector(CONFIG.selectors.secondary);
            if (secondary) {
                secondary.setAttribute(CONFIG.attrs.lockupType, '3');
                secondary.removeAttribute(CONFIG.attrs.gridView);
            }
            
            document.querySelectorAll(CONFIG.selectors.itemSections).forEach(el => {
                el.setAttribute(CONFIG.attrs.lockupType, '3');
                el.removeAttribute(CONFIG.attrs.gridView);
            });

            document.querySelectorAll(CONFIG.selectors.lockupDivs).forEach(el => {
                el.classList.replace(CONFIG.classes.vert, CONFIG.classes.hor);
            });

            document.querySelectorAll(CONFIG.selectors.lockupLinks).forEach(el => {
                el.style.width = CONFIG.constants.thumbnailWidth;
            });
        },

        revert() {
            const flexy = document.querySelector(CONFIG.selectors.flexy);
            if (flexy) {
                flexy.removeAttribute(CONFIG.attrs.twoCols);
                flexy.removeAttribute(CONFIG.attrs.smallWin);
                flexy.setAttribute(CONFIG.attrs.singleCol, '');
            }

            const secondary = document.querySelector(CONFIG.selectors.secondary);
            if (secondary) {
                secondary.setAttribute(CONFIG.attrs.lockupType, '2');
                secondary.setAttribute(CONFIG.attrs.gridView, '');
            }

            document.querySelectorAll(CONFIG.selectors.itemSections).forEach(el => {
                el.setAttribute(CONFIG.attrs.lockupType, '2');
                el.setAttribute(CONFIG.attrs.gridView, '');
            });

            document.querySelectorAll(CONFIG.selectors.lockupDivs).forEach(el => {
                el.classList.replace(CONFIG.classes.hor, CONFIG.classes.vert);
            });

            document.querySelectorAll(CONFIG.selectors.lockupLinks).forEach(el => {
                el.style.width = '';
            });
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
                    attributeFilter: [CONFIG.attrs.singleCol]
                });
                this.isObserving = true;
            } else {
                clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => this.start(), CONFIG.meta.debounceMs);
            }
        }

        stop() {
            clearTimeout(this.retryTimer);
            this.flexyObserver.disconnect();
            this.isObserving = false;
        }
    }

    new ForceDoubleColumnApp();
})();
