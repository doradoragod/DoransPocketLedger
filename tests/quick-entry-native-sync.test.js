const test = require('node:test');
const assert = require('node:assert/strict');

test('桌面快速编辑器保存的记录只合并一次并保留用户填写内容', () => {
  const { mergePendingQuickEntries } = require('../quick-entry-native.js');
  const existing = [{ id: 'old', importKey: 'quick-entry|already', amount: 5 }];
  const pending = [
    { id: 'already', type: 'expense', amount: 5, category: '餐饮', subcategory: '早餐', date: '2026-08-25', note: '重复', includeInStats: true, includeInBudget: true, createdAt: 1 },
    { id: 'fresh', type: 'expense', amount: 23.5, category: '餐饮', subcategory: '晚餐', date: '2026-08-25', note: '面条', includeInStats: false, includeInBudget: false, createdAt: 2 }
  ];
  const normalize = item => item;

  const result = mergePendingQuickEntries(existing, pending, normalize);

  assert.equal(result.transactions.length, 2);
  assert.deepEqual(result.acknowledgedIds, ['already', 'fresh']);
  assert.equal(result.importedCount, 1);
  assert.deepEqual(result.transactions[1], {
    id: 'quick-fresh', type: 'expense', amount: 23.5, category: '餐饮', subcategory: '晚餐',
    date: '2026-08-25', note: '面条', includeInStats: false, includeInBudget: false,
    createdAt: 2, importedFrom: '桌面快速记账', importKey: 'quick-entry|fresh'
  });
});
