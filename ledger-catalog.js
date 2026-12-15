(function exposeLedgerCatalog(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LedgerCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLedgerCatalog() {
  const categoryGroups = {
    expense: [
      { name: '餐饮', icon: 'food', children: ['早餐', '午餐', '晚餐', '外卖', '饮料', '零食', '买菜'] },
      { name: '交通', label: '出行', icon: 'transport', children: ['公交地铁', '打车', '加油', '停车', '火车机票', '维修保养'] },
      { name: '购物', icon: 'shopping', children: ['日用品', '服饰', '数码', '家居', '美妆', '网购'] },
      { name: '住房', icon: 'home', children: ['房租房贷', '水电燃气', '物业', '网络话费', '维修'] },
      { name: '娱乐', icon: 'play', children: ['影音会员', '游戏', '运动', '旅行', '聚会'] },
      { name: '医疗', icon: 'medical', children: ['药品', '看诊', '体检', '保险'] },
      { name: '教育', icon: 'education', children: ['书籍', '课程', '考试', '文具'] },
      { name: '人情', icon: 'gift', children: ['红包', '礼物', '请客', '捐赠'] },
      { name: '其他', icon: 'more', children: ['宠物', '手续费', '税费', '其他支出'] }
    ],
    income: [
      { name: '工资', icon: 'wallet', children: ['基本工资', '补贴', '加班费'] },
      { name: '奖金', icon: 'spark', children: ['绩效奖金', '年终奖', '项目奖金'] },
      { name: '兼职', icon: 'work', children: ['兼职收入', '自由职业', '稿费'] },
      { name: '理财', icon: 'chart', children: ['利息', '基金股票', '分红', '其他收益'] },
      { name: '报销', icon: 'receipt', children: ['差旅报销', '办公报销', '其他报销'] },
      { name: '退款', icon: 'refund', children: ['购物退款', '服务退款', '押金退回'] },
      { name: '红包', icon: 'gift', children: ['红包', '礼金', '转账'] },
      { name: '其他', icon: 'more', children: ['出售闲置', '意外收入', '其他收入'] }
    ]
  };

  const iconPaths = {
    food: '<path d="M6 3v7M3.5 3v4.5A2.5 2.5 0 0 0 6 10M8.5 3v4.5A2.5 2.5 0 0 1 6 10v11M15 3v18M15 3c3 1 5 4 5 8h-5"/>',
    transport: '<path d="M5 17h14M6 17v2M18 17v2M6 4h12l2 8v5H4v-5l2-8ZM7 13h.01M17 13h.01M6 8h12"/>',
    shopping: '<path d="M6 8h12l1 12H5L6 8ZM9 9V7a3 3 0 0 1 6 0v2"/>',
    home: '<path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/>',
    play: '<path d="M8 5v14l11-7L8 5Z"/>',
    medical: '<path d="M12 21S4 16 4 9a4 4 0 0 1 7-2.5A4 4 0 0 1 20 9c0 7-8 12-8 12ZM12 8v7M8.5 11.5h7"/>',
    education: '<path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H12v18H7.5A3.5 3.5 0 0 0 4 23V5.5ZM20 5.5A3.5 3.5 0 0 0 16.5 2H12v18h4.5A3.5 3.5 0 0 1 20 23V5.5Z"/>',
    gift: '<path d="M4 10h16v11H4V10ZM2 6h20v4H2V6ZM12 6v15M12 6H8.5a2.5 2.5 0 1 1 0-5C11 1 12 6 12 6Zm0 0h3.5a2.5 2.5 0 1 0 0-5C13 1 12 6 12 6Z"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    wallet: '<path d="M4 6h15a2 2 0 0 1 2 2v11H4a2 2 0 0 1-2-2V5a3 3 0 0 1 3-3h13v4M16 12h5v4h-5a2 2 0 1 1 0-4Z"/>',
    spark: '<path d="m12 2 1.6 5.4L19 9l-5.4 1.6L12 16l-1.6-5.4L5 9l5.4-1.6L12 2ZM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
    work: '<path d="M3 7h18v13H3V7ZM8 7V4h8v3M3 12h18M10 12v2h4v-2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    receipt: '<path d="M6 3h12v19l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6M9 16h4"/>',
    refund: '<path d="M4 9h11a5 5 0 0 1 0 10h-4M4 9l4-4M4 9l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>'
  };

  function findCategory(type, name) {
    return categoryGroups[type]?.find(item => item.name === name);
  }

  function iconSvg(key) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[key] || iconPaths.more}</svg>`;
  }

  return { categoryGroups, findCategory, iconSvg };
});
