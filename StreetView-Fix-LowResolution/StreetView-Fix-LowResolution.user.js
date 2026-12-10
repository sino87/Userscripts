// ==UserScript==
// @name         StreetView-Fix-LowResolution
// @namespace    https://greasyfork.org/ja/users/1492018-sino087
// @version      1.0.0
// @description       Works around an issue that makes images in Google Street View look blurry.
// @description:de    Umgeht ein Problem, durch das Bilder in Google Street View unscharf erscheinen.
// @description:es    Evita un problema que hace que las imágenes de Google Street View se vean borrosas.
// @description:fr    Contourne un problème qui rend floues les images de Google Street View.
// @description:it    Aggira un problema che rende sfocate le immagini di Google Street View.
// @description:ja    Google ストリートビューの画像が粗くなる問題を回避するスクリプトです。
// @description:ko    Google 스트리트 뷰에서 이미지가 흐리게 표시되는 문제를 우회합니다.
// @description:pt    Contorna um problema que faz com que as imagens do Google Street View fiquem desfocadas.
// @description:ru    Позволяет обойти проблему, из-за которой изображения в Google Street View выглядят размытыми.
// @description:zh-CN 规避 Google 街景中图像显示模糊的问题。
// @description:zh-TW 避開 Google 街景中影像顯示模糊的問題。
// @author       sino
// Google lists its country domains at https://www.google.com/supported_domains
// @include      /^https:\/\/www\.google\.(?:ad|ae|al|am|as|at|az|ba|be|bf|bg|bi|bj|bs|bt|by|ca|cat|cd|cf|cg|ch|ci|cl|cm|cn|com|cv|cz|de|dj|dk|dm|dz|ee|es|fi|fm|fr|ga|ge|gg|gl|gm|gr|gy|hn|hr|ht|hu|ie|im|iq|is|it|je|jo|kg|ki|kz|la|li|lk|lt|lu|lv|md|me|mg|mk|ml|mn|mu|mv|mw|ne|nl|no|nr|nu|pl|pn|ps|pt|ro|rs|ru|rw|sc|se|sh|si|sk|sm|sn|so|sr|st|td|tg|tl|tm|tn|to|tt|vu|ws)\/maps(?:[/?#]|$)/
// @include      /^https:\/\/www\.google\.co\.(?:ao|bw|ck|cr|id|il|in|jp|ke|kr|ls|ma|mz|nz|th|tz|ug|uk|uz|ve|vi|za|zm|zw)\/maps(?:[/?#]|$)/
// @include      /^https:\/\/www\.google\.com\.(?:af|ag|ar|au|bd|bh|bn|bo|br|bz|co|cu|cy|do|ec|eg|et|fj|gh|gi|gt|hk|jm|kh|kw|lb|ly|mm|mt|mx|my|na|ng|ni|np|om|pa|pe|pg|ph|pk|pr|py|qa|sa|sb|sg|sl|sv|tj|tr|tw|ua|uy|vc|vn)\/maps(?:[/?#]|$)/
// @icon         https://maps.google.com/favicon.ico
// @license      MIT
// @grant        none
// @sandbox      raw
// @inject-into  page
// @run-at       document-start
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    if (!/^\/maps(?:\/|$)/.test(location.pathname)) return;

    function isStreetView(url) {
        return url.searchParams.get('map_action') === 'pano' ||
            /\/@[-\d.]+,[-\d.]+,[-\d.]+a,[\d.]+y(?:,|\/|$)/.test(url.pathname) ||
            /\/data=[^/]*!3m\d+!1e1!3m\d+!1s/.test(url.pathname);
    }

    const streetViewAtStartup = isStreetView(new URL(location.href));

    if (streetViewAtStartup) {
        const canvasPrototypes = [HTMLCanvasElement.prototype, window.OffscreenCanvas?.prototype];
        for (const prototype of canvasPrototypes) {
            if (!prototype) continue;

            const getContext = prototype.getContext;
            prototype.getContext = function (...args) {
                if (args[0] === 'webgl2') return null;
                return Reflect.apply(getContext, this, args);
            };
        }
    }

    let reloadRequested = false;

    function reloadIfModeChanged() {
        if (reloadRequested || isStreetView(new URL(location.href)) === streetViewAtStartup) return;

        reloadRequested = true;
        location.reload();
    }

    navigation.addEventListener('currententrychange', () => setTimeout(reloadIfModeChanged, 0));
    window.addEventListener('pageshow', reloadIfModeChanged);
})();
