/**
 * Mix-chess Secret Easter Egg — About & Developer page ("Trần Huy Vũ")
 */
(function (global) {
  'use strict';

  const MixAbout = {
    overlay: null,
    scroller: null,
    opened: false,
    lastFocus: null,

    initDom: function () {
      if (this.overlay) return true;
      this.overlay = document.getElementById('aboutEasterEgg');
      this.scroller = document.getElementById('aboutScroll');
      if (!this.overlay) return false;

      const self = this;
      const closeBtn = document.getElementById('btnAboutClose');
      const backBtn = document.getElementById('btnAboutBack');
      if (closeBtn) closeBtn.addEventListener('click', function () { self.close(); });
      if (backBtn) backBtn.addEventListener('click', function () { self.close(); });

      this.overlay.addEventListener('click', function (e) {
        if (e.target === self.overlay) self.close();
      });

      // Smooth in-card scrolling for table-of-contents links
      const links = this.overlay.querySelectorAll('.about-toc a[href^="#"]');
      for (let i = 0; i < links.length; i++) {
        links[i].addEventListener('click', function (e) {
          e.preventDefault();
          const target = document.getElementById(this.getAttribute('href').slice(1));
          if (target && self.scroller) {
            self.scroller.scrollTo({ top: target.offsetTop - 12, behavior: 'smooth' });
          }
        });
      }

      document.addEventListener('keydown', function (e) {
        if (self.opened && e.key === 'Escape') {
          e.preventDefault();
          self.close();
        }
      });
      return true;
    },

    isOpen: function () {
      return this.opened;
    },

    open: function () {
      if (!this.initDom()) return;
      this.lastFocus = document.activeElement;
      this.opened = true;
      this.overlay.hidden = false;
      document.body.classList.add('about-open');
      if (this.scroller) this.scroller.scrollTop = 0;
      const closeBtn = document.getElementById('btnAboutClose');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    },

    close: function () {
      if (!this.opened) return;
      this.opened = false;
      this.overlay.hidden = true;
      document.body.classList.remove('about-open');
      if (this.lastFocus && typeof this.lastFocus.focus === 'function') {
        try { this.lastFocus.focus({ preventScroll: true }); } catch (_) {}
      }
    }
  };

  global.MixAbout = MixAbout;
})(window);
