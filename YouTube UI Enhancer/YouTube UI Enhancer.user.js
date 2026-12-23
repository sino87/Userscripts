// ==UserScript==
// @name         YouTube UI Enhancer
// @name:ja      YouTube UI Enhancer
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.0
// @description  A script that lets you fine-tune YouTube's UI.
// @description:ja youtubeのuiを細かく設定できるスクリプトです
// @author       sino
// @match        https://www.youtube.com/*
// @icon         https://www.youtube.com/favicon.ico
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @noframes
// @run-at       document-end
// @license      MIT
// ==/UserScript==

(function () {
    'use strict';

    const defaults = {
        videosPerRow: null,
        shortsPerRow: null,
        disableShorts: false,
        enableShowMoreFix: false,
        disableHoverPreview: false,
        hidePreviewCaptions: false,
        hideRelated: false,
        hideLikeCount: false,
        hideVoiceSearch: false,
        hideGemini: false,
        hideHype: false,
        hideJoin: false,
        hideThanks: false,
        hideDownload: false,
        hideEndCards: false,
        hideEndRecommendations: false,
        hideChatAvatars: false,
        hideChatNames: false,
        hideMixes: false,
        hideProducts: false,
    };
    const settingGroups = {
        listings: ['videosPerRow', 'shortsPerRow', 'disableShorts', 'enableShowMoreFix', 'disableHoverPreview', 'hidePreviewCaptions', 'hideMixes', 'hideProducts'],
        videoPage: ['hideRelated', 'hideEndCards', 'hideEndRecommendations', 'hideLikeCount'],
        chat: ['hideChatAvatars', 'hideChatNames'],
        search: ['hideVoiceSearch'],
    };
    const messages = {
        en: {
            listings: 'Video listings & Shorts',
            videoPage: 'Video page',
            chat: 'Live chat',
            search: 'Search',
            videosPerRow: 'Video columns',
            shortsPerRow: 'Shorts columns',
            defaultColumns: 'YouTube default',
            disableShorts: 'Hide Shorts shelves',
            enableShowMoreFix: 'Auto-expand Shorts shelves',
            disableHoverPreview: 'Disable hover previews',
            hidePreviewCaptions: 'Hide hover preview captions',
            hideMixes: 'Hide Mixes',
            hideProducts: 'Hide products',
            hideProductsDescription: 'Hide product lists and product tags in videos, Shorts, and feeds.',
            hideRelated: 'Hide related videos',
            hideEndCards: 'Hide end screen cards',
            hideEndRecommendations: 'Hide recommendations after playback',
            hideLikeCount: 'Hide like count',
            hideVoiceSearch: 'Hide voice search',
            hideChatAvatars: 'Hide avatars',
            hideChatNames: 'Hide names',
            openSettings: 'Open settings…',
            enhancerSettings: 'YouTube UI Enhancer settings',
            reset: 'Reset to defaults',
            close: 'Close settings',
            move: 'Drag to move settings',
            moved: 'Settings dialog moved.',
            resized: 'Settings dialog resized.',
            invalidColumns: 'Enter an integer from 1 to 12.',
            actionButtons: 'Video action buttons',
            editActionButtons: 'Configure video action buttons →',
            buttonHelp: 'Drag to reorder. Drop outside the bar or menu to hide.',
            buttonBar: 'Button bar',
            buttonMenu: 'More actions',
            buttonHidden: 'Hidden',
            buttonReset: 'Reset buttons',
            buttonBack: 'Back to settings',
            buttonUpdated: 'Button layout saved.',
            like: 'Like', dislike: 'Dislike', share: 'Share', save: 'Save', download: 'Download',
            clip: 'Clip', thanks: 'Super Thanks', hype: 'Hype', join: 'Join', gemini: 'Ask', report: 'Report', more: 'More',
        },
        ja: {
            listings: '動画一覧・Shorts',
            videoPage: '動画ページ',
            chat: 'チャット',
            search: '検索',
            videosPerRow: '通常動画の列数',
            shortsPerRow: 'Shortsの列数',
            defaultColumns: 'YouTube標準',
            disableShorts: 'Shortsを非表示',
            enableShowMoreFix: 'Shortsを自動展開',
            disableHoverPreview: 'ホバー時のプレビューを無効化',
            hidePreviewCaptions: 'ホバープレビューの字幕を非表示',
            hideMixes: 'ミックスリストを非表示',
            hideProducts: '商品を非表示',
            hideProductsDescription: '動画・Shorts・フィードの商品一覧や商品タグを非表示にします。',
            hideRelated: '関連動画を非表示',
            hideEndCards: '終了画面カードを非表示',
            hideEndRecommendations: '動画終了時のおすすめ動画を非表示',
            hideLikeCount: '高評価数を非表示',
            hideVoiceSearch: '音声検索を非表示',
            hideChatAvatars: 'アイコンを非表示',
            hideChatNames: '名前を非表示',
            openSettings: '設定を開く…',
            enhancerSettings: 'YouTube UI Enhancerの設定',
            reset: '設定を初期値に戻す',
            close: '設定を閉じる',
            move: 'ドラッグして設定を移動',
            moved: '設定画面を移動しました。',
            resized: '設定画面のサイズを変更しました。',
            invalidColumns: '1〜12の整数を入力してください。',
            actionButtons: '動画下のボタン',
            editActionButtons: '動画下のボタンを設定 →',
            buttonHelp: 'ドラッグで並べ替え。バー・メニューの外に移すと非表示になります。',
            buttonBar: 'ボタンバー',
            buttonMenu: 'その他の操作',
            buttonHidden: '非表示',
            buttonReset: 'ボタンをリセット',
            buttonBack: '設定に戻る',
            buttonUpdated: 'ボタンの配置を保存しました。',
            like: '高評価', dislike: '低評価', share: '共有', save: '保存', download: 'オフライン保存',
            clip: 'クリップ', thanks: 'Super Thanks', hype: 'ハイプ', join: 'メンバーになる', gemini: '質問する', report: '報告', more: 'その他',
        },
    };
    const settings = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
        const value = GM_getValue(key, fallback);
        const valid = typeof fallback === 'boolean'
            ? typeof value === 'boolean'
            : value === null || (Number.isInteger(value) && value >= 1 && value <= 12);
        return [key, valid ? value : fallback];
    }));
    const shortsContent = 'ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-reel-item-renderer';
    const shortsShelves = `ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer,
        :is(ytd-rich-shelf-renderer, grid-shelf-view-model):has(${shortsContent})`;
    const gridShelves = `:is(html[data-yue-shorts-columns] grid-shelf-view-model:has(${shortsContent}),
        html[data-yue-you-feed][data-yue-video-columns] grid-shelf-view-model:not(:has(${shortsContent})))`;
    const shelfElements = 'ytd-rich-shelf-renderer, ytd-reel-shelf-renderer, grid-shelf-view-model';
    const geminiPanel = 'ytd-watch-flexy ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]';
    const shoppingPanels = 'ytd-engagement-panel-section-list-renderer[target-id^="shopping_panel_for_entry_point_"]';
    const productShelves = 'ytd-merch-shelf-renderer, ytd-reel-shopping-shelf-renderer';
    const videoPreviews = 'ytd-video-preview, ytd-thumbnail-overlay-moving-thumbnail-renderer, ytd-thumbnail-overlay-loading-preview-renderer';
    const thanksItems = 'ytd-menu-popup-renderer ytd-menu-service-item-renderer';
    const watchMenus = 'ytd-watch-flexy :is(ytd-watch-metadata, ytd-video-primary-info-renderer) ytd-menu-renderer';
    const watchContainers = 'ytd-watch-flexy, ytd-watch-metadata, ytd-video-primary-info-renderer';
    const mixContent = `ytd-radio-renderer, ytd-compact-radio-renderer,
        a:is([href*="?list=RD"], [href*="&list=RD"]) yt-collection-thumbnail-view-model`;
    const chatFrames = 'ytd-live-chat-frame iframe#chatframe';
    const chatAreas = ':is(yt-live-chat-item-list-renderer, yt-live-chat-ticker-renderer, yt-live-chat-banner-manager)';
    const chatStyles = `
        html[data-yue-hide-chat-avatars] ${chatAreas} #author-photo {
            display: none !important;
        }
        html[data-yue-hide-chat-names] ${chatAreas} #author-name,
        html[data-yue-hide-chat-names] ${chatAreas} yt-live-chat-author-chip:not(:has(yt-live-chat-author-badge-renderer)) {
            display: none !important;
        }
    `;
    const expandedShelves = new WeakMap();
    const nativeShelfColumns = new WeakMap();
    const menuItemLifetimes = new WeakMap();
    const actionDefinitions = {
        like: { icon: 'M7 10v11H3V10h4Zm0 0 5-8c2 0 2 2 1 6h6a2 2 0 0 1 2 2l-2 9a2 2 0 0 1-2 2H7' },
        dislike: { icon: 'M7 14V3H3v11h4Zm0 0 5 8c2 0 2-2 1-6h6a2 2 0 0 0 2-2l-2-9a2 2 0 0 0-2-2H7' },
        share: { labels: ['share', '共有'], icon: 'm14 3 8 7-8 7v-5C8 12 5 14 2 20c0-9 4-13 12-13V3Z' },
        save: { labels: ['save', 'save to playlist', '保存', '再生リストに保存'], icon: 'M6 3h12v19l-6-4-6 4V3Z' },
        download: { labels: ['download', 'downloads', 'オフライン', 'オフライン保存', 'ダウンロード'], flag: 'hideDownload', icon: 'M12 3v13m-6-6 6 6 6-6M4 20h16' },
        clip: { labels: ['clip', 'クリップ'], icon: 'm5 5 14 14M5 19 19 5M8 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
        thanks: { labels: ['thanks', 'super thanks', 'サンクス', 'スーパーサンクス'], flag: 'hideThanks', icon: 'M12 21 3 12C-2 6 6 0 12 6c6-6 14 0 9 6l-9 9Z' },
        hype: { labels: ['hype', 'ハイプ'], flag: 'hideHype', icon: 'm13 2-9 12h7l-1 8 10-13h-8l1-7Z' },
        join: { labels: ['join', 'メンバーになる'], flag: 'hideJoin', icon: 'M15 21H2v-2c0-6 13-6 13 0v2ZM12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm7 1v8m-4-4h8' },
        gemini: { labels: ['ask', 'ask about this video', '質問する', '確認する'], flag: 'hideGemini', icon: 'M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z' },
        report: { labels: ['report', '報告'], icon: 'M4 22V3c6-4 10 4 16 0v12c-6 4-10-4-16 0' },
        more: { icon: 'M4 12h.01M12 12h.01M20 12h.01' },
    };
    const actionKeys = Object.keys(actionDefinitions);
    const actionFlags = Object.fromEntries(Object.entries(actionDefinitions).filter(([, action]) => action.flag).map(([key, action]) => [key, action.flag]));
    const actionZones = { bar: 'buttonBar', menu: 'buttonMenu', hidden: 'buttonHidden' };
    const storedLayout = GM_getValue('buttonLayout', null);
    let buttonLayout = storedLayout && Object.keys(storedLayout).length === 3
        && Object.keys(actionZones).every(zone => Array.isArray(storedLayout[zone]))
        && Object.values(storedLayout).flat().length === actionKeys.length
        && new Set(Object.values(storedLayout).flat()).size === actionKeys.length
        && Object.values(storedLayout).flat().every(key => actionKeys.includes(key))
        && !storedLayout.menu.includes('more') ? storedLayout : null;
    if (buttonLayout) {
        for (const [key, flag] of Object.entries(actionFlags)) settings[flag] = buttonLayout.hidden.includes(key);
    }
    let actionState;
    let actionFrame;
    let actionCollection;
    let expansionTimer;
    let settingsDialog;
    const savedPosition = GM_getValue('dialogPosition', null);
    let dialogPosition = savedPosition && Number.isFinite(savedPosition.left) && Number.isFinite(savedPosition.top)
        ? { left: savedPosition.left, top: savedPosition.top }
        : null;
    const savedSize = GM_getValue('dialogSize', null);
    let dialogSize = savedSize && Number.isFinite(savedSize.width) && savedSize.width > 0
        && Number.isFinite(savedSize.height) && savedSize.height > 0
        ? { width: savedSize.width, height: savedSize.height }
        : null;

    function getMessages() {
        const language = document.documentElement.lang.toLowerCase().split('-')[0];
        return messages[language] ?? messages.en;
    }

    function updateInterface() {
        const text = getMessages();
        GM_registerMenuCommand(text.openSettings, openSettings, { id: 'settings' });
        for (const button of document.querySelectorAll('.yue-settings-menu-item')) {
            button.setAttribute('aria-label', text.enhancerSettings);
            button.title = text.enhancerSettings;
        }
        updateActionCaptions();
        if (!settingsDialog) return;
        settingsDialog.lang = text === messages.ja ? 'ja' : 'en';
        for (const element of settingsDialog.querySelectorAll('[data-i18n]')) {
            element.textContent = text[element.dataset.i18n];
        }
        for (const element of settingsDialog.querySelectorAll('[data-i18n-label]')) {
            element.setAttribute('aria-label', text[element.dataset.i18nLabel]);
            element.title = text[element.dataset.i18nLabel];
        }
        for (const input of settingsDialog.querySelectorAll('input[type="number"]')) {
            input.placeholder = text.defaultColumns;
            if (input.validity.customError) input.setCustomValidity(text.invalidColumns);
        }
        renderButtonEditor();
    }

    function fillSettingsForm(values) {
        const form = settingsDialog.querySelector('form');
        for (const [key, value] of Object.entries(values)) {
            const input = form.elements.namedItem(key);
            if (!input) continue;
            if (input.type === 'checkbox') input.checked = value;
            else input.value = value ?? '';
            input.setCustomValidity('');
        }
    }

    function saveSettings(changes, persistAll = false) {
        for (const [key, value] of Object.entries(changes)) {
            if (persistAll || settings[key] !== value) GM_setValue(key, value);
            settings[key] = value;
        }
        applySettings();
    }

    function moveElement(parent, node, before = null) {
        if (node.parentNode === parent && node.nextSibling === before) return;
        if (parent.moveBefore && node.isConnected && parent.isConnected) parent.moveBefore(node, before);
        else parent.insertBefore(node, before);
    }

    function actionKey(element) {
        if (element.matches('like-button-view-model')) return 'like';
        if (element.matches('dislike-button-view-model')) return 'dislike';
        if (element.matches('ytd-download-button-renderer, ytd-menu-service-item-download-renderer')) return 'download';
        if (element.matches('#sponsor-button, ytd-sponsor-button-renderer')) return 'join';
        if (element.matches('.you-chat-entrypoint-button') || element.querySelector('.you-chat-entrypoint-button')) return 'gemini';
        const label = (element.querySelector('.title')?.textContent
            ?? element.querySelector('button')?.getAttribute('aria-label') ?? '').trim().toLowerCase();
        return actionKeys.find(key => actionDefinitions[key].labels?.includes(label));
    }

    function videoMenuTrigger(menu) {
        return [...menu.querySelectorAll(':scope > :is(yt-icon-button#button, yt-button-shape) button, .yue-custom-actions [data-yue-action="more"] button')]
            .find(button => !button.closest('[hidden]'));
    }

    function releaseActionSource(source, mode) {
        if (source.marker) {
            if (mode === 'restore' && source.marker.isConnected) moveElement(source.marker.parentNode, source.node, source.marker);
            else source.node.remove();
            source.marker.remove();
            source.marker = null;
        }
        source.node.removeAttribute('data-yue-origin-hidden');
        source.node.removeAttribute('data-yue-action');
    }

    function readActionSources(state) {
        for (const [key, source] of state.sources) {
            const disconnected = !source.node.isConnected || (source.marker && !source.marker.isConnected);
            if (!disconnected && (key === 'more' || actionKey(source.node) === key)) {
                source.button = source.node.matches('button') ? source.node : source.node.querySelector('button');
                continue;
            }
            releaseActionSource(source, disconnected ? 'discard' : 'restore');
            state.sources.delete(key);
        }
        const candidates = [...state.menu.querySelectorAll(':scope > :is(#top-level-buttons-computed, #flexible-item-buttons) > *')]
            .flatMap(node => node.matches('segmented-like-dislike-button-view-model, ytd-segmented-like-dislike-button-renderer')
                ? [...node.querySelectorAll('like-button-view-model, dislike-button-view-model')] : [node]);
        candidates.push(...document.querySelectorAll('ytd-watch-flexy :is(ytd-video-owner-renderer #sponsor-button, ytd-sponsor-button-renderer)'));
        const gemini = document.querySelector('ytd-watch-flexy #fixed-side-menu .you-chat-entrypoint-button');
        if (gemini) candidates.push(gemini.closest('toggle-button-view-model') ?? gemini);
        const trigger = videoMenuTrigger(state.menu);
        if (trigger) candidates.push(trigger.closest('yt-button-shape, yt-icon-button'));
        const found = new Set();
        for (const node of candidates) {
            if (!node || node.closest('[hidden]')) continue;
            const key = node.contains(trigger) ? 'more' : actionKey(node);
            if (!key || found.has(key)) continue;
            found.add(key);
            if (state.sources.get(key)?.node === node) continue;
            const previous = state.sources.get(key);
            if (previous) releaseActionSource(previous, 'discard');
            state.sources.set(key, { node, button: node.matches('button') ? node : node.querySelector('button'), external: key === 'gemini' });
        }
    }

    function currentButtonLayout() {
        if (buttonLayout) return structuredClone(buttonLayout);
        const bar = actionState?.sources.size ? [...actionState.sources.keys()].filter(key => key !== 'gemini')
            : ['like', 'dislike', 'share', 'save', 'more'];
        if (!bar.includes('more')) bar.push('more');
        const layout = { bar, menu: actionKeys.filter(key => !bar.includes(key)), hidden: [] };
        for (const [key, flag] of Object.entries(actionFlags)) {
            if (!settings[flag]) continue;
            for (const zone of Object.keys(actionZones)) layout[zone] = layout[zone].filter(item => item !== key);
            layout.hidden.push(key);
        }
        return layout;
    }

    function saveButtonLayout(layout) {
        buttonLayout = layout;
        GM_setValue('buttonLayout', layout);
        saveSettings(Object.fromEntries(Object.entries(actionFlags).map(([key, flag]) => [flag, layout.hidden.includes(key)])));
        settingsDialog.querySelector('[role="status"]').textContent = getMessages().buttonUpdated;
    }

    function placeAction(key, zone, index) {
        if (!actionKeys.includes(key) || !Object.hasOwn(actionZones, zone)) return;
        if (key === 'more' && zone === 'menu') return;
        const layout = currentButtonLayout();
        if (index !== undefined && layout[zone].indexOf(key) === index) return;
        for (const name of Object.keys(actionZones)) layout[name] = layout[name].filter(item => item !== key);
        layout[zone].splice(index ?? layout[zone].length, 0, key);
        saveButtonLayout(layout);
    }

    function resetButtonLayout() {
        buttonLayout = null;
        GM_setValue('buttonLayout', null);
        saveSettings(Object.fromEntries(Object.values(actionFlags).map(flag => [flag, false])));
    }

    function actionIcon(key) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', actionDefinitions[key].icon);
        svg.append(path);
        return svg;
    }

    function actionCaption(key) {
        const count = key === 'like' && !settings.hideLikeCount
            ? actionState?.sources.get(key)?.node.querySelector('.ytSpecButtonShapeNextButtonTextContent')?.textContent.trim() : '';
        return `${getMessages()[key]}${count ? ` ${count}` : ''}`;
    }

    function updateActionCaptions() {
        for (const button of document.querySelectorAll('[data-yue-proxy]')) {
            button.querySelector('span').textContent = actionCaption(button.dataset.yueProxy);
        }
    }

    function makeActionProxy(key, menuItem = false) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = menuItem ? 'yue-action-menu-proxy' : 'yue-action-proxy';
        button.dataset.yueProxy = key;
        if (menuItem) {
            const pressed = actionState?.sources.get(key)?.node.querySelector('button')?.getAttribute('aria-pressed');
            button.setAttribute('role', pressed === null || pressed === undefined ? 'menuitem' : 'menuitemcheckbox');
            if (pressed !== null && pressed !== undefined) button.setAttribute('aria-checked', pressed);
            button.tabIndex = -1;
        }
        const caption = document.createElement('span');
        caption.textContent = actionCaption(key);
        button.append(actionIcon(key), caption);
        button.addEventListener('click', event => {
            event.stopPropagation();
            const source = actionState?.sources.get(key);
            const entry = actionState?.entries.get(key);
            if (menuItem) videoMenuTrigger(actionState.menu)?.click();
            const nativeButton = source?.node.matches('button') ? source.node : source?.node.querySelector('button');
            if (nativeButton?.isConnected) nativeButton.click();
            else if (entry?.isConnected && actionKey(entry) === key) entry.click();
            else collectActionMenu(key);
        });
        return button;
    }

    function finishActionCollection() {
        if (!actionCollection) return;
        clearTimeout(actionCollection.timer);
        document.documentElement.removeAttribute('data-yue-collecting-actions');
        actionCollection = null;
    }

    function collectActionMenu(activate) {
        if (!actionState || actionCollection) return;
        const trigger = videoMenuTrigger(actionState.menu) ?? actionState.sources.get('more')?.button;
        if (!trigger || [...document.querySelectorAll('ytd-popup-container tp-yt-iron-dropdown:not([aria-hidden="true"])')]
            .some(popup => popup.getClientRects().length > 0)) return;
        actionState.collected = true;
        actionCollection = { menu: actionState.menu, previous: document.activeElement, activate,
            timer: setTimeout(finishActionCollection, 1500) };
        document.documentElement.setAttribute('data-yue-collecting-actions', '');
        trigger.click();
    }

    function updateActionPopup(menu, items, trigger, dropdown) {
        for (const node of items.querySelectorAll('.yue-action-menu-proxy')) node.remove();
        for (const node of items.children) node.removeAttribute('data-yue-origin-hidden');
        if (!actionState || actionState.menu !== menu) return false;
        actionState.entries.clear();
        for (const node of items.children) {
            const key = actionKey(node);
            if (key) actionState.entries.set(key, node);
        }
        actionState.collected = true;
        if (actionCollection?.menu === menu) {
            const collection = actionCollection;
            const { previous, activate } = collection;
            dropdown.addEventListener('iron-overlay-closed', () => {
                if (actionCollection !== collection) return;
                finishActionCollection();
                if (previous?.isConnected) previous.focus({ preventScroll: true });
            }, { once: true });
            queueMicrotask(() => {
                if (actionCollection !== collection) return;
                trigger.click();
                if (activate) actionState?.entries.get(activate)?.click();
                scheduleActionLayout();
            });
            return true;
        }
        if (!buttonLayout) return false;
        const layout = currentButtonLayout();
        for (const [key, node] of actionState.entries) node.toggleAttribute('data-yue-origin-hidden', !layout.menu.includes(key));
        const ordered = layout.menu.map(key => {
            if (actionState.entries.has(key)) return actionState.entries.get(key);
            if (!actionState.sources.has(key)) return null;
            const proxy = makeActionProxy(key, true);
            items.append(proxy);
            return proxy;
        }).filter(Boolean);
        for (const node of ordered.reverse()) moveElement(items, node, items.firstChild);
        return false;
    }

    function clearActionPresentation(state) {
        finishActionCollection();
        for (const source of state.sources.values()) releaseActionSource(source, 'restore');
        state.bar?.remove();
        state.depot?.remove();
        state.bar = state.depot = null;
        state.menu.removeAttribute('data-yue-custom-buttons');
        for (const node of state.entries.values()) node.removeAttribute('data-yue-origin-hidden');
    }

    function resetActionState() {
        if (actionState) clearActionPresentation(actionState);
        actionState = null;
    }

    function syncActionLayout() {
        cancelAnimationFrame(actionFrame);
        actionFrame = null;
        const video = location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null;
        const menu = video ? [...document.querySelectorAll(watchMenus)].find(element => {
            const watch = element.closest('ytd-watch-flexy');
            return !element.closest('[hidden]') && (!watch.hasAttribute('video-id') || watch.getAttribute('video-id') === video);
        }) : null;
        if (actionState && (actionState.menu !== menu || actionState.video !== video
            || (actionState.bar && (actionState.bar.parentElement !== menu || actionState.depot?.parentElement !== menu)))) {
            resetActionState();
        }
        actionState ??= menu ? { menu, video, sources: new Map(), entries: new Map(), collected: false } : null;
        if (!actionState) return;
        const state = actionState;
        readActionSources(state);
        if (!buttonLayout) {
            clearActionPresentation(state);
            return;
        }
        if (!state.bar) {
            state.bar = document.createElement('div');
            state.bar.className = 'yue-custom-actions';
            state.depot = document.createElement('div');
            state.depot.hidden = true;
            state.menu.append(state.bar, state.depot);
        }
        state.menu.setAttribute('data-yue-custom-buttons', '');
        const layout = currentButtonLayout();
        if (!state.collected && layout.bar.some(key => !state.sources.has(key) && !state.entries.has(key))) collectActionMenu();
        const ordered = [];
        for (const key of actionKeys) {
            const source = state.sources.get(key);
            if (source && !source.external) {
                if (!source.marker) {
                    source.marker = document.createComment('yue-action');
                    source.node.before(source.marker);
                }
                source.node.dataset.yueAction = key;
                if (layout.bar.includes(key)) ordered.push([key, source.node]);
                else moveElement(state.depot, source.node);
            } else if (source || state.entries.has(key)) {
                if (!layout.bar.includes(key)) continue;
                let proxy = state.bar.querySelector(`[data-yue-proxy="${key}"]`);
                proxy ??= makeActionProxy(key);
                ordered.push([key, proxy]);
            }
            if (source?.external) source.node.toggleAttribute('data-yue-origin-hidden', true);
        }
        ordered.sort((a, b) => layout.bar.indexOf(a[0]) - layout.bar.indexOf(b[0]));
        const nodes = ordered.map(([, node]) => node);
        for (const node of [...state.bar.children]) if (!nodes.includes(node)) node.remove();
        let before = null;
        for (const node of nodes.reverse()) { moveElement(state.bar, node, before); before = node; }
    }

    function scheduleActionLayout() {
        if (actionFrame) return;
        actionFrame = requestAnimationFrame(() => { syncActionLayout(); renderButtonEditor(); });
    }

    function renderButtonEditor() {
        const editor = settingsDialog?.querySelector('#yue-button-editor');
        if (!editor || editor.hidden || editor.dataset.dragging) return;
        const text = getMessages();
        const layout = currentButtonLayout();
        for (const [zone, keys] of Object.entries(layout)) {
            const list = editor.querySelector(`[data-zone="${zone}"]`);
            let before = null;
            for (const key of [...keys].reverse()) {
                const card = editor.querySelector(`[data-button-key="${key}"]`);
                card.querySelector('span').textContent = text[key];
                card.title = text[key];
                moveElement(list, card, before);
                before = card;
            }
        }
    }

    function createButtonEditor(dialog) {
        const editor = document.createElement('section');
        editor.id = 'yue-button-editor';
        editor.hidden = true;
        const title = document.createElement('h2');
        title.dataset.i18n = 'actionButtons';
        const help = document.createElement('p');
        help.dataset.i18n = 'buttonHelp';
        editor.append(title, help);
        for (const [zone, label] of Object.entries(actionZones)) {
            const area = document.createElement('section');
            area.className = `yue-button-area yue-button-${zone}`;
            const heading = document.createElement('h3');
            heading.id = `yue-button-${zone}-title`;
            heading.dataset.i18n = label;
            const list = document.createElement('div');
            list.dataset.zone = zone;
            list.setAttribute('role', 'group');
            list.setAttribute('aria-labelledby', heading.id);
            area.append(heading, list);
            editor.append(area);
        }
        for (const key of actionKeys) {
            const card = document.createElement('button');
            card.type = 'button';
            card.dataset.buttonKey = key;
            card.append(actionIcon(key), document.createElement('span'));
            editor.querySelector('[data-zone="bar"]').append(card);
        }
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.dataset.i18n = 'buttonReset';
        reset.dataset.action = 'reset-buttons';
        reset.addEventListener('click', resetButtonLayout);
        editor.append(reset);
        enableButtonDragging(editor, dialog);
        return editor;
    }

    function enableButtonDragging(editor, dialog) {
        let drag;
        let scrollFrame;
        const markDestination = () => {
            editor.removeAttribute('data-drop');
            const target = document.elementFromPoint(drag.x, drag.y)?.closest('[data-zone]');
            drag.zone = target && editor.contains(target) ? target.dataset.zone : 'hidden';
            if (drag.card.dataset.buttonKey === 'more' && drag.zone === 'menu') drag.zone = 'hidden';
            const list = editor.querySelector(`[data-zone="${drag.zone}"]`);
            const siblings = [...list.children].filter(node => node !== drag.card);
            drag.index = siblings.findIndex(node => {
                const rect = node.getBoundingClientRect();
                if (drag.zone === 'menu') return drag.y < rect.top + rect.height / 2;
                return drag.y < rect.top || (drag.y <= rect.bottom && drag.x < rect.left + rect.width / 2);
            });
            if (drag.index < 0) drag.index = siblings.length;
            if (list === drag.card.parentElement && drag.index === [...list.children].indexOf(drag.card)) return;
            const previous = siblings[drag.index - 1]?.getBoundingClientRect();
            const next = siblings[drag.index]?.getBoundingClientRect();
            const bounds = list.getBoundingClientRect();
            let x, y, width, height;
            if (drag.zone === 'menu') {
                x = bounds.left;
                y = previous && next ? (previous.bottom + next.top) / 2
                    : next ? next.top - 4 : previous ? previous.bottom + 4 : bounds.top + bounds.height / 2;
                width = bounds.width;
                height = 2;
                y -= height / 2;
            } else {
                const anchor = next ?? previous ?? bounds;
                const sameRow = previous && next && Math.min(previous.bottom, next.bottom) > Math.max(previous.top, next.top);
                const top = sameRow ? Math.min(previous.top, next.top) : anchor.top;
                const bottom = sameRow ? Math.max(previous.bottom, next.bottom) : anchor.bottom;
                x = sameRow ? (previous.right + next.left) / 2 : next ? next.left - 4 : previous ? previous.right + 4 : bounds.left + 2;
                y = top + 2;
                width = 2;
                height = bottom - top - 4;
                x -= width / 2;
            }
            const origin = editor.getBoundingClientRect();
            for (const [name, value] of Object.entries({ x: x - origin.left, y: y - origin.top, width, height })) {
                editor.style.setProperty(`--yue-drop-${name}`, `${value}px`);
            }
            editor.dataset.drop = drag.zone;
        };
        const positionDraggedCard = () => {
            drag.card.style.translate = `${drag.x - drag.startX}px ${drag.y - drag.startY + dialog.scrollTop - drag.startScroll}px`;
        };
        const scroll = () => {
            if (!drag) return;
            const rect = settingsDialog.getBoundingClientRect();
            const delta = !drag.moved ? 0 : drag.y < rect.top + 60 ? -8 : drag.y > rect.bottom - 60 ? 8 : 0;
            if (delta) { dialog.scrollTop += delta; positionDraggedCard(); markDestination(); }
            scrollFrame = requestAnimationFrame(scroll);
        };
        const finish = (commit = false) => {
            if (!drag) return;
            cancelAnimationFrame(scrollFrame);
            const { card, moved, zone, index, id } = drag;
            drag = null;
            editor.removeAttribute('data-dragging');
            card.classList.remove('yue-dragged');
            editor.removeAttribute('data-drop');
            for (const name of ['x', 'y', 'width', 'height']) editor.style.removeProperty(`--yue-drop-${name}`);
            card.style.translate = '';
            if (card.hasPointerCapture(id)) card.releasePointerCapture(id);
            if (moved) {
                if (commit) {
                    placeAction(card.dataset.buttonKey, zone, index);
                }
                card.focus({ preventScroll: true });
                card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                if (!matchMedia('(prefers-reduced-motion: reduce)').matches) card.animate([{ opacity: .6 }, { opacity: 1 }], { duration: 120 });
            }
        };
        editor.addEventListener('pointerdown', event => {
            const card = event.target.closest('[data-button-key]');
            if (!card || event.button !== 0 || !event.isPrimary || drag) return;
            drag = { card, id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, startScroll: dialog.scrollTop, moved: false };
            card.classList.add('yue-dragged');
            card.setPointerCapture(drag.id);
            card.focus({ preventScroll: true });
            editor.dataset.dragging = card.dataset.buttonKey;
            markDestination();
            scroll();
            event.preventDefault();
        });
        document.addEventListener('pointermove', event => {
            if (drag?.id !== event.pointerId) return;
            drag.moved ||= event.clientX !== drag.startX || event.clientY !== drag.startY;
            drag.x = event.clientX;
            drag.y = event.clientY;
            positionDraggedCard();
            markDestination();
            event.preventDefault();
        }, { passive: false });
        document.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finish(true); });
        document.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) finish(); });
        editor.addEventListener('lostpointercapture', event => { if (drag?.id === event.pointerId) finish(); });
        dialog.addEventListener('close', () => finish());
        editor.addEventListener('keydown', event => {
            if (event.key === 'Escape' && drag) {
                event.preventDefault();
                event.stopPropagation();
                finish();
            }
        });
    }

    function positionSettingsDialog(position = dialogPosition) {
        if (!settingsDialog?.open) return;
        const rect = settingsDialog.getBoundingClientRect();
        const left = Math.max(16, Math.min(position?.left ?? (innerWidth - rect.width) / 2, innerWidth - rect.width - 16));
        const top = Math.max(16, Math.min(position?.top ?? (innerHeight - rect.height) / 2, innerHeight - rect.height - 16));
        Object.assign(settingsDialog.style, { left: `${left}px`, top: `${top}px` });
        return { left, top };
    }

    function saveDialogPosition() {
        const { left, top } = settingsDialog.getBoundingClientRect();
        dialogPosition = { left, top };
        GM_setValue('dialogPosition', dialogPosition);
        settingsDialog.querySelector('[role="status"]').textContent = getMessages().moved;
    }

    function enableDialogGeometry(dialog, handle) {
        let drag;
        let inlineWidth = dialog.style.width;
        let inlineHeight = dialog.style.height;
        const saveSize = () => {
            const rect = dialog.getBoundingClientRect();
            dialogSize = { width: rect.width, height: rect.height };
            dialogPosition = { left: rect.left, top: rect.top };
            Object.assign(dialog.style, { width: `${rect.width}px`, height: `${rect.height}px` });
            inlineWidth = dialog.style.width;
            inlineHeight = dialog.style.height;
            dialogPosition = positionSettingsDialog();
            GM_setValue('dialogSize', dialogSize);
            GM_setValue('dialogPosition', dialogPosition);
            dialog.querySelector('[role="status"]').textContent = getMessages().resized;
        };
        handle.addEventListener('pointerdown', event => {
            if (event.button !== 0 || !event.isPrimary) return;
            const rect = dialog.getBoundingClientRect();
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
            handle.setPointerCapture(event.pointerId);
            handle.focus({ preventScroll: true });
            event.preventDefault();
        });
        handle.addEventListener('pointermove', event => {
            if (drag?.id !== event.pointerId) return;
            const dx = event.clientX - drag.x;
            const dy = event.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 4) return;
            drag.moved = true;
            handle.classList.add('dragging');
            dialogPosition = positionSettingsDialog({ left: drag.left + dx, top: drag.top + dy });
        });
        const finishDrag = event => {
            if (drag?.id !== event.pointerId) return;
            if (drag.moved && dialog.open) saveDialogPosition();
            drag = undefined;
            handle.classList.remove('dragging');
        };
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, finishDrag);
        dialog.addEventListener('close', () => {
            dialog.querySelector('[role="status"]').textContent = '';
        });
        window.addEventListener('resize', () => positionSettingsDialog());
        new ResizeObserver(() => {
            if (!dialog.open) return;
            // CSS resize changes inline dimensions; content and viewport changes do not.
            if (dialog.style.width !== inlineWidth || dialog.style.height !== inlineHeight) saveSize();
            else positionSettingsDialog();
        }).observe(dialog);
    }

    function createSettingsDialog() {
        const dialog = document.createElement('dialog');
        dialog.id = 'yue-settings';
        dialog.dir = 'ltr';
        dialog.setAttribute('aria-labelledby', 'yue-settings-title');
        dialog.setAttribute('closedby', 'any');
        if (dialogSize) Object.assign(dialog.style, { width: `${dialogSize.width}px`, height: `${dialogSize.height}px` });
        const form = document.createElement('form');
        form.method = 'dialog';
        const header = document.createElement('header');
        const back = document.createElement('button');
        back.type = 'button';
        back.dataset.action = 'back';
        back.dataset.i18nLabel = 'buttonBack';
        back.textContent = '←';
        back.hidden = true;
        const title = document.createElement('h1');
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.dataset.action = 'move';
        handle.dataset.i18nLabel = 'move';
        const titleText = document.createElement('span');
        titleText.id = 'yue-settings-title';
        titleText.textContent = 'YouTube UI Enhancer';
        handle.append(titleText);
        title.append(handle);
        const close = document.createElement('button');
        close.type = 'button';
        close.dataset.action = 'close';
        close.dataset.i18nLabel = 'close';
        close.textContent = '×';
        header.append(back, title, close);
        const fields = document.createElement('div');
        fields.id = 'yue-setting-groups';
        for (const [group, keys] of Object.entries(settingGroups)) {
            const fieldset = document.createElement('fieldset');
            const legend = document.createElement('legend');
            legend.dataset.i18n = group;
            fieldset.append(legend);
            for (const key of keys) {
                const label = document.createElement('label');
                label.htmlFor = `yue-${key}`;
                const caption = document.createElement('span');
                caption.dataset.i18n = key;
                const input = document.createElement('input');
                input.id = label.htmlFor;
                input.name = key;
                if (typeof defaults[key] === 'boolean') {
                    input.type = 'checkbox';
                    input.setAttribute('role', 'switch');
                } else {
                    Object.assign(input, { type: 'number', min: '1', max: '12', step: '1', autofocus: key === 'videosPerRow' });
                }
                label.append(caption, input);
                if (key === 'hideProducts') {
                    label.className = 'yue-setting-described';
                    caption.id = `${input.id}-label`;
                    const description = document.createElement('small');
                    description.id = `${input.id}-description`;
                    description.className = 'yue-setting-description';
                    description.dataset.i18n = 'hideProductsDescription';
                    input.setAttribute('aria-labelledby', caption.id);
                    input.setAttribute('aria-describedby', description.id);
                    label.append(description);
                }
                fieldset.append(label);
            }
            if (group === 'videoPage') {
                const edit = document.createElement('button');
                edit.type = 'button';
                edit.dataset.action = 'edit-buttons';
                edit.dataset.i18n = 'editActionButtons';
                edit.addEventListener('click', () => {
                    syncActionLayout();
                    fields.hidden = footer.hidden = true;
                    editor.hidden = back.hidden = false;
                    updateInterface();
                    back.focus({ preventScroll: true });
                    dialog.scrollTop = 0;
                });
                fieldset.append(edit);
            }
            fields.append(fieldset);
        }
        const editor = createButtonEditor(dialog);
        const footer = document.createElement('footer');
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.dataset.action = 'reset';
        reset.dataset.i18n = 'reset';
        footer.append(reset);
        const status = document.createElement('div');
        status.className = 'yue-visually-hidden';
        status.setAttribute('role', 'status');
        form.append(header, fields, editor, footer, status);
        dialog.append(form);
        const saveInput = input => {
            if (!input.validity.valid) return;
            const value = input.type === 'checkbox' ? input.checked : input.value === '' ? null : input.valueAsNumber;
            if (settings[input.name] !== value) saveSettings({ [input.name]: value });
        };
        const saveNumbers = () => {
            for (const input of form.querySelectorAll('input[type="number"]')) saveInput(input);
        };
        close.addEventListener('click', () => {
            saveNumbers();
            dialog.close();
        });
        form.addEventListener('input', ({ target: input }) => {
            if (!(input instanceof HTMLInputElement)) return;
            input.setCustomValidity('');
            if (input.type === 'checkbox') saveInput(input);
        });
        form.addEventListener('change', ({ target: input }) => {
            if (input.type === 'number' && input.reportValidity()) saveInput(input);
        });
        dialog.addEventListener('cancel', saveNumbers);
        dialog.addEventListener('close', saveNumbers);
        const showMainSettings = () => {
            editor.hidden = back.hidden = true;
            fields.hidden = footer.hidden = false;
            dialog.scrollTop = 0;
        };
        back.addEventListener('click', () => {
            showMainSettings();
            fields.querySelector('[data-action="edit-buttons"]').focus({ preventScroll: true });
        });
        dialog.addEventListener('close', showMainSettings);
        for (const type of ['keydown', 'keyup']) dialog.addEventListener(type, event => event.stopPropagation());
        form.addEventListener('invalid', event => event.target.setCustomValidity(getMessages().invalidColumns), true);
        form.addEventListener('submit', event => event.preventDefault());
        reset.addEventListener('click', () => {
            buttonLayout = null;
            GM_setValue('buttonLayout', null);
            saveSettings(defaults, true);
            fillSettingsForm(settings);
        });
        enableDialogGeometry(dialog, handle);
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            let pressedOutside = false;
            const outside = event => {
                const rect = dialog.getBoundingClientRect();
                return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
            };
            dialog.addEventListener('pointerdown', event => { pressedOutside = outside(event); });
            dialog.addEventListener('pointerup', event => {
                if (pressedOutside && outside(event)) {
                    saveNumbers();
                    dialog.close();
                }
            });
        }
        GM_addStyle(`
            #yue-settings {
                --yue-bg: #fff;
                --yue-glass: rgb(255 255 255 / 80%);
                --yue-text: #0f0f0f;
                --yue-secondary: #606060;
                --yue-border: #ddd;
                --yue-accent: #065fd4;
                --yue-accent-text: #fff;
                color-scheme: light;
                box-sizing: border-box;
                position: fixed;
                inset: auto;
                width: min(840px, calc(100vw - 32px));
                min-width: min(320px, calc(100vw - 32px));
                max-width: calc(100vw - 32px);
                min-height: min(240px, calc(100dvh - 32px));
                max-height: calc(100dvh - 32px);
                overflow: auto;
                resize: both;
                margin: 0;
                padding: 24px;
                border: 1px solid var(--yue-border);
                border-radius: 16px;
                background: var(--yue-glass);
                backdrop-filter: blur(24px) saturate(130%);
                color: var(--yue-text);
                font: 14px/1.5 Roboto, Arial, sans-serif;
                -webkit-user-select: none;
                user-select: none;
                box-shadow: 0 16px 48px #0004, inset 0 1px 0 #fff3;
            }
            html[dark] #yue-settings {
                --yue-bg: #212121;
                --yue-glass: rgb(24 24 24 / 72%);
                --yue-text: #f1f1f1;
                --yue-secondary: #aaa;
                --yue-border: #555;
                --yue-accent: #3ea6ff;
                --yue-accent-text: #0f0f0f;
                color-scheme: dark;
            }
            #yue-settings:modal { overscroll-behavior: contain; }
            #yue-settings [hidden] { display: none !important; }
            #yue-settings::backdrop {
                background: #0006;
                overflow: hidden;
                overscroll-behavior: contain;
            }
            #yue-settings header {
                position: sticky;
                top: -24px;
                z-index: 1;
                display: flex;
                align-items: center;
                gap: 8px;
                margin: -24px -24px 16px;
                padding: 16px 24px;
                background: var(--yue-glass);
                backdrop-filter: blur(16px);
                border-bottom: 1px solid var(--yue-border);
            }
            #yue-settings h1 { flex: 1; min-width: 0; margin: 0; font-size: 20px; font-weight: 600; }
            #yue-settings button[data-action="move"] {
                width: 100%;
                padding: 0;
                border: 0;
                border-radius: 4px;
                text-align: left;
                font: inherit;
                cursor: grab;
                touch-action: none;
            }
            #yue-settings button[data-action="move"].dragging { cursor: grabbing; }
            #yue-settings button[data-action="close"] { flex: 0 0 36px; padding: 0; border: 0; font-size: 24px; }
            #yue-settings button[data-action="back"] { flex: 0 0 36px; padding: 0; border: 0; font-size: 24px; }
            #yue-settings .yue-visually-hidden { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
            #yue-setting-groups {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
                align-items: start;
                gap: 24px 32px;
            }
            #yue-settings fieldset { min-inline-size: 0; margin: 0; padding: 0; border: 0; }
            #yue-settings legend { padding: 0; margin-bottom: 4px; font-size: 14px; font-weight: 600; }
            #yue-settings [data-action="edit-buttons"] { width: 100%; margin-top: 12px; text-align: start; }
            #yue-button-editor { position: relative; isolation: isolate; }
            #yue-button-editor h2 { margin: 0; font-size: 20px; }
            #yue-button-editor > p { margin: 8px 0 20px; color: var(--yt-spec-text-secondary, inherit); }
            #yue-button-editor .yue-button-area { margin-bottom: 16px; padding: 16px; border: 1px solid var(--yue-border); border-radius: 20px; }
            #yue-button-editor h3 { margin: 0 0 12px; font-size: 14px; font-weight: 500; }
            #yue-button-editor [data-zone] { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 48px; }
            #yue-button-editor [data-zone="menu"] { flex-direction: column; align-items: stretch; }
            #yue-button-editor [data-button-key] { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; touch-action: none; cursor: grab; }
            #yue-button-editor svg { width: 24px; height: 24px; flex: 0 0 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
            #yue-button-editor:not([data-dragging]) [data-button-key]:is(:hover, :focus-visible) { background: var(--yt-spec-10-percent-layer, #8882); }
            #yue-button-editor[data-dragging] [data-button-key] { cursor: grabbing; }
            #yue-button-editor .yue-dragged { position: relative; z-index: 3; pointer-events: none; background: var(--yue-bg); box-shadow: 0 8px 24px #0005; }
            #yue-button-editor[data-drop]::after {
                content: '';
                position: absolute;
                z-index: 2;
                left: var(--yue-drop-x);
                top: var(--yue-drop-y);
                width: var(--yue-drop-width);
                height: var(--yue-drop-height);
                border-radius: 2px;
                background: var(--yue-accent);
                pointer-events: none;
            }
            #yue-button-editor .yue-button-hidden { background: var(--yt-spec-10-percent-layer, #8882); }
            #yue-settings button:focus-visible { outline: 2px solid var(--yue-accent); outline-offset: 2px; }
            #yue-button-editor[data-dragging] [data-button-key]:focus-visible { outline: none; }
            #yue-settings label {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 24px;
                min-height: 56px;
                cursor: pointer;
            }
            #yue-settings label + label { border-top: 1px solid var(--yue-border); }
            #yue-settings label.yue-setting-described { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 24px; padding-block: 12px; }
            #yue-settings .yue-setting-described input { grid-column: 2; grid-row: 1 / 3; }
            #yue-settings .yue-setting-description { grid-column: 1; color: var(--yue-secondary); font-size: 12px; line-height: 1.5; }
            #yue-settings input[type="number"] {
                -webkit-user-select: text;
                user-select: text;
                box-sizing: border-box;
                width: 124px;
                min-height: 36px;
                padding: 6px 8px;
                border: 1px solid #888;
                border-radius: 8px;
                background: var(--yue-bg);
                color: inherit;
                font: inherit;
            }
            #yue-settings input[type="checkbox"] {
                appearance: none;
                position: relative;
                flex: 0 0 40px;
                width: 40px;
                height: 24px;
                margin: 0;
                border: 1px solid #888;
                border-radius: 24px;
                background: #888;
                cursor: pointer;
            }
            #yue-settings input[type="checkbox"]::before {
                content: '';
                position: absolute;
                top: 3px;
                left: 3px;
                width: 16px;
                height: 16px;
                border-radius: 50%;
                background: var(--yue-text);
            }
            #yue-settings input:checked { background: var(--yue-accent); border-color: var(--yue-accent); }
            #yue-settings input:checked::before { transform: translateX(16px); background: var(--yue-accent-text); }
            #yue-settings footer { margin-top: 24px; }
            #yue-settings button {
                min-height: 36px;
                padding: 6px 12px;
                border: 1px solid #888;
                border-radius: 20px;
                background: transparent;
                color: inherit;
                font: inherit;
                font-weight: 500;
                cursor: pointer;
            }
            @media (prefers-contrast: more), (forced-colors: active) {
                #yue-settings { --yue-glass: var(--yue-bg); }
                #yue-settings, #yue-settings header { backdrop-filter: none; box-shadow: none; }
            }
            @media (forced-colors: active) {
                #yue-button-editor[data-drop]::after { background: Highlight; forced-color-adjust: none; }
                #yue-settings input[type="checkbox"] { appearance: auto; }
                #yue-settings input[type="checkbox"]::before { content: none; }
            }
        `);
        document.body.append(dialog);
        return dialog;
    }

    function openSettings() {
        settingsDialog ??= createSettingsDialog();
        if (settingsDialog.open) return;
        fillSettingsForm(settings);
        updateInterface();
        settingsDialog.showModal();
        positionSettingsDialog();
    }

    function addVideoSettingsMenuItem({ target }) {
        if (!(target instanceof Element) || !target.matches('ytd-menu-renderer')) return;
        for (const item of document.querySelectorAll('ytd-menu-popup-renderer .yue-action-menu-proxy')) item.remove();
        for (const item of document.querySelectorAll('ytd-menu-popup-renderer [data-yue-origin-hidden]')) item.removeAttribute('data-yue-origin-hidden');
        for (const item of document.querySelectorAll('.yue-settings-menu-item')) {
            menuItemLifetimes.get(item)?.abort();
            item.remove();
        }
        if (!target.matches(watchMenus)) return;
        const trigger = videoMenuTrigger(target) ?? actionState?.sources.get('more')?.button;
        const popup = [...document.querySelectorAll('ytd-popup-container tp-yt-iron-dropdown:not([aria-hidden="true"]) ytd-menu-popup-renderer')]
            .find(element => element.getClientRects().length > 0);
        const items = popup?.querySelector(':scope > tp-yt-paper-listbox#items');
        if (!trigger || !items) return;
        const dropdown = popup.closest('tp-yt-iron-dropdown');
        if (updateActionPopup(target, items, trigger, dropdown)) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'yue-settings-menu-item';
        button.tabIndex = -1;
        button.setAttribute('role', 'menuitem');
        button.setAttribute('aria-haspopup', 'dialog');
        const icon = document.createElement('span');
        icon.className = 'yue-settings-menu-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '⚙︎';
        const caption = document.createElement('span');
        caption.textContent = 'YouTube UI Enhancer';
        button.setAttribute('aria-label', getMessages().enhancerSettings);
        button.title = getMessages().enhancerSettings;
        button.append(icon, caption);
        const lifetime = new AbortController();
        menuItemLifetimes.set(button, lifetime);
        let activated = false;
        button.addEventListener('click', event => {
            event.stopPropagation();
            activated = true;
            trigger.click();
        }, { signal: lifetime.signal });
        // YouTube caches menu order; follow the arranged DOM order for keyboard navigation.
        popup.addEventListener('keydown', event => {
            if (button.contains(event.target) && ['Enter', ' '].includes(event.key)) {
                event.stopPropagation();
                return;
            }
            if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
            const nativeItems = [...items.children].filter(item => item.matches(':is([role^="menuitem"], [role="listitem"]):not([aria-disabled="true"], [disabled])') && item.getClientRects().length > 0);
            const first = nativeItems[0] ?? button;
            const last = nativeItems.at(-1) ?? button;
            const current = [...items.children].find(item => item.contains(event.target));
            let next;
            if (event.key === 'Home') next = first;
            else if (event.key === 'End') next = last;
            else if (event.key === 'ArrowUp') next = nativeItems[(nativeItems.indexOf(current) - 1 + nativeItems.length) % nativeItems.length] ?? last;
            else next = nativeItems[(nativeItems.indexOf(current) + 1) % nativeItems.length] ?? first;
            if (!next) return;
            event.preventDefault();
            event.stopPropagation();
            next.focus({ preventScroll: true });
            next.scrollIntoView({ block: 'nearest' });
        }, { capture: true, signal: lifetime.signal });
        popup.addEventListener('keyup', event => {
            if (button.contains(event.target) && ['Enter', ' '].includes(event.key)) event.stopPropagation();
        }, { capture: true, signal: lifetime.signal });
        dropdown.addEventListener('iron-overlay-closed', () => {
            lifetime.abort();
            button.remove();
            if (!activated) return;
            trigger.focus({ preventScroll: true });
            openSettings();
        }, { once: true, signal: lifetime.signal });
        items.append(button);
        // YouTube fits the dropdown before announcing its popup.
        const refit = () => queueMicrotask(() => {
            if (!lifetime.signal.aborted) dropdown.dispatchEvent(new CustomEvent('iron-resize'));
        });
        dropdown.addEventListener('iron-overlay-opened', refit, { once: true, signal: lifetime.signal });
        refit();
    }

    function expandShorts() {
        for (const shelf of document.querySelectorAll(shortsShelves)) {
            const firstShort = shelf.querySelector('a[href*="/shorts/"]')?.getAttribute('href');
            if (!firstShort || expandedShelves.get(shelf) === firstShort || !shelf.getClientRects().length) continue;
            const container = shelf.matches('grid-shelf-view-model')
                ? shelf.querySelector('.ytGridShelfViewModelGridShelfBottomButtonContainer > div:first-child')
                : shelf.querySelector('#dismissible > .button-container');
            const button = container?.querySelector('button');
            if (!button || container.hidden || button.disabled || button.getAttribute('aria-disabled') === 'true') continue;
            // Current shelves create the remaining items only after this button is clicked.
            expandedShelves.set(shelf, firstShort);
            button.click();
        }
    }

    function updateYouShelfColumns() {
        const isYouFeed = document.documentElement.hasAttribute('data-yue-you-feed');
        for (const shelf of document.querySelectorAll('ytd-rich-shelf-renderer[is-you-page]')) {
            const current = shelf.getAttribute('elements-per-row');
            let previous = nativeShelfColumns.get(shelf);
            if (previous && current !== previous.applied) previous.native = current;
            const columns = isYouFeed ? (shelf.matches(shortsShelves) ? settings.shortsPerRow : settings.videosPerRow) : null;
            if (columns === null) {
                if (!previous) continue;
                if (current !== previous.native) {
                    if (previous.native === null) shelf.removeAttribute('elements-per-row');
                    else shelf.setAttribute('elements-per-row', previous.native);
                }
                nativeShelfColumns.delete(shelf);
                continue;
            }
            if (!previous) {
                previous = { native: current };
                nativeShelfColumns.set(shelf, previous);
            }
            previous.applied = String(columns);
            if (current !== previous.applied) shelf.setAttribute('elements-per-row', previous.applied);
        }
    }

    function closeEngagementPanels(selector) {
        for (const panel of document.querySelectorAll(`${selector}[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]`)) {
            panel.querySelector('ytd-engagement-panel-title-header-renderer #visibility-button button')?.click();
        }
    }

    function updateThanksItems() {
        if (!settings.hideThanks) return;
        for (const item of document.querySelectorAll(thanksItems)) {
            const title = item.querySelector('yt-formatted-string.title')?.textContent.trim().toLowerCase().replace(/\s+/g, ' ');
            item.toggleAttribute('data-yue-thanks', actionDefinitions.thanks.labels.includes(title));
        }
    }

    function affectsElements(records, selector) {
        return records.some(({ target, addedNodes }) => {
            const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
            return element?.closest(selector) || [...addedNodes].some(node =>
                node.nodeType === Node.ELEMENT_NODE && (node.matches(selector) || node.querySelector(selector)));
        });
    }

    function scheduleExpansion() {
        if (!expansionTimer) expansionTimer = window.setTimeout(() => {
            expansionTimer = undefined;
            expandShorts();
        }, 100);
    }

    const observer = new MutationObserver(records => {
        if (buttonLayout && (affectsElements(records, watchMenus)
            || records.some(({ target }) => target instanceof Element && target.matches(watchContainers)))) scheduleActionLayout();
        if (affectsElements(records, shelfElements)) {
            updateYouShelfColumns();
            if (settings.enableShowMoreFix) scheduleExpansion();
        }
        if (settings.hideGemini && affectsElements(records, geminiPanel)) closeEngagementPanels(geminiPanel);
        if (settings.hideProducts && affectsElements(records, shoppingPanels)) closeEngagementPanels(shoppingPanels);
        if (settings.hideThanks && affectsElements(records, thanksItems)) updateThanksItems();
    });

    function updateChatFrame(frame) {
        const chatDocument = frame.contentDocument;
        if (!chatDocument?.head) return;
        if (!chatDocument.getElementById('yue-chat-style')) {
            const chatStyle = chatDocument.createElement('style');
            chatStyle.id = 'yue-chat-style';
            chatStyle.textContent = chatStyles;
            chatDocument.head.append(chatStyle);
        }
        chatDocument.documentElement.toggleAttribute('data-yue-hide-chat-avatars', settings.hideChatAvatars);
        chatDocument.documentElement.toggleAttribute('data-yue-hide-chat-names', settings.hideChatNames);
    }

    function updateNavigation(event) {
        const isYouFeed = location.pathname.replace(/\/$/, '') === '/feed/you';
        document.documentElement.toggleAttribute('data-yue-you-feed', isYouFeed);
        observer.disconnect();
        window.clearTimeout(expansionTimer);
        expansionTimer = undefined;
        updateYouShelfColumns();
        if (settings.hideGemini) closeEngagementPanels(geminiPanel);
        if (settings.hideProducts) closeEngagementPanels(shoppingPanels);
        updateThanksItems();
        if (event && actionState) {
            actionState.collected = false;
        }
        syncActionLayout();
        for (const frame of document.querySelectorAll(chatFrames)) updateChatFrame(frame);
        if (buttonLayout || settings.enableShowMoreFix || (isYouFeed && (settings.videosPerRow !== null || settings.shortsPerRow !== null))
            || settings.hideGemini || settings.hideProducts || settings.hideThanks) {
            observer.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                characterData: settings.hideThanks,
                attributeFilter: ['hidden', 'elements-per-row', 'visibility', 'video-id', 'aria-label'],
            });
        }
        if (settings.enableShowMoreFix) scheduleExpansion();
        renderButtonEditor();
    }

    function applySettings() {
        document.documentElement.toggleAttribute('data-yue-hide-shorts', settings.disableShorts);
        document.documentElement.toggleAttribute('data-yue-disable-hover-preview', settings.disableHoverPreview);
        document.documentElement.toggleAttribute('data-yue-hide-preview-captions', settings.hidePreviewCaptions);
        if (settings.disableHoverPreview) {
            for (const video of document.querySelectorAll(`:is(${videoPreviews}) video`)) video.pause();
        }
        document.documentElement.toggleAttribute('data-yue-hide-related', settings.hideRelated);
        document.documentElement.toggleAttribute('data-yue-hide-like-count', settings.hideLikeCount);
        document.documentElement.toggleAttribute('data-yue-hide-voice-search', settings.hideVoiceSearch);
        document.documentElement.toggleAttribute('data-yue-hide-gemini', settings.hideGemini);
        document.documentElement.toggleAttribute('data-yue-hide-hype', settings.hideHype);
        document.documentElement.toggleAttribute('data-yue-hide-join', settings.hideJoin);
        document.documentElement.toggleAttribute('data-yue-hide-thanks', settings.hideThanks);
        document.documentElement.toggleAttribute('data-yue-hide-download', settings.hideDownload);
        document.documentElement.toggleAttribute('data-yue-hide-end-cards', settings.hideEndCards);
        document.documentElement.toggleAttribute('data-yue-hide-end-recommendations', settings.hideEndRecommendations);
        document.documentElement.toggleAttribute('data-yue-hide-chat-avatars', settings.hideChatAvatars);
        document.documentElement.toggleAttribute('data-yue-hide-chat-names', settings.hideChatNames);
        document.documentElement.toggleAttribute('data-yue-hide-mixes', settings.hideMixes);
        document.documentElement.toggleAttribute('data-yue-hide-products', settings.hideProducts);
        for (const [name, value] of [['video', settings.videosPerRow], ['shorts', settings.shortsPerRow]]) {
            document.documentElement.toggleAttribute(`data-yue-${name}-columns`, value !== null);
            if (value === null) document.documentElement.style.removeProperty(`--yue-${name}-columns`);
            else document.documentElement.style.setProperty(`--yue-${name}-columns`, value);
        }
        updateNavigation();
        updateActionCaptions();
    }

    GM_addStyle(`
            ${chatStyles}
            [data-yue-origin-hidden] { display: none !important; }
            html[data-yue-collecting-actions] ytd-popup-container tp-yt-iron-dropdown:has(ytd-menu-popup-renderer) { visibility: hidden !important; pointer-events: none !important; }
            ytd-menu-renderer[data-yue-custom-buttons] { flex-wrap: wrap !important; gap: 8px; }
            ytd-menu-renderer[data-yue-custom-buttons] > :is(#top-level-buttons-computed, #flexible-item-buttons) { display: contents !important; }
            ytd-menu-renderer[data-yue-custom-buttons] > #top-level-buttons-computed > :is(segmented-like-dislike-button-view-model, ytd-segmented-like-dislike-button-renderer) { display: none !important; }
            .yue-custom-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
            .yue-custom-actions > * { flex: 0 0 auto; margin: 0 !important; }
            .yue-custom-actions > :is(like-button-view-model, dislike-button-view-model) button { border-radius: 20px !important; }
            .yue-custom-actions > :is(like-button-view-model, dislike-button-view-model) button::after { display: none !important; }
            /* YouTube can retain an animated icon after rendering its static replacement on reattachment. */
            ytd-watch-flexy :is(ytd-watch-metadata, ytd-video-primary-info-renderer) like-button-view-model yt-icon:has(> .yt-icon-shape svg) > yt-animated-icon { display: none !important; }
            .yue-action-proxy { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border: 0; border-radius: 20px; color: var(--yt-spec-text-primary); background: var(--yt-spec-badge-chip-background); font: 500 14px/20px Roboto, Arial, sans-serif; cursor: pointer; }
            .yue-action-proxy:hover { background: var(--yt-spec-button-chip-background-hover); }
            .yue-action-proxy:focus-visible { outline: 2px solid var(--yt-spec-call-to-action); outline-offset: 2px; }
            .yue-action-proxy svg, .yue-action-menu-proxy svg { width: 24px; height: 24px; flex: 0 0 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
            .yue-action-menu-proxy[aria-checked="true"] svg { fill: currentColor; }
            :is(.yue-settings-menu-item, .yue-action-menu-proxy) {
                box-sizing: border-box;
                display: flex;
                align-items: center;
                gap: 16px;
                width: 100%;
                min-height: 36px;
                padding: 0 12px;
                border: 0;
                background: transparent;
                color: inherit;
                font: 14px/20px Roboto, Arial, sans-serif;
                text-align: start;
                white-space: nowrap;
                cursor: pointer;
            }
            :is(.yue-settings-menu-item, .yue-action-menu-proxy):is(:hover, :focus-visible) { background: var(--yt-spec-10-percent-layer); }
            :is(.yue-settings-menu-item, .yue-action-menu-proxy):focus-visible { outline: 2px solid var(--yt-spec-call-to-action); outline-offset: -2px; }
            .yue-settings-menu-icon { flex: 0 0 24px; font-size: 24px; line-height: 24px; text-align: center; }
            @media (pointer: coarse) { :is(.yue-settings-menu-item, .yue-action-menu-proxy) { min-height: 44px; } }
            html[data-yue-hide-products] :is(
                ${productShelves}, ${shoppingPanels},
                ytd-product-list-renderer, yt-shopping-timely-shelf-content-view-model,
                yt-product-sticker-view-model, .ytOverlayProductStickerHost
            ),
            html[data-yue-hide-products] #movie_player :is(
                .ytp-featured-product, .ytp-featured-product-overflow-icon, .ytp-shopping-product-menu
            ),
            html[data-yue-hide-products] .ytp-cards-shopping-active :is(.ytp-cards-button, .ytp-cards-teaser),
            html[data-yue-hide-products] :is(ytd-rich-section-renderer, ytd-rich-item-renderer):has(> #content > :is(${productShelves})) {
                display: none !important;
            }
            html[data-yue-hide-mixes] :is(ytd-radio-renderer, ytd-compact-radio-renderer),
            html[data-yue-hide-mixes] :is(
                ytd-rich-item-renderer, yt-lockup-view-model,
                .ytGridShelfViewModelGridShelfItem, .ytGridShelfViewModelGridShelfItemV2
            ):has(${mixContent}),
            html[data-yue-hide-mixes] #movie_player :is(
                .ytp-videowall-still, .ytp-modern-videowall-still
            )[data-is-mix="true"] {
                display: none !important;
            }
            html[data-yue-hide-end-recommendations] ytd-watch-flexy #movie_player.ended-mode :is(
                .videowall-endscreen, .ytp-fullscreen-grid
            ) {
                display: none !important;
            }
            html[data-yue-hide-end-cards] ytd-watch-flexy #movie_player :is(
                .ytp-ce-element, .ytp-ce-shadow, .ytp-ce-hide-button-container
            ) {
                display: none !important;
            }
            html[data-yue-hide-download] ytd-watch-flexy ytd-download-button-renderer,
            html[data-yue-hide-download] ytd-menu-popup-renderer ytd-menu-service-item-download-renderer {
                display: none !important;
            }
            html[data-yue-hide-voice-search] ytd-masthead #voice-search-button {
                display: none !important;
            }
            html[data-yue-disable-hover-preview] :is(${videoPreviews}) {
                display: none !important;
            }
            html[data-yue-hide-preview-captions] ytd-video-preview .ytp-caption-window-container {
                display: none !important;
            }
            html[data-yue-hide-like-count] ytd-watch-flexy :is(ytd-watch-metadata, ytd-video-primary-info-renderer) like-button-view-model {
                .ytSpecButtonShapeNextButtonTextContent { display: none !important; }
                .ytSpecButtonShapeNextIcon { margin-inline: 0 !important; }
            }
            html[data-yue-hide-related] ytd-watch-flexy #related,
            html[data-yue-hide-related] ytd-watch-flexy #fixed-side-menu toggle-button-view-model:has(button[role="tab"]:is(
                [aria-label="その他の動画"], [aria-label^="その他の動画、"],
                [aria-label="More videos" i], [aria-label^="More videos," i]
            )) {
                display: none !important;
            }
            html[data-yue-hide-related] ytd-watch-flexy:not(:has(#secondary :is(
                ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]:not([hidden]),
                ytd-live-chat-frame:not([hidden], [hide-chat-frame]),
                ytd-playlist-panel-renderer:not([hidden]),
                #persistent-panel-container > :not([hidden]),
                #donation-shelf > :not([hidden])
            ))) {
                /* YouTube's ambient canvas extends beyond the viewport when the player grows. */
                overflow-x: clip;
                #secondary { display: none !important; }
            }
            html[data-yue-hide-thanks] ytd-menu-popup-renderer [data-yue-thanks],
            html[data-yue-hide-thanks] ytd-watch-flexy ytd-menu-renderer :is(
                yt-button-view-model, button-view-model, ytd-button-renderer
            ):has(button:is([aria-label="Thanks" i], [aria-label="Super Thanks" i], [aria-label="サンクス"], [aria-label="スーパーサンクス"])) {
                display: none !important;
            }
            html[data-yue-hide-join] ytd-watch-flexy :is(#sponsor-button, ytd-sponsor-button-renderer) {
                display: none !important;
            }
            html[data-yue-hide-hype] ytd-watch-flexy ytd-menu-renderer :is(
                yt-button-view-model, button-view-model, ytd-button-renderer
            ):has(button:is([aria-label="ハイプ"], [aria-label="Hype" i])) {
                display: none !important;
            }
            html[data-yue-hide-gemini] ytd-watch-flexy :is(
                .you-chat-entrypoint-button,
                toggle-button-view-model:has(.you-chat-entrypoint-button),
                yt-button-view-model:has(.you-chat-entrypoint-button),
                yt-video-description-youchat-section-view-model,
                ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]
            ) {
                display: none !important;
            }
            html[data-yue-you-feed][data-yue-video-columns] {
                --yue-grid-columns: var(--yue-video-columns);
            }
            html[data-yue-video-columns] :is(ytd-rich-grid-renderer, ytd-rich-shelf-renderer):not(:is(${shortsShelves})) {
                --ytd-rich-grid-items-per-row: var(--yue-video-columns) !important;
                --ytd-rich-grid-posts-per-row: var(--yue-video-columns) !important;
            }
            html[data-yue-shorts-columns] :is(ytd-rich-grid-renderer, ytd-rich-shelf-renderer) {
                --ytd-rich-grid-slim-items-per-row: var(--yue-shorts-columns) !important;
            }
            html[data-yue-shorts-columns] :is(${shortsShelves}) {
                --ytd-rich-grid-items-per-row: var(--yue-shorts-columns) !important;
                --yue-grid-columns: var(--yue-shorts-columns);
            }
            html[data-yue-hide-shorts]:not([data-yue-you-feed]) :is(${shortsShelves}),
            html[data-yue-hide-shorts]:not([data-yue-you-feed]) ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts], ${shortsContent}) {
                display: none !important;
            }
            ${gridShelves} > div:has(> .ytGridShelfViewModelGridShelfRow),
            html[data-yue-shorts-columns] ytd-reel-shelf-renderer #items {
                display: grid !important;
                grid-template-columns: repeat(var(--yue-grid-columns), minmax(0, 1fr));
                gap: 16px;
            }
            ${gridShelves} .ytGridShelfViewModelGridShelfRow:not([hidden]) {
                display: contents !important;
            }
            ${gridShelves} :is(.ytGridShelfViewModelGridShelfItem, .ytGridShelfViewModelGridShelfItemV2) {
                width: auto !important;
                min-width: 0;
                margin: 0 !important;
            }
    `);

    document.addEventListener('yt-popup-opened', addVideoSettingsMenuItem);
    document.addEventListener('play', ({ target }) => {
        if (settings.disableHoverPreview && target instanceof HTMLVideoElement && target.closest(videoPreviews)) target.pause();
    }, true);
    document.addEventListener('load', ({ target }) => {
        if (target instanceof HTMLIFrameElement && target.matches(chatFrames)) updateChatFrame(target);
    }, true);
    window.addEventListener('yt-navigate-finish', updateNavigation);
    window.addEventListener('yt-page-data-updated', updateNavigation);
    const languageObserver = new MutationObserver(updateInterface);
    languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    applySettings();
    updateInterface();
})();
