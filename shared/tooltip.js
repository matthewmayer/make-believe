/**
 * Shared Faker Source-Method Tooltip & Inspector Bar
 * Automatically displays the faker-js source method for any element with `data-faker="..."`.
 */
(function () {
  const TOOLTIP_OFFSET = 14;
  let tooltipEl = null;
  let toastEl = null;
  let toastTimer = null;
  let activeTarget = null;
  let lastPointer = { x: 0, y: 0 };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function extractModule(expr) {
    const match = expr.match(/faker\.([a-zA-Z0-9_]+)\./);
    return match ? `faker.${match[1]}` : 'faker-js';
  }

  function highlightFakerExpr(expr) {
    const escaped = escapeHtml(expr);
    // Highlight faker.<module>.<method>(args).prop
    return escaped.replace(
      /\bfaker\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)(\([^)]*\))(\.[a-zA-Z0-9_]+)?/g,
      (_, mod, fn, args, prop) => {
        const propHtml = prop ? `<span class="ft-prop">${prop}</span>` : '';
        const argsHtml = args === '()' ? '()' : `(<span class="ft-args">${args.slice(1, -1)}</span>)`;
        return `<span class="ft-root">faker</span>.<span class="ft-mod">${mod}</span>.<span class="ft-fn">${fn}</span>${argsHtml}${propHtml}`;
      }
    );
  }

  function ensureTooltip() {
    if (tooltipEl) return tooltipEl;
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'faker-tooltip';
    tooltipEl.setAttribute('role', 'tooltip');
    tooltipEl.innerHTML = `
      <div class="faker-tooltip__header">
        <span class="faker-tooltip__badge"></span>
        <span class="faker-tooltip__hint">Alt+Click to copy</span>
      </div>
      <code class="faker-tooltip__code"></code>
      <div class="faker-tooltip__note"></div>
    `;
    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }

  function ensureToast() {
    if (toastEl) return toastEl;
    toastEl = document.createElement('div');
    toastEl.className = 'faker-toast';
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
    return toastEl;
  }

  function showToast(expr) {
    const toast = ensureToast();
    toast.innerHTML = `Copied <code>${escapeHtml(expr)}</code>`;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 1800);
  }

  function positionTooltip(x, y) {
    if (!tooltipEl) return;
    const rect = tooltipEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = x + TOOLTIP_OFFSET;
    let top = y + TOOLTIP_OFFSET;

    if (left + rect.width > vw - 12) {
      left = Math.max(12, x - rect.width - TOOLTIP_OFFSET);
    }
    if (top + rect.height > vh - 12) {
      top = Math.max(12, y - rect.height - TOOLTIP_OFFSET);
    }

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  function showTooltip(target, x, y) {
    const expr = target.getAttribute('data-faker');
    if (!expr) return;
    const note = target.getAttribute('data-faker-note') || '';
    const el = ensureTooltip();

    el.querySelector('.faker-tooltip__badge').textContent = extractModule(expr);
    el.querySelector('.faker-tooltip__code').innerHTML = highlightFakerExpr(expr);
    const noteEl = el.querySelector('.faker-tooltip__note');
    noteEl.textContent = note;
    noteEl.style.display = note ? 'block' : 'none';

    const hintEl = el.querySelector('.faker-tooltip__hint');
    hintEl.textContent = document.body.classList.contains('faker-highlight-mode')
      ? 'Click to copy'
      : 'Alt+Click to copy';

    el.classList.add('is-visible');
    positionTooltip(x, y);
  }

  function hideTooltip() {
    activeTarget = null;
    if (tooltipEl) {
      tooltipEl.classList.remove('is-visible');
    }
  }

  function copyMethod(expr) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(expr).then(() => showToast(expr)).catch(() => showToast(expr));
    } else {
      showToast(expr);
    }
  }

  function initDelegation() {
    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[data-faker]');
      if (!target) {
        if (activeTarget) hideTooltip();
        return;
      }
      activeTarget = target;
      lastPointer = { x: e.clientX, y: e.clientY };
      showTooltip(target, e.clientX, e.clientY);
    });

    document.addEventListener('mousemove', (e) => {
      if (!activeTarget) return;
      lastPointer = { x: e.clientX, y: e.clientY };
      positionTooltip(e.clientX, e.clientY);
    });

    document.addEventListener('mouseout', (e) => {
      if (!activeTarget) return;
      const related = e.relatedTarget;
      const nextTarget = related && related.closest ? related.closest('[data-faker]') : null;
      if (nextTarget !== activeTarget) {
        if (nextTarget) {
          activeTarget = nextTarget;
          showTooltip(nextTarget, lastPointer.x, lastPointer.y);
        } else {
          hideTooltip();
        }
      }
    });

    document.addEventListener('focusin', (e) => {
      const target = e.target.closest ? e.target.closest('[data-faker]') : null;
      if (!target) return;
      activeTarget = target;
      const rect = target.getBoundingClientRect();
      showTooltip(target, rect.left + Math.min(rect.width / 2, 120), rect.bottom);
    });

    document.addEventListener('focusout', () => {
      hideTooltip();
    });

    document.addEventListener('click', (e) => {
      const target = e.target.closest ? e.target.closest('[data-faker]') : null;
      if (!target) return;
      const inHighlight = document.body.classList.contains('faker-highlight-mode');
      if (e.altKey || inHighlight) {
        e.preventDefault();
        e.stopPropagation();
        copyMethod(target.getAttribute('data-faker'));
      }
    }, true);

    window.addEventListener('scroll', () => {
      if (activeTarget) hideTooltip();
    }, { passive: true });
  }

  function mountInspectorBar(options = {}) {
    if (document.querySelector('.faker-bar')) return;

    const {
      showHome = true,
      homeHref = 'index.html',
      onRegenerate = null,
      seed = null,
      bottomOffset = null,
    } = options;

    const bar = document.createElement('aside');
    bar.className = 'faker-bar';
    bar.setAttribute('aria-label', 'Faker Inspector Controls');
    if (bottomOffset) {
      bar.style.bottom = bottomOffset;
    }

    const parts = [];
    if (showHome) {
      parts.push(`<a class="faker-bar__link" href="${homeHref}" title="Back to Make, Believe">← Make, Believe</a>`);
      parts.push(`<span class="faker-bar__divider"></span>`);
    }

    parts.push(`
      <button type="button" class="faker-bar__btn" id="faker-toggle-highlight" aria-pressed="false" title="Highlight all Faker-generated elements">
        <span aria-hidden="true">✦</span> Highlight Sources
      </button>
    `);

    if (onRegenerate) {
      parts.push(`<span class="faker-bar__divider"></span>`);
      parts.push(`<span class="faker-bar__seed" id="faker-seed-label">${seed !== null ? `Seed #${seed}` : ''}</span>`);
      parts.push(`
        <button type="button" class="faker-bar__btn faker-bar__btn--primary" id="faker-regenerate-btn" title="Generate a fresh dataset">
          ↻ Regenerate
        </button>
      `);
    }

    bar.innerHTML = parts.join('');
    document.body.appendChild(bar);

    const toggleBtn = bar.querySelector('#faker-toggle-highlight');
    toggleBtn.addEventListener('click', () => {
      const active = document.body.classList.toggle('faker-highlight-mode');
      toggleBtn.classList.toggle('is-active', active);
      toggleBtn.setAttribute('aria-pressed', String(active));
    });

    if (onRegenerate) {
      const regenBtn = bar.querySelector('#faker-regenerate-btn');
      regenBtn.addEventListener('click', () => {
        const nextSeed = Math.floor(Math.random() * 900000) + 100000;
        const seedEl = bar.querySelector('#faker-seed-label');
        if (seedEl) seedEl.textContent = `Seed #${nextSeed}`;
        onRegenerate(nextSeed);
      });
    }
  }

  window.FakerTooltips = {
    init(options = {}) {
      if (!window.__fakerTooltipsBound) {
        window.__fakerTooltipsBound = true;
        initDelegation();
      }
      if (options.bar !== false) {
        mountInspectorBar(options);
      }
    },
    setSeed(seed) {
      const seedEl = document.querySelector('#faker-seed-label');
      if (seedEl) seedEl.textContent = `Seed #${seed}`;
    },
    attr(method, note = '') {
      const escapedMethod = escapeHtml(method);
      const noteAttr = note ? ` data-faker-note="${escapeHtml(note)}"` : '';
      return `data-faker="${escapedMethod}"${noteAttr}`;
    }
  };
})();
