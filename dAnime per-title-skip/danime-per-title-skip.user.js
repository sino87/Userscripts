// ==UserScript==
// @name         dアニメ 作品別OP/EDスキップ
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.1
// @description  標準の設定を変えず、作品ごとにOP/EDスキップを設定します。
// @author       sino
// @license      MIT
// @match        https://animestore.docomo.ne.jp/animestore/sc_d_pc*
// @icon         https://animestore.docomo.ne.jp/icon.png
// @run-at       document-idle
// @sandbox      raw
// @grant        none
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const instanceKey = Symbol.for('sino.danime.per-title-skip');
    const storagePrefix = 'sino.danime.per-title-skip.';
    const rowId = 'sino-danime-per-title-skip';
    const styleId = `${rowId}-style`;
    const disabledMessage = '標準のOP/EDスキップをOFFにすると使用できます';

    window[instanceKey]?.();

    let binding = null;
    let row = null;
    let storageError = '';
    let renderedState = '';

    function readPreference(workId) {
        if (!workId) return false;
        try {
            return localStorage.getItem(storagePrefix + workId) === '1';
        } catch {
            storageError = 'ブラウザーの設定により作品別設定を保存できません';
            return false;
        }
    }

    function bindController(controller, cookies) {
        const restore = [];
        let context = { partId: '', workId: null, enabled: false, mode: 'off' };
        let rearm = false;
        let rearmIndex = null;
        let ticket = null;
        let activationBlocked = false;
        let unblockTimer = null;

        function replace(object, name, wrap) {
            const original = object[name];
            const replacement = wrap(original);
            object[name] = replacement;
            restore.push(() => {
                if (object[name] === replacement) object[name] = original;
            });
        }

        function invalidateTicket() {
            if (!ticket?.valid) return;
            ticket.valid = false;
            // A native countdown may already have queued activate() with setTimeout(0).
            activationBlocked = true;
            clearTimeout(unblockTimer);
            unblockTimer = setTimeout(() => { activationBlocked = false; }, 0);
        }

        function refresh() {
            const partId = String(controller.ws010105Data?.partId ?? '');
            const workId = /^(\d{5})\d{3}$/.exec(partId)?.[1] ?? null;
            const enabled = readPreference(workId);
            const standard = Number(cookies.getCookie('op_skip')) === 1;
            const mode = standard ? 'native' : enabled && !storageError && workId ? 'work' : 'off';
            const changedPart = partId !== context.partId;

            if (ticket?.valid && (changedPart || ticket.mode !== mode)) {
                controller.skipUi.hide(true);
                controller.skipUi.isActive = false;
            }
            if (changedPart || mode !== context.mode) {
                rearmIndex = null;
                rearm = mode === 'work';
            }

            context = { partId, workId, enabled, standard, mode };
            render(context);
            return context;
        }

        replace(controller, 'chapterCheck', original => function (...args) {
            const state = refresh();
            if (state.mode !== 'work') return original.apply(this, args);

            const getCookie = cookies.getCookie;
            // Only the synchronous native chapter check sees the work-specific setting.
            cookies.getCookie = function (name, ...rest) {
                return name === 'op_skip' ? 1 : getCookie.call(this, name, ...rest);
            };
            let result;
            try {
                result = original.apply(this, args);
            } finally {
                cookies.getCookie = getCookie;
            }
            if (rearm) {
                controller.setChapterSkip({ index: -1, end: null });
                rearmIndex = result.skip ? result.index : null;
                rearm = false;
            } else if (result.index !== rearmIndex) {
                rearmIndex = null;
            }
            return result;
        });

        replace(controller, 'getSkipUiHistory', original => function (index) {
            if (context.mode === 'work' && rearmIndex === index) return -1;
            return original.call(this, index);
        });

        replace(controller, 'setSkipUiHistory', original => function (index) {
            if (rearmIndex === index) rearmIndex = null;
            return original.call(this, index);
        });

        replace(controller, 'showSkipUi', original => function (...args) {
            const state = refresh();
            if (state.mode === 'off') return 1;
            const result = original.apply(this, args);
            if (result === undefined) {
                ticket = { partId: state.partId, mode: state.mode, valid: true };
            }
            return result;
        });

        replace(controller.skipUi, 'hide', original => function (...args) {
            invalidateTicket();
            return original.apply(this, args);
        });

        replace(controller.skipUi, 'activate', original => function (...args) {
            const state = refresh();
            if (activationBlocked) return;
            if (ticket && (!ticket.valid || ticket.partId !== state.partId || ticket.mode !== state.mode)) return;
            if (!ticket && state.mode !== 'native') return;
            return original.apply(this, args);
        });

        replace(controller, 'skipUiHiddenChapter', original => function (...args) {
            if (refresh().mode === 'off') return;
            return original.apply(this, args);
        });

        replace(cookies, 'setCookie', original => function (name, ...args) {
            const result = original.call(this, name, ...args);
            if (name === 'op_skip') refresh();
            return result;
        });

        refresh();
        return {
            controller,
            cookies,
            refresh,
            dispose() {
                if (ticket?.valid && ticket.mode === 'work') {
                    controller.skipUi.hide(true);
                    controller.skipUi.isActive = false;
                }
                clearTimeout(unblockTimer);
                for (const undo of restore.reverse()) undo();
            },
        };
    }

    function mountRow() {
        const standardRow = document.getElementById('settingOpSkip');
        if (row?.isConnected) return;
        const switchContent = standardRow?.querySelector('#opskip > .toggleButtonWrap');
        if (!switchContent) return;

        if (!document.getElementById(styleId)) {
            const style = document.createElement('style');
            style.id = styleId;
            style.textContent = `
                #${rowId}.list {
                    display: grid; grid-template-columns: minmax(0, 1fr) auto;
                    height: auto; min-height: 30px; min-width: 270px; column-gap: 16px;
                }
                #${rowId} .caption { white-space: nowrap; }
                #${rowId} .preference { padding-left: 0; }
                #${rowId} button {
                    appearance: none; display: block; padding: 0; border: 0;
                    background: transparent; color: inherit; font: inherit; cursor: pointer;
                }
                #settingPopup #${rowId} [aria-checked="true"]::after,
                #settingPopup #${rowId} [aria-checked="true"] .toggleButtonWrap > div {
                    transform: none;
                }
                #${rowId} button:focus-visible { outline: 2px solid #eb5528; outline-offset: 4px; }
                #${rowId}.is-disabled .caption, #${rowId}.is-disabled .preference { opacity: .4; }
                #${rowId}.is-disabled, #${rowId} button:disabled { cursor: not-allowed; }
                #${rowId} .work-skip-note {
                    grid-column: 1 / -1; max-width: 270px; padding-bottom: 5px;
                    font-size: 10px; font-weight: 400; line-height: 1.5; color: #b8b8b8;
                }
                #${rowId} .work-skip-note[hidden] { display: none; }
            `;
            document.head.append(style);
        }

        row = document.createElement('div');
        row.id = rowId;
        row.className = 'list';
        row.innerHTML = `
            <div class="caption">作品別OP/EDスキップ</div>
            <div class="preference">
                <button type="button" class="toggleButton" role="switch"
                    aria-label="作品別OP/EDスキップ" aria-checked="false"
                    aria-describedby="${rowId}-note" disabled></button>
            </div>
            <div id="${rowId}-note" class="work-skip-note"></div>
        `;
        row.querySelector('button').append(switchContent.cloneNode(true));
        row.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            const state = binding?.refresh();
            if (!state?.workId || state.standard || storageError) return;
            try {
                localStorage.setItem(storagePrefix + state.workId, state.enabled ? '0' : '1');
            } catch {
                storageError = '作品別設定を保存できませんでした';
            }
            binding.refresh();
        });
        standardRow.after(row);
        renderedState = '';
    }

    function render(state, error = '') {
        if (!row?.isConnected) return;
        const message = error || storageError || (state.standard ? disabledMessage : !state.workId ? '作品情報を読み込み中です' : '');
        const disabled = Boolean(message);
        const key = JSON.stringify([state.workId, state.enabled, disabled, message]);
        if (key === renderedState) return;
        renderedState = key;
        const button = row.querySelector('button');
        const note = row.querySelector('.work-skip-note');
        button.disabled = disabled;
        button.setAttribute('aria-checked', String(Boolean(state.enabled)));
        row.classList.toggle('is-disabled', disabled);
        row.title = message;
        note.textContent = message;
        note.hidden = !message;
    }

    function refresh() {
        mountRow();
        const controller = window.vc;
        const cookies = window.util;
        if (binding && (binding.controller !== controller || binding.cookies !== cookies)) {
            binding.dispose();
            binding = null;
        }
        if (!binding && controller?.skipUi && cookies) {
            const controllerMethods = ['chapterCheck', 'setChapterSkip', 'getSkipUiHistory', 'setSkipUiHistory', 'showSkipUi', 'skipUiHiddenChapter'];
            if (!controllerMethods.every(name => typeof controller[name] === 'function')
                || !['activate', 'hide'].every(name => typeof controller.skipUi[name] === 'function')
                || typeof cookies.getCookie !== 'function' || typeof cookies.setCookie !== 'function') {
                render({}, 'プレーヤーに対応できません。スクリプトの更新を確認してください');
                return;
            }
            binding = bindController(controller, cookies);
        }
        if (binding) binding.refresh();
        else render({});
    }

    function storageChanged(event) {
        if (event.storageArea === localStorage && (event.key === null || event.key.startsWith(storagePrefix))) refresh();
    }

    const timer = setInterval(refresh, 500);
    window.addEventListener('storage', storageChanged);
    window[instanceKey] = () => {
        clearInterval(timer);
        window.removeEventListener('storage', storageChanged);
        binding?.dispose();
        row?.remove();
        document.getElementById(styleId)?.remove();
        delete window[instanceKey];
    };
    refresh();
})();
