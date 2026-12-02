// ==UserScript==
// @name            Shinymas Audio Keeper
// @name:ja         シャニマス Audio Keeper
// @namespace       https://greasyfork.org/ja/users/1492018-sino87
// @version         1.1.1
// @description     Keep ShinyColors BGM playing in background
// @description:ja  シャニマスのウィンドウが非アクティブの場合でも音声を流し続けます
// @match           https://shinycolors.enza.fun/*
// @run-at          document-start
// @grant           none
// @license         MIT
// @icon            http://www.google.com/s2/favicons?domain=https://shinycolors.idolmaster.jp/
// @downloadURL https://update.greasyfork.org/scripts/546521/Shinymas%20Audio%20Keeper.user.js
// @updateURL https://update.greasyfork.org/scripts/546521/Shinymas%20Audio%20Keeper.meta.js
// ==/UserScript==

(function() {
  'use strict';

  const inspectedChunks = new WeakSet();
  let soundFocus;

  function captureRuntime(chunks) {
    let runtime;
    const probe = [[`shinymas-audio-keeper-${Date.now()}`], {}, require => {
      runtime = require;
    }];

    try {
      chunks.push(probe);
    } finally {
      if (chunks[chunks.length - 1] === probe) chunks.pop();
    }
    return runtime;
  }

  function findSoundFocus() {
    for (const name of Object.getOwnPropertyNames(window)) {
      const chunks = Object.getOwnPropertyDescriptor(window, name)?.value;
      if (!Array.isArray(chunks) || inspectedChunks.has(chunks) ||
          chunks.push === Array.prototype.push || !chunks.some(chunk =>
            Array.isArray(chunk) && Array.isArray(chunk[0]) &&
            chunk[1] && typeof chunk[1] === 'object')) continue;

      const require = captureRuntime(chunks);
      if (typeof require !== 'function' || !require.m) continue;
      inspectedChunks.add(chunks);

      for (const [id, factory] of Object.entries(require.m)) {
        if (typeof factory !== 'function') continue;
        const source = Function.prototype.toString.call(factory);
        if (!source.includes('_soundManager') ||
            !source.includes('_onHidePage') || !source.includes('_onShowPage')) continue;

        const soundFocus = Object.values(require(id)).find(value =>
          value && typeof value.setUp === 'function' &&
          typeof value.remove === 'function' &&
          typeof value._onHidePage === 'function' &&
          typeof value._onShowPage === 'function');
        if (soundFocus) return soundFocus;
      }
    }
  }

  function disableFocusMute() {
    try {
      soundFocus ||= findSoundFocus();
      if (!soundFocus?._setUp || !soundFocus._soundManager) return;

      const soundManager = soundFocus._soundManager;
      soundFocus.remove();
      soundFocus._onHidePage = function ignoreFocusLoss() {};
      soundFocus.setUp(soundManager);
    } catch (error) {
      console.error('[Shinymas Audio Keeper] Could not disable focus mute.', error);
    }
    clearInterval(timer);
  }

  const timer = setInterval(disableFocusMute, 1000);
  disableFocusMute();
})();
