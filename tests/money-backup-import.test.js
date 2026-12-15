const test = require('node:test');
const assert = require('node:assert/strict');
const { zipSync, strToU8 } = require('fflate');
const { parseMoneyBackupArchive } = require('../money-backup-import.js');

test('用户选择完整备份 ZIP 后能识别账单、分类、备注和稳定去重键', () => {
  const archive = zipSync({
    'source.json': strToU8(JSON.stringify([
      { amount: 29.9, category: 'food', recordTime: 1787623674572, createTime: 1787623674572, uuid: 'expense-1', remark: '午饭' },
      { amount: 8000, category: 'salary', recordTime: 1787537274572, createTime: 1787537274572, uuid: 'income-1' }
    ])),
    'category.json': strToU8(JSON.stringify([
      { uuid: 'food', name: '三餐' },
      { uuid: 'salary', name: '工资', type: 1 }
    ]))
  });

  const result = parseMoneyBackupArchive(archive);
  assert.equal(result.sourceCount, 2);
  assert.equal(result.invalid, 0);
  assert.deepEqual(result.records.map(item => ({ type: item.type, amount: item.amount, categoryName: item.categoryName, note: item.note, importKey: item.importKey })), [
    { type: 'expense', amount: 29.9, categoryName: '三餐', note: '午饭', importKey: 'money-backup|expense-1' },
    { type: 'income', amount: 8000, categoryName: '工资', note: '', importKey: 'money-backup|income-1' }
  ]);
});

test('无法识别或金额异常的 ZIP 不会生成可导入记录', () => {
  const invalidArchive = zipSync({ 'source.json': strToU8('[{"amount":0}]'), 'category.json': strToU8('[]') });
  const result = parseMoneyBackupArchive(invalidArchive);
  assert.equal(result.records.length, 0);
  assert.equal(result.invalid, 1);
});
