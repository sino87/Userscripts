// ==UserScript==
// @name               Twitter Image Zoom
// @name:ja            Twitter画像ズーム
// @name:zh-CN         Twitter图片缩放
// @name:zh-TW         Twitter圖片縮放
// @name:ko            Twitter 이미지 확대
// @name:de            Twitter-Bildzoom
// @name:es            Zoom de imágenes de Twitter
// @name:fr            Zoom des images Twitter
// @namespace          https://greasyfork.org/ja/users/1492018-sino087
// @version            1.0.0
// @description        A simple script for zooming images on Twitter. Zoom with the mouse wheel, drag with the middle mouse button, and reset with a left-click.
// @description:ja     Twitterで画像をズームできるようにするシンプルなスクリプト。ホイールでズーム、中ボタンでドラッグ、左クリックでリセット。
// @description:zh-CN  一个让你在Twitter上缩放图片的简单脚本。滚轮缩放，按住鼠标中键拖动，左键单击重置。
// @description:zh-TW  一個讓你在Twitter上縮放圖片的簡單腳本。滾輪縮放，按住滑鼠中鍵拖曳，左鍵點擊重設。
// @description:ko     Twitter에서 이미지를 확대·축소할 수 있는 간단한 스크립트입니다. 휠로 확대·축소하고, 가운데 버튼을 누른 채 드래그하고, 왼쪽 클릭으로 초기화합니다.
// @description:de     Ein einfaches Skript zum Zoomen von Bildern auf Twitter. Mit dem Mausrad zoomen, mit gedrückter mittlerer Maustaste ziehen und per Linksklick zurücksetzen.
// @description:es     Un script sencillo para ampliar y reducir imágenes en Twitter. Usa la rueda para hacer zoom, arrastra con el botón central y restablece con un clic izquierdo.
// @description:fr     Un script simple pour zoomer sur les images sur Twitter. Zoomez avec la molette, faites glisser avec le bouton central et réinitialisez par clic gauche.
// @author             sino
// @license            MIT
// @icon               https://abs.twimg.com/favicons/twitter.3.ico
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const STYLE_ID = 'twitter-image-zoom-style';
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    [data-twitter-image-zoom="layer"] {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 1;
    }
    [data-twitter-image-zoom="image"] {
      position: absolute;
      top: 0;
      left: 0;
      max-width: none;
      max-height: none;
      transform-origin: 0 0;
      object-fit: contain;
      pointer-events: auto;
      user-select: none;
      cursor: zoom-in;
    }
  `;
  document.head.append(style);

  let active = null;
  let pendingFrame = 0;
  let observedList = null;
  const carouselObserver = new MutationObserver(scheduleSync);

  function scheduleSync() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      syncViewer();
    });
  }

  function findImage() {
    const viewport = [...document.querySelectorAll('#layers [data-testid="swipe-to-dismiss"]')].find(element => {
      const rect = element.getBoundingClientRect();
      const area = element.closest('[aria-roledescription="carousel"]')?.getBoundingClientRect() ?? rect;
      const centerX = area.left + area.width / 2;
      const centerY = area.top + area.height / 2;
      return rect.width > 0 && rect.height > 0
        && centerX >= 0 && centerX < innerWidth && centerY >= 0 && centerY < innerHeight
        && rect.left <= centerX && centerX < rect.right
        && rect.top <= centerY && centerY < rect.bottom;
    });
    return viewport?.querySelector('img[src^="https://pbs.twimg.com/media/"]:not([data-twitter-image-zoom])') ?? null;
  }

  function syncViewer() {
    const isPhoto = /\/status\/\d+\/photo\/\d+\/?$/.test(location.pathname);
    const carousel = isPhoto ? document.querySelector('#layers [aria-roledescription="carousel"]') : null;
    const list = carousel?.querySelector('[role="list"]') ?? null;
    if (list !== observedList) {
      carouselObserver.disconnect();
      observedList = list;
      if (list) carouselObserver.observe(list, { attributes: true, attributeFilter: ['style'] });
    }
    const original = isPhoto ? findImage() : null;
    const viewport = original?.closest('[data-testid="swipe-to-dismiss"]');
    if (original === active?.original && original?.src === active?.source
      && viewport === active?.viewport && active?.layer.isConnected) return;
    active?.destroy();
    active = null;
    if (!original) return;
    if (viewport) active = createZoom(original, viewport);
  }

  function createZoom(original, viewport) {
    const source = original.src;
    const url = new URL(source);
    url.searchParams.set('name', 'orig');

    const layer = document.createElement('div');
    layer.dataset.twitterImageZoom = 'layer';
    layer.hidden = true;
    const image = new Image();
    image.dataset.twitterImageZoom = 'image';
    image.alt = original.alt;
    image.draggable = false;
    layer.append(image);
    viewport.append(layer);

    const frame = original.parentElement;
    const savedVisibility = frame.style.getPropertyValue('visibility');
    const savedPriority = frame.style.getPropertyPriority('visibility');
    const events = new AbortController();
    let alive = true;
    let ready = false;
    let scale = 1;
    let x = 0;
    let y = 0;
    let width = 0;
    let height = 0;
    let viewWidth = 0;
    let viewHeight = 0;
    let drag = null;

    function stopDrag() {
      const pointerId = drag?.pointerId;
      drag = null;
      if (pointerId !== undefined && image.hasPointerCapture(pointerId)) {
        image.releasePointerCapture(pointerId);
      }
      image.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
    }

    function render() {
      const scaledWidth = width * scale;
      const scaledHeight = height * scale;
      x = scaledWidth <= viewWidth
        ? (viewWidth - scaledWidth) / 2
        : Math.max(viewWidth - scaledWidth, Math.min(0, x));
      y = scaledHeight <= viewHeight
        ? (viewHeight - scaledHeight) / 2
        : Math.max(viewHeight - scaledHeight, Math.min(0, y));
      image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      image.style.cursor = drag ? 'grabbing' : scale > 1 ? 'grab' : 'zoom-in';
    }

    function reset() {
      if (!ready) return;
      stopDrag();
      const imageRect = original.getBoundingClientRect();
      const viewRect = viewport.getBoundingClientRect();
      width = imageRect.width;
      height = imageRect.height;
      viewWidth = viewRect.width;
      viewHeight = viewRect.height;
      scale = 1;
      x = (viewWidth - width) / 2;
      y = (viewHeight - height) / 2;
      image.style.width = `${width}px`;
      image.style.height = `${height}px`;
      render();
    }

    function consume(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function listen(target, type, handler, options = {}) {
      target.addEventListener(type, handler, { ...options, signal: events.signal });
    }

    listen(image, 'wheel', event => {
      if (!ready || event.ctrlKey || event.metaKey || !event.deltaY) return;
      consume(event);
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? viewHeight : 1;
      const delta = Math.max(-240, Math.min(240, event.deltaY * unit));
      const nextScale = Math.max(1, Math.min(8, scale * Math.exp(-delta * 0.002)));
      const rect = viewport.getBoundingClientRect();
      const pointX = event.clientX - rect.left;
      const pointY = event.clientY - rect.top;
      const ratio = nextScale / scale;
      x = pointX - (pointX - x) * ratio;
      y = pointY - (pointY - y) * ratio;
      scale = nextScale;
      render();
      if (drag) {
        drag.x = event.clientX;
        drag.y = event.clientY;
      }
    }, { passive: false });

    listen(image, 'pointerdown', event => {
      if (event.pointerType !== 'mouse' || ![0, 1].includes(event.button)) return;
      consume(event);
      if (event.button !== 1 || scale === 1) return;
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      image.setPointerCapture(event.pointerId);
      image.style.cursor = 'grabbing';
    });

    listen(image, 'pointermove', event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!(event.buttons & 4)) {
        stopDrag();
        return;
      }
      consume(event);
      x += event.clientX - drag.x;
      y += event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      render();
    });

    listen(image, 'pointerup', event => {
      if (event.button !== 1) return;
      consume(event);
      stopDrag();
    });
    listen(image, 'pointercancel', stopDrag);
    listen(image, 'lostpointercapture', stopDrag);
    listen(window, 'blur', stopDrag);
    listen(image, 'mousedown', event => {
      if (event.button === 0 || event.button === 1) consume(event);
    });
    listen(image, 'auxclick', event => {
      if (event.button === 1) consume(event);
    });
    listen(image, 'click', event => {
      if (event.button !== 0) return;
      consume(event);
      reset();
    });
    listen(window, 'resize', reset);

    const resizeObserver = new ResizeObserver(reset);
    resizeObserver.observe(original);
    resizeObserver.observe(viewport);

    image.src = url.href;
    image.decode().then(() => {
      if (!alive) return;
      ready = true;
      reset();
      frame.style.setProperty('visibility', 'hidden');
      layer.hidden = false;
    }).catch(error => {
      if (alive) console.error('Twitter Image Zoom: original image could not be loaded.', error);
    });

    return {
      original,
      source,
      viewport,
      layer,
      destroy() {
        alive = false;
        stopDrag();
        events.abort();
        resizeObserver.disconnect();
        layer.remove();
        image.removeAttribute('src');
        if (savedVisibility) frame.style.setProperty('visibility', savedVisibility, savedPriority);
        else frame.style.removeProperty('visibility');
      },
    };
  }

  function observeLayers(layers) {
    const observer = new MutationObserver(scheduleSync);
    observer.observe(layers, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    navigation.addEventListener('currententrychange', scheduleSync);
    scheduleSync();
  }

  const layers = document.getElementById('layers');
  if (layers) observeLayers(layers);
  else {
    const observer = new MutationObserver(() => {
      const layers = document.getElementById('layers');
      if (!layers) return;
      observer.disconnect();
      observeLayers(layers);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
