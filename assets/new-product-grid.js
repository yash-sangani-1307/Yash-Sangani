/* New Product Grid: hotspot Quick View (vanilla JS, Cart AJAX API) */

(function () {
  const CHEVRON =
    '<svg width="12" height="8" viewBox="0 0 12 8" fill="none" aria-hidden="true"><path d="M1 1.5l5 5 5-5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function isColorOption(name) {
    const n = String(name).trim().toLowerCase();
    return n === 'color' || n === 'colour';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cartRoute(path) {
    const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    return root + path;
  }

  class LhQuickView {
    constructor(section) {
      this.section = section;
      this.modal = section.querySelector('[data-lh-qv]');
      if (!this.modal) return;

      // Move popup to <body> so no parent transform/overflow can clip the fixed overlay.
      const stale = document.getElementById(this.modal.id);
      if (stale && stale !== this.modal) stale.remove();
      document.body.appendChild(this.modal);

      this.modal.addEventListener('click', (event) => {
        if (event.target.closest('[data-lh-qv-close]')) {
          this.close();
          return;
        }
        if (!event.target.closest('[data-lh-qv-dropdown]')) {
          this.closeDropdowns();
        }
      });

      this.dialog = this.modal.querySelector('.lh-qv__dialog');
      this.handle = this.modal.querySelector('.lh-qv__handle');
      this.els = {
        image: this.modal.querySelector('[data-lh-qv-image]'),
        title: this.modal.querySelector('[data-lh-qv-title]'),
        price: this.modal.querySelector('[data-lh-qv-price]'),
        desc: this.modal.querySelector('[data-lh-qv-desc]'),
        options: this.modal.querySelector('[data-lh-qv-options]'),
        error: this.modal.querySelector('[data-lh-qv-error]'),
        add: this.modal.querySelector('[data-lh-qv-add]'),
        addLabel: this.modal.querySelector('[data-lh-qv-add-label]')
      };
      this.defaultAddLabel = this.els.addLabel.textContent;
      this.product = null;
      this.selected = [];
      this.lastFocus = null;

      this.onKeydown = this.onKeydown.bind(this);

      section.addEventListener('click', (event) => {
        const trigger = event.target.closest('[data-lh-qv-open]') || event.target.closest('.lh-pg__tile');
        if (trigger && trigger.closest('.lh-pg__tile').querySelector('[data-lh-qv-data]')) {
          event.preventDefault();
          const tile = trigger.closest('.lh-pg__tile');
          this.openFromTile(tile, tile.querySelector('[data-lh-qv-open]'));
          return;
        }
      });

      this.els.options.addEventListener('click', (event) => {
        const swatch = event.target.closest('[data-lh-qv-swatch]');
        if (swatch) {
          this.closeDropdowns();
          const index = Number(swatch.dataset.index);
          this.selected[index] = swatch.dataset.value;
          this.renderOptions();
          this.update();
          return;
        }

        const selectBtn = event.target.closest('[data-lh-qv-select]');
        if (selectBtn) {
          const wrap = selectBtn.closest('[data-lh-qv-dropdown]');
          const wasOpen = wrap.classList.contains('is-open');
          this.closeDropdowns();
          if (!wasOpen) this.openDropdown(wrap, selectBtn);
          return;
        }

        const optItem = event.target.closest('[data-lh-qv-opt]');
        if (optItem) {
          const index = Number(optItem.dataset.index);
          this.selected[index] = optItem.dataset.value || null;
          this.closeDropdowns();
          this.renderOptions();
          this.update();
          const nextBtn = this.els.options.querySelector('[data-lh-qv-select][data-index="' + index + '"]');
          if (nextBtn) nextBtn.focus();
        }
      });

      this.els.add.addEventListener('click', () => this.addToCart());
      this.bindSheetDrag();
    }

    bindSheetDrag() {
      if (!this.handle) return;
      let startY = 0;
      let deltaY = 0;
      let dragging = false;

      this.handle.addEventListener('pointerdown', (event) => {
        if (!this.modal.classList.contains('is-open') || window.innerWidth > 767) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        dragging = true;
        startY = event.clientY;
        deltaY = 0;
        this.dialog.style.transition = 'none';
        if (this.handle.setPointerCapture) {
          try {
            this.handle.setPointerCapture(event.pointerId);
          } catch (e) {}
        }
      });

      this.handle.addEventListener('pointermove', (event) => {
        if (!dragging) return;
        deltaY = Math.max(0, event.clientY - startY);
        this.dialog.style.transform = 'translateY(' + deltaY + 'px)';
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        this.dialog.style.transition = '';
        this.dialog.style.transform = '';
        if (deltaY > 80) this.close();
      };

      this.handle.addEventListener('pointerup', endDrag);
      this.handle.addEventListener('pointercancel', endDrag);
    }

    openFromTile(tile, trigger) {
      const dataEl = tile && tile.querySelector('[data-lh-qv-data]');
      if (!dataEl) return;
      try {
        this.product = JSON.parse(dataEl.textContent);
      } catch (e) {
        return;
      }

      const initial = this.product.variants.find((v) => v.id === this.product.selected) || this.product.variants[0];
      // Pre-select colour only; other options (size) must be chosen by the customer.
      this.selected = this.product.options.map((opt, i) =>
        isColorOption(opt.name) && initial ? initial.options[i] : null
      );
      // Single-value options are auto-selected.
      this.product.options.forEach((opt, i) => {
        if (opt.values.length === 1) this.selected[i] = opt.values[0].name;
      });

      this.els.title.textContent = this.product.title;
      this.els.desc.textContent = this.product.description || '';
      this.els.image.alt = this.product.title;
      this.renderOptions();
      this.update();

      clearTimeout(this.closeTimer);
      this.lastFocus = trigger || document.activeElement;
      this.dialog.style.transition = '';
      this.dialog.style.transform = '';
      this.modal.hidden = false;
      document.documentElement.style.overflow = 'hidden';
      void this.dialog.offsetWidth;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.modal.classList.add('is-open');
          this.dialog.focus({ preventScroll: true });
        });
      });
      document.addEventListener('keydown', this.onKeydown);
    }

    close() {
      if (this.modal.hidden) return;
      clearTimeout(this.closeTimer);
      this.modal.classList.remove('is-open');
      document.removeEventListener('keydown', this.onKeydown);
      document.documentElement.style.overflow = '';
      this.closeTimer = setTimeout(() => {
        this.modal.hidden = true;
      }, 300);
      if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus();
    }

    onKeydown(event) {
      if (event.key === 'Escape') {
        if (this.els.options.querySelector('[data-lh-qv-dropdown].is-open')) {
          this.closeDropdowns();
          return;
        }
        this.close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = this.dialog.querySelectorAll('button:not([disabled]), select, [href]');
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    openDropdown(wrap, btn) {
      const menu = wrap.querySelector('.lh-qv__menu');
      if (!menu) return;
      wrap.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      menu.hidden = false;
      menu.classList.remove('is-up');
      menu.style.maxHeight = '';

      const rect = btn.getBoundingClientRect();
      const dialogRect = this.dialog.getBoundingClientRect();
      const spaceBelow = Math.min(window.innerHeight, dialogRect.bottom) - rect.bottom - 8;
      const spaceAbove = rect.top - Math.max(0, dialogRect.top) - 8;
      const menuHeight = menu.scrollHeight;

      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        menu.classList.add('is-up');
        menu.style.maxHeight = Math.max(120, Math.floor(spaceAbove)) + 'px';
      } else {
        menu.style.maxHeight = Math.max(120, Math.floor(spaceBelow)) + 'px';
      }
    }

    closeDropdowns() {
      this.els.options.querySelectorAll('[data-lh-qv-dropdown].is-open').forEach((wrap) => {
        wrap.classList.remove('is-open');
        const btn = wrap.querySelector('[data-lh-qv-select]');
        const menu = wrap.querySelector('.lh-qv__menu');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (menu) menu.hidden = true;
      });
    }

    isValueAvailable(index, value) {
      return this.product.variants.some((v) => v.available && v.options[index] === value);
    }

    renderOptions() {
      const parts = this.product.options
        .map((opt, i) => {
          if (opt.values.length === 1 && opt.values[0].name === 'Default Title') return '';
          const label = '<span class="lh-qv__option-label">' + escapeHtml(opt.name) + '</span>';

          if (isColorOption(opt.name)) {
            const swatches = opt.values
              .map((val) => {
                const active = this.selected[i] === val.name;
                const color = val.swatch || val.name.toLowerCase();
                return (
                  '<button type="button" class="lh-qv__swatch' +
                  (active ? ' is-active' : '') +
                  (this.isValueAvailable(i, val.name) ? '' : ' is-unavailable') +
                  '" data-lh-qv-swatch data-index="' + i + '" data-value="' + escapeHtml(val.name) +
                  '" aria-pressed="' + active + '">' +
                  '<span class="lh-qv__dot" style="background:' + escapeHtml(color) + '"></span>' +
                  escapeHtml(val.name) +
                  '</button>'
                );
              })
              .join('');
            return '<div class="lh-qv__option">' + label + '<div class="lh-qv__swatches" role="group">' + swatches + '</div></div>';
          }

          const id = 'LhQvOpt-' + this.section.dataset.sectionId + '-' + i;
          const placeholder = 'Choose your ' + opt.name.toLowerCase();
          const currentText = this.selected[i] || placeholder;
          const items =
            '<li role="option" class="lh-qv__menu-item' + (!this.selected[i] ? ' is-active' : '') +
            '" data-lh-qv-opt data-index="' + i + '" data-value="" aria-selected="' + (!this.selected[i]) + '">' +
            escapeHtml(placeholder) + '</li>' +
            opt.values
              .map((val) => {
                const active = this.selected[i] === val.name;
                return (
                  '<li role="option" class="lh-qv__menu-item' + (active ? ' is-active' : '') +
                  '" data-lh-qv-opt data-index="' + i + '" data-value="' + escapeHtml(val.name) +
                  '" aria-selected="' + active + '">' + escapeHtml(val.name) + '</li>'
                );
              })
              .join('');
          return (
            '<div class="lh-qv__option"><span class="lh-qv__option-label" id="' + id + '-lbl">' + escapeHtml(opt.name) + '</span>' +
            '<div class="lh-qv__select-wrap" data-lh-qv-dropdown>' +
            '<button type="button" class="lh-qv__select" id="' + id + '" data-lh-qv-select data-index="' + i +
            '" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="' + id + '-lbl ' + id + '">' +
            '<span>' + escapeHtml(currentText) + '</span>' + CHEVRON + '</button>' +
            '<ul class="lh-qv__menu" role="listbox" hidden>' + items + '</ul></div></div>'
          );
        });
      // Colour options always first, then the rest (Size etc.).
      const html = parts
        .filter((p, i) => isColorOption(this.product.options[i].name))
        .concat(parts.filter((p, i) => !isColorOption(this.product.options[i].name)))
        .join('');
      this.els.options.innerHTML = html;
    }

    currentVariant() {
      if (this.selected.some((v) => !v)) return null;
      return this.product.variants.find((v) => v.options.every((o, i) => o === this.selected[i])) || null;
    }

    update() {
      this.hideError();
      const variant = this.currentVariant();
      const colorIndex = this.product.options.findIndex((o) => isColorOption(o.name));
      const preview =
        variant ||
        this.product.variants.find((v) => colorIndex > -1 && v.options[colorIndex] === this.selected[colorIndex]) ||
        this.product.variants.find((v) => v.id === this.product.selected) ||
        this.product.variants[0];

      this.els.price.textContent = preview ? preview.price : '';
      const img = (preview && preview.image) || this.product.image;
      if (img) this.els.image.src = img;

      if (variant && !variant.available) {
        this.els.add.disabled = true;
        this.els.addLabel.textContent = 'Sold out';
      } else {
        this.els.add.disabled = false;
        this.els.addLabel.textContent = this.defaultAddLabel;
      }
    }

    showError(msg) {
      this.els.error.textContent = msg;
      this.els.error.hidden = false;
    }

    hideError() {
      this.els.error.hidden = true;
      this.els.error.textContent = '';
    }

    async addToCart() {
      const missing = this.product.options.findIndex((o, i) => !this.selected[i]);
      if (missing > -1) {
        this.showError('Please choose your ' + this.product.options[missing].name.toLowerCase() + '.');
        const select = this.els.options.querySelector('[data-index="' + missing + '"]');
        if (select) select.focus();
        return;
      }
      const variant = this.currentVariant();
      if (!variant || !variant.available) {
        this.showError('This combination is unavailable.');
        return;
      }

      this.els.add.classList.add('is-loading');
      try {
        const res = await fetch(cartRoute('cart/add.js'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items: [{ id: variant.id, quantity: 1 }] })
        });
        const data = await res.json();
        if (!res.ok) {
          this.showError(data.description || data.message || 'Could not add to cart.');
          return;
        }

        window.dispatchEvent(new CustomEvent('lh:cart:added', { detail: data }));

        const cartRes = await fetch(cartRoute('cart.js'), { headers: { Accept: 'application/json' } });
        const cart = await cartRes.json();
        window.dispatchEvent(new CustomEvent('lh:cart:updated', { detail: cart }));

        this.close();

        if (document.querySelector('[data-lh-cart-drawer]')) {
          window.dispatchEvent(new CustomEvent('lh:cart:open'));
        } else {
          window.location.href = (window.routes && window.routes.cart_url) || cartRoute('cart');
        }
      } catch (e) {
        this.showError('Something went wrong. Please try again.');
      } finally {
        this.els.add.classList.remove('is-loading');
      }
    }
  }

  function init(root) {
    (root || document).querySelectorAll('[data-lh-pg]').forEach((section) => {
      if (section.dataset.lhPgReady) return;
      section.dataset.lhPgReady = 'true';
      new LhQuickView(section);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }

  document.addEventListener('shopify:section:load', (event) => init(event.target));
  document.addEventListener('shopify:section:unload', (event) => {
    const modal = document.getElementById('LhQv-' + event.detail.sectionId);
    if (modal) modal.remove();
    document.documentElement.style.overflow = '';
  });
})();
