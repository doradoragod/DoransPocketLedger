(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.QuickEntryNative = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function mergePendingQuickEntries(existing, pending, normalizeTransaction) {
    const transactions = Array.isArray(existing) ? [...existing] : [];
    const normalize = typeof normalizeTransaction === 'function' ? normalizeTransaction : item => item;
    const seen = new Set(transactions.map(item => String(item?.importKey || '')));
    const acknowledgedIds = [];
    let importedCount = 0;

    for (const raw of Array.isArray(pending) ? pending : []) {
      const nativeId = String(raw?.id || '').trim();
      if (!nativeId) continue;
      acknowledgedIds.push(nativeId);
      const importKey = `quick-entry|${nativeId}`;
      if (seen.has(importKey)) continue;
      const amount = Math.abs(Number(raw.amount));
      if (!Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || ''))) continue;
      const item = normalize({
        id: `quick-${nativeId}`,
        type: raw.type === 'income' ? 'income' : 'expense',
        amount,
        category: String(raw.category || '其他'),
        subcategory: String(raw.subcategory || ''),
        date: String(raw.date),
        note: String(raw.note || ''),
        includeInStats: raw.includeInStats !== false,
        includeInBudget: raw.type === 'income' ? false : raw.includeInBudget !== false,
        createdAt: Number(raw.createdAt) || Date.now(),
        importedFrom: '桌面快速记账',
        importKey
      });
      transactions.push(item);
      seen.add(importKey);
      importedCount += 1;
    }
    return { transactions, acknowledgedIds, importedCount };
  }

  return { mergePendingQuickEntries };
});
