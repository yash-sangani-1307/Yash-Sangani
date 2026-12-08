/* Custom vanilla JS for New Header cart icon and live count updates */

(function () {
  function updateCartCount(count) {
    const numericCount = Math.max(0, Number(count) || 0);
    const badges = document.querySelectorAll('[data-lh-cart-count]');
    badges.forEach(function (badge) {
      badge.textContent = String(numericCount);
      badge.classList.toggle('is-empty', numericCount === 0);
    });
  }

  async function refreshCartCount() {
    try {
      const response = await fetch((window.routes && window.routes.cart_url ? window.routes.cart_url : '/cart') + '.js', {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) return;
      const cart = await response.json();
      updateCartCount(cart.item_count);
    } catch (err) {
      // Fail silently if offline or aborted
    }
  }

  function handleTriggerClick(event) {
    const trigger = event.target.closest('[data-lh-cart-trigger]');
    if (!trigger) return;

    event.preventDefault();
    window.dispatchEvent(new CustomEvent('lh:cart:open'));
  }

  document.addEventListener('click', handleTriggerClick);

  window.addEventListener('lh:cart:updated', function (event) {
    if (event.detail && typeof event.detail.item_count !== 'undefined') {
      updateCartCount(event.detail.item_count);
    } else {
      refreshCartCount();
    }
  });

  window.addEventListener('lh:cart:refresh', refreshCartCount);
  window.lhUpdateHeaderCartCount = updateCartCount;
})();
