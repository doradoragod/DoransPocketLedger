(function exposeMoneyBackupImport(root, factory) {
  const compression = root?.fflate || (typeof module === 'object' && module.exports ? require('fflate') : null);
  const api = factory(compression);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyBackupImport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createMoneyBackupImport(compression) {
  function localDateFromTimestamp(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(date.getTime())) return '';
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseJsonEntry(files, name) {
    const entry = files[name];
    if (!entry) throw new Error(`备份中缺少 ${name}`);
    try { return JSON.parse(compression.strFromU8(entry)); }
    catch { throw new Error(`${name} 内容无法识别`); }
  }

  function parseMoneyBackupArchive(input) {
    if (!compression?.unzipSync || !compression?.strFromU8) throw new Error('ZIP 解析组件没有加载');
    let files;
    try { files = compression.unzipSync(input instanceof Uint8Array ? input : new Uint8Array(input)); }
    catch { throw new Error('无法解压这个 ZIP 文件'); }
    const source = parseJsonEntry(files, 'source.json');
    const categories = parseJsonEntry(files, 'category.json');
    if (!Array.isArray(source) || !Array.isArray(categories)) throw new Error('备份中的账单或分类格式不正确');

    const categoryById = new Map(categories.map(item => [String(item?.uuid || ''), item]));
    const records = [];
    let invalid = 0;
    source.forEach(raw => {
      const amount = Math.abs(Number(raw?.amount));
      const date = localDateFromTimestamp(raw?.recordTime);
      const definition = categoryById.get(String(raw?.category || ''));
      if (!definition || !Number.isFinite(amount) || amount <= 0 || !date) { invalid += 1; return; }
      const parent = definition.custom ? categoryById.get(String(definition.custom)) : null;
      const uuid = String(raw?.uuid || '').trim();
      const note = String(raw?.remark || '').trim();
      const fallbackKey = [raw?.recordTime, raw?.category, amount.toFixed(2), note].join('|');
      records.push({
        type: Number(definition.type) === 1 ? 'income' : 'expense',
        amount,
        categoryName: String(definition.name || '').trim() || '其他',
        parentCategoryName: String(parent?.name || '').trim(),
        date,
        note,
        createdAt: Number(raw?.createTime) || Number(raw?.recordTime) || Date.now(),
        importKey: `money-backup|${uuid || fallbackKey}`
      });
    });
    return { sourceCount: source.length, records, invalid };
  }

  return { parseMoneyBackupArchive };
});
