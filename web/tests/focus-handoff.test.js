import assert from 'node:assert/strict';
import test from 'node:test';

import {
  focusElementSafe,
  focusFirstFallback,
  isControlFocused,
  isFocusableFallback,
  restoreFocusAfterRender,
  runWithFocusHandoff,
} from '../src/scripts/focus-handoff.js';

function createMockElement(id, options = {}) {
  const classes = new Set(options.classes || []);
  const attrs = new Map(Object.entries(options.attrs || {}));
  const children = new Set(options.children || []);
  const focusCalls = [];
  const el = {
    id,
    ...(options.nodeType !== undefined ? { nodeType: options.nodeType } : {}),
    ...(options.tabIndex !== undefined ? { tabIndex: options.tabIndex } : {}),
    ...(options.ownerDocument !== undefined ? { ownerDocument: options.ownerDocument } : {}),
    isConnected: options.isConnected ?? true,
    disabled: options.disabled ?? false,
    hidden: options.hidden ?? false,
    classList: {
      contains: (cls) => classes.has(cls),
      toggle: (cls, force) => {
        if (force === undefined) {
          if (classes.has(cls)) classes.delete(cls);
          else classes.add(cls);
        } else if (force) {
          classes.add(cls);
        } else {
          classes.delete(cls);
        }
      },
    },
    hasAttribute: (name) => attrs.has(name),
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    contains: (node) => node === el || children.has(node),
    closest: (selector) => (options.ancestorHidden ? { selector } : null),
    focusCalls,
    focus(opts) {
      if (options.throwOnOptions && opts !== undefined) {
        throw new TypeError('FocusOptions not supported');
      }
      focusCalls.push(opts);
      if (options.doc && !options.ignoreFocus) options.doc.activeElement = el;
    },
  };
  return el;
}

test('isControlFocused detects direct focus and descendant focus', () => {
  const icon = { id: 'cancel-icon' };
  const doc = { activeElement: null };
  const cancelBtn = createMockElement('cancel-btn', { children: [icon], doc });

  assert.equal(isControlFocused(cancelBtn, doc), false);

  doc.activeElement = cancelBtn;
  assert.equal(isControlFocused(cancelBtn, doc), true);

  doc.activeElement = icon;
  assert.equal(isControlFocused(cancelBtn, doc), true);

  doc.activeElement = createMockElement('other');
  assert.equal(isControlFocused(cancelBtn, doc), false);
});

test('isFocusableFallback rejects disconnected, disabled, hidden, aria-hidden, inert, and display:none elements', () => {
  const win = {
    getComputedStyle: (el) => ({
      display: el.id === 'display-none' ? 'none' : 'block',
      visibility: el.id === 'vis-hidden' ? 'hidden' : 'visible',
    }),
  };

  assert.equal(isFocusableFallback(null, win), false);
  assert.equal(
    isFocusableFallback(createMockElement('disconnected', { isConnected: false }), win),
    false,
  );
  assert.equal(
    isFocusableFallback(createMockElement('disabled-prop', { disabled: true }), win),
    false,
  );
  assert.equal(
    isFocusableFallback(createMockElement('disabled-attr', { attrs: { disabled: '' } }), win),
    false,
  );
  assert.equal(isFocusableFallback(createMockElement('hidden-prop', { hidden: true }), win), false);
  assert.equal(
    isFocusableFallback(createMockElement('hidden-class', { classes: ['hidden'] }), win),
    false,
  );
  assert.equal(
    isFocusableFallback(
      createMockElement('aria-hidden', { attrs: { 'aria-hidden': 'true' } }),
      win,
    ),
    false,
  );
  assert.equal(
    isFocusableFallback(createMockElement('ancestor-hidden', { ancestorHidden: true }), win),
    false,
  );
  assert.equal(isFocusableFallback(createMockElement('display-none'), win), false);
  assert.equal(isFocusableFallback(createMockElement('vis-hidden'), win), false);
  assert.equal(isFocusableFallback(createMockElement('eligible'), win), true);
});

test('focusElementSafe uses preventScroll and falls back to plain focus() when options throw', () => {
  const modern = createMockElement('modern');
  assert.equal(focusElementSafe(modern), true);
  assert.deepEqual(modern.focusCalls, [{ preventScroll: true }]);

  const legacy = createMockElement('legacy', { throwOnOptions: true });
  assert.equal(focusElementSafe(legacy), true);
  assert.deepEqual(legacy.focusCalls, [undefined]);
});

