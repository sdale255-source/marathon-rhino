// ===================== ACCESSIBILITY =====================
// Makes the app usable with a screen reader (VoiceOver / TalkBack) and a
// keyboard, without changing how it looks:
//  • Pop-up windows are announced as dialogs with their title; focus moves into
//    the pop-up when it opens, stays inside it while Tab is pressed, and goes
//    back where it was when it closes. Escape closes the pop-up.
//  • Anything clickable that isn't a real button (cards, calendar days, photo
//    thumbnails…) is announced as a button and works with Enter / Space.
//  • The page that's showing is marked as the main content and its nav button
//    as the current page.
(function () {
  const NATIVE = 'button, a, input, select, textarea, label, summary, option, details';
  let modalSeq = 0;

  // ---- Clickable non-buttons -> buttons ----
  function enhanceClickables(root) {
    (root || document).querySelectorAll('[onclick]').forEach(el => {
      if (el.matches(NATIVE) || el.classList.contains('modal-overlay')) return;
      // A wrapper whose click only stops the tap reaching the backdrop isn't a button.
      if (/^\s*event\.stopPropagation\(\);?\s*$/.test(el.getAttribute('onclick') || '')) return;
      if (el.closest('[aria-hidden="true"]')) return;
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    });
  }
  // Enter / Space on a role="button" that isn't a real <button> clicks it.
  document.addEventListener('keydown', e => {
    const el = e.target;
    if (!el || el.matches && el.matches(NATIVE)) return;
    if (el.getAttribute && el.getAttribute('role') === 'button' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      el.click();
    }
  });

  // ---- Form labels ----
  // Many fields are written as <label>Date</label><input id="…">: tie each
  // label to its box so screen readers read "Date" when the box is focused.
  function linkLabels(root) {
    (root || document).querySelectorAll('label:not([for])').forEach(label => {
      if (label.querySelector('input, select, textarea')) return;   // already wraps its box
      let box = label.nextElementSibling;
      while (box && !box.matches('input, select, textarea') && !box.querySelector('input, select, textarea')) box = box.nextElementSibling;
      if (box && !box.matches('input, select, textarea')) {
        const inner = box.querySelectorAll('input, select, textarea');
        box = inner.length === 1 ? inner[0] : null;   // a group of boxes is labelled separately
      }
      if (box && box.id && !box.hasAttribute('aria-label') && !box.hasAttribute('aria-labelledby')) label.htmlFor = box.id;
    });
  }

  // ---- Pop-ups (.modal-overlay) ----
  function sheetOf(overlay) { return overlay.querySelector('.modal-sheet') || overlay.firstElementChild || overlay; }
  window.a11yPrepareModal = function (overlay) {
    const sheet = sheetOf(overlay);
    if (!sheet.hasAttribute('role')) sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    if (!sheet.hasAttribute('tabindex')) sheet.setAttribute('tabindex', '-1');
    if (!sheet.hasAttribute('aria-labelledby') && !sheet.hasAttribute('aria-label')) {
      const title = sheet.querySelector('.modal-title, h1, h2, h3');
      if (title) {
        if (!title.id) title.id = 'modalTitle' + (++modalSeq);
        sheet.setAttribute('aria-labelledby', title.id);
      }
    }
    enhanceClickables(overlay);
    // Focus the window itself (not the first box), so phones don't pop up the keyboard.
    setTimeout(() => {
      if (overlay.classList.contains('open') && !sheet.contains(document.activeElement)) {
        try { sheet.focus({ preventScroll: true }); } catch (e) {}
      }
    }, 30);
  };

  function topOpenModal() {
    const open = Array.from(document.querySelectorAll('.modal-overlay.open'));
    if (!open.length) return null;
    // The one drawn on top: highest z-index, then the last in the page.
    return open.reduce((a, b) => ((parseInt(getComputedStyle(b).zIndex) || 0) >= (parseInt(getComputedStyle(a).zIndex) || 0) ? b : a));
  }
  function focusables(container) {
    return Array.from(container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter(el => el.offsetParent !== null || el === document.activeElement);
  }
  document.addEventListener('keydown', e => {
    const overlay = topOpenModal();
    if (!overlay) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (typeof closeModal === 'function' && overlay.id) closeModal(overlay.id); else overlay.classList.remove('open');
      return;
    }
    if (e.key !== 'Tab') return;
    const sheet = sheetOf(overlay);
    const items = focusables(sheet);
    if (!items.length) { e.preventDefault(); sheet.focus(); return; }
    const first = items[0], last = items[items.length - 1];
    if (!sheet.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // ---- Current page ----
  window.a11ySyncPage = function () {
    document.querySelectorAll('.page').forEach(p => {
      if (p.classList.contains('active')) p.setAttribute('role', 'main'); else p.removeAttribute('role');
    });
    document.querySelectorAll('.nav-btn').forEach(b => {
      if (b.classList.contains('active')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  };

  // ---- Keep it all up to date as the app redraws parts of the page ----
  let pending = false;
  function refresh() {
    pending = false;
    enhanceClickables(document);
    window.a11ySyncPage();
  }
  document.addEventListener('DOMContentLoaded', () => {
    linkLabels(document);
    refresh();
    document.querySelectorAll('.modal-overlay').forEach(o => {
      const s = sheetOf(o);
      if (!s.hasAttribute('role')) s.setAttribute('role', 'dialog');
      s.setAttribute('aria-modal', 'true');
    });
    new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(refresh); } })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  });
})();
