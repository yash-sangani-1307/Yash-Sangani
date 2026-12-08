/* New Cart Drawer: Cart AJAX API + Black & M -> Soft Winter Jacket rule */

(function () {
  function cartRoute(path) {
    const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    return root + path;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatMoney(cents, formatStr) {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const value = (Number(cents) || 0) / 100;
    const fmt = formatStr || '${{amount}}';

    function formatWithDelimiters(number, precision, thousands, decimal) {
      const parts = number.toFixed(precision).split('.');
      const dollars = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, '$1' + thousands);
      return precision > 0 ? dollars + decimal + parts[1] : dollars;
    }

    return fmt.replace(/\{\{\s*(\w+)\s*\}\}/, function (_, token) {
      if (token === 'amount_no_decimals') return formatWithDelimiters(value, 0, ',', '.');
      if (token === 'amount_with_comma_separator') return formatWithDelimiters(value, 2, '.', ',');
      if (token === 'amount_no_decimals_with_comma_separator') return formatWithDelimiters(value, 0, '.', ',');
      return formatWithDelimiters(value, 2, ',', '.');
    });
  }

  class LhCartDrawer {
    constructor(el) {
      this.el = el;
      this.panel = el.querySelector('.lh-cd__panel');
      this.els = {
        count: el.querySelector('[data-lh-cd-count]'),
        items: el.querySelector('[data-lh-cd-items]'),
        empty: el.querySelector('[data-lh-cd-empty]'),
        footer: el.querySelector('[data-lh-cd-footer]'),
        subtotal: el.querySelector('[data-lh-cd-subtotal]')
      };

      this.moneyFormat = el.dataset.moneyFormat || '${{amount}}';
      this.autoVariantId = Number(el.dataset.autoVariantId) || 0;
      this.autoProductHandle = el.dataset.autoProductHandle || 'dark-winter-jacket';
      this.autoBadgeText = el.dataset.autoBadgeText || 'AUTO-ADDED';

      this.cart = null;
      this.syncing = false;
      this.manuallyRemovedAuto = false;
      this.lastFocus = null;
      this.onKeydown = this.onKeydown.bind(this);

      el.addEventListener('click', (event) => {
        if (event.target.closest('[data-lh-cd-close]')) {
          this.close();
          return;
        }
        const qtyBtn = event.target.closest('[data-lh-cd-qty]');
        if (qtyBtn) {
          const key = qtyBtn.dataset.key;
          const nextQty = Math.max(0, Number(qtyBtn.dataset.nextQty) || 0);
          if (qtyBtn.dataset.auto === 'true' && nextQty === 0) this.manuallyRemovedAuto = true;
          this.changeQty(key, nextQty);
          return;
        }
        const removeBtn = event.target.closest('[data-lh-cd-remove]');
        if (removeBtn) {
          if (removeBtn.dataset.auto === 'true') this.manuallyRemovedAuto = true;
          this.changeQty(removeBtn.dataset.key, 0);
        }
      });

      window.addEventListener('lh:cart:open', () => this.open());

      window.addEventListener('lh:cart:added', (event) => {
        const payload = event.detail;
        const addedItems = payload && payload.items ? payload.items : payload ? [payload] : [];
        if (addedItems.some((item) => this.isTriggerItem(item))) {
          this.manuallyRemovedAuto = false;
        }
      });

      window.addEventListener('lh:cart:updated', (event) => {
        if (event.detail && event.detail.items) {
          this.handleCartState(event.detail);
        } else {
          this.fetchAndSync();
        }
      });

      // Sync once on page load in case the cart already has items.
      this.fetchAndSync();
    }

    isAutoAddedItem(item) {
      return Boolean(
        item && item.properties && (item.properties._lh_auto_added === 'true' || item.properties['Auto-Added'])
      );
    }

    isTriggerItem(item) {
      if (!item || this.isAutoAddedItem(item)) return false;
      if (item.handle && item.handle === this.autoProductHandle) return false;
      const opts = Array.isArray(item.variant_options)
        ? item.variant_options
        : Array.isArray(item.options_with_values)
          ? item.options_with_values.map((o) => o.value)
          : [];
      const lower = opts.map((v) => String(v).trim().toLowerCase());
      return lower.includes('black') && lower.includes('m');
    }

    async fetchCart() {
      const res = await fetch(cartRoute('cart.js'), { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      return res.json();
    }

    async fetchAndSync() {
      try {
        const cart = await this.fetchCart();
        if (cart) await this.handleCartState(cart);
      } catch (e) {}
    }

    async handleCartState(cart) {
      this.render(cart);
      if (this.syncing) return;

      const hasTrigger = cart.items.some((item) => this.isTriggerItem(item));
      const autoItem = cart.items.find((item) => this.isAutoAddedItem(item));

      if (hasTrigger && !autoItem && !this.manuallyRemovedAuto && this.autoVariantId) {
        this.syncing = true;
        try {
          const res = await fetch(cartRoute('cart/add.js'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              items: [{ id: this.autoVariantId, quantity: 1, properties: { 'Auto-Added': 'Yes' } }]
            })
          });
          if (res.ok) {
            const updated = await this.fetchCart();
            if (updated) this.render(updated);
          }
        } catch (e) {} finally {
          this.syncing = false;
        }
      } else if (!hasTrigger && autoItem) {
        this.syncing = true;
        this.manuallyRemovedAuto = false;
        try {
          const res = await fetch(cartRoute('cart/change.js'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ id: autoItem.key, quantity: 0 })
          });
          if (res.ok) {
            const updated = await res.json();
            this.render(updated);
          }
        } catch (e) {} finally {
          this.syncing = false;
        }
      } else if (!hasTrigger) {
        this.manuallyRemovedAuto = false;
      }
    }

    async changeQty(key, quantity) {
      const row = this.els.items.querySelector('[data-key="' + CSS.escape(key) + '"]');
      if (row) row.classList.add('is-busy');

      try {
        const res = await fetch(cartRoute('cart/change.js'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id: key, quantity: quantity })
        });
        if (!res.ok) return;
        const cart = await res.json();
        await this.handleCartState(cart);
      } catch (e) {
        if (row) row.classList.remove('is-busy');
      }
    }

    render(cart) {
      this.cart = cart;
      this.els.count.textContent = String(cart.item_count);
      this.els.subtotal.textContent = formatMoney(cart.total_price, this.moneyFormat);

      if (typeof window.lhUpdateHeaderCartCount === 'function') {
        window.lhUpdateHeaderCartCount(cart.item_count);
      }

      if (!cart.items.length) {
        this.els.items.innerHTML = '';
        this.els.empty.hidden = false;
        this.els.footer.hidden = true;
        return;
      }

      this.els.empty.hidden = true;
      this.els.footer.hidden = false;

      const orderedItems = cart.items
        .filter((item) => !this.isAutoAddedItem(item))
        .concat(cart.items.filter((item) => this.isAutoAddedItem(item)));

      this.els.items.innerHTML = orderedItems
        .map((item) => {
          const isAuto = this.isAutoAddedItem(item);
          const img = item.featured_image && item.featured_image.url
            ? item.featured_image.url + (item.featured_image.url.includes('?') ? '&' : '?') + 'width=200'
            : '';
          const variantText =
            item.variant_title && item.variant_title !== 'Default Title' ? item.variant_title : '';
          const linePrice = formatMoney(item.final_line_price, this.moneyFormat);
          const keyAttr = escapeHtml(item.key);

          return (
            '<div class="lh-cd__item" data-key="' + keyAttr + '">' +
              '<a class="lh-cd__thumb" href="' + escapeHtml(item.url) + '">' +
                (img ? '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(item.product_title) + '" width="72" height="90" loading="lazy">' : '') +
              '</a>' +
              '<div class="lh-cd__info">' +
                (isAuto ? '<span class="lh-cd__badge">' + escapeHtml(this.autoBadgeText) + '</span>' : '') +
                '<a class="lh-cd__item-title" href="' + escapeHtml(item.url) + '">' + escapeHtml(item.product_title) + '</a>' +
                (variantText ? '<p class="lh-cd__variant">' + escapeHtml(variantText) + '</p>' : '') +
                '<div class="lh-cd__actions">' +
                  '<div class="lh-cd__qty">' +
                    '<button type="button" class="lh-cd__qty-btn" data-lh-cd-qty data-key="' + keyAttr + '" data-next-qty="' + (item.quantity - 1) + '" data-auto="' + isAuto + '" aria-label="Decrease quantity">&minus;</button>' +
                    '<span class="lh-cd__qty-val">' + item.quantity + '</span>' +
                    '<button type="button" class="lh-cd__qty-btn" data-lh-cd-qty data-key="' + keyAttr + '" data-next-qty="' + (item.quantity + 1) + '" data-auto="' + isAuto + '" aria-label="Increase quantity">+</button>' +
                  '</div>' +
                  '<button type="button" class="lh-cd__remove" data-lh-cd-remove data-key="' + keyAttr + '" data-auto="' + isAuto + '">Remove</button>' +
                '</div>' +
              '</div>' +
              '<div class="lh-cd__price">' + escapeHtml(linePrice) + '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    open() {
      clearTimeout(this.closeTimer);
      this.fetchAndSync();
      this.lastFocus = document.activeElement;
      this.el.hidden = false;
      document.documentElement.style.overflow = 'hidden';
      void this.panel.offsetWidth;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.el.classList.add('is-open');
          this.panel.focus({ preventScroll: true });
        });
      });
      document.addEventListener('keydown', this.onKeydown);
    }

    close() {
      if (this.el.hidden) return;
      clearTimeout(this.closeTimer);
      this.el.classList.remove('is-open');
      document.removeEventListener('keydown', this.onKeydown);
      document.documentElement.style.overflow = '';
      this.closeTimer = setTimeout(() => {
        this.el.hidden = true;
      }, 320);
      if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus();
    }

    onKeydown(event) {
      if (event.key === 'Escape') {
        this.close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = this.panel.querySelectorAll('button:not([disabled]), a[href]');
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
  }

  function init(root) {
    (root || document).querySelectorAll('[data-lh-cart-drawer]').forEach((el) => {
      if (el.dataset.lhCdReady) return;
      el.dataset.lhCdReady = 'true';
      new LhCartDrawer(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }

  document.addEventListener('shopify:section:load', (event) => init(event.target));
})();
