// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The Kiseki web site: the copy buttons, the front ends' tabs, pictures
// that open at full size and the top bar's border. Every page reads whole without this script: the tabs'
// panels are then shown one under another.
(() => {
  document.documentElement.classList.add('js');

  const nav = document.querySelector('[data-nav]');
  if (nav) {
    const mark = () => nav.classList.toggle('scrolled', window.scrollY > 8);
    mark();
    window.addEventListener('scroll', mark, { passive: true });
  }

  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const text = document.getElementById(button.dataset.copy)?.textContent ?? '';
      try {
        await navigator.clipboard.writeText(text.trim());
        button.textContent = 'Copied';
        button.classList.add('done');
        setTimeout(() => {
          button.textContent = 'Copy';
          button.classList.remove('done');
        }, 1600);
      } catch {
        // No clipboard (an insecure origin): select the text instead.
        const range = document.createRange();
        range.selectNodeContents(document.getElementById(button.dataset.copy));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });
  }

  // A click on a screenshot opens the picture itself, at its full size.
  for (const img of document.querySelectorAll('.frame img, .device img')) {
    img.addEventListener('click', () => window.open(img.currentSrc || img.src, '_blank', 'noopener'));
  }

  for (const list of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...list.querySelectorAll('[role=tab]')];
    const select = (tab, focus) => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      }
      if (focus) tab.focus();
    };
    list.hidden = false;
    select(tabs[0], false);
    for (const [i, tab] of tabs.entries()) {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        select(tabs[(i + step + tabs.length) % tabs.length], true);
      });
    }
  }
})();
