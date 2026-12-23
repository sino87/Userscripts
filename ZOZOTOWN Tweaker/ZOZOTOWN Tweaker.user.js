// ==UserScript==
// @name         ZOZOTOWN Tweaker
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.1.0
// @description  ZOZOTOWNの商品ページを新しいタブで開き、PR商品を非表示にします。
// @author       sino
// @license      MIT
// @match        https://zozo.jp/*
// @icon         https://zozo.jp/favicon.ico
// @run-at       document-start
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
    'use strict';

    function main() {
        const features = [
            {
                id: 'productNewTabs',
                label: '商品を新しいタブで開く',
                defaultEnabled: false,
                initialize: initializeProductNewTabs,
            },
            {
                id: 'hidePrProducts',
                label: 'PR商品を非表示',
                defaultEnabled: false,
                initialize: initializePrProductHiding,
            },
        ];
        const settings = createSettings(features);
        for (const feature of features) {
            const setEnabled = feature.initialize(settings.get(feature.id));
            settings.subscribe(feature.id, setEnabled);
        }
        if (window.top !== window.self) return;

        let openSettings;
        GM_registerMenuCommand('設定を開く', () => {
            openSettings ??= createSettingsModal(features, settings);
            openSettings();
        });
    }

    function createSettings(features) {
        const storageKey = 'zozotown-tweaker-settings';
        const defaults = Object.fromEntries(features.map(feature => [feature.id, feature.defaultEnabled]));
        const changes = new EventTarget();

        function parseValues(raw) {
            try {
                const saved = JSON.parse(raw);
                return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [
                    key,
                    typeof saved?.[key] === 'boolean' ? saved[key] : value,
                ]));
            } catch {
                return { ...defaults };
            }
        }

        function loadValues() {
            try {
                return parseValues(localStorage.getItem(storageKey));
            } catch {
                return { ...defaults };
            }
        }

        const values = loadValues();

        function apply(nextValues) {
            for (const key of Object.keys(defaults)) {
                if (values[key] === nextValues[key]) continue;
                values[key] = nextValues[key];
                changes.dispatchEvent(new Event(key));
            }
        }

        window.addEventListener('storage', event => {
            if (event.key === storageKey || event.key === null) apply(parseValues(event.newValue));
        });

        return {
            get(key) {
                return values[key];
            },
            set(key, value) {
                apply({ ...values, [key]: value });
                try {
                    localStorage.setItem(storageKey, JSON.stringify(values));
                    return true;
                } catch {
                    return false;
                }
            },
            subscribe(key, listener) {
                changes.addEventListener(key, () => listener(values[key]));
            },
        };
    }

    function whenElementExists(selector, initialize) {
        const existing = document.querySelector(selector);
        if (existing) {
            initialize(existing);
            return;
        }

        const observer = new MutationObserver(() => {
            const element = document.querySelector(selector);
            if (!element) return;
            observer.disconnect();
            initialize(element);
        });
        observer.observe(document, { childList: true, subtree: true });
    }

    function observeElements({ selector, attributes = [], update }) {
        function collectElements(root, elements) {
            if (root.matches(selector)) elements.add(root);
            root.querySelectorAll(selector).forEach(element => elements.add(element));
        }

        const observer = new MutationObserver(records => {
            const elements = new Set();
            for (const { type, target, addedNodes } of records) {
                if (type === 'attributes') {
                    if (target.matches(selector)) elements.add(target);
                    continue;
                }
                for (const node of addedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE) collectElements(node, elements);
                }
            }
            elements.forEach(element => update(element));
        });

        observer.observe(document, {
            childList: true,
            subtree: true,
            attributeFilter: attributes,
        });
        document.querySelectorAll(selector).forEach(element => update(element));
    }

    function initializeProductNewTabs(enabled) {
        const attributeChanges = new WeakMap();

        function isProductLink(link) {
            const href = link.getAttribute('href')?.trim();
            if (!href || href.startsWith('#')) return false;

            const url = URL.parse(href, link.baseURI);
            if (!url || url.hostname !== 'zozo.jp') return false;
            if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;

            return /\/goods(?:-sale)?\/\d+\/?$/.test(url.pathname)
                || (url.pathname === '/'
                    && url.searchParams.get('c') === 'gr'
                    && /^\d+$/.test(url.searchParams.get('did') ?? ''));
        }

        function updateLink(link) {
            const previousChanges = attributeChanges.get(link);
            if (previousChanges) {
                for (const [name, { original, applied }] of Object.entries(previousChanges)) {
                    if (link.getAttribute(name) !== applied) continue;
                    if (original === null) link.removeAttribute(name);
                    else link.setAttribute(name, original);
                }
                attributeChanges.delete(link);
            }

            if (!enabled || !isProductLink(link)) return;

            // Keep the referrer to avoid slow ZOZOTOWN document responses.
            const attributes = {
                target: '_blank',
                rel: [...new Set([...link.relList, 'noopener'])].join(' '),
            };
            const changes = {};
            for (const [name, applied] of Object.entries(attributes)) {
                const original = link.getAttribute(name);
                if (original === applied) continue;
                link.setAttribute(name, applied);
                changes[name] = { original, applied };
            }
            attributeChanges.set(link, changes);
        }

        observeElements({
            selector: 'a',
            attributes: ['href'],
            update: updateLink,
        });

        return nextEnabled => {
            if (enabled === nextEnabled) return;
            enabled = nextEnabled;
            document.querySelectorAll('a').forEach(updateLink);
        };
    }

    function initializePrProductHiding(enabled) {
        const style = document.createElement('style');
        style.id = 'zozotown-tweaker-hide-pr-products';
        style.media = enabled ? 'all' : 'not all';
        style.textContent = `
            div:has(> div > a[href^="https://e.s4p.jp/"] > .ui-image):has(> div > div > b) {
                display: none !important;
            }
        `;

        whenElementExists('head', head => head.append(style));

        return nextEnabled => {
            style.media = nextEnabled ? 'all' : 'not all';
        };
    }

    function createSettingsModal(features, settings) {
        const host = document.createElement('div');
        host.id = 'zozotown-tweaker-settings';
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                :host {
                    all: initial;
                    color-scheme: light;
                    font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
                }
                * { box-sizing: border-box; }
                button, input { font: inherit; }
                button {
                    display: inline-grid;
                    place-items: center;
                    padding: 0;
                    border: 0;
                    cursor: pointer;
                }
                button:focus-visible, input:focus-visible {
                    outline: 2px solid #2864dc;
                    outline-offset: 4px;
                }
                svg { display: block; pointer-events: none; }
                dialog {
                    width: 420px;
                    max-width: calc(100% - 32px);
                    max-height: calc(100dvh - 32px);
                    margin: auto;
                    padding: 0;
                    overflow: auto;
                    overscroll-behavior: contain;
                    border: 1px solid #e2e2e2;
                    border-radius: 16px;
                    background: #fff;
                    color: #171717;
                    box-shadow: 0 24px 80px #0003;
                    font: inherit;
                }
                dialog::backdrop { background: #0006; }
                header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 16px;
                    padding: 20px 20px 20px 24px;
                    border-bottom: 1px solid #eee;
                }
                h2 { margin: 0; font-size: 18px; font-weight: 700; }
                #close {
                    flex-shrink: 0;
                    width: 32px;
                    height: 32px;
                    border-radius: 8px;
                    background: transparent;
                    color: #666;
                }
                #close:hover { background: #f2f2f2; color: #111; }
                #options { padding: 4px 24px; }
                label {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 24px;
                    min-height: 68px;
                    padding-block: 16px;
                    cursor: pointer;
                }
                label + label { border-top: 1px solid #eee; }
                label span { font-weight: 500; }
                input {
                    appearance: none;
                    position: relative;
                    flex-shrink: 0;
                    width: 44px;
                    height: 26px;
                    margin: 0;
                    border: 1px solid #ccc;
                    border-radius: 99px;
                    background: #d3d3d3;
                    cursor: pointer;
                }
                input::before {
                    content: "";
                    position: absolute;
                    top: 2px;
                    left: 2px;
                    width: 20px;
                    height: 20px;
                    border-radius: 50%;
                    background: #fff;
                    box-shadow: 0 1px 3px #0002;
                }
                input:checked { border-color: #171717; background: #171717; }
                input:checked::before { transform: translateX(18px); }
                #error { margin: 0; padding: 0 24px 20px; color: #b42318; }
                [hidden] { display: none !important; }
                @media (forced-colors: active) {
                    input { appearance: auto; }
                    input::before { content: none; }
                }
            </style>
            <dialog id="settings-dialog" aria-labelledby="settings-title" closedby="any">
                <header>
                    <h2 id="settings-title">ZOZOTOWN Tweaker</h2>
                    <button id="close" type="button" aria-label="閉じる" autofocus>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                            stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                            <path d="m6 6 12 12M18 6 6 18"/>
                        </svg>
                    </button>
                </header>
                <div id="options"></div>
                <p id="error" role="status" hidden>設定を保存できませんでした。このページでは変更を適用しています。</p>
            </dialog>
        `;

        const dialog = shadow.getElementById('settings-dialog');
        const options = shadow.getElementById('options');
        const error = shadow.getElementById('error');

        for (const feature of features) {
            const label = document.createElement('label');
            const text = document.createElement('span');
            text.textContent = feature.label;
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.setAttribute('role', 'switch');
            input.name = feature.id;
            input.checked = settings.get(feature.id);
            input.addEventListener('change', () => {
                error.hidden = settings.set(feature.id, input.checked);
            });
            settings.subscribe(feature.id, value => { input.checked = value; });
            label.append(text, input);
            options.append(label);
        }

        shadow.getElementById('close').addEventListener('click', () => dialog.close());

        return () => {
            whenElementExists('body', body => {
                if (!host.isConnected) body.append(host);
                if (!dialog.open) dialog.showModal();
            });
        };
    }

    main();
})();
