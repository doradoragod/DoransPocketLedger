const test = require('node:test');
const assert = require('node:assert/strict');

const { categoryGroups, findCategory, iconSvg } = require('../ledger-catalog');

test('每种收支类型的分类名称唯一且细分类归属于大分类', () => {
  for (const categories of Object.values(categoryGroups)) {
    assert.equal(new Set(categories.map(item => item.name)).size, categories.length);
    assert.ok(categories.every(item => item.name && item.icon && item.children.length > 0));
  }
});

test('分类查询和未知图标回退通过同一个目录接口', () => {
  assert.deepEqual(findCategory('expense', '餐饮').children.slice(0, 2), ['早餐', '午餐']);
  assert.equal(findCategory('unknown', '餐饮'), undefined);
  assert.match(iconSvg('missing-icon'), /M5 12h\.01/);
});
