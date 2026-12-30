import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_LANG,
  FOOTER_LANGS,
  NAV_LABELS,
  OG_LOCALE as SRC_OG_LOCALE,
  SITE_CHROME_LANGS,
  SUPPORTED_LANGS as SRC_SUPPORTED_LANGS,
} from '../src/data/site-chrome-i18n.js';
import {
  OG_LOCALE as PUBLIC_OG_LOCALE,
  SUPPORTED_LANGS as PUBLIC_SUPPORTED_LANGS,
} from '../public/scripts/client-helpers.js';

test('client-helpers.js SUPPORTED_LANGS and OG_LOCALE match site-chrome-i18n.js', () => {
  assert.deepEqual(PUBLIC_SUPPORTED_LANGS, SRC_SUPPORTED_LANGS);
  assert.deepEqual(SITE_CHROME_LANGS, SRC_SUPPORTED_LANGS);
  assert.deepEqual(PUBLIC_OG_LOCALE, SRC_OG_LOCALE);
  assert.ok(SRC_SUPPORTED_LANGS.includes(DEFAULT_LANG));
});

test('site-chrome-i18n.js chrome maps cover every supported locale', () => {
  assert.deepEqual(
    FOOTER_LANGS.map(([code]) => code),
    SRC_SUPPORTED_LANGS,
  );
  assert.deepEqual(Object.keys(SRC_OG_LOCALE), SRC_SUPPORTED_LANGS);
  assert.deepEqual(Object.keys(NAV_LABELS), SRC_SUPPORTED_LANGS);
});
