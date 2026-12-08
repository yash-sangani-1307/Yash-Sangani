/* New Featured Product: gallery, variant pricing, offers copy, Add to Cart & Buy Now */

(function () {
  function cartRoute(path) {
    const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    return root + path;
  }

  function formatMoney(cents, formatStr) {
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

  class LhFeaturedProduct {
    constructor(section) {
      this.section = section;
      const dataEl = section.querySelector('[data-lh-fp-data]');
      if (!dataEl) return;

      try {
        this.data = JSON.parse(dataEl.textContent);
      } catch (e) {
        return;
      }

      this.moneyFormat = section.dataset.moneyFormat || '${{amount}}';
      const initial =
        this.data.variants.find((v) => v.id === this.data.selectedId) || this.data.variants[0];
      this.selected = initial ? initial.options.slice() : [];
      this.qty = 1;
      this.slideIndex = 0;

      this.els = {
        slides: Array.from(section.querySelectorAll('[data-lh-fp-slide]')),
        thumbs: Array.from(section.querySelectorAll('[data-lh-fp-thumb]')),
        dots: Array.from(section.querySelectorAll('[data-lh-fp-dot]')),
        price: section.querySelector('[data-lh-fp-price]'),
        compare: section.querySelector('[data-lh-fp-compare]'),
        save: section.querySelector('[data-lh-fp-save]'),
        qtyDec: section.querySelector('[data-lh-fp-qty-dec]'),
        qtyVal: section.querySelector('[data-lh-fp-qty-val]'),
        error: section.querySelector('[data-lh-fp-error]'),
        add: section.querySelector('[data-lh-fp-add]'),
        addLabel: section.querySelector('[data-lh-fp-add-label]'),
        buyNow: section.querySelector('[data-lh-fp-buy-now]'),
        offers: Array.from(section.querySelectorAll('[data-lh-fp-offer]'))
      };

      this.defaultAddLabel = this.els.addLabel ? this.els.addLabel.textContent.trim() : 'ADD TO CART';

      section.addEventListener('click', (event) => {
        if (event.target.closest('[data-lh-fp-prev]')) {
          this.goToSlide(this.slideIndex - 1);
          return;
        }
        if (event.target.closest('[data-lh-fp-next]')) {
          this.goToSlide(this.slideIndex + 1);
          return;
        }
        const thumb = event.target.closest('[data-lh-fp-thumb], [data-lh-fp-dot]');
        if (thumb) {
          if (this.suppressThumbClick) {
            this.suppressThumbClick = false;
            return;
          }
          this.goToSlide(Number(thumb.dataset.index) || 0);
          return;
        }

        const optBtn = event.target.closest('[data-lh-fp-option]');
        if (optBtn) {
          this.selectOption(Number(optBtn.dataset.index), optBtn.dataset.value);
          return;
        }

        if (event.target.closest('[data-lh-fp-qty-dec]')) {
          this.setQty(this.qty - 1);
          return;
        }
        if (event.target.closest('[data-lh-fp-qty-inc]')) {
          this.setQty(this.qty + 1);
          return;
        }

        const copyBtn = event.target.closest('[data-lh-fp-copy]');
        if (copyBtn) {
          this.copyCode(copyBtn, copyBtn.dataset.lhFpCopy);
          return;
        }

        if (event.target.closest('[data-lh-fp-add]')) {
          this.addToCart(false);
          return;
        }
        if (event.target.closest('[data-lh-fp-buy-now]')) {
          this.addToCart(true);
        }
      });

      this.bindSwipe();
      this.bindThumbDrag();
    }

    bindThumbDrag() {
      const thumbs = this.section.querySelector('.lh-fp__thumbs');
      if (!thumbs) return;
      let isDown = false;
      let startX = 0;
      let startScroll = 0;
      let moved = false;

      thumbs.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        isDown = true;
        moved = false;
        startX = e.clientX;
        startScroll = thumbs.scrollLeft;
        thumbs.classList.add('is-dragging');
      });

      window.addEventListener('pointermove', (e) => {
        if (!isDown) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        if (moved) thumbs.scrollLeft = startScroll - dx;
      });

      const end = () => {
        if (!isDown) return;
        isDown = false;
        thumbs.classList.remove('is-dragging');
        if (moved) {
          this.suppressThumbClick = true;
          setTimeout(() => { this.suppressThumbClick = false; }, 50);
        }
      };

      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    }

    bindSwipe() {
      const container = this.section.querySelector('[data-lh-fp-slides]');
      if (!container || this.els.slides.length < 2) return;
      let startX = 0;
      container.addEventListener('touchstart', (e) => {
        startX = e.changedTouches[0].clientX;
      }, { passive: true });
      container.addEventListener('touchend', (e) => {
        const diff = e.changedTouches[0].clientX - startX;
        if (Math.abs(diff) > 40) {
          this.goToSlide(diff < 0 ? this.slideIndex + 1 : this.slideIndex - 1);
        }
      }, { passive: true });
    }

    goToSlide(index) {
      const total = this.els.slides.length;
      if (!total) return;
      this.slideIndex = ((index % total) + total) % total;

      this.els.slides.forEach((el, i) => el.classList.toggle('is-active', i === this.slideIndex));
      this.els.thumbs.forEach((el, i) => {
        const active = i === this.slideIndex;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-selected', String(active));
        if (active && el.scrollIntoView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      });
      this.els.dots.forEach((el, i) => el.classList.toggle('is-active', i === this.slideIndex));
    }

    setQty(next) {
      this.qty = Math.max(1, next);
      if (this.els.qtyVal) {
        this.els.qtyVal.textContent = this.qty < 10 ? '0' + this.qty : String(this.qty);
      }
      if (this.els.qtyDec) {
        this.els.qtyDec.disabled = this.qty <= 1;
      }
    }

    selectOption(index, value) {
      this.selected[index] = value;

      const group = this.section.querySelector('[data-lh-fp-option-group][data-index="' + index + '"]');
      if (group) {
        group.querySelectorAll('[data-lh-fp-option]').forEach((btn) => {
          const active = btn.dataset.value === value;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
      }

      const labelEl = this.section.querySelector('[data-lh-fp-selected-label="' + index + '"]');
      if (labelEl) labelEl.textContent = String(value).toUpperCase();

      this.updateVariant();
    }

    currentVariant() {
      return this.data.variants.find((v) => v.options.every((o, i) => o === this.selected[i])) || null;
    }

    updateVariant() {
      this.hideError();
      const variant = this.currentVariant();
      if (!variant) return;

      if (this.els.price) {
        this.els.price.textContent = formatMoney(variant.price, this.moneyFormat);
      }

      const hasCompare = variant.compare_at_price > variant.price;
      if (this.els.compare) {
        this.els.compare.hidden = !hasCompare;
        if (hasCompare) {
          this.els.compare.textContent = formatMoney(variant.compare_at_price, this.moneyFormat);
        }
      }
      if (this.els.save) {
        this.els.save.hidden = !hasCompare;
        if (hasCompare) {
          const pct = Math.round(((variant.compare_at_price - variant.price) * 100) / variant.compare_at_price);
          this.els.save.textContent = 'SAVE ' + pct + '%';
        }
      }

      this.els.offers.forEach((offer) => {
        const discount = Number(offer.dataset.discount) || 0;
        const discounted = Math.round((variant.price * (100 - discount)) / 100);
        const priceEl = offer.querySelector('[data-lh-fp-offer-price]');
        if (priceEl) priceEl.textContent = formatMoney(discounted, this.moneyFormat);
      });

      this.section.querySelectorAll('.lh-fp__pill[data-lh-fp-option]').forEach((btn) => {
        const optIndex = Number(btn.dataset.index);
        const optVal = btn.dataset.value;
        const match = this.data.variants.find((v) =>
          v.options.every((o, i) => (i === optIndex ? o === optVal : o === this.selected[i]))
        );
        btn.disabled = !(match && match.available);

        const ribbon = btn.querySelector('[data-lh-fp-ribbon]');
        if (!ribbon) return;
        const badgeText = match && match.badge ? match.badge : '';
        ribbon.textContent = badgeText;
        ribbon.hidden = !badgeText;
      });

      if (variant.media_id) {
        const matchIndex = this.els.slides.findIndex((s) => Number(s.dataset.mediaId) === variant.media_id);
        if (matchIndex > -1) this.goToSlide(matchIndex);
      }

      const available = Boolean(variant.available);
      if (this.els.add) this.els.add.disabled = !available;
      if (this.els.buyNow) this.els.buyNow.disabled = !available;
      if (this.els.addLabel) {
        this.els.addLabel.textContent = available ? this.defaultAddLabel : 'Sold out';
      }
    }

    copyCode(btn, code) {
      if (!code) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).catch(function () { });
      }
      btn.classList.add('is-copied');
      clearTimeout(btn._copiedTimer);
      btn._copiedTimer = setTimeout(() => btn.classList.remove('is-copied'), 2000);
    }

    showError(msg) {
      if (!this.els.error) return;
      this.els.error.textContent = msg;
      this.els.error.hidden = false;
    }

    hideError() {
      if (!this.els.error) return;
      this.els.error.hidden = true;
      this.els.error.textContent = '';
    }

    async addToCart(goToCheckout) {
      const variant = this.currentVariant();
      if (!variant || !variant.available) {
        this.showError('This variant is currently unavailable.');
        return;
      }

      const activeBtn = goToCheckout ? this.els.buyNow : this.els.add;
      if (activeBtn) activeBtn.classList.add('is-loading');

      try {
        const itemsToAdd = [{ id: variant.id, quantity: this.qty }];

        if (goToCheckout) {
          const optsLower = variant.options.map((o) => String(o).trim().toLowerCase());
          const isBlackM = optsLower.includes('black') && optsLower.includes('m');
          const drawerEl = document.querySelector('[data-lh-cart-drawer]');
          const autoVariantId = drawerEl ? Number(drawerEl.dataset.autoVariantId) : 0;

          if (isBlackM && autoVariantId) {
            const existingCartRes = await fetch(cartRoute('cart.js'), { headers: { Accept: 'application/json' } });
            const existingCart = existingCartRes.ok ? await existingCartRes.json() : { items: [] };
            const hasAuto = existingCart.items.some(
              (item) => item.properties && (item.properties._lh_auto_added === 'true' || item.properties['Auto-Added'])
            );
            if (!hasAuto) {
              itemsToAdd.push({ id: autoVariantId, quantity: 1, properties: { 'Auto-Added': 'Yes' } });
            }
          }
        }

        const res = await fetch(cartRoute('cart/add.js'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items: itemsToAdd })
        });
        const data = await res.json();
        if (!res.ok) {
          this.showError(data.description || data.message || 'Could not add to cart.');
          return;
        }

        if (goToCheckout) {
          window.location.href = (window.routes && window.routes.cart_url ? '/checkout' : cartRoute('checkout'));
          return;
        }

        window.dispatchEvent(new CustomEvent('lh:cart:added', { detail: data }));

        const cartRes = await fetch(cartRoute('cart.js'), { headers: { Accept: 'application/json' } });
        const cart = await cartRes.json();
        window.dispatchEvent(new CustomEvent('lh:cart:updated', { detail: cart }));

        if (document.querySelector('[data-lh-cart-drawer]')) {
          window.dispatchEvent(new CustomEvent('lh:cart:open'));
        } else {
          window.location.href = (window.routes && window.routes.cart_url) || cartRoute('cart');
        }
      } catch (e) {
        this.showError('Something went wrong. Please try again.');
      } finally {
        if (activeBtn) activeBtn.classList.remove('is-loading');
      }
    }
  }

  function init(root) {
    (root || document).querySelectorAll('[data-lh-fp]').forEach((section) => {
      if (section.dataset.lhFpReady) return;
      section.dataset.lhFpReady = 'true';
      new LhFeaturedProduct(section);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }

  document.addEventListener('shopify:section:load', (event) => init(event.target));
})();
