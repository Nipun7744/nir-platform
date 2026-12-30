// Verifies the checked-in university master snapshot has unique stable identities and grouped alphabetical order.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const snapshot = require('../prisma/data/ugc-universities.json');

test('UGC university snapshot is complete, unique, and alphabetically grouped', () => {
  const universities = snapshot.universities;
  assert.ok(universities.length > 0);
  assert.equal(new Set(universities.map((university) => university.ugcId)).size, universities.length);
  assert.equal(new Set(universities.map((university) => university.nameEn.toLocaleLowerCase())).size, universities.length);
  assert.ok(universities.every((university) => ['PUBLIC', 'PRIVATE'].includes(university.type)));
  assert.ok(universities.every((university) => Array.isArray(university.aliases) && Array.isArray(university.notices)));

  for (const type of ['PUBLIC', 'PRIVATE']) {
    const names = universities
      .filter((university) => university.type === type)
      .map((university) => university.nameEn);
    assert.ok(names.length > 0);
    assert.deepEqual(names, [...names].sort((left, right) => left.localeCompare(right, 'en')));
  }
});

test('UGC source notices and common abbreviations are retained', () => {
  assert.equal(snapshot.sources.PUBLIC, 'https://www.ugc.gov.bd/universities/public-universities');
  assert.equal(snapshot.sources.PRIVATE, 'https://www.ugc.gov.bd/universities/private-universities');
  assert.ok(snapshot.universities.some((university) => university.aliases.includes('BUET')));
  assert.ok(snapshot.universities.some((university) => university.notices.length > 0));
});
