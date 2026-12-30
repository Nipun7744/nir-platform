// Unit tests for submission export helpers (run against compiled dist output).
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeExportText } = require('../dist/innovations/submission-export.service');

describe('submission export security', () => {
  test('prefixes formula-like user text before CSV or workbook export', () => {
    assert.equal(sanitizeExportText('=1+1'), "'=1+1");
    assert.equal(sanitizeExportText('+SUM(A1)'), "'+SUM(A1)");
    assert.equal(sanitizeExportText('@SUM(A1)'), "'@SUM(A1)");
  });

  test('preserves normal Bangla, English, and leading-zero phone text', () => {
    assert.equal(sanitizeExportText('নতুন উদ্ভাবন'), 'নতুন উদ্ভাবন');
    assert.equal(sanitizeExportText('01712345678'), '01712345678');
  });

  test('converts missing values to blank', () => {
    assert.equal(sanitizeExportText(null), '');
    assert.equal(sanitizeExportText(undefined), '');
  });
});
