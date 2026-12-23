// ==UserScript==
// @name         ZOZOTOWN New Tab
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.0
// @description  ZOZOTOWNで、商品ページを新しいタブで開くようにするスクリプト
// @author       sino
// @match        https://zozo.jp/*
// @icon         https://zozo.jp/favicon.ico
// @grant        none
// ==/UserScript==

(function () {
    'use strict';
    const CONFIG = {
        targetDomains: ['zozo.jp'],
        targetPaths: ['/goods/', '/goods-sale/'],
        targetQueryParams: ['c'],
        processedAttribute: 'data-znt-processed'
    };

    function isTargetUrl(href) {
        if (!href) return false;
        try {
            const url = new URL(href, window.location.origin);
            const isTargetPath = CONFIG.targetPaths.some(path => url.pathname.includes(path));
            if (isTargetPath) return true;
            const isTargetDomain = CONFIG.targetDomains.some(domain => url.hostname.endsWith(domain));
            const hasTargetQuery = CONFIG.targetQueryParams.some(param => url.searchParams.has(param));
            if (isTargetDomain && hasTargetQuery) return true;
            return false;
        } catch (e) {
            return false;
        }
    }

    function applyNewTab() {
        const elements = document.querySelectorAll('a');
        elements.forEach(element => {
            if (element.hasAttribute(CONFIG.processedAttribute)) return;

            if (isTargetUrl(element.href)) {
                element.setAttribute('target', '_blank');
                element.setAttribute('rel', 'noopener noreferrer');
            }
            element.setAttribute(CONFIG.processedAttribute, 'true');
        });
    }

    applyNewTab();

    const observer = new MutationObserver((mutations) => {
        applyNewTab();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
})();
