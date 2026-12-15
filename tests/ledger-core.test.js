const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeTransaction, calculatePeriodStats, calculateBudgetExpense, calculateBudgetOutsideBalance, calculateBudgetSummary, calculateExpenseStatistics, normalizeBudgetGroups, calculateBudgetGroupUsage } = require('../ledger-core');

test('历史支出升级后仍同时计入收支和预算', () => {
  const item = normalizeTransaction({ id: 'old-1', type: 'expense', amount: 88 });

  assert.equal(item.includeInStats, true);
  assert.equal(item.includeInBudget, true);
});

test('旧数据中的字符串金额会在进入预算计算前转成数字', () => {
  const item = normalizeTransaction({ id: 'old-string-amount', type: 'expense', amount: '12.50' });

  assert.equal(item.amount, 12.5);
  assert.equal(typeof item.amount, 'number');
});

test('关闭计入收支后记录仍存在但不改变收入支出和结余', () => {
  const stats = calculatePeriodStats([
    { type: 'income', amount: 100, includeInStats: true },
    { type: 'expense', amount: 30, includeInStats: true },
    { type: 'expense', amount: 20, includeInStats: false },
    { type: 'income', amount: 50, includeInStats: false }
  ]);

  assert.deepEqual(stats, { income: 100, expense: 30, balance: 70 });
});

test('预算只累计同时允许计入收支和预算的支出', () => {
  const spent = calculateBudgetExpense([
    { type: 'expense', amount: 30, includeInStats: true, includeInBudget: true },
    { type: 'expense', amount: 20, includeInStats: true, includeInBudget: false },
    { type: 'expense', amount: 50, includeInStats: false, includeInBudget: true },
    { type: 'income', amount: 100, includeInStats: true, includeInBudget: true }
  ]);

  assert.equal(spent, 30);
});

test('预算外结余只预留尚未使用的预算，超支后随本期结余下降', () => {
  const cases = [
    { name: '预算尚未使用', items: [{ type: 'income', amount: 5000 }], expected: 3500 },
    { name: '预算部分使用', items: [{ type: 'income', amount: 5000 }, { type: 'expense', amount: 1000, includeInBudget: true }], expected: 3500 },
    { name: '预算刚好用完', items: [{ type: 'income', amount: 5000 }, { type: 'expense', amount: 1500, includeInBudget: true }], expected: 3500 },
    { name: '预算已经超支', items: [{ type: 'income', amount: 5000 }, { type: 'expense', amount: 2000, includeInBudget: true }], expected: 3000 },
    { name: '存在预算外支出', items: [{ type: 'income', amount: 5000 }, { type: 'expense', amount: 1000, includeInBudget: true }, { type: 'expense', amount: 300, includeInBudget: false }], expected: 3200 },
    { name: '预算超支且存在预算外支出', items: [{ type: 'income', amount: 5000 }, { type: 'expense', amount: 2000, includeInBudget: true }, { type: 'expense', amount: 300, includeInBudget: false }], expected: 2700 }
  ];

  for (const item of cases) {
    assert.equal(calculateBudgetOutsideBalance(item.items, 1500), item.expected, item.name);
  }
});

test('总预算仪表和预算外结余共用按分计算的精确摘要', () => {
  const summary = calculateBudgetSummary([
    { type: 'expense', amount: 0.275, includeInStats: true, includeInBudget: true }
  ], 7.77);

  assert.deepEqual(summary, {
    income: 0,
    expense: 0.28,
    balance: -0.28,
    budget: 7.77,
    spent: 0.28,
    remaining: 7.49,
    outsideBalance: -7.77
  });
});

test('每日支出只保留预算和全部两种口径统计', () => {
  const records = [
    { type: 'expense', date: '2026-08-24', amount: 100, includeInStats: true, includeInBudget: true },
    { type: 'expense', date: '2026-08-24', amount: 50, includeInStats: true, includeInBudget: false },
    { type: 'expense', date: '2026-08-25', amount: 30, includeInStats: false, includeInBudget: true },
    { type: 'income', date: '2026-08-24', amount: 999, includeInStats: true }
  ];

  assert.deepEqual(calculateExpenseStatistics(records, 'budget'), { total: 100, daily: { '2026-08-24': 100 } });
  assert.deepEqual(calculateExpenseStatistics(records, 'all'), { total: 180, daily: { '2026-08-24': 150, '2026-08-25': 30 } });
  assert.deepEqual(calculateExpenseStatistics(records, 'stats'), { total: 100, daily: { '2026-08-24': 100 } });
});

test('预算组会合并累计组内多个分类的支出', () => {
  const usage = calculateBudgetGroupUsage([
    { type: 'expense', category: '餐饮', amount: 380, includeInBudget: true },
    { type: 'expense', category: '购物', amount: 420, includeInBudget: true },
    { type: 'expense', category: '交通', amount: 90, includeInBudget: true },
    { type: 'expense', category: '餐饮', amount: 60, includeInBudget: false }
  ], { name: '日常消费', categories: ['餐饮', '购物'], amount: 1500 });

  assert.deepEqual(usage, { spent: 800, remaining: 700, over: false });
});

test('旧版单分类预算会迁移成预算组', () => {
  const [group] = normalizeBudgetGroups([{ category: '餐饮', amount: 800 }]);

  assert.equal(group.name, '餐饮');
  assert.deepEqual(group.categories, ['餐饮']);
  assert.equal(group.amount, 800);
});
