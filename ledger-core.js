(function exposeLedgerCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LedgerCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLedgerCore() {
  function roundMoney(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.round((numeric + Number.EPSILON) * 100) / 100;
  }

  function normalizeTransaction(item) {
    const numericAmount = Number(item?.amount);
    const amount = Number.isFinite(numericAmount) ? roundMoney(Math.max(0, numericAmount)) : 0;
    const includeInStats = item?.includeInStats !== false;
    const includeInBudget = item?.type === 'expense' && includeInStats && item?.includeInBudget !== false;
    return { ...item, amount, includeInStats, includeInBudget };
  }

  function calculatePeriodStats(items) {
    const included = items.map(normalizeTransaction).filter(item => item.includeInStats);
    const income = roundMoney(included.filter(item => item.type === 'income').reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const expense = roundMoney(included.filter(item => item.type === 'expense').reduce((sum, item) => sum + Number(item.amount || 0), 0));
    return { income, expense, balance: roundMoney(income - expense) };
  }

  function calculateEngelCoefficient(items) {
    const expenses = items.map(normalizeTransaction)
      .filter(item => item.type === 'expense' && item.includeInStats);
    const totalExpense = roundMoney(expenses.reduce((sum, item) => sum + item.amount, 0));
    const foodExpense = roundMoney(expenses.filter(item => item.category === '餐饮')
      .reduce((sum, item) => sum + item.amount, 0));
    // Use integer cents so half-tenth boundaries (e.g. 0.01 / 0.80) round correctly.
    const foodCents = Math.round(foodExpense * 100);
    const totalCents = Math.round(totalExpense * 100);
    const percentage = totalCents > 0 ? Math.round(foodCents * 1000 / totalCents) / 10 : null;
    return { foodExpense, totalExpense, percentage };
  }

  function calculateBudgetExpense(items) {
    return roundMoney(items.map(normalizeTransaction)
      .filter(item => item.includeInBudget)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0));
  }

  function calculateBudgetOutsideBalance(items, monthlyBudget) {
    return calculateBudgetSummary(items, monthlyBudget).outsideBalance;
  }

  function calculateBudgetSummary(items, monthlyBudget) {
    const budget = roundMoney(Math.max(0, Number(monthlyBudget) || 0));
    const stats = calculatePeriodStats(items);
    const spent = calculateBudgetExpense(items);
    const remaining = roundMoney(budget - spent);
    const reservedBudget = Math.max(remaining, 0);
    return { ...stats, budget, spent, remaining, outsideBalance: roundMoney(stats.balance - reservedBudget) };
  }

  function calculateExpenseStatistics(items, mode = 'budget') {
    const selectedMode = ['budget', 'all'].includes(mode) ? mode : 'budget';
    const expenses = items.map(normalizeTransaction).filter(item => {
      if (item.type !== 'expense') return false;
      if (selectedMode === 'budget') return item.includeInBudget;
      return true;
    });
    return expenses.reduce((result, item) => {
      const amount = Number(item.amount || 0);
      result.total = roundMoney(result.total + amount);
      result.daily[item.date] = roundMoney((result.daily[item.date] || 0) + amount);
      return result;
    }, { total: 0, daily: {} });
  }

  function normalizeBudgetGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.map((group, index) => {
      const sourceCategories = Array.isArray(group?.categories) ? group.categories : group?.category ? [group.category] : [];
      const categories = [...new Set(sourceCategories.map(value => String(value || '').trim()).filter(Boolean))];
      const amount = Math.max(0, Number(group?.amount) || 0);
      const fallbackName = categories.join('、');
      return {
        id: String(group?.id || `budget-group-${index + 1}`),
        name: String(group?.name || fallbackName).trim() || fallbackName,
        categories,
        amount
      };
    }).filter(group => group.categories.length && group.amount > 0);
  }

  function calculateBudgetGroupUsage(items, group) {
    const categories = new Set(Array.isArray(group?.categories) ? group.categories : group?.category ? [group.category] : []);
    const amount = Math.max(0, Number(group?.amount) || 0);
    const spent = roundMoney(items.map(normalizeTransaction)
      .filter(item => item.includeInBudget && categories.has(item.category))
      .reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const remaining = roundMoney(amount - spent);
    return { spent, remaining, over: spent > amount };
  }

  return { normalizeTransaction, calculatePeriodStats, calculateEngelCoefficient, calculateBudgetExpense, calculateBudgetOutsideBalance, calculateBudgetSummary, calculateExpenseStatistics, normalizeBudgetGroups, calculateBudgetGroupUsage };
});
