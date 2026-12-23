// ==UserScript==
// @name         Bluesky Tweaker
// @name:ja      Bluesky Tweaker
// @namespace    https://bsky.app/
// @version      1.2.1
// @description       Resizes the profile edit modal, fixes banner proportions, adds highlight colors, enables image preview zoom, and adds in-page video fullscreen.
// @description:ja    プロフィール編集モーダルのサイズ調整、バナー比率の修正、ハイライトカラー選択、画像プレビューのズーム、動画のブラウザ内フルスクリーン機能を追加します。
// @match        https://bsky.app/*
// @icon         https://web-cdn.bsky.app/static/favicon-32x32.png
// @run-at       document-idle
// @grant        none
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  // ==================== Utils ====================

  const Utils = {
    createIcon(icon) {
      const namespace = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(namespace, 'svg');
      svg.setAttribute('viewBox', icon.viewBox);
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      const path = document.createElementNS(namespace, 'path');
      path.setAttribute('d', icon.path);
      svg.appendChild(path);
      return svg;
    },

    findByExactText(text) {
      return [...document.querySelectorAll('*')].find(
        (el) => el.children.length === 0 && el.textContent.trim() === text
      );
    },

    copyTextStyle(target, refEl) {
      if (!refEl) return;
      const cs = getComputedStyle(refEl);
      target.style.fontSize = cs.fontSize;
      target.style.fontWeight = cs.fontWeight;
      target.style.color = cs.color;
      target.style.lineHeight = cs.lineHeight;
      target.style.letterSpacing = cs.letterSpacing;
      target.style.fontFamily = cs.fontFamily;
    },

    hexToHue(hex) {
      const m = hex.replace('#', '').match(/.{2}/g);
      if (!m || m.length < 3) return null;
      const [r, g, b] = m.slice(0, 3).map((h) => parseInt(h, 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (max === min) return 0;
      const d = max - min;
      let h;
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4; break;
      }
      return Math.round(h * 60);
    },

    hexLuminance(hex) {
      const m = hex.replace('#', '').match(/.{2}/g);
      const [r, g, b] = m.map((h) => parseInt(h, 16) / 255);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
  };

  // ==================== ProfileModal ====================

  const ProfileModal = {
    styleId: 'bsky-edit-profile-modal-tweak',
    dialogSelector: 'div[role="dialog"]:has([data-testid="editProfileDescriptionInput"])',
    textareaSelector: 'textarea[data-testid="editProfileDescriptionInput"]',
    bottomMargin: 30,

    injectStyle() {
      if (document.getElementById(this.styleId)) return;
      const style = document.createElement('style');
      style.id = this.styleId;
      style.textContent = `
        div:has(> div > div[role="dialog"]) {
          justify-content: center !important;
        }
        ${this.dialogSelector} {
          max-height: 70vh !important;
          height: 70vh !important;
          overflow-y: auto !important;
        }
        ${this.textareaSelector} {
          min-height: 160px !important;
        }
      `;
      document.head.appendChild(style);
    },

    fitTextarea() {
      const dialog = document.querySelector(this.dialogSelector);
      if (!dialog) return;
      const textarea = dialog.querySelector(this.textareaSelector);
      if (!textarea) return;

      const dialogRect = dialog.getBoundingClientRect();
      const scale = dialogRect.height / dialog.offsetHeight;
      if (!(scale > 0)) return;

      const textareaRect = textarea.getBoundingClientRect();
      const offsetTop = (textareaRect.top - dialogRect.top) / scale;
      const newHeight = dialog.offsetHeight - offsetTop - this.bottomMargin;

      if (newHeight <= 80) return;
      textarea.style.setProperty('height', newHeight + 'px', 'important');

      const overflow = dialog.scrollHeight - dialog.clientHeight;
      if (overflow > 0 && newHeight - overflow > 80) {
        textarea.style.setProperty('height', (newHeight - overflow) + 'px', 'important');
      }
    },
  };

  // ==================== HeaderLayout ====================

  const HeaderLayout = {
    bannerMarkerSelector: 'img[src*="/banner/"], [data-testid="userBannerFallback"]',
    bannerRatio: 3,
    avatarMarkerSelector: '[data-testid="profileHeaderAviButton"], [data-testid="changeAvatarBtn"]',
    originalBannerHeight: 150,
    avatarOriginalTop: new WeakMap(),

    fixBannerRatio() {
      document.querySelectorAll(this.bannerMarkerSelector).forEach((marker) => {
        let el = marker;
        for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
          const r = el.getBoundingClientRect();
          if (r.width < 100 || r.height < 20) continue;
          const ratio = r.width / r.height;
          if (ratio > this.bannerRatio * 1.1 && ratio < this.bannerRatio * 3) {
            el.style.setProperty('height', 'auto', 'important');
            el.style.setProperty('aspect-ratio', `${this.bannerRatio} / 1`, 'important');
          }
        }
        this.syncFillHeight(marker, marker.getBoundingClientRect().height);
      });
    },

    syncFillHeight(el, targetHeight) {
      [...el.children].forEach((child) => {
        if (child.tagName === 'BUTTON') return;
        const h = child.getBoundingClientRect().height;
        if (h > 0 && h < targetHeight - 1) {
          child.style.setProperty('height', `${targetHeight}px`, 'important');
        }
        this.syncFillHeight(child, targetHeight);
      });
    },

    getBannerHeightNear(el) {
      const dialog = el.closest('div[role="dialog"]');

      if (dialog) {
        const marker = dialog.querySelector(this.bannerMarkerSelector);
        if (!marker) return null;
        const height = marker.getBoundingClientRect().height;
        const scale = dialog.getBoundingClientRect().height / dialog.offsetHeight;
        return scale > 0 ? height / scale : height;
      }

      let scope = el;
      for (let i = 0; i < 8 && scope; i++, scope = scope.parentElement) {
        const marker = scope.querySelector(this.bannerMarkerSelector);
        if (marker) {
          const height = marker.getBoundingClientRect().height;
          if (height > 0) return height;
        }
      }
      return null;
    },

    fixAvatarOffset() {
      document.querySelectorAll(this.avatarMarkerSelector).forEach((marker) => {
        let target = null;
        let el = marker;
        for (let i = 0; i < 4 && el; i++, el = el.parentElement) {
          if (el.style && el.style.position === 'absolute' && /^-?\d+(\.\d+)?px$/.test(el.style.top || '')) {
            target = el;
            break;
          }
        }
        if (!target) return;

        const bannerHeight = this.getBannerHeightNear(marker);
        if (!bannerHeight) return;

        let original = this.avatarOriginalTop.get(target);
        if (original === undefined) {
          original = parseFloat(target.style.top);
          this.avatarOriginalTop.set(target, original);
        }
        const delta = bannerHeight - this.originalBannerHeight;
        target.style.setProperty('top', (original + delta) + 'px', 'important');
      });
    },
  };

  // ==================== I18N ====================
  const I18N = {
    defaultLocale: 'en',
    locales: ['en', 'ja'],

    strings: {
      en: {
        fontSizeLabel: 'Font size',
        sectionTitle: 'Highlight color',
        videoExpand: 'Enter in-page fullscreen',
        videoCollapse: 'Exit in-page fullscreen',
        presets: {
          default: 'Default', yellow: 'Yellow', magenta: 'Magenta',
          purple: 'Purple', orange: 'Orange', green: 'Green',
        },
      },
      ja: {
        fontSizeLabel: 'フォントサイズ',
        sectionTitle: 'ハイライトカラー',
        videoExpand: 'ブラウザ内フルスクリーン',
        videoCollapse: 'ブラウザ内フルスクリーンを解除',
        presets: {
          default: 'デフォルト', yellow: 'イエロー', magenta: 'マゼンタ',
          purple: 'パープル', orange: 'オレンジ', green: 'グリーン',
        },
      },
    },

    detect() {
      const lang = (document.documentElement.lang || '').toLowerCase();
      return this.locales.find((l) => lang.startsWith(l)) || this.defaultLocale;
    },

    t(locale) {
      return this.strings[locale] || this.strings[this.defaultLocale];
    },
  };

  // ==================== HighlightColor ====================

  const HighlightColor = {
    storageKey: 'bskyHighlightColorHex',
    styleId: 'bsky-highlight-color-override',
    uiId: 'bsky-highlight-color-section',
    trayId: 'bsky-highlight-color-tray',
    indicatorId: 'bsky-highlight-color-indicator',
    logoExemptAttr: 'data-hl-logo-exempt',
    defaultHex: '#006AFF',
    lastHex: undefined,
    injectedLocale: null,

    paletteIcon: {
      viewBox: '0 0 512 512',
      path: 'M512 256c0 .9 0 1.8 0 2.7c-.4 36.5-33.6 61.3-70.1 61.3H344c-26.5 0-48 21.5-48 48c0 3.4 .4 6.7 1 9.9c2.1 10.2 6.5 20 10.8 29.9c6.1 13.8 12.1 27.5 12.1 42c0 31.8-21.6 60.7-53.4 62c-3.5 .1-7 .2-10.6 .2C114.6 512 0 397.4 0 256S114.6 0 256 0S512 114.6 512 256zM128 288a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm0-96a32 32 0 1 0 0-64 32 32 0 1 0 0 64zM288 96a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm96 96a32 32 0 1 0 0-64 32 32 0 1 0 0 64z',
    },
    presets: [
      { key: 'default', hex: null },
      { key: 'yellow', hex: '#EDD921', satScale: 0.85, lightShift: 3 },
      { key: 'magenta', hex: '#E02E81', satScale: 0.74, lightShift: 3 },
      { key: 'purple', hex: '#8A34DA', satScale: 0.69, lightShift: 3 },
      { key: 'orange', hex: '#E5872E', satScale: 0.78, lightShift: 4 },
      { key: 'green', hex: '#3BAB53', satScale: 0.49, lightShift: -5 },
    ],

    shades: [
      { rgb: 'rgb(0, 106, 255)',   hex: '#006AFF', s: 100, l: 50 },
      { rgb: 'rgb(229, 240, 255)', hex: '#E5F0FF', s: 100, l: 95 },
      { rgb: 'rgb(214, 231, 255)', hex: '#D6E7FF', s: 100, l: 92 },
      { rgb: 'rgb(15, 115, 255)',  hex: '#0F73FF', s: 100, l: 53 },
      { rgb: 'rgb(25, 118, 210)',  hex: '#1976D2', s: 79,  l: 46 },
      { rgb: 'rgb(6, 97, 224)',    hex: '#0661E0', s: 95,  l: 45 },
      { rgb: 'rgb(10, 82, 184)',   hex: '#0A52B8', s: 90,  l: 38 },
      { rgb: 'rgb(77, 151, 255)',  hex: '#4D97FF', s: 100, l: 65 },
      { rgb: 'rgb(128, 181, 255)', hex: '#80B5FF', s: 100, l: 75 },
      { rgb: 'rgb(18, 41, 73)',    hex: '#122949', s: 60,  l: 18 },
      { rgb: 'rgb(18, 33, 54)',    hex: '#122136', s: 50,  l: 14 },
      { rgb: 'rgb(18, 52, 100)',   hex: '#123464', s: 69,  l: 23 },
      { rgb: 'rgb(66, 145, 255)',  hex: '#4291FF', s: 100, l: 63 },
      { rgb: 'rgb(14, 68, 144)',   hex: '#0E4490', s: 82,  l: 31 },
      { rgb: 'rgb(0, 30, 71)',     hex: '#001E47', s: 100, l: 14 },
    ],

    findFontSizeHeading(locale) {
      const tried = [locale, ...I18N.locales.filter((l) => l !== locale)];
      for (const l of tried) {
        const el = Utils.findByExactText(I18N.t(l).fontSizeLabel);
        if (el) return el;
      }
      return null;
    },

    getAppearanceRefs(locale) {
      const fontSizeHeading = this.findFontSizeHeading(locale);
      if (fontSizeHeading) {
        const headingRow = fontSizeHeading.parentElement;
        const icon = headingRow ? [...headingRow.children].find((c) => c !== fontSizeHeading) : null;
        const itemWrapper = headingRow ? headingRow.parentElement : null;
        const controlRow = itemWrapper ? [...itemWrapper.children].find((c) => c !== headingRow) : null;
        const toggleBox = controlRow ? controlRow.firstElementChild : null;
        const indicator = toggleBox ? toggleBox.children[0] : null;
        const itemsContainer = itemWrapper ? itemWrapper.parentElement : null;
        if (!itemsContainer) return null;
        return { heading: fontSizeHeading, headingRow, icon, controlRow, toggleBox, indicator, itemsContainer };
      }

      const fontSizeGroup = [...document.querySelectorAll('[role="radiogroup"]')].reverse().find((group) => {
        const radios = [...group.querySelectorAll('[role="radio"]')];
        return radios.length === 3 && radios.every((radio) => radio.tagName === 'DIV');
      });
      if (!fontSizeGroup) return null;

      const controlRow = fontSizeGroup.parentElement;
      const itemWrapper = controlRow ? controlRow.parentElement : null;
      const headingRow = itemWrapper ? [...itemWrapper.children].find((c) => c !== controlRow) : null;
      const heading = headingRow ? headingRow.lastElementChild : null;
      const icon = headingRow ? headingRow.firstElementChild : null;
      const toggleBox = controlRow ? controlRow.firstElementChild : null;
      const indicator = toggleBox ? toggleBox.children[0] : null;
      const itemsContainer = itemWrapper ? itemWrapper.parentElement : null;
      if (!itemsContainer) return null;

      return { heading, headingRow, icon, controlRow, toggleBox, indicator, itemsContainer };
    },

    propSelector(prop, matchStr) {
      if (prop === 'color') {
        return `[style^="${matchStr}"], [style*="; ${matchStr}"]`;
      }
      return `[style*="${matchStr}"]`;
    },

    markLogoExempt() {
      if (!localStorage.getItem(this.storageKey)) return;
      document.querySelectorAll('svg[viewBox="0 0 64 57"] path:not([data-hl-logo-exempt])').forEach((path) => {
        path.setAttribute(this.logoExemptAttr, 'true');
      });
    },

    apply() {
      const hex = localStorage.getItem(this.storageKey);
      if (hex === this.lastHex) return;
      this.lastHex = hex;

      let styleEl = document.getElementById(this.styleId);
      if (!hex) {
        if (styleEl) styleEl.remove();
        return;
      }
      const hue = Utils.hexToHue(hex);
      if (hue === null) return;

      const preset = this.presets.find((p) => p.hex === hex);
      const satScale = preset && preset.satScale != null ? preset.satScale : 1;
      const lightShift = preset && preset.lightShift != null ? preset.lightShift : 0;

      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = this.styleId;
        document.head.appendChild(styleEl);
      }
      const rules = [];
      const accentS = Math.max(0, Math.min(100, Math.round(100 * satScale)));
      const accentL = Math.max(0, Math.min(100, 50 + lightShift));
      const accent = `hsl(${hue} ${accentS}% ${accentL}%)`;
      for (const shade of this.shades) {
        const s = Math.max(0, Math.min(100, Math.round(shade.s * satScale)));
        const l = Math.max(0, Math.min(100, Math.round(shade.l + lightShift)));
        const hsl = `hsl(${hue} ${s}% ${l}%)`;
        for (const prop of [
          'color', 'background-color', 'border-color',
          'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
          'text-decoration-color', 'outline-color',
        ]) {
          rules.push(`${this.propSelector(prop, `${prop}: ${shade.rgb}`)} { ${prop}: ${hsl} !important; }`);
        }
        rules.push(`[style*="fill: ${shade.rgb}"]:not([${this.logoExemptAttr}]) { fill: ${hsl} !important; }`);
        rules.push(`[fill="${shade.hex}" i]:not([${this.logoExemptAttr}]) { fill: ${hsl} !important; }`);
        rules.push(`[style*="stroke: ${shade.rgb}"] { stroke: ${hsl} !important; }`);
        rules.push(`[stroke="${shade.hex}" i] { stroke: ${hsl} !important; }`);
      }
      rules.push(`[contenteditable="true"] .autolink, [contenteditable="true"] .mention { color: ${accent} !important; }`);
      styleEl.textContent = rules.join('\n');
    },

    buildSection(refs, locale) {
      const strings = I18N.t(locale);
      const section = document.createElement('div');
      section.id = this.uiId;
      section.style.cssText = 'display: flex; flex-direction: column;';

      const headerRow = document.createElement('div');
      headerRow.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 8px 20px 2px; box-sizing: border-box;';
      if (refs.headingRow) {
        const cs = getComputedStyle(refs.headingRow);
        headerRow.style.gap = cs.gap;
        headerRow.style.padding = cs.padding;
        headerRow.style.minHeight = cs.minHeight;
      }

      const iconBox = document.createElement('div');
      iconBox.style.cssText = 'display: flex; align-items: center; justify-content: center;';
      const iconSize = refs.icon ? refs.icon.getBoundingClientRect().width : 24;
      iconBox.style.width = iconSize + 'px';
      iconBox.style.height = iconSize + 'px';
      const iconEl = Utils.createIcon(this.paletteIcon);
      iconEl.style.width = Math.round(iconSize * 0.8) + 'px';
      iconEl.style.height = Math.round(iconSize * 0.8) + 'px';
      iconEl.style.fill = 'currentColor';
      iconBox.style.color = refs.icon ? getComputedStyle(refs.icon).color : 'inherit';
      iconBox.appendChild(iconEl);

      const title = document.createElement('span');
      title.textContent = strings.sectionTitle;
      Utils.copyTextStyle(title, refs.heading);
      headerRow.append(iconBox, title);

      const controlRow = document.createElement('div');
      controlRow.style.cssText = 'display: flex; align-items: center; gap: 10px; padding: 2px 20px 8px; box-sizing: border-box;';
      if (refs.controlRow) {
        const cs = getComputedStyle(refs.controlRow);
        controlRow.style.padding = cs.padding;
        controlRow.style.minHeight = cs.minHeight;
      }

      const swatchTray = document.createElement('div');
      swatchTray.id = this.trayId;
      swatchTray.style.cssText = 'display: flex; align-items: center; width: 100%; padding: 4px; border-radius: 14px;';
      if (refs.toggleBox) {
        const cs = getComputedStyle(refs.toggleBox);
        swatchTray.style.padding = cs.padding;
        swatchTray.style.borderRadius = cs.borderRadius;
        swatchTray.style.backgroundColor = cs.backgroundColor;
      }

      const swatchRow = document.createElement('div');
      swatchRow.style.cssText = 'position: relative; display: flex; align-items: center; justify-content: space-between; width: 100%;';
      swatchRow.setAttribute('role', 'radiogroup');
      swatchRow.setAttribute('aria-label', strings.sectionTitle);

      const indicatorSize = refs.indicator ? refs.indicator.getBoundingClientRect().height : 40;
      let indicatorBg = 'rgb(21, 29, 40)';
      let indicatorRadius = '10px';
      let indicatorShadow = 'none';
      let indicatorTransition = 'transform 0.1s cubic-bezier(0.17, 0.73, 0.14, 1)';
      if (refs.indicator) {
        const cs = getComputedStyle(refs.indicator);
        indicatorBg = cs.backgroundColor;
        indicatorRadius = cs.borderRadius;
        indicatorShadow = cs.boxShadow;
        if (cs.transitionDuration !== '0s') indicatorTransition = cs.transition;
      }

      const indicatorEl = document.createElement('div');
      indicatorEl.id = this.indicatorId;
      indicatorEl.style.cssText =
        `position: absolute; top: 0; left: 0; width: ${indicatorSize}px; height: ${indicatorSize}px; ` +
        `border-radius: ${indicatorRadius}; background-color: ${indicatorBg}; box-shadow: ${indicatorShadow}; ` +
        `transition: ${indicatorTransition}; pointer-events: none;`;
      swatchRow.appendChild(indicatorEl);

      const cells = [];

      const updateSelection = () => {
        const current = localStorage.getItem(this.storageKey);
        cells.forEach(({ cell, marker, preset }) => {
          const isSelected = preset.hex === current || (preset.hex === null && current === null);
          marker.style.display = isSelected ? 'flex' : 'none';
          cell.setAttribute('aria-checked', String(isSelected));
        });
      };

      this.presets.forEach((preset) => {
        const swatchHex = preset.hex || this.defaultHex;
        const label = strings.presets[preset.key] || preset.key;

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.title = label;
        cell.setAttribute('role', 'radio');
        cell.setAttribute('aria-label', label);
        cell.style.cssText =
          `position: relative; z-index: 1; width: ${indicatorSize}px; height: ${indicatorSize}px; border: none; ` +
          `cursor: pointer; padding: 0; display: flex; align-items: center; justify-content: center; background: transparent;`;

        const swatch = document.createElement('div');
        swatch.style.cssText =
          `width: 32px; height: 32px; border-radius: 50%; ` +
          `display: flex; align-items: center; justify-content: center; background: ${swatchHex};`;

        const markerColor = Utils.hexLuminance(swatchHex) > 0.6 ? '#000' : '#fff';
        const marker = document.createElement('span');
        marker.style.cssText =
          `width: 12px; height: 12px; display: none; border-radius: 50%; background: ${markerColor};`;
        swatch.appendChild(marker);
        cell.appendChild(swatch);

        cell.addEventListener('click', () => {
          if (preset.hex === null) {
            localStorage.removeItem(this.storageKey);
          } else {
            localStorage.setItem(this.storageKey, preset.hex);
          }
          this.apply();
          updateSelection();
        });

        swatchRow.appendChild(cell);
        cells.push({ cell, marker, preset });
      });
      updateSelection();

      swatchTray.appendChild(swatchRow);
      controlRow.append(swatchTray);
      section.append(headerRow, controlRow);
      return section;
    },

    injectUI() {
      const locale = I18N.detect();
      const existing = document.getElementById(this.uiId);
      if (existing) {
        if (this.injectedLocale === locale) return;
      }
      if (location.pathname !== '/settings/appearance') return;

      const refs = this.getAppearanceRefs(locale);
      if (!refs) return;

      if (existing) existing.remove();
      refs.itemsContainer.appendChild(this.buildSection(refs, locale));
      this.injectedLocale = locale;
    },

    syncIndicator() {
      const indicatorEl = document.getElementById(this.indicatorId);
      if (!indicatorEl) return;

      const refs = this.getAppearanceRefs(I18N.detect());
      if (!refs) return;
      const { toggleBox, indicator } = refs;
      if (!toggleBox || !indicator) return;

      const tray = document.getElementById(this.trayId);
      if (tray) {
        const trayCs = getComputedStyle(toggleBox);
        tray.style.padding = trayCs.padding;
        tray.style.borderRadius = trayCs.borderRadius;
        tray.style.backgroundColor = trayCs.backgroundColor;
      }

      const indicatorCs = getComputedStyle(indicator);
      const indicatorSize = indicator.getBoundingClientRect().height || 40;
      indicatorEl.style.width = indicatorSize + 'px';
      indicatorEl.style.height = indicatorSize + 'px';
      indicatorEl.style.borderRadius = indicatorCs.borderRadius;
      indicatorEl.style.backgroundColor = indicatorCs.backgroundColor;
      indicatorEl.style.boxShadow = indicatorCs.boxShadow;

      const swatchRow = indicatorEl.parentElement;
      if (!swatchRow) return;
      swatchRow.querySelectorAll('button').forEach((cell) => {
        cell.style.width = indicatorSize + 'px';
        cell.style.height = indicatorSize + 'px';
      });

      const selectedCell = swatchRow.querySelector('button[role="radio"][aria-checked="true"]');
      if (!selectedCell) return;
      const target = `translate(${selectedCell.offsetLeft}px, ${selectedCell.offsetTop}px)`;
      if (!indicatorEl.dataset.hlPositioned) {
        const prevTransition = indicatorEl.style.transition;
        indicatorEl.style.transition = 'none';
        indicatorEl.style.transform = target;
        void indicatorEl.offsetHeight;
        indicatorEl.style.transition = prevTransition;
        indicatorEl.dataset.hlPositioned = 'true';
      } else {
        indicatorEl.style.transform = target;
      }
    },

    tick() {
      this.markLogoExempt();
      this.apply();
      this.injectUI();
      this.syncIndicator();
    },
  };

  const ImagePreviewZoom = {
    image: null,
    viewport: null,
    events: null,
    scale: 1,
    x: 0,
    y: 0,
    drag: null,

    init() {
      const style = document.createElement('style');
      style.textContent = `
        [role="dialog"]:has(img[data-bsky-image-zoom]) { overflow: hidden; }
        img[data-bsky-image-zoom] {
          transform: translate(var(--bsky-zoom-x), var(--bsky-zoom-y)) scale(var(--bsky-zoom-scale));
          transform-origin: center;
        }
        img[data-bsky-image-zoom="zoomed"] { cursor: grab; user-select: none; }
        img[data-bsky-image-zoom="dragging"] { cursor: grabbing; user-select: none; }
      `;
      document.head.appendChild(style);
      window.addEventListener('resize', () => this.reset());
    },

    sync() {
      const dialog = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].find(
        (element) => element.style.position === 'absolute' && element.style.inset === '0px'
      );
      const image = dialog?.querySelector('img') || null;
      if (image === this.image) return;
      this.detach();
      if (!image) return;

      this.image = image;
      this.viewport = image.closest('[data-expoimage]') || dialog;
      this.events = new AbortController();
      const options = { capture: true, passive: false, signal: this.events.signal };
      for (const [type, handler] of [
        ['wheel', this.onWheel],
        ['pointerdown', this.onPointerDown],
        ['pointermove', this.onPointerMove],
        ['pointerup', this.endDrag],
        ['pointercancel', this.endDrag],
        ['lostpointercapture', this.endDrag],
        ['click', this.onClick],
        ['dragstart', this.onDragStart],
      ]) {
        dialog.addEventListener(type, handler.bind(this), options);
      }
      image.addEventListener('load', () => this.reset(), { signal: this.events.signal });
      this.reset();
    },

    detach() {
      this.endDrag();
      this.events?.abort();
      if (this.image) {
        this.image.removeAttribute('data-bsky-image-zoom');
        for (const property of ['--bsky-zoom-x', '--bsky-zoom-y', '--bsky-zoom-scale']) {
          this.image.style.removeProperty(property);
        }
      }
      this.image = null;
      this.viewport = null;
      this.events = null;
    },

    reset() {
      this.endDrag();
      this.scale = 1;
      this.x = 0;
      this.y = 0;
      if (this.image) this.render();
    },

    render() {
      const image = this.image;
      const viewport = this.viewport.getBoundingClientRect();
      const fit = image.naturalWidth > 0 && image.naturalHeight > 0 && getComputedStyle(image).objectFit === 'contain'
        ? Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight)
        : null;
      const width = fit === null ? image.clientWidth : image.naturalWidth * fit;
      const height = fit === null ? image.clientHeight : image.naturalHeight * fit;
      const maxX = Math.max(0, (width * this.scale - viewport.width) / 2);
      const maxY = Math.max(0, (height * this.scale - viewport.height) / 2);
      this.x = this.scale === 1 ? 0 : Math.max(-maxX, Math.min(maxX, this.x));
      this.y = this.scale === 1 ? 0 : Math.max(-maxY, Math.min(maxY, this.y));
      image.style.setProperty('--bsky-zoom-x', `${this.x}px`);
      image.style.setProperty('--bsky-zoom-y', `${this.y}px`);
      image.style.setProperty('--bsky-zoom-scale', this.scale);
      image.dataset.bskyImageZoom = this.drag ? 'dragging' : this.scale > 1 ? 'zoomed' : 'idle';
    },

    onWheel(event) {
      if (event.target !== this.image || event.ctrlKey || event.metaKey || !event.deltaY) return;
      if (!this.image.naturalWidth || !this.image.naturalHeight) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientHeight : 1;
      const delta = Math.max(-100, Math.min(100, event.deltaY * unit));
      let scale = Math.max(1, Math.min(8, this.scale * Math.exp(-delta * 0.002)));
      if (scale < 1.01) scale = 1;
      const ratio = scale / this.scale;
      const rect = this.image.getBoundingClientRect();
      const pointerX = event.clientX - (rect.left + rect.width / 2 - this.x);
      const pointerY = event.clientY - (rect.top + rect.height / 2 - this.y);
      this.x = pointerX - (pointerX - this.x) * ratio;
      this.y = pointerY - (pointerY - this.y) * ratio;
      this.scale = scale;
      this.render();
    },

    onPointerDown(event) {
      if (event.target !== this.image || event.pointerType !== 'mouse' || event.button !== 0 || this.scale === 1) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: this.x, y: this.y };
      this.image.setPointerCapture(event.pointerId);
      this.render();
    },

    onPointerMove(event) {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.x = this.drag.x + event.clientX - this.drag.startX;
      this.y = this.drag.y + event.clientY - this.drag.startY;
      this.render();
    },

    endDrag(event) {
      if (!this.drag || (event && event.pointerId !== this.drag.pointerId)) return;
      const { pointerId } = this.drag;
      this.drag = null;
      if (this.image.hasPointerCapture(pointerId)) this.image.releasePointerCapture(pointerId);
      this.render();
    },

    onClick(event) {
      if (event.target !== this.image || this.scale === 1) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },

    onDragStart(event) {
      if (event.target === this.image && this.scale > 1) event.preventDefault();
    },
  };

  const VideoPageFullscreen = {
    players: new WeakMap(),
    active: null,
    icon: {
      viewBox: '0 0 24 24',
      path: 'M3 4h18v16H3V4Zm2 2v12h14V6H5Zm2 2h10v8H7V8Z',
    },

    init() {
      const style = document.createElement('style');
      style.textContent = `
        html[data-bsky-video-scroll-lock] body { overflow: hidden !important; }
        [data-bsky-video-fullscreen]:popover-open {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100dvh !important;
          max-width: none !important;
          max-height: none !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          border-radius: 0 !important;
          background: #000 !important;
          box-sizing: border-box;
        }
        [data-bsky-video-expand] { color: #fff; cursor: pointer; }
        [data-bsky-video-expand] svg { width: 20px; height: 20px; fill: currentColor; }
        [data-bsky-video-expand]:hover, [data-bsky-video-expand][aria-pressed="true"] { background-color: rgb(255 255 255 / 20%); }
        [data-bsky-video-expand]:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        :fullscreen [data-bsky-video-expand] { display: none !important; }
      `;
      document.head.appendChild(style);
      document.addEventListener('keydown', (event) => this.onKeyDown(event), true);
      document.addEventListener('fullscreenchange', () => {
        if (document.fullscreenElement) this.exit(false);
      });
      window.addEventListener('popstate', () => this.exit(false));
      window.addEventListener('pagehide', () => this.exit(false));
    },

    sync() {
      if (this.active && (!this.active.entry.video.isConnected || this.active.href !== location.href)) {
        this.exit(false);
      }
      document.querySelectorAll('figure > video').forEach((video) => {
        const container = video.parentElement.parentElement;
        const row = container.querySelector('[data-testid="scrubber"]')?.nextElementSibling;
        const fullscreen = row?.lastElementChild;
        if (!(fullscreen instanceof HTMLButtonElement)) return;

        let entry = this.players.get(container);
        if (entry && entry.button.parentElement === row && entry.fullscreen === fullscreen) {
          this.updateButton(entry);
          return;
        }
        if (entry) {
          if (this.active?.entry === entry) this.exit(false);
          entry.events.abort();
          entry.button.remove();
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = fullscreen.className;
        button.style.cssText = fullscreen.style.cssText;
        button.setAttribute('data-bsky-video-expand', '');
        button.appendChild(Utils.createIcon(this.icon));
        entry = { container, video, button, fullscreen, events: new AbortController() };
        const { signal } = entry.events;
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (this.active?.entry === entry) this.exit();
          else this.enter(entry);
        }, { signal });
        fullscreen.addEventListener('click', () => {
          if (this.active?.entry === entry) this.exit(false);
        }, { capture: true, signal });
        container.addEventListener('toggle', (event) => {
          if (event.target === container && event.newState === 'closed' && this.active?.entry === entry) {
            this.exit(false);
          }
        }, { signal });
        row.insertBefore(button, fullscreen);
        this.players.set(container, entry);
        this.updateButton(entry);
      });
    },

    updateButton(entry) {
      const expanded = this.active?.entry === entry;
      const strings = I18N.t(I18N.detect());
      const label = expanded ? strings.videoCollapse : strings.videoExpand;
      entry.button.setAttribute('aria-label', label);
      entry.button.setAttribute('aria-pressed', String(expanded));
      entry.button.title = label;
    },

    enter(entry) {
      if (document.fullscreenElement || !entry.container.isConnected) return;
      this.exit(false);
      const { container, button } = entry;
      this.active = { entry, popover: container.getAttribute('popover'), href: location.href };
      container.setAttribute('data-bsky-video-fullscreen', '');
      container.setAttribute('popover', 'manual');
      document.documentElement.setAttribute('data-bsky-video-scroll-lock', '');
      try {
        container.showPopover();
      } catch (error) {
        this.exit(false);
        throw error;
      }
      this.updateButton(entry);
      button.focus({ preventScroll: true });
    },

    exit(restoreFocus = true) {
      if (!this.active) return;
      const { entry, popover } = this.active;
      const { container, button } = entry;
      this.active = null;
      if (container.matches(':popover-open')) container.hidePopover();
      if (popover === null) container.removeAttribute('popover');
      else container.setAttribute('popover', popover);
      container.removeAttribute('data-bsky-video-fullscreen');
      document.documentElement.removeAttribute('data-bsky-video-scroll-lock');
      this.updateButton(entry);
      if (restoreFocus && button.isConnected) button.focus({ preventScroll: true });
    },

    onKeyDown(event) {
      if (!this.active) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.exit();
      } else if (event.key === 'Tab') {
        const controls = [...this.active.entry.container.querySelectorAll('button:not([disabled]), [tabindex="0"]')]
          .filter((element) => element.getClientRects().length > 0);
        if (!controls.length) return;
        event.preventDefault();
        event.stopPropagation();
        const index = controls.indexOf(document.activeElement);
        const next = (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
        controls[next].focus({ preventScroll: true });
      }
    },
  };

  let lastDialog = null;
  let tickScheduled = false;

  function scheduleTick() {
    if (tickScheduled) return;
    tickScheduled = true;
    requestAnimationFrame(() => {
      tickScheduled = false;
      tick();
    });
  }

  function tick() {
    const hasBanner = document.querySelector(HeaderLayout.bannerMarkerSelector);
    if (hasBanner) {
      HeaderLayout.fixBannerRatio();
      HeaderLayout.fixAvatarOffset();
    }
    HighlightColor.tick();
    ImagePreviewZoom.sync();
    VideoPageFullscreen.sync();

    const dialog = document.querySelector(ProfileModal.dialogSelector);
    if (dialog !== lastDialog) {
      lastDialog = dialog;
      if (dialog) {
        setTimeout(() => {
          if (document.querySelector(HeaderLayout.bannerMarkerSelector)) {
            HeaderLayout.fixBannerRatio();
            HeaderLayout.fixAvatarOffset();
          }
          ProfileModal.fitTextarea();
        }, 400);
      }
    }
    ProfileModal.fitTextarea();
  }

  ProfileModal.injectStyle();
  ImagePreviewZoom.init();
  VideoPageFullscreen.init();
  tick();

  const observer = new MutationObserver(scheduleTick);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('resize', scheduleTick);
  window.addEventListener('load', scheduleTick, true);
})();
