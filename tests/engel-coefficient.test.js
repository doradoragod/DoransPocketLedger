const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateEngelCoefficient } = require('../ledger-core');

test('恩格尔系数按餐饮占统计支出计算，预算外餐饮纳入、收入和不计收支记录排除', () => {
  assert.deepEqual(calculateEngelCoefficient([
    { type: 'expense', category: '餐饮', subcategory: '买菜', amount: 200, includeInBudget: true },
    { type: 'expense', category: '餐饮', subcategory: '外卖', amount: 100, includeInBudget: false },
    { type: 'expense', category: '购物', amount: 700, includeInBudget: false },
    { type: 'expense', category: '餐饮', amount: 500, includeInStats: false },
    { type: 'expense', category: '交通', amount: 500, includeInStats: false },
    { type: 'income', category: '餐饮', amount: 5000 }
  ]), { foodExpense: 300, totalExpense: 1000, percentage: 30 });
});

test('恩格尔系数区分无支出、无餐饮与全部为餐饮', () => {
  assert.deepEqual(calculateEngelCoefficient([]), { foodExpense: 0, totalExpense: 0, percentage: null });
  assert.deepEqual(calculateEngelCoefficient([{ type: 'income', amount: 100 }]), { foodExpense: 0, totalExpense: 0, percentage: null });
  assert.deepEqual(calculateEngelCoefficient([{ type: 'expense', category: '购物', amount: 100 }]), { foodExpense: 0, totalExpense: 100, percentage: 0 });
  assert.deepEqual(calculateEngelCoefficient([{ type: 'expense', category: '餐饮', amount: 100 }]), { foodExpense: 100, totalExpense: 100, percentage: 100 });
});

test('恩格尔系数沿用金额归一规则，比例保留一位小数', () => {
  assert.deepEqual(calculateEngelCoefficient([
    { type: 'expense', category: '餐饮', amount: '0.275' },
    { type: 'expense', category: '交通', amount: 0.56 }
  ]), { foodExpense: 0.28, totalExpense: 0.84, percentage: 33.3 });
});

test('恩格尔系数在半位小数边界正确四舍五入', () => {
  for (const [food, other, percentage] of [[0.01, 0.79, 1.3], [0.11, 0.69, 13.8]]) {
    assert.equal(calculateEngelCoefficient([
      { type: 'expense', category: '餐饮', amount: food },
      { type: 'expense', category: '交通', amount: other }
    ]).percentage, percentage);
  }
});
