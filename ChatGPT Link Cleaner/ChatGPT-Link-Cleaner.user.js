// ==UserScript==
// @name         ChatGPT Link Cleaner
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.0
// @description  Removes utm_source=chatgpt.com from ChatGPT links and citations.
// @description:ja ChatGPT のリンクと出典から utm_source=chatgpt.com を削除します。
// @author       sino
// @match        https://chatgpt.com/*
// @icon         https://chatgpt.com/cdn/assets-dcz/assets/favicon-48x48.7d42b2e65f.png
// @license      MIT
// @run-at       document-start
// @noframes
// @sandbox      raw
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    const parameter = 'utm_source=chatgpt.com';
    const selector = `a[href*="${parameter}"]`;

    function cleanUrl(value) {
        const raw = value instanceof URL ? value.href : value;
        if (typeof raw !== 'string' || !raw.includes(parameter)) return value;

        const url = URL.parse(raw, document.baseURI);
        if (url?.protocol !== 'https:' && url?.protocol !== 'http:') return value;

        // URLSearchParams would re-encode unrelated parameters.
        return raw.replace(/^([^?#]*)\?([^#]*)/, (_, path, query) => {
            const params = query.split('&').filter(part => part !== parameter);
            return params.length ? `${path}?${params.join('&')}` : path;
        });
    }

    const originalOpen = window.open;
    window.open = function (...args) {
        if (args.length) args[0] = cleanUrl(args[0]);
        return Reflect.apply(originalOpen, this, args);
    };

    function cleanLink(link) {
        const href = link.getAttribute('href');
        const cleaned = cleanUrl(href);
        if (cleaned !== href) link.setAttribute('href', cleaned);
    }

    // ChatGPT clicks some links on detached anchors that the observer never sees.
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        cleanLink(this);
        return originalClick.call(this);
    };

    function cleanTree(root) {
        if (root.matches?.(selector)) cleanLink(root);
        root.querySelectorAll(selector).forEach(cleanLink);
    }

    const observer = new MutationObserver(records => {
        for (const { type, target, addedNodes } of records) {
            if (type === 'attributes') {
                if (target.matches(selector)) cleanLink(target);
                continue;
            }
            for (const node of addedNodes) {
                if (node.nodeType === Node.ELEMENT_NODE) cleanTree(node);
            }
        }
    });

    observer.observe(document, {
        childList: true,
        subtree: true,
        attributeFilter: ['href'],
    });
    cleanTree(document);
})();
