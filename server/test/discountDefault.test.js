'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_APP_SETTINGS, sanitizeAppSettings } = require('../src/utils/fiscal');

test('maxDiscountPercent defaults to 10% for new installs', () => {
  assert.equal(DEFAULT_APP_SETTINGS.maxDiscountPercent, 10);
  assert.equal(sanitizeAppSettings({}).maxDiscountPercent, 10);
});

test('maxDiscountPercent preserves previously saved values without overriding them', () => {
  assert.equal(sanitizeAppSettings({}, { maxDiscountPercent: 35 }).maxDiscountPercent, 35);
  assert.equal(sanitizeAppSettings({}, { maxDiscountPercent: 100 }).maxDiscountPercent, 100);
  assert.equal(sanitizeAppSettings({ theme: 'dark' }, { maxDiscountPercent: 25 }).maxDiscountPercent, 25);
  assert.equal(sanitizeAppSettings({}, { maxDiscountPercent: 0 }).maxDiscountPercent, 0);
});
