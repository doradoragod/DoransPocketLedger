(function exposeEntryCategoryPicker(root, factory) {
  const catalog = typeof module === 'object' && module.exports ? require('./ledger-catalog') : root.LedgerCatalog;
  const api = factory(catalog);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EntryCategoryPicker = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createModule({ categoryGroups, findCategory, iconSvg }) {
  const PRIMARY_CATEGORY_COUNT = 3;

  function createCategoryPicker(root) {
    const elements = {
      options: root.querySelector('#categoryOptions'),
      subcategory: root.querySelector('#subcategory'),
      subcategoryPanel: root.querySelector('#subcategoryPanel'),
      subcategoryOptions: root.querySelector('#subcategoryOptions'),
      subcategoryTitle: root.querySelector('#subcategoryTitle'),
      help: root.querySelector('#categoryHelp')
    };
    let type = 'expense';

    function escapeHtml(value) {
      const element = root.ownerDocument.createElement('span');
      element.textContent = value;
      return element.innerHTML;
    }

    function setPanelExpanded(expanded) {
      const selected = elements.options.querySelector('input[name="category"]:checked');
      elements.subcategoryPanel.hidden = !expanded;
      selected?.setAttribute('aria-expanded', String(expanded));
      elements.help.hidden = expanded;
      if (!expanded && selected) elements.help.textContent = `再次点击“${selected.value}”展开细分类`;
    }

    function selectSubcategory(value) {
      elements.subcategory.value = value;
      elements.subcategoryOptions.querySelectorAll('[data-subcategory]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.subcategory === value));
      });
    }

    function renderSubcategories(expand = false) {
      const selected = elements.options.querySelector('input[name="category"]:checked');
      if (!selected) {
        elements.subcategory.value = '';
        setPanelExpanded(false);
        elements.help.textContent = '先选分类，再点一次展开细分类';
        delete elements.help.dataset.state;
        return;
      }
      const category = findCategory(type, selected.value);
      elements.subcategory.value = '';
      elements.subcategoryTitle.textContent = `${category.name}细分类`;
      elements.subcategoryOptions.innerHTML = ['不细分', ...category.children].map((item, index) => (
        `<button type="button" class="subcategory-option" data-subcategory="${index ? escapeHtml(item) : ''}" aria-pressed="${index === 0}">${escapeHtml(item)}</button>`
      )).join('');
      setPanelExpanded(expand);
      delete elements.help.dataset.state;
    }

    function handleCategorySelection(input) {
      if (input.dataset.selected === 'true') {
        setPanelExpanded(elements.subcategoryPanel.hidden);
        return;
      }
      elements.options.querySelectorAll('input[name="category"]').forEach(item => {
        delete item.dataset.selected;
        item.setAttribute('aria-expanded', 'false');
      });
      input.dataset.selected = 'true';
      renderSubcategories(false);
    }

    function toggleExtras() {
      const extra = elements.options.querySelector('.category-extra-grid');
      const button = elements.options.querySelector('.category-more-button');
      const expanded = extra.hidden;
      extra.hidden = !expanded;
      button.setAttribute('aria-expanded', String(expanded));
      button.classList.toggle('is-open', expanded);
      button.querySelector('b').textContent = expanded ? '收起' : '更多';
    }

    function renderCategories(nextType) {
      type = nextType;
      const categories = categoryGroups[type];
      const categoryOption = (item, extra = false) => `<label class="category-option${extra ? ' is-extra' : ''}"><input type="radio" name="category" value="${item.name}" aria-controls="subcategoryPanel" aria-expanded="false" required><span>${iconSvg(item.icon)}${item.label || item.name}</span></label>`;
      const primary = categories.slice(0, PRIMARY_CATEGORY_COUNT).map(item => categoryOption(item)).join('');
      const extra = categories.slice(PRIMARY_CATEGORY_COUNT).map(item => categoryOption(item, true)).join('');
      elements.options.innerHTML = `<div class="category-primary-row">${primary}<button type="button" class="category-more-button" aria-expanded="false" aria-label="展开其他分类"><span aria-hidden="true">•••</span><b>更多</b></button></div><div class="category-extra-grid" hidden>${extra}</div>`;
    }

    function reset(nextType) {
      renderCategories(nextType);
      const firstCategory = elements.options.querySelector('input[name="category"]');
      if (firstCategory) {
        firstCategory.checked = true;
        firstCategory.dataset.selected = 'true';
      }
      renderSubcategories(false);
    }

    function restore(nextType, categoryName, subcategoryName = '') {
      renderCategories(nextType);
      const category = [...elements.options.querySelectorAll('input[name="category"]')].find(input => input.value === categoryName);
      if (!category) {
        renderSubcategories(false);
        return;
      }
      category.checked = true;
      category.dataset.selected = 'true';
      if (category.closest('.category-extra-grid')) toggleExtras();
      renderSubcategories(true);
      selectSubcategory(subcategoryName);
    }

    elements.options.addEventListener('click', event => {
      if (event.target.closest('.category-more-button')) toggleExtras();
      const input = event.target.closest('input[name="category"]');
      if (input) handleCategorySelection(input);
    });
    elements.options.addEventListener('invalid', event => {
      if (!event.target.matches('input[name="category"]')) return;
      elements.help.textContent = '请先选择一个分类';
      elements.help.dataset.state = 'error';
    }, true);
    elements.subcategoryOptions.addEventListener('click', event => {
      const button = event.target.closest('[data-subcategory]');
      if (button) selectSubcategory(button.dataset.subcategory);
    });

    return { reset, restore };
  }

  return { createCategoryPicker };
});
