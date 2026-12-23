// ==UserScript==
// @name         Lemino Fix
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0
// @description  .oN2 の width / border-radius / margin を無効化する
// @author       sino
// @license      MIT
// @match        https://lemino.docomo.ne.jp/*
// @icon         https://lemino.docomo.ne.jp/favicon.ico
// @grant        GM_addStyle
// ==/UserScript==

GM_addStyle(`
  .oN2 {
    width: unset !important;
    border-radius: unset !important;
    margin: unset !important;
  }
`);