test('focusFirstFallback selects the first eligible element in order', () => {
  const disabled = createMockElement('analyze-btn', { disabled: true });
  const hidden = createMockElement('hidden-btn', { classes: ['hidden'] });
  const urlInput = createMockElement('url-input');
  const fileInput = createMockElement('file-input');

  const focused = focusFirstFallback([null, disabled, hidden, () => urlInput, fileInput]);
  assert.equal(focused, urlInput);
  assert.deepEqual(urlInput.focusCalls, [{ preventScroll: true }]);
  assert.equal(fileInput.focusCalls.length, 0);
});

test('runWithFocusHandoff transfers focus after update re-enables sibling controls', () => {
  const doc = { activeElement: null };
  const cancelBtn = createMockElement('cancel-btn', { doc });
  const urlInput = createMockElement('url-input', { disabled: true, doc });
  const analyzeBtn = createMockElement('analyze-btn', { disabled: true, doc });
  doc.activeElement = cancelBtn;

  const target = runWithFocusHandoff({
    control: cancelBtn,
    fallbacks: [urlInput, analyzeBtn],
    doc,
    update: () => {
      cancelBtn.classList.toggle('hidden', true);
      cancelBtn.disabled = true;
      urlInput.disabled = false;
    },
  });

  assert.equal(target, urlInput);
  assert.equal(doc.activeElement, urlInput);
  assert.deepEqual(urlInput.focusCalls, [{ preventScroll: true }]);
});

test('runWithFocusHandoff does not move focus when control was not focused or remains focusable', () => {
  const doc = { activeElement: null };
  const cancelBtn = createMockElement('cancel-btn', { doc });
  const otherEl = createMockElement('history-toggle', { doc });
  const urlInput = createMockElement('url-input', { doc });
  doc.activeElement = otherEl;

  const skippedWhenUnfocused = runWithFocusHandoff({
    control: cancelBtn,
    fallbacks: [urlInput],
    doc,
    update: () => {
      cancelBtn.classList.toggle('hidden', true);
      cancelBtn.disabled = true;
    },
  });
  assert.equal(skippedWhenUnfocused, null);
  assert.equal(doc.activeElement, otherEl);
  assert.equal(urlInput.focusCalls.length, 0);

  // Control stays visible and enabled -> focus stays on control
  cancelBtn.classList.toggle('hidden', false);
  cancelBtn.disabled = false;
  doc.activeElement = cancelBtn;

  const skippedWhenStillVisible = runWithFocusHandoff({
    control: cancelBtn,
    fallbacks: [urlInput],
    doc,
    update: () => {},
  });
  assert.equal(skippedWhenStillVisible, null);
  assert.equal(doc.activeElement, cancelBtn);
  assert.equal(urlInput.focusCalls.length, 0);
});

test('isFocusableFallback rejects non-focusable tabIndex -1 elements without tabindex attribute', () => {
  const plainLabel = createMockElement('upload-zone', { tabIndex: -1 });
  const programmaticRegion = createMockElement('report', {
    tabIndex: -1,
    attrs: { tabindex: '-1' },
  });
  const nativeInput = createMockElement('file-input', { tabIndex: 0 });

  assert.equal(isFocusableFallback(plainLabel), false);
  assert.equal(isFocusableFallback(programmaticRegion), true);
  assert.equal(isFocusableFallback(nativeInput), true);
});

test('focusFirstFallback skips real-DOM elements that fail to receive focus', () => {
  const body = createMockElement('body');
  const doc = { activeElement: body, body };
  const unfocusableContainer = createMockElement('upload-zone', {
    nodeType: 1,
    ownerDocument: doc,
    doc,
    ignoreFocus: true,
  });
  const fileInput = createMockElement('file-input', {
    nodeType: 1,
    ownerDocument: doc,
    doc,
  });

  const focused = focusFirstFallback([unfocusableContainer, fileInput], { doc });
  assert.equal(focused, fileInput);
  assert.equal(doc.activeElement, fileInput);
});

