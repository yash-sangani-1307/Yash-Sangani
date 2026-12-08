/* Custom vanilla JS for New Announcement Bar slider mode */

(function () {
  const sliders = new WeakMap();

  function initSlider(sliderEl) {
    destroySlider(sliderEl);

    if (!sliderEl) return;

    const slides = Array.from(sliderEl.querySelectorAll('[data-ann-slide]'));
    if (slides.length <= 1) return;

    const root = sliderEl.closest('.lh-announcement');
    const intervalSec =
      Number(sliderEl.dataset.sliderInterval) ||
      Number(root && root.dataset.sliderInterval) ||
      5;
    const intervalMs = Math.max(1000, intervalSec * 1000);
    let currentIndex = 0;
    let timerId = null;

    function showSlide(nextIndex) {
      slides.forEach(function (slide, idx) {
        const active = idx === nextIndex;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      currentIndex = nextIndex;
    }

    function start() {
      stop();
      timerId = window.setInterval(function () {
        const nextIndex = (currentIndex + 1) % slides.length;
        showSlide(nextIndex);
      }, intervalMs);
    }

    function stop() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    function onMouseEnter() {
      stop();
    }

    function onMouseLeave() {
      start();
    }

    sliderEl.addEventListener('mouseenter', onMouseEnter);
    sliderEl.addEventListener('mouseleave', onMouseLeave);
    sliderEl.addEventListener('focusin', onMouseEnter);
    sliderEl.addEventListener('focusout', onMouseLeave);

    sliders.set(sliderEl, {
      cleanup: function () {
        stop();
        sliderEl.removeEventListener('mouseenter', onMouseEnter);
        sliderEl.removeEventListener('mouseleave', onMouseLeave);
        sliderEl.removeEventListener('focusin', onMouseEnter);
        sliderEl.removeEventListener('focusout', onMouseLeave);
      }
    });

    showSlide(0);
    start();
  }

  function destroySlider(sliderEl) {
    const instance = sliders.get(sliderEl);
    if (instance) {
      instance.cleanup();
      sliders.delete(sliderEl);
    }
  }

  function initAll(scope) {
    const container = scope || document;
    const sliderEls = container.querySelectorAll('.lh-announcement [data-ann-slider]');
    sliderEls.forEach(initSlider);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initAll(document);
    });
  } else {
    initAll(document);
  }

  document.addEventListener('shopify:section:load', function (event) {
    initAll(event.target);
  });

  document.addEventListener('shopify:section:unload', function (event) {
    const sliderEls = event.target.querySelectorAll('.lh-announcement [data-ann-slider]');
    sliderEls.forEach(destroySlider);
  });
})();