test('runWithFocusHandoff supports controls arrays and container scopes when a child disables', () => {
  const doc = { activeElement: null };
  const retryBtn = createMockElement('retry-btn', { doc });
  const reportEl = createMockElement('report', { children: [retryBtn], doc });
  const statusEl = createMockElement('status', { doc });
  const cancelBtn = createMockElement('cancel-btn', {
    disabled: true,
    classes: ['hidden'],
    doc,
  });
  doc.activeElement = retryBtn;

  const target = runWithFocusHandoff({
    controls: [cancelBtn, reportEl, statusEl],
    fallbacks: [cancelBtn],
    doc,
    update: () => {
      cancelBtn.classList.toggle('hidden', false);
      cancelBtn.disabled = false;
      retryBtn.disabled = true;
    },
  });

  assert.equal(target, cancelBtn);
  assert.equal(doc.activeElement, cancelBtn);
});

test('runWithFocusHandoff hands off focus via lazy fallback when a container child is unmounted', () => {
  const doc = { activeElement: null };
  const removedChip = createMockElement('chip-1', { doc });
  const nextChip = createMockElement('chip-2', { doc });
  const fileInput = createMockElement('file-input', { doc });
  const fileMetaEl = createMockElement('file-meta', { children: [removedChip], doc });
  doc.activeElement = removedChip;

  let remaining = [removedChip, nextChip];
  const target = runWithFocusHandoff({
    controls: [removedChip, fileMetaEl],
    fallbacks: [() => remaining[0] || null, fileInput],
    doc,
    update: () => {
      removedChip.isConnected = false;
      remaining = [nextChip];
      doc.activeElement = null;
    },
  });

  assert.equal(target, nextChip);
  assert.equal(doc.activeElement, nextChip);

  // Removing the final chip falls back to fileInput
  const finalTarget = runWithFocusHandoff({
    controls: [nextChip, fileMetaEl],
    fallbacks: [() => remaining[0] || null, fileInput],
    doc,
    update: () => {
      nextChip.isConnected = false;
      remaining = [];
      doc.activeElement = null;
    },
  });

  assert.equal(finalTarget, fileInput);
  assert.equal(doc.activeElement, fileInput);
});

test('runWithFocusHandoff leaves focus alone if a watched container child remains focusable', () => {
  const doc = { activeElement: null };
  const pillBtn = createMockElement('timeline-pill', { doc });
  const reportEl = createMockElement('report', { children: [pillBtn], doc });
  const analyzeBtn = createMockElement('analyze-btn', { doc });
  doc.activeElement = pillBtn;

  const target = runWithFocusHandoff({
    controls: [reportEl],
    fallbacks: [analyzeBtn],
    doc,
    update: () => {},
  });

  assert.equal(target, null);
  assert.equal(doc.activeElement, pillBtn);
  assert.equal(analyzeBtn.focusCalls.length, 0);
});

test('restoreFocusAfterRender moves focus from anchor or document.body without stealing user focus', () => {
  const body = createMockElement('body');
  const documentElement = createMockElement('html');
  const doc = { activeElement: null, body, documentElement };
  const cancelBtn = createMockElement('cancel-btn', { doc });
  const historyToggle = createMockElement('history-toggle', { doc });
  const timelinePill = createMockElement('timeline-pill', { doc });
  const reportEl = createMockElement('report', {
    tabIndex: -1,
    attrs: { tabindex: '-1' },
    doc,
  });

  // 1. Focus on temporary anchor -> moves to target
  doc.activeElement = cancelBtn;
  assert.equal(
    restoreFocusAfterRender({
      anchors: [cancelBtn],
      targets: [() => timelinePill, reportEl],
      doc,
    }),
    timelinePill,
  );
  assert.equal(doc.activeElement, timelinePill);

  // 2. Focus dropped to document.body -> moves to target
  doc.activeElement = body;
  assert.equal(
    restoreFocusAfterRender({
      anchors: [cancelBtn],
      targets: [reportEl],
      doc,
    }),
    reportEl,
  );
  assert.equal(doc.activeElement, reportEl);

  // 3. Focus on disconnected node -> moves to target
  const detachedBtn = createMockElement('old-retry', { isConnected: false, doc });
  doc.activeElement = detachedBtn;
  assert.equal(
    restoreFocusAfterRender({
      anchors: [cancelBtn],
      targets: [timelinePill],
      doc,
    }),
    timelinePill,
  );
  assert.equal(doc.activeElement, timelinePill);

  // 4. User tabbed away to another control -> focus is NOT stolen
  doc.activeElement = historyToggle;
  assert.equal(
    restoreFocusAfterRender({
      anchors: [cancelBtn],
      targets: [timelinePill, reportEl],
      doc,
    }),
    null,
  );
  assert.equal(doc.activeElement, historyToggle);
});
