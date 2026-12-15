const STORAGE_KEY = 'pocket-ledger-transactions-v1';
const SETTINGS_KEY = 'pocket-ledger-settings-v1';
const RECURRING_BILLS_KEY = 'pocket-ledger-recurring-bills-v1';
const SAVINGS_GOALS_KEY = 'pocket-ledger-savings-goals-v1';
const CALENDAR_MODE_KEY = 'pocket-ledger-calendar-mode-v1';
const { normalizeTransaction, calculatePeriodStats, calculateBudgetExpense, calculateBudgetSummary } = window.LedgerCore;
const calculateExpenseStatistics = window.LedgerCore.calculateExpenseStatistics || calculateExpenseStatisticsFallback;
const normalizeBudgetGroups = window.LedgerCore.normalizeBudgetGroups || normalizeBudgetGroupsFallback;
const calculateBudgetGroupUsage = window.LedgerCore.calculateBudgetGroupUsage || calculateBudgetGroupUsageFallback;
const { categoryGroups, findCategory, iconSvg } = window.LedgerCatalog;
const { createCategoryPicker } = window.EntryCategoryPicker;
const SOUND_ASSETS = Object.fromEntries(['open','close','success','delete','undo','progress-step','achievement','complete','warning'].map(name => [name, `sounds/soft/${name}.mp3`]));
const soundBuffers = new Map();
const soundBufferLoads = new Map();
let soundContext = null;
const DEFAULT_PALETTE = {
  page: '#F3F7FC', ledger: '#245BA8', gauge: '#3D73BD', surface: '#FFFEFA',
  accent: '#2F6FCE', income: '#2F9B8F', expense: '#D85C5C'
};
const PALETTE_PRESETS = {
  vitality: { ...DEFAULT_PALETTE },
  sky: { page: '#EFF9FC', ledger: '#247BA0', gauge: '#3F92B3', surface: '#FFFEFA', accent: '#247BA0', income: '#8EDCE6', expense: '#FF6B6B' },
  peach: { page: '#FFF6EA', ledger: '#D96C3F', gauge: '#E4885F', surface: '#FFFDF8', accent: '#D96C3F', income: '#FFD27D', expense: '#E54B4B' },
  berry: { page: '#FFF3F7', ledger: '#9B4D72', gauge: '#B86489', surface: '#FFFCFD', accent: '#9B4D72', income: '#F2A7C3', expense: '#E05263' }
};

function normalizeBudgetGroupsFallback(groups) {
  if (!Array.isArray(groups)) return [];
  return groups.map((group, index) => {
    const sourceCategories = Array.isArray(group?.categories) ? group.categories : group?.category ? [group.category] : [];
    const categories = [...new Set(sourceCategories.map(value => String(value || '').trim()).filter(Boolean))];
    const amount = Math.max(0, Number(group?.amount) || 0);
    const fallbackName = categories.join('、');
    return { id: String(group?.id || `budget-group-${index + 1}`), name: String(group?.name || fallbackName).trim() || fallbackName, categories, amount };
  }).filter(group => group.categories.length && group.amount > 0);
}

function calculateBudgetGroupUsageFallback(items, group) {
  const categories = new Set(Array.isArray(group?.categories) ? group.categories : group?.category ? [group.category] : []);
  const amount = Math.max(0, Number(group?.amount) || 0);
  const spent = items.map(normalizeTransaction).filter(item => item.includeInBudget && categories.has(item.category)).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return { spent, remaining: amount - spent, over: spent > amount };
}

function calculateExpenseStatisticsFallback(items, mode = 'budget') {
  const selectedMode = ['budget', 'all'].includes(mode) ? mode : 'budget';
  return items.map(normalizeTransaction).filter(item => {
    if (item.type !== 'expense') return false;
    if (selectedMode === 'budget') return item.includeInBudget;
    return true;
  }).reduce((result, item) => {
    const amount = Number(item.amount || 0);
    result.total += amount;
    result.daily[item.date] = (result.daily[item.date] || 0) + amount;
    return result;
  }, { total: 0, daily: {} });
}

const CALENDAR_MODES = [
  { id: 'budget', label: '预算支出', help: '仅统计计入本期预算的支出。' },
  { id: 'all', label: '全部支出', help: '统计所有支出记录，收入不计入。' }
];

const els = {
  monthLabel: document.querySelector('#monthLabel'), balance: document.querySelector('#balance'),
  previousPeriodButton: document.querySelector('#previousPeriodButton'), nextPeriodButton: document.querySelector('#nextPeriodButton'),
  periodPickerButton: document.querySelector('#periodPickerButton'), periodPicker: document.querySelector('#periodPicker'),
  previousYearButton: document.querySelector('#previousYearButton'), nextYearButton: document.querySelector('#nextYearButton'), periodPickerYear: document.querySelector('#periodPickerYear'), periodMonthGrid: document.querySelector('#periodMonthGrid'), returnCurrentButton: document.querySelector('#returnCurrentButton'),
  incomeTotal: document.querySelector('#incomeTotal'), expenseTotal: document.querySelector('#expenseTotal'), budgetOutsideBalance: document.querySelector('#budgetOutsideBalance'),
  list: document.querySelector('#transactionList'), dialog: document.querySelector('#entryDialog'),
  form: document.querySelector('#entryForm'), amount: document.querySelector('#amount'),
  entryDialogTitle: document.querySelector('#entryDialogTitle'), entrySaveButton: document.querySelector('.entry-save-button'),
  includeInStats: document.querySelector('#includeInStats'), includeInBudget: document.querySelector('#includeInBudget'),
  includeInBudgetRow: document.querySelector('#includeInBudgetRow'), includeInBudgetHelp: document.querySelector('#includeInBudgetHelp'),
  date: document.querySelector('#date'),
  settingsDialog: document.querySelector('#settingsDialog'), settingsForm: document.querySelector('#settingsForm'),
  settingsDialogEyebrow: document.querySelector('#settingsDialogEyebrow'), settingsDialogTitle: document.querySelector('#settingsDialogTitle'),
  settingsDialogHelp: document.querySelector('#settingsDialogHelp'), settingsSaveButton: document.querySelector('#settingsSaveButton'),
  settingsTabs: [...document.querySelectorAll('[data-settings-tab]')], settingsPanels: [...document.querySelectorAll('[data-settings-panel]')],
  cycleStartDay: document.querySelector('#cycleStartDay'), periodPreview: document.querySelector('#periodPreview'), bookStartDate: document.querySelector('#bookStartDate'),
  appTitle: document.querySelector('#appTitle'), bookTitle: document.querySelector('#bookTitle'),
  desktopShortcutName: document.querySelector('#desktopShortcutName'), desktopShortcutIcon: document.querySelector('#desktopShortcutIcon'),
  desktopShortcutPreviewImage: document.querySelector('#desktopShortcutPreviewImage'), desktopShortcutPreviewName: document.querySelector('#desktopShortcutPreviewName'),
  desktopShortcutStatus: document.querySelector('#desktopShortcutStatus'), applyDesktopShortcutButton: document.querySelector('#applyDesktopShortcutButton'),
  useOriginalDesktopIconButton: document.querySelector('#useOriginalDesktopIconButton'),
  desktopPetEnabled: document.querySelector('#desktopPetEnabled'), desktopPetStatus: document.querySelector('#desktopPetStatus'),
  desktopPetPreview: document.querySelector('#desktopPetPreview'), desktopPetName: document.querySelector('#desktopPetName'), desktopPetSource: document.querySelector('#desktopPetSource'),
  petdexOfficialLink: document.querySelector('#petdexOfficialLink'), petdexPetUrl: document.querySelector('#petdexPetUrl'), importPetdexButton: document.querySelector('#importPetdexButton'),
  useOriginalPetButton: document.querySelector('#useOriginalPetButton'), petdexImportStatus: document.querySelector('#petdexImportStatus'),
  petdexCustomization: document.querySelector('#petdexCustomization'), petdexSizePercent: document.querySelector('#petdexSizePercent'), petdexSizePercentValue: document.querySelector('#petdexSizePercentValue'),
  petdexIdleIntervalSeconds: document.querySelector('#petdexIdleIntervalSeconds'), petdexIdleIntervalSecondsValue: document.querySelector('#petdexIdleIntervalSecondsValue'),
  petdexAnimationIdle: document.querySelector('#petdexAnimationIdle'), petdexAnimationDragLeft: document.querySelector('#petdexAnimationDragLeft'), petdexAnimationDragRight: document.querySelector('#petdexAnimationDragRight'),
  petdexAnimationEntryOpen: document.querySelector('#petdexAnimationEntryOpen'), petdexAnimationSaved: document.querySelector('#petdexAnimationSaved'),
  applyPetdexSettingsButton: document.querySelector('#applyPetdexSettingsButton'), resetPetdexSettingsButton: document.querySelector('#resetPetdexSettingsButton'), petdexSettingsStatus: document.querySelector('#petdexSettingsStatus'),
  backgroundImage: document.querySelector('#backgroundImage'),
  backgroundImageStatus: document.querySelector('#backgroundImageStatus'),
  backgroundBlur: document.querySelector('#backgroundBlur'), backgroundBlurValue: document.querySelector('#backgroundBlurValue'),
  backgroundOpacity: document.querySelector('#backgroundOpacity'), backgroundOpacityValue: document.querySelector('#backgroundOpacityValue'),
  ledgerCard: document.querySelector('.ledger-card'), ledgerCardImage: document.querySelector('#ledgerCardImage'),
  ledgerCardImageStatus: document.querySelector('#ledgerCardImageStatus'), removeLedgerCardImageButton: document.querySelector('#removeLedgerCardImageButton'),
  cropEditor: document.querySelector('#backgroundCropEditor'), cropFrame: document.querySelector('#cropFrame'), cropImage: document.querySelector('#cropImage'),
  cropZoom: document.querySelector('#cropZoom'), cropZoomValue: document.querySelector('#cropZoomValue'),
  cancelCropButton: document.querySelector('#cancelCropButton'), applyCropButton: document.querySelector('#applyCropButton'),
  pageColor: document.querySelector('#pageColor'), ledgerColor: document.querySelector('#ledgerColor'),
  gaugeColor: document.querySelector('#gaugeColor'), surfaceColor: document.querySelector('#surfaceColor'),
  accentColor: document.querySelector('#accentColor'), incomeColor: document.querySelector('#incomeColor'), expenseColor: document.querySelector('#expenseColor'),
  paletteOptions: document.querySelector('#paletteOptions'), paletteHelp: document.querySelector('#paletteHelp'),
  monthlyBudget: document.querySelector('#monthlyBudget'), budgetEnabled: document.querySelector('#budgetEnabled'), budgetControls: document.querySelector('#budgetControls'),
  budgetOverspendAlert: document.querySelector('#budgetOverspendAlert'), dailyBudgetPreview: document.querySelector('#dailyBudgetPreview'),
  budgetEmpty: document.querySelector('#budgetEmpty'), budgetMeters: document.querySelector('#budgetMeters'), budgetSettingsButton: document.querySelector('#budgetSettingsButton'),
  dailyBudgetRemaining: document.querySelector('#dailyBudgetRemaining'), dailyBudgetDetail: document.querySelector('#dailyBudgetDetail'),
  dailyBudgetLabel: document.querySelector('#dailyBudgetLabel'),
  dailyBudgetTrack: document.querySelector('#dailyBudgetTrack'), dailyBudgetBar: document.querySelector('#dailyBudgetBar'),
  monthlyBudgetRemaining: document.querySelector('#monthlyBudgetRemaining'), monthlyBudgetDetail: document.querySelector('#monthlyBudgetDetail'),
  monthlyBudgetTrack: document.querySelector('#monthlyBudgetTrack'), monthlyBudgetBar: document.querySelector('#monthlyBudgetBar'),
  calendarPeriodLabel: document.querySelector('#calendarPeriodLabel'), spendingCalendar: document.querySelector('#spendingCalendar'),
  spendingCalendarViewport: document.querySelector('#spendingCalendarViewport'), calendarExpenseTotal: document.querySelector('#calendarExpenseTotal'),
  calendarPreviousPeriodButton: document.querySelector('#calendarPreviousPeriodButton'), calendarNextPeriodButton: document.querySelector('#calendarNextPeriodButton'),
  calendarPeriodPickerButton: document.querySelector('#calendarPeriodPickerButton'), calendarPeriodPicker: document.querySelector('#calendarPeriodPicker'),
  calendarPreviousYearButton: document.querySelector('#calendarPreviousYearButton'), calendarNextYearButton: document.querySelector('#calendarNextYearButton'),
  calendarPeriodPickerYear: document.querySelector('#calendarPeriodPickerYear'), calendarPeriodMonthGrid: document.querySelector('#calendarPeriodMonthGrid'),
  calendarReturnCurrentButton: document.querySelector('#calendarReturnCurrentButton'),
  calendarHelp: document.querySelector('#calendarHelp'), calendarModeTabs: [...document.querySelectorAll('[data-calendar-mode]')],
  branchBudgetPanel: document.querySelector('#branchBudgetPanel'), branchBudgetSummary: document.querySelector('#branchBudgetSummary'),
  branchBudgetDashboard: document.querySelector('#branchBudgetDashboard'), branchName: document.querySelector('#branchName'),
  branchCategoryOptions: document.querySelector('#branchCategoryOptions'), branchAmount: document.querySelector('#branchAmount'), budgetBranchList: document.querySelector('#budgetBranchList'),
  branchAllocationSummary: document.querySelector('#branchAllocationSummary'),
  searchInput: document.querySelector('#searchInput'), filterCategory: document.querySelector('#filterCategory'),
  filterDate: document.querySelector('#filterDate'), resultSummary: document.querySelector('#resultSummary'),
  activeFilterCount: document.querySelector('#activeFilterCount'),
  undoToast: document.querySelector('#undoToast'), undoMessage: document.querySelector('#undoMessage'), undoButton: document.querySelector('#undoButton'),
  deleteDialog: document.querySelector('#deleteDialog'), deleteRecordPreview: document.querySelector('#deleteRecordPreview'),
  cancelDeleteButton: document.querySelector('#cancelDeleteButton'), confirmDeleteButton: document.querySelector('#confirmDeleteButton'),
  periodReviewDialog: document.querySelector('#periodReviewDialog'), periodReviewList: document.querySelector('#periodReviewList'),
  periodReviewYear: document.querySelector('#periodReviewYear'), periodReviewYearSummary: document.querySelector('#periodReviewYearSummary'),
  reportsDialog: document.querySelector('#reportsDialog'), reportPeriodLabel: document.querySelector('#reportPeriodLabel'),
  reportSummary: document.querySelector('#reportSummary'), reportExpenseTotal: document.querySelector('#reportExpenseTotal'),
  reportEngelValue: document.querySelector('#reportEngelValue'), reportEngelFood: document.querySelector('#reportEngelFood'),
  reportEngelTotal: document.querySelector('#reportEngelTotal'), reportEngelTrack: document.querySelector('#reportEngelTrack'),
  reportEngelBar: document.querySelector('#reportEngelBar'),
  reportCategoryList: document.querySelector('#reportCategoryList'), reportInsights: document.querySelector('#reportInsights'),
  reportDonut: document.querySelector('#reportDonut'), reportDonutTotal: document.querySelector('#reportDonutTotal'),
  reportDonutLegend: document.querySelector('#reportDonutLegend'), reportTrendChart: document.querySelector('#reportTrendChart'),
  recurringBillsDialog: document.querySelector('#recurringBillsDialog'), recurringBillsList: document.querySelector('#recurringBillsList'),
  recurringBillForm: document.querySelector('#recurringBillForm'), savingsGoalsDialog: document.querySelector('#savingsGoalsDialog'),
  savingsGoalsList: document.querySelector('#savingsGoalsList'), savingsGoalForm: document.querySelector('#savingsGoalForm'),
  importDialog: document.querySelector('#importDialog'), excelImportFile: document.querySelector('#excelImportFile'),
  excelImportFileName: document.querySelector('#excelImportFileName'), excelImportPreview: document.querySelector('#excelImportPreview'),
  confirmExcelImportButton: document.querySelector('#confirmExcelImportButton'),
  soundEnabled: document.querySelector('#soundEnabled'), soundVolume: document.querySelector('#soundVolume'), soundVolumeValue: document.querySelector('#soundVolumeValue'),
  widgetContent: document.querySelector('#widgetContent'), widgetFontSize: document.querySelector('#widgetFontSize'), widgetFontSizeValue: document.querySelector('#widgetFontSizeValue'),
  widgetBackgroundOpacity: document.querySelector('#widgetBackgroundOpacity'), widgetBackgroundOpacityValue: document.querySelector('#widgetBackgroundOpacityValue')
};
const drawerEls = {
  layer: document.querySelector('#featureDrawerLayer'), drawer: document.querySelector('#featureDrawer'),
  openButton: document.querySelector('#featureMenuButton'), closeButton: document.querySelector('#closeFeatureDrawerButton'),
  backdrop: document.querySelector('#featureDrawerBackdrop')
};
const categoryPicker = createCategoryPicker(document.querySelector('#entryCategoryField'));

let transactions = loadTransactions();
let settings = loadSettings();
let recurringBills = loadLocalList(RECURRING_BILLS_KEY);
let savingsGoals = loadLocalList(SAVINGS_GOALS_KEY);
let pendingBackgroundImage = settings.backgroundImage;
let pendingLedgerCardImage = settings.ledgerCardImage || '';
let pendingDesktopShortcutIcon = settings.desktopShortcutIcon || '';
let draftBudgetBranches = [];
const today = new Date();
let viewReferenceDate = new Date(today);
let periodPickerYear = today.getFullYear();
let calendarPeriodPickerYear = today.getFullYear();
let calculatorValue = '0';
let calculatorStored = null;
let calculatorOperator = null;
let calculatorWaiting = false;
let undoTimer = null;
let pendingUndo = null;
let pendingDelete = null;
let cropState = null;
let closingDialogFromHistory = false;
let dialogHistoryBackInProgress = false;
let editingTransactionId = null;
let drawerHistoryBackInProgress = false;
let pendingDrawerAction = null;
let reportReferenceDate = new Date(today);
let reviewYear = today.getFullYear();
let pendingExcelImport = [];
let importReadToken = 0;
let spendingCalendarMode = CALENDAR_MODES.some(item => item.id === localStorage.getItem(CALENDAR_MODE_KEY)) ? localStorage.getItem(CALENDAR_MODE_KEY) : 'budget';
let calendarAnimationToken = 0;
let quickEntrySyncInFlight = false;
let activeSettingsTab = 'basic';
els.date.value = localDate(today);

document.addEventListener('pointerdown', () => { document.documentElement.dataset.inputMode = 'pointer'; }, true);
document.addEventListener('keydown', event => {
  if (event.key === 'Tab' || event.key.startsWith('Arrow')) document.documentElement.dataset.inputMode = 'keyboard';
}, true);
preloadSounds();

drawerEls.openButton.addEventListener('click', openFeatureDrawer);
drawerEls.closeButton.addEventListener('click', closeFeatureDrawer);
drawerEls.backdrop.addEventListener('click', closeFeatureDrawer);
drawerEls.drawer.querySelector('[aria-current="page"]').addEventListener('click', closeFeatureDrawer);
document.querySelector('#periodReviewButton').addEventListener('click', () => runAfterDrawerClose(openPeriodReview));
document.querySelector('#reportsButton').addEventListener('click', () => runAfterDrawerClose(openReports));
document.querySelector('#recurringBillsButton').addEventListener('click', () => runAfterDrawerClose(openRecurringBills));
document.querySelector('#savingsGoalsButton').addEventListener('click', () => runAfterDrawerClose(openSavingsGoals));
document.querySelector('#closePeriodReviewButton').addEventListener('click', () => closeDialog(els.periodReviewDialog));
document.querySelector('#reviewPreviousYearButton').addEventListener('click', () => { reviewYear -= 1; renderPeriodReview(); });
document.querySelector('#reviewNextYearButton').addEventListener('click', () => { reviewYear += 1; renderPeriodReview(); });
document.querySelector('#closeReportsButton').addEventListener('click', () => closeDialog(els.reportsDialog));
document.querySelector('#closeRecurringBillsButton').addEventListener('click', () => closeDialog(els.recurringBillsDialog));
document.querySelector('#closeSavingsGoalsButton').addEventListener('click', () => closeDialog(els.savingsGoalsDialog));
document.querySelector('#reportPreviousButton').addEventListener('click', () => shiftReportPeriod(-1));
document.querySelector('#reportNextButton').addEventListener('click', () => shiftReportPeriod(1));
document.querySelector('#openFormButton').addEventListener('click', openNewEntry);
document.querySelector('#importButton').addEventListener('click', openExcelImport);
document.querySelector('#closeImportButton').addEventListener('click', () => closeDialog(els.importDialog));
els.excelImportFile.addEventListener('change', handleExcelImportFile);
els.confirmExcelImportButton.addEventListener('click', confirmExcelImport);
els.undoButton.addEventListener('click', undoLastDelete);
els.cancelDeleteButton.addEventListener('click', cancelDelete);
els.confirmDeleteButton.addEventListener('click', confirmDelete);
els.deleteDialog.addEventListener('cancel', event => { event.preventDefault(); cancelDelete(); });
document.querySelector('#closeFormButton').addEventListener('click', () => closeDialog(els.dialog));
document.querySelectorAll('input[name="type"]').forEach(input => input.addEventListener('change', handleEntryTypeChange));
els.includeInStats.addEventListener('change', syncEntryInclusionControls);
document.querySelector('#clearButton').addEventListener('click', clearAll);
document.querySelector('#exportButton').addEventListener('click', exportData);
document.querySelector('#settingsButton').addEventListener('click', openSettings);
document.querySelector('#budgetSettingsButton').addEventListener('click', openBudgetSettings);
document.querySelector('#budgetEmptyButton').addEventListener('click', openBudgetSettings);
document.querySelector('#closeSettingsButton').addEventListener('click', () => closeDialog(els.settingsDialog));
els.cycleStartDay.addEventListener('change', updatePeriodPreview);
els.monthlyBudget.addEventListener('input', updateBudgetPreview);
els.budgetEnabled.addEventListener('change', () => { syncBudgetControls(); updateBudgetPreview(); });
els.settingsTabs.forEach(tab => {
  tab.addEventListener('click', () => activateSettingsTab(tab.dataset.settingsTab));
  tab.addEventListener('keydown', handleSettingsTabKeydown);
});
document.querySelector('#addBudgetBranch').addEventListener('click', addBudgetBranch);
els.backgroundImage.addEventListener('change', handleBackgroundImage);
els.desktopShortcutName.addEventListener('input', updateDesktopShortcutPreview);
els.desktopShortcutIcon.addEventListener('change', handleDesktopShortcutIcon);
els.useOriginalDesktopIconButton.addEventListener('click', useOriginalDesktopIcon);
els.applyDesktopShortcutButton.addEventListener('click', applyDesktopShortcut);
els.desktopPetEnabled.addEventListener('change', handleDesktopPetToggle);
els.importPetdexButton.addEventListener('click', handlePetdexImport);
els.useOriginalPetButton.addEventListener('click', handlePetSourceSwitch);
els.petdexPetUrl.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); handlePetdexImport(); } });
els.petdexOfficialLink.addEventListener('click', async event => {
  const ExternalLink = window.Capacitor?.Plugins?.ExternalLink;
  if (!window.Capacitor?.isNativePlatform?.() || !ExternalLink?.open) return;
  event.preventDefault();
  try { await ExternalLink.open({ url: els.petdexOfficialLink.href }); }
  catch { window.open(els.petdexOfficialLink.href, '_blank', 'noopener,noreferrer'); }
});
els.petdexSizePercent.addEventListener('input', updatePetdexSizeValue);
els.petdexIdleIntervalSeconds.addEventListener('input', updatePetdexIdleIntervalValue);
els.applyPetdexSettingsButton.addEventListener('click', applyPetdexSettings);
els.resetPetdexSettingsButton.addEventListener('click', resetPetdexSettings);
els.ledgerCardImage.addEventListener('change', handleLedgerCardImage);
els.removeLedgerCardImageButton.addEventListener('click', removeLedgerCardImage);
els.backgroundBlur.addEventListener('input', updateBackgroundBlurPreview);
els.backgroundOpacity.addEventListener('input', updateBackgroundOpacityPreview);
els.widgetFontSize.addEventListener('input', updateWidgetSettingsPreview);
els.widgetBackgroundOpacity.addEventListener('input', updateWidgetSettingsPreview);
document.querySelector('#resetWidgetSettingsButton').addEventListener('click', resetWidgetSettingsDraft);
els.soundVolume.addEventListener('input', updateSoundVolumePreview);
els.soundVolume.addEventListener('change', () => playSound('progress-step', true));
els.soundEnabled.addEventListener('change', () => { els.soundVolume.disabled = !els.soundEnabled.checked; if (els.soundEnabled.checked) playSound('success', true); });
els.cropZoom.addEventListener('input', updateCropPreview);
els.cancelCropButton.addEventListener('click', cancelBackgroundCrop);
els.applyCropButton.addEventListener('click', applyBackgroundCrop);
setupCropDrag();
els.pageColor.addEventListener('input', () => { els.settingsForm.querySelector('input[name="background"][value="paper"]').checked = true; });
setupPaletteControls();
document.querySelector('#resetAppearanceButton').addEventListener('click', resetAppearanceDraft);
document.querySelectorAll('[data-calc]').forEach(button => button.addEventListener('click', handleCalculatorButton));
document.querySelectorAll('.close-button').forEach(button => button.addEventListener('click', () => playSound('close')));
document.addEventListener('keydown', handleCalculatorKeyboard);
const appDialogs = [els.dialog, els.settingsDialog, els.periodReviewDialog, els.reportsDialog, els.recurringBillsDialog, els.savingsGoalsDialog, els.importDialog, els.deleteDialog];
appDialogs.forEach(dialog => dialog.addEventListener('close', () => { syncPageScrollLock(); releaseDialogHistory(dialog); }));
els.settingsDialog.addEventListener('close', applyAppearance);
window.addEventListener('popstate', handleAppPopState);
window.addEventListener('focus', syncNativeQuickEntry);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNativeQuickEntry(); });
setTimeout(syncNativeQuickEntry, 0);
els.searchInput.addEventListener('input', render);
els.filterCategory.addEventListener('change', render);
els.filterDate.addEventListener('change', render);
document.querySelectorAll('input[name="filterType"]').forEach(input => input.addEventListener('change', () => { populateFilterCategories(); render(); }));
document.querySelector('#resetFiltersButton').addEventListener('click', resetFilters);
els.previousPeriodButton.addEventListener('click', () => shiftViewedPeriod(-1));
els.nextPeriodButton.addEventListener('click', () => shiftViewedPeriod(1));
els.periodPickerButton.addEventListener('click', togglePeriodPicker);
els.previousYearButton.addEventListener('click', () => { periodPickerYear -= 1; renderPeriodPicker(); });
els.nextYearButton.addEventListener('click', () => { periodPickerYear += 1; renderPeriodPicker(); });
els.returnCurrentButton.addEventListener('click', returnToCurrentPeriod);
els.calendarPreviousPeriodButton.addEventListener('click', () => shiftViewedPeriod(-1));
els.calendarNextPeriodButton.addEventListener('click', () => shiftViewedPeriod(1));
els.calendarPeriodPickerButton.addEventListener('click', toggleCalendarPeriodPicker);
els.calendarPreviousYearButton.addEventListener('click', () => { calendarPeriodPickerYear -= 1; renderCalendarPeriodPicker(); });
els.calendarNextYearButton.addEventListener('click', () => { calendarPeriodPickerYear += 1; renderCalendarPeriodPicker(); });
els.calendarReturnCurrentButton.addEventListener('click', returnToCurrentPeriod);
setupSpendingCalendarControls();

els.settingsForm.addEventListener('submit', event => {
  event.preventDefault();
  if (cropState) applyBackgroundCrop();
  const form = new FormData(els.settingsForm);
  const paletteMode = String(form.get('paletteMode'));
  const invalidColor = paletteMode === 'custom' ? [...document.querySelectorAll('.color-hex')].find(input => !/^#[0-9A-F]{6}$/i.test(input.value)) : null;
  if (invalidColor) { invalidColor.setAttribute('aria-invalid', 'true'); alert('色号需要使用六位格式，例如 #2F6FCE。'); invalidColor.focus(); return; }
  const proposedBudget = Math.max(0, Number(els.monthlyBudget.value) || 0);
  const allocatedBudget = draftBudgetBranches.reduce((sum, item) => sum + item.amount, 0);
  if (els.budgetEnabled.checked && allocatedBudget > proposedBudget) {
    alert(`预算组合计 ${money(allocatedBudget)} 超过总预算 ${money(proposedBudget)}，请先调整预算组。`);
    els.monthlyBudget.focus();
    return;
  }
  settings.cycleStartDay = Number(els.cycleStartDay.value);
  settings.monthlyBudget = proposedBudget;
  settings.budgetEnabled = els.budgetEnabled.checked;
  settings.budgetOverspendAlert = els.budgetOverspendAlert.checked;
  settings.budgetBranches = normalizeBudgetGroups(draftBudgetBranches);
  settings.bookTitle = String(form.get('bookTitle')).trim() || '小账本';
  settings.bookStartDate = /^\d{4}-\d{2}-\d{2}$/.test(String(form.get('bookStartDate'))) ? String(form.get('bookStartDate')) : localDate(new Date());
  settings.desktopShortcutName = String(form.get('desktopShortcutName')).trim() || settings.bookTitle || '小账本';
  settings.desktopShortcutIcon = pendingDesktopShortcutIcon;
  settings.background = String(form.get('background'));
  settings.paletteMode = paletteMode;
  settings.palette = paletteMode === 'default' ? { ...DEFAULT_PALETTE } : {
    page: String(form.get('pageColor')), ledger: String(form.get('ledgerColor')), gauge: String(form.get('gaugeColor')),
    surface: String(form.get('surfaceColor')), accent: String(form.get('accentColor')),
    income: String(form.get('incomeColor')), expense: String(form.get('expenseColor'))
  };
  settings.backgroundImage = pendingBackgroundImage;
  settings.ledgerCardImage = pendingLedgerCardImage;
  settings.backgroundBlur = Math.min(20, Math.max(0, Number(form.get('backgroundBlur')) || 0));
  settings.backgroundOpacity = Math.min(1, Math.max(.2, Number(form.get('backgroundOpacity')) / 100 || 1));
  settings.widgetContent = ['quick', 'expense', 'income'].includes(String(form.get('widgetContent'))) ? String(form.get('widgetContent')) : 'quick';
  settings.widgetFontSize = Math.min(20, Math.max(12, Number(form.get('widgetFontSize')) || 16));
  settings.widgetBackgroundOpacity = Math.min(1, Math.max(.4, Number(form.get('widgetBackgroundOpacity')) / 100 || .9));
  settings.soundEnabled = els.soundEnabled.checked;
  settings.soundVolume = Math.min(1, Math.max(0, Number(els.soundVolume.value) / 100));
  if (settings.background === 'photo' && !settings.backgroundImage) settings.background = 'paper';
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  syncQuickEntryConfig();
  applyAppearance(); playSound('success'); closeDialog(els.settingsDialog); render();
});

els.form.addEventListener('submit', event => {
  event.preventDefault();
  if (calculatorOperator && calculatorStored !== null && !calculatorWaiting) finishCalculator();
  const form = new FormData(els.form);
  const amount = Number(form.get('amount'));
  if (amount === 0) {
    editingTransactionId = null;
    setEntryDialogMode(false);
    els.form.reset();
    resetCalculator();
    closeDialog(els.dialog);
    return;
  }
  if (!Number.isFinite(amount) || amount < 0) {
    alert('金额必须大于 0，请重新输入或计算。');
    els.amount.focus();
    return;
  }
  const type = String(form.get('type'));
  const includeInStats = els.includeInStats.checked;
  const values = { type, amount, category: form.get('category'), subcategory: form.get('subcategory'), date: form.get('date'), note: form.get('note').trim(), includeInStats, includeInBudget: type === 'expense' && includeInStats && els.includeInBudget.checked };
  if (editingTransactionId) {
    const index = transactions.findIndex(item => item.id === editingTransactionId);
    if (index >= 0) transactions[index] = { ...transactions[index], ...values, updatedAt: Date.now() };
  } else transactions.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), ...values, createdAt: Date.now() });
  editingTransactionId = null; setEntryDialogMode(false);
  saveTransactions(); els.form.reset(); resetCalculator(); document.querySelector('input[name="type"][value="expense"]').checked = true;
  els.date.value = localDate(new Date()); categoryPicker.reset('expense'); els.includeInStats.checked = true; els.includeInBudget.checked = true; syncEntryInclusionControls(); playSound('success'); closeDialog(els.dialog); render();
});

els.recurringBillForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = document.querySelector('#recurringBillName').value.trim();
  const day = Math.min(28, Math.max(1, Number(document.querySelector('#recurringBillDay').value)));
  const amount = Number(document.querySelector('#recurringBillAmount').value);
  if (!name || !Number.isFinite(amount) || amount <= 0) return;
  recurringBills.push({ id: createId(), name, day, amount, recordedMonths: [] });
  saveLocalList(RECURRING_BILLS_KEY, recurringBills);
  els.recurringBillForm.reset();
  renderRecurringBills(); playSound('success');
});

els.savingsGoalForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = document.querySelector('#savingsGoalName').value.trim();
  const target = Number(document.querySelector('#savingsGoalTarget').value);
  const deadline = document.querySelector('#savingsGoalDeadline').value;
  if (!name || !Number.isFinite(target) || target <= 0) return;
  savingsGoals.push({ id: createId(), name, target, saved: 0, deadline, createdAt: Date.now() });
  saveLocalList(SAVINGS_GOALS_KEY, savingsGoals);
  els.savingsGoalForm.reset();
  renderSavingsGoals(); playSound('success');
});

function loadTransactions() { try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY)); return Array.isArray(value) ? value.map(normalizeTransaction) : []; } catch { return []; } }
function loadLocalList(key) { try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; } catch { return []; } }
function saveLocalList(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function createId() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function nativeSoundPlayer() {
  return window.Capacitor?.Plugins?.SoundEffects?.play ? window.Capacitor.Plugins.SoundEffects : null;
}
function quickEntryPlugin() {
  return window.Capacitor?.Plugins?.QuickEntry?.pendingRecords ? window.Capacitor.Plugins.QuickEntry : null;
}
async function syncQuickEntryConfig() {
  const plugin = quickEntryPlugin();
  if (!plugin?.syncConfig) return;
  try {
    await plugin.syncConfig({
      palette: { ...DEFAULT_PALETTE, ...(settings.palette || {}) },
      widget: {
        content: settings.widgetContent || 'quick',
        fontSize: settings.widgetFontSize || 16,
        backgroundOpacity: settings.widgetBackgroundOpacity ?? .9
      }
    });
  }
  catch { /* The web version and older native builds can continue without widget palette sync. */ }
}
async function syncNativeQuickEntry() {
  const plugin = quickEntryPlugin();
  const mergePendingQuickEntries = window.QuickEntryNative?.mergePendingQuickEntries;
  if (!plugin || !mergePendingQuickEntries || quickEntrySyncInFlight) return;
  quickEntrySyncInFlight = true;
  try {
    await syncQuickEntryConfig();
    const result = await plugin.pendingRecords();
    const merged = mergePendingQuickEntries(transactions, result?.records, normalizeTransaction);
    if (merged.importedCount > 0) {
      transactions = merged.transactions;
      saveTransactions();
      render();
      playSound('success');
    }
    if (merged.acknowledgedIds.length) await plugin.acknowledgeRecords({ ids: merged.acknowledgedIds });
  } catch { /* Keep native records queued so the next resume can safely retry. */ }
  finally { quickEntrySyncInFlight = false; }
}
function getSoundContext() {
  if (soundContext) return soundContext;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  try { soundContext = new AudioContextClass({ latencyHint: 'interactive' }); } catch { try { soundContext = new AudioContextClass(); } catch { return null; } }
  return soundContext;
}
function loadSoundBuffer(name) {
  if (soundBuffers.has(name)) return Promise.resolve(soundBuffers.get(name));
  if (soundBufferLoads.has(name)) return soundBufferLoads.get(name);
  const context = getSoundContext();
  if (!context || !SOUND_ASSETS[name]) return Promise.resolve(null);
  const loading = fetch(SOUND_ASSETS[name], { cache: 'force-cache' })
    .then(response => { if (!response.ok) throw new Error('sound-load-failed'); return response.arrayBuffer(); })
    .then(data => context.decodeAudioData(data))
    .then(buffer => { soundBuffers.set(name, buffer); return buffer; })
    .catch(() => null)
    .finally(() => soundBufferLoads.delete(name));
  soundBufferLoads.set(name, loading);
  return loading;
}
function preloadSounds() {
  if (nativeSoundPlayer()) return;
  Object.keys(SOUND_ASSETS).forEach(name => { loadSoundBuffer(name); });
}
function playWebSound(name, volume) {
  const context = getSoundContext();
  if (!context) return;
  const start = buffer => {
    if (!buffer) return;
    const source = context.createBufferSource(); const gain = context.createGain();
    source.buffer = buffer; gain.gain.value = volume; source.connect(gain); gain.connect(context.destination); source.start(0);
  };
  const playBuffered = () => loadSoundBuffer(name).then(start);
  if (context.state === 'suspended') context.resume().then(playBuffered).catch(() => {});
  else playBuffered();
}
function playSound(name, force = false) {
  if ((!force && !settings.soundEnabled) || !SOUND_ASSETS[name]) return;
  const volume = Math.min(1, Math.max(0, force ? Number(els.soundVolume?.value || 30) / 100 : Number(settings.soundVolume ?? .3)));
  const nativePlayer = nativeSoundPlayer();
  if (nativePlayer) { nativePlayer.play({ name, volume }).catch(() => playWebSound(name, volume)); return; }
  playWebSound(name, volume);
}
function loadSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    const saved = { cycleStartDay: 1, monthlyBudget: 0, budgetEnabled: false, budgetOverspendAlert: true, budgetBranches: [], bookTitle: '小账本', bookStartDate: localDate(new Date()), desktopShortcutName: '小账本', desktopShortcutIcon: '', background: 'paper', backgroundImage: '', backgroundBlur: 0, backgroundOpacity: 1, ledgerCardImage: '', soundEnabled: true, soundVolume: .3, widgetContent: 'quick', widgetFontSize: 16, widgetBackgroundOpacity: .9, balanceFont: 'classic', paletteMode: 'default', palette: { ...DEFAULT_PALETTE }, ...stored };
    saved.cycleStartDay = Math.min(28, Math.max(1, Number(saved.cycleStartDay) || 1));
    saved.monthlyBudget = Math.max(0, Number(saved.monthlyBudget) || 0);
    saved.budgetEnabled = typeof stored.budgetEnabled === 'boolean' ? stored.budgetEnabled : saved.monthlyBudget > 0;
    saved.budgetOverspendAlert = saved.budgetOverspendAlert !== false;
    saved.bookStartDate = /^\d{4}-\d{2}-\d{2}$/.test(String(saved.bookStartDate)) ? String(saved.bookStartDate) : localDate(new Date());
    saved.backgroundBlur = Math.min(20, Math.max(0, Number(saved.backgroundBlur) || 0));
    saved.backgroundOpacity = Math.min(1, Math.max(.2, Number(saved.backgroundOpacity) || 1));
    saved.widgetContent = ['quick', 'expense', 'income'].includes(saved.widgetContent) ? saved.widgetContent : 'quick';
    saved.widgetFontSize = Math.min(20, Math.max(12, Number(saved.widgetFontSize) || 16));
    saved.widgetBackgroundOpacity = Math.min(1, Math.max(.4, Number(saved.widgetBackgroundOpacity) || .9));
    saved.soundEnabled = saved.soundEnabled !== false;
    saved.soundVolume = Math.min(1, Math.max(0, Number(saved.soundVolume ?? .3)));
    saved.desktopShortcutName = String(saved.desktopShortcutName || saved.bookTitle || '小账本').trim().slice(0, 20) || '小账本';
    saved.desktopShortcutIcon = typeof saved.desktopShortcutIcon === 'string' && saved.desktopShortcutIcon.startsWith('data:image/') ? saved.desktopShortcutIcon : '';
    const validExpenseCategories = new Set(categoryGroups.expense.map(category => category.name));
    const claimedCategories = new Set();
    saved.budgetBranches = normalizeBudgetGroups(saved.budgetBranches).map(group => {
      const categories = group.categories.filter(category => validExpenseCategories.has(category) && !claimedCategories.has(category));
      categories.forEach(category => claimedCategories.add(category));
      return { ...group, categories };
    }).filter(group => group.categories.length);
    saved.palette = saved.paletteMode === 'custom' ? { ...DEFAULT_PALETTE, ...(saved.palette || {}) } : { ...DEFAULT_PALETTE };
    return saved;
  } catch { return { cycleStartDay: 1, monthlyBudget: 0, budgetEnabled: false, budgetOverspendAlert: true, budgetBranches: [], bookTitle: '小账本', bookStartDate: localDate(new Date()), desktopShortcutName: '小账本', desktopShortcutIcon: '', background: 'paper', backgroundImage: '', backgroundBlur: 0, backgroundOpacity: 1, ledgerCardImage: '', soundEnabled: true, soundVolume: .3, widgetContent: 'quick', widgetFontSize: 16, widgetBackgroundOpacity: .9, balanceFont: 'classic', paletteMode: 'default', palette: { ...DEFAULT_PALETTE } }; }
}
function saveTransactions() { transactions = transactions.map(normalizeTransaction); localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions)); }
function setEntryDialogMode(editing) {
  els.entryDialogTitle.textContent = editing ? '修改记录' : '记一笔';
  els.entrySaveButton.textContent = '确认';
}
function syncEntryInclusionControls() {
  const type = document.querySelector('input[name="type"]:checked')?.value || 'expense';
  const isExpense = type === 'expense';
  if (!isExpense || !els.includeInStats.checked) els.includeInBudget.checked = false;
  els.includeInBudgetRow.hidden = !isExpense;
  els.includeInBudget.disabled = !isExpense || !els.includeInStats.checked;
  els.includeInBudgetHelp.textContent = !els.includeInStats.checked ? '开启收支统计后才能计入预算' : '影响预算仪表、分类预算和消费日历';
}
function handleEntryTypeChange() {
  const type = document.querySelector('input[name="type"]:checked')?.value || 'expense';
  categoryPicker.reset(type);
  const isExpense = type === 'expense';
  if (isExpense && els.includeInStats.checked) els.includeInBudget.checked = true;
  syncEntryInclusionControls();
}
function openNewEntry() {
  editingTransactionId = null; setEntryDialogMode(false); els.form.reset(); resetCalculator();
  document.querySelector('input[name="type"][value="expense"]').checked = true; els.date.value = localDate(new Date()); categoryPicker.reset('expense');
  els.includeInStats.checked = true; els.includeInBudget.checked = true; syncEntryInclusionControls();
  openDialog(els.dialog); setTimeout(() => els.amount.focus(), 100);
}
function editTransaction(id) {
  const found = transactions.find(entry => entry.id === id); if (!found) return;
  const item = normalizeTransaction(found);
  editingTransactionId = id; setEntryDialogMode(true); els.form.reset();
  document.querySelector(`input[name="type"][value="${item.type}"]`).checked = true;
  categoryPicker.restore(item.type, item.category, item.subcategory);
  els.date.value = item.date; els.form.querySelector('#note').value = item.note || '';
  els.includeInStats.checked = item.includeInStats; els.includeInBudget.checked = item.includeInBudget; syncEntryInclusionControls();
  calculatorValue = formatCalculatorNumber(item.amount); calculatorStored = null; calculatorOperator = null; calculatorWaiting = false; updateCalculatorDisplay(false);
  document.querySelector('#calculatorHistory').textContent = '正在修改原金额';
  openDialog(els.dialog); setTimeout(() => els.amount.focus(), 100);
}
function localDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function money(value) { return `¥\u00A0${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function displayDate(date) { return `${date.getMonth() + 1} 月 ${date.getDate()} 日`; }
function currentMonthKey() { return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`; }
function openRecurringBills() { renderRecurringBills(); openDialog(els.recurringBillsDialog); }
function openSavingsGoals() { renderSavingsGoals(); openDialog(els.savingsGoalsDialog); }
function daysUntilDate(dateString) {
  if (!dateString) return null;
  const target = new Date(`${dateString}T00:00:00`);
  return Math.ceil((target - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
}
function renderRecurringBills() {
  if (!recurringBills.length) {
    els.recurringBillsList.innerHTML = '<div class="feature-empty"><strong>还没有定期账单</strong><span>在上方添加房租、会员或水电费。</span></div>';
    return;
  }
  const monthKey = currentMonthKey();
  els.recurringBillsList.innerHTML = recurringBills.map(bill => {
    const recorded = (bill.recordedMonths || []).includes(monthKey);
    const overdue = !recorded && today.getDate() > bill.day;
    const status = recorded ? '本月已记账' : overdue ? `已逾期 ${today.getDate() - bill.day} 天` : `${Math.max(0, bill.day - today.getDate())} 天后到期`;
    return `<article class="feature-data-card recurring-bill-card" data-bill-id="${bill.id}">
      <div class="feature-card-head"><div><small>每月 ${bill.day} 日</small><strong>${escapeHtml(bill.name)}</strong></div><b>${money(bill.amount)}</b></div>
      <div class="feature-card-status ${overdue ? 'is-alert' : ''}"><span>${status}</span><span>${recorded ? '已完成' : '待处理'}</span></div>
      <div class="feature-card-actions"><button type="button" class="soft-action" data-record-bill ${recorded ? 'disabled' : ''}>${recorded ? '本月已记' : '记入账本'}</button><button type="button" class="round-delete" data-delete-bill aria-label="删除 ${escapeHtml(bill.name)}">${iconSvg('trash')}</button></div>
    </article>`;
  }).join('');
}
function renderSavingsGoals() {
  if (!savingsGoals.length) {
    els.savingsGoalsList.innerHTML = '<div class="feature-empty"><strong>还没有储蓄目标</strong><span>先添加一个想实现的小目标。</span></div>';
    return;
  }
  els.savingsGoalsList.innerHTML = savingsGoals.map(goal => {
    const saved = Math.max(0, Number(goal.saved) || 0);
    const progress = Math.min(100, goal.target ? saved / goal.target * 100 : 0);
    const remaining = Math.max(0, goal.target - saved);
    const days = daysUntilDate(goal.deadline);
    const deadlineText = days === null ? '未设置期限' : days < 0 ? `已过期 ${Math.abs(days)} 天` : days === 0 ? '今天截止' : `还剩 ${days} 天`;
    return `<article class="feature-data-card savings-goal-card ${progress >= 100 ? 'is-complete' : ''}" data-goal-id="${goal.id}">
      <div class="feature-card-head"><div><small>${deadlineText}</small><strong>${escapeHtml(goal.name)}</strong></div><b>${Math.round(progress)}%</b></div>
      <div class="goal-progress" role="progressbar" aria-label="${escapeHtml(goal.name)}储蓄进度" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${progress}%"></i></div>
      <div class="goal-numbers"><span>已存 <b>${money(saved)}</b></span><span>还差 <b>${money(remaining)}</b></span></div>
      <div class="goal-deposit"><label><span class="sr-only">存入金额</span><input type="number" inputmode="decimal" min="0.01" step="0.01" data-goal-amount placeholder="输入存入金额"></label><button type="button" class="soft-action" data-deposit-goal ${progress >= 100 ? 'disabled' : ''}>${progress >= 100 ? '已达成' : '存入'}</button><button type="button" class="round-delete" data-delete-goal aria-label="删除 ${escapeHtml(goal.name)}">${iconSvg('trash')}</button></div>
    </article>`;
  }).join('');
}
function openExcelImport() {
  importReadToken += 1;
  pendingExcelImport = [];
  els.excelImportFile.value = '';
  els.excelImportFileName.textContent = '尚未选择文件';
  els.excelImportPreview.hidden = true;
  els.confirmExcelImportButton.disabled = true;
  openDialog(els.importDialog);
}
function mapImportedCategory(type, rawName, rawParentName = '') {
  const name = String(rawName || '').trim();
  const groups = categoryGroups[type] || categoryGroups.expense;
  const direct = groups.find(item => item.name === name);
  if (direct) return { category: direct.name, subcategory: '' };
  const child = groups.find(item => item.children.includes(name));
  if (child) return { category: child.name, subcategory: name };
  const aliases = {
    expense: {
      '三餐': ['餐饮', ''], '水果': ['餐饮', '水果'], '地铁': ['交通', '公交地铁'], '公交': ['交通', '公交地铁'],
      '长途交通': ['交通', '火车机票'], '出差': ['交通', '火车机票'], '通信': ['住房', '网络话费'], '水电': ['住房', '水电燃气'],
      '上供的朋友费': ['人情', '礼物'], '理发': ['其他', '理发'], '其他支出': ['其他', '其他支出']
    },
    income: {
      '投资收益': ['理财', '其他收益'], '外快': ['兼职', '兼职收入'], '收钱': ['其他', '其他收入'],
      '生活费': ['其他', '其他收入'], '零花钱': ['其他', '其他收入'], '意外所得': ['其他', '意外收入'], '其他收入': ['其他', '其他收入']
    }
  };
  const alias = aliases[type]?.[name];
  if (alias) return { category: alias[0], subcategory: alias[1] };
  const parentName = String(rawParentName || '').trim();
  if (parentName && parentName !== name) {
    const parent = mapImportedCategory(type, parentName);
    return { category: parent.category, subcategory: name };
  }
  return { category: '其他', subcategory: name };
}
function normalizeImportedDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return localDate(value);
  if (typeof value === 'number' && window.XLSX?.SSF) {
    const parts = window.XLSX.SSF.parse_date_code(value);
    if (parts) return `${parts.y}-${String(parts.m).padStart(2, '0')}-${String(parts.d).padStart(2, '0')}`;
  }
  const match = String(value || '').match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!match) return '';
  return `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
}
function transactionFingerprint(item) {
  if (item.importKey) return `import|${item.importKey}`;
  return [item.date, item.type, Number(item.amount).toFixed(2), item.category, item.subcategory || '', item.note || ''].join('|');
}
async function handleExcelImportFile() {
  const file = els.excelImportFile.files?.[0];
  const readToken = ++importReadToken;
  const candidateImport = [];
  pendingExcelImport = [];
  els.confirmExcelImportButton.disabled = true;
  if (!file) return;
  els.excelImportFileName.textContent = file.name;
  els.excelImportPreview.hidden = false;
  els.excelImportPreview.innerHTML = '<p class="import-reading">正在读取并检查记录…</p>';
  try {
    const existing = new Set(transactions.map(transactionFingerprint));
    const seen = new Set();
    let invalid = 0;
    let duplicates = 0;
    const append = item => {
      const fingerprint = transactionFingerprint(item);
      if (existing.has(fingerprint) || seen.has(fingerprint)) { duplicates += 1; return; }
      seen.add(fingerprint);
      candidateImport.push(item);
    };
    if (/\.zip$/i.test(file.name)) {
      if (!window.MoneyBackupImport) throw new Error('ZIP 备份解析组件没有加载');
      const parsed = window.MoneyBackupImport.parseMoneyBackupArchive(await file.arrayBuffer());
      invalid = parsed.invalid;
      parsed.records.forEach(record => {
        const mapped = mapImportedCategory(record.type, record.categoryName, record.parentCategoryName);
        append(normalizeTransaction({ id: createId(), type: record.type, amount: record.amount, category: mapped.category, subcategory: mapped.subcategory, date: record.date, note: record.note, createdAt: record.createdAt, importedFrom: '完整备份 ZIP', importKey: record.importKey }));
      });
    } else {
      if (!window.XLSX) throw new Error('Excel 解析组件没有加载');
      const workbook = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = window.XLSX.utils.sheet_to_json(sheet, { defval: '' });
      for (const row of rows) {
        const date = normalizeImportedDate(row['日期']);
        const amount = Math.abs(Number(row['金额']));
        if (!date || !Number.isFinite(amount) || amount <= 0) { invalid += 1; continue; }
        const type = String(row['类型']).includes('收入') || Number(row['金额']) > 0 && !String(row['类型']).includes('支出') ? 'income' : 'expense';
        const mapped = mapImportedCategory(type, row['分类']);
        const note = String(row['备注'] || '').trim();
        const importKey = [String(row['日期']), type, amount.toFixed(2), String(row['分类'] || ''), note].join('|');
        append(normalizeTransaction({ id: createId(), type, amount, category: mapped.category, subcategory: mapped.subcategory, date, note, createdAt: Date.now(), importedFrom: '小黑记账', importKey }));
      }
    }
    if (readToken !== importReadToken) return;
    pendingExcelImport = candidateImport;
    const income = candidateImport.filter(item => item.type === 'income').reduce((sum, item) => sum + item.amount, 0);
    const expense = candidateImport.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
    const sourceLabel = /\.zip$/i.test(file.name) ? '完整备份 ZIP（另一平台）' : '小黑记账 Excel';
    els.excelImportPreview.innerHTML = `<p class="import-source">识别格式：${sourceLabel}</p><div class="import-summary"><article><small>可导入</small><strong>${candidateImport.length} 条</strong></article><article><small>重复跳过</small><strong>${duplicates} 条</strong></article><article><small>格式异常</small><strong>${invalid} 条</strong></article></div><div class="import-money"><span>收入 <b>${money(income)}</b></span><span>支出 <b>${money(expense)}</b></span></div><p>日期范围：${candidateImport.length ? `${candidateImport.map(item => item.date).sort()[0]} 至 ${candidateImport.map(item => item.date).sort().at(-1)}` : '没有新记录'}</p>`;
    els.confirmExcelImportButton.disabled = candidateImport.length === 0;
    els.confirmExcelImportButton.textContent = candidateImport.length ? `确认导入 ${candidateImport.length} 条记录` : '没有可导入记录';
  } catch (error) {
    if (readToken !== importReadToken) return;
    els.excelImportPreview.innerHTML = `<div class="import-error"><strong>无法读取这个文件</strong><span>${escapeHtml(error.message || '请确认文件是有效的 Excel 或完整备份 ZIP')}</span></div>`;
  }
}
function confirmExcelImport() {
  if (!pendingExcelImport.length) return;
  const count = pendingExcelImport.length;
  transactions.push(...pendingExcelImport);
  saveTransactions();
  pendingExcelImport = [];
  render();
  els.excelImportPreview.innerHTML = `<div class="import-success"><strong>已导入 ${count} 条记录</strong><span>数据已经加入账本，可以按日期和分类搜索。</span></div>`;
  els.confirmExcelImportButton.disabled = true;
  els.confirmExcelImportButton.textContent = '导入完成';
  playSound('complete');
}
function requireSecondTap(button) {
  if (button.dataset.confirmed === 'true') return true;
  playSound('warning');
  button.dataset.confirmed = 'true';
  button.classList.add('is-confirming');
  button.setAttribute('aria-label', '再次点击确认删除');
  window.setTimeout(() => { if (button.isConnected) { delete button.dataset.confirmed; button.classList.remove('is-confirming'); } }, 3000);
  return false;
}

els.recurringBillsList.addEventListener('click', event => {
  const card = event.target.closest('[data-bill-id]');
  if (!card) return;
  const bill = recurringBills.find(item => item.id === card.dataset.billId);
  if (!bill) return;
  if (event.target.closest('[data-record-bill]')) {
    transactions.push(normalizeTransaction({ id: createId(), type: 'expense', amount: bill.amount, category: '其他', subcategory: '', date: localDate(today), note: bill.name, createdAt: Date.now() }));
    bill.recordedMonths = [...new Set([...(bill.recordedMonths || []), currentMonthKey()])];
    saveTransactions(); saveLocalList(RECURRING_BILLS_KEY, recurringBills); renderRecurringBills(); render(); playSound('success');
  }
  const deleteButton = event.target.closest('[data-delete-bill]');
  if (deleteButton && requireSecondTap(deleteButton)) {
    recurringBills = recurringBills.filter(item => item.id !== bill.id);
    saveLocalList(RECURRING_BILLS_KEY, recurringBills); renderRecurringBills(); playSound('delete');
  }
});

els.savingsGoalsList.addEventListener('click', event => {
  const card = event.target.closest('[data-goal-id]');
  if (!card) return;
  const goal = savingsGoals.find(item => item.id === card.dataset.goalId);
  if (!goal) return;
  if (event.target.closest('[data-deposit-goal]')) {
    const input = card.querySelector('[data-goal-amount]');
    const amount = Number(input.value);
    if (!Number.isFinite(amount) || amount <= 0) { input.focus(); return; }
    const wasComplete = Number(goal.saved) >= goal.target;
    goal.saved = Math.min(goal.target, (Number(goal.saved) || 0) + amount);
    const justCompleted = !wasComplete && goal.saved >= goal.target;
    saveLocalList(SAVINGS_GOALS_KEY, savingsGoals); renderSavingsGoals(); playSound(justCompleted ? 'achievement' : 'progress-step');
  }
  const deleteButton = event.target.closest('[data-delete-goal]');
  if (deleteButton && requireSecondTap(deleteButton)) {
    savingsGoals = savingsGoals.filter(item => item.id !== goal.id);
    saveLocalList(SAVINGS_GOALS_KEY, savingsGoals); renderSavingsGoals(); playSound('delete');
  }
});
function getCycleRange(reference, startDay = settings.cycleStartDay) {
  let year = reference.getFullYear(); let month = reference.getMonth();
  if (reference.getDate() < startDay) { month -= 1; if (month < 0) { month = 11; year -= 1; } }
  return { start: new Date(year, month, startDay), end: new Date(year, month + 1, startDay - 1) };
}
function daysInRange(start, end) {
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endDay - startDay) / 86400000) + 1;
}
function shiftViewedPeriod(direction) {
  const range = getCycleRange(viewReferenceDate); viewReferenceDate = new Date(range.start.getFullYear(), range.start.getMonth() + direction, settings.cycleStartDay);
  closePeriodPicker(); closeCalendarPeriodPicker(); render();
}
function isViewingCurrentPeriod() { return localDate(getCycleRange(viewReferenceDate).start) === localDate(getCycleRange(today).start); }
function returnToCurrentPeriod() { viewReferenceDate = new Date(today); closePeriodPicker(); closeCalendarPeriodPicker(); render(); }
function togglePeriodPicker() {
  if (!els.periodPicker.hidden) { closePeriodPicker(); return; }
  closeCalendarPeriodPicker();
  periodPickerYear = getCycleRange(viewReferenceDate).start.getFullYear(); renderPeriodPicker(); els.periodPicker.hidden = false; els.periodPickerButton.setAttribute('aria-expanded', 'true');
}
function closePeriodPicker() { els.periodPicker.hidden = true; els.periodPickerButton.setAttribute('aria-expanded', 'false'); }
function renderPeriodPicker() {
  const viewed = getCycleRange(viewReferenceDate).start; els.periodPickerYear.textContent = `${periodPickerYear} 年`;
  els.periodMonthGrid.innerHTML = Array.from({ length: 12 }, (_, month) => `<button type="button" data-period-month="${month}" ${viewed.getFullYear() === periodPickerYear && viewed.getMonth() === month ? 'aria-current="date"' : ''}>${month + 1} 月</button>`).join('');
  els.periodMonthGrid.querySelectorAll('[data-period-month]').forEach(button => button.addEventListener('click', () => {
    viewReferenceDate = new Date(periodPickerYear, Number(button.dataset.periodMonth), settings.cycleStartDay); closePeriodPicker(); render();
  }));
}
function transactionsForRange(range) {
  const startKey = localDate(range.start); const endKey = localDate(range.end);
  return transactions.filter(item => item.date >= startKey && item.date <= endKey);
}
function periodStats(range) {
  const items = transactionsForRange(range);
  return { items, ...calculatePeriodStats(items) };
}
function availablePeriodRanges() {
  const current = getCycleRange(today);
  const earliestDate = transactions.length
    ? new Date([...transactions].sort((a, b) => a.date.localeCompare(b.date))[0].date + 'T12:00:00')
    : current.start;
  const earliest = getCycleRange(earliestDate).start;
  const ranges = [];
  let cursor = new Date(current.start);
  for (let index = 0; index < 240 && cursor >= earliest; index += 1) {
    ranges.push(getCycleRange(cursor));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, settings.cycleStartDay);
  }
  return ranges;
}
function openPeriodReview() { reviewYear = getCycleRange(viewReferenceDate).start.getFullYear(); renderPeriodReview(); openDialog(els.periodReviewDialog); }
function renderPeriodReview() {
  const currentStart = getCycleRange(today).start;
  const viewedStart = getCycleRange(viewReferenceDate).start;
  const earliestReviewYear = currentStart.getFullYear() - 99;
  els.periodReviewYear.textContent = `${reviewYear} 年`;
  document.querySelector('#reviewPreviousYearButton').disabled = reviewYear <= earliestReviewYear;
  document.querySelector('#reviewNextYearButton').disabled = reviewYear >= currentStart.getFullYear();
  const periods = Array.from({ length: 12 }, (_, month) => {
    const range = getCycleRange(new Date(reviewYear, month, settings.cycleStartDay));
    return { range, stats: periodStats(range), startKey: localDate(range.start) };
  });
  const yearTotals = periods.reduce((result, period) => {
    result.income += period.stats.income;
    result.expense += period.stats.expense;
    result.count += period.stats.items.length;
    return result;
  }, { income: 0, expense: 0, count: 0 });
  els.periodReviewYearSummary.textContent = `全年 ${yearTotals.count} 笔 · 收入 ${money(yearTotals.income)} · 支出 ${money(yearTotals.expense)}`;
  els.periodReviewList.innerHTML = periods.map(({ range, stats, startKey }, month) => {
    const current = startKey === localDate(currentStart); const selected = startKey === localDate(viewedStart);
    const unavailable = range.start > currentStart;
    const budgetExpense = calculateBudgetExpense(stats.items);
    return `<button type="button" role="gridcell" class="period-calendar-card${current ? ' is-current' : ''}${selected ? ' is-selected' : ''}" data-period-start="${startKey}" ${unavailable ? 'disabled' : ''} aria-label="${reviewYear}年${month + 1}月账期，${stats.items.length}笔记录，收入${money(stats.income)}，支出${money(stats.expense)}，结余${money(stats.balance)}，计入预算${money(budgetExpense)}"><span class="period-calendar-top"><span><small>${reviewYear}</small><strong>${month + 1}<i>月</i></strong></span>${current ? '<b>本期</b>' : selected ? '<b>正在查看</b>' : ''}</span><span class="period-calendar-range">账期 ${displayDate(range.start)} - ${displayDate(range.end)}</span><span class="period-calendar-stats"><span data-period-income><small>收入</small><strong>${money(stats.income)}</strong></span><span data-period-expense><small>支出</small><strong>${money(stats.expense)}</strong></span><span data-period-balance class="${stats.balance < 0 ? 'is-negative' : ''}"><small>结余</small><strong>${money(stats.balance)}</strong></span><span data-period-budget><small>计入预算</small><strong>${money(budgetExpense)}</strong></span></span><span class="period-calendar-footer"><small data-period-count>${stats.items.length} 笔记录</small><i>查看账期 ›</i></span></button>`;
  }).join('');
  els.periodReviewList.querySelectorAll('[data-period-start]').forEach(button => button.addEventListener('click', () => {
    viewReferenceDate = new Date(button.dataset.periodStart + 'T12:00:00');
    closeDialog(els.periodReviewDialog); render();
  }));
}
function openReports() { reportReferenceDate = new Date(viewReferenceDate); renderReports(); openDialog(els.reportsDialog); }
function shiftReportPeriod(direction) {
  const range = getCycleRange(reportReferenceDate);
  reportReferenceDate = new Date(range.start.getFullYear(), range.start.getMonth() + direction, settings.cycleStartDay);
  renderReports();
}
function renderReports() {
  const range = getCycleRange(reportReferenceDate); const stats = periodStats(range);
  const expenses = stats.items.filter(item => item.type === 'expense' && item.includeInStats);
  const currentStart = localDate(getCycleRange(today).start);
  els.reportPeriodLabel.textContent = `${displayDate(range.start)} - ${displayDate(range.end)}`;
  document.querySelector('#reportNextButton').disabled = localDate(range.start) >= currentStart;
  els.reportSummary.innerHTML = `<article><small>收入</small><strong>${money(stats.income)}</strong></article><article><small>支出</small><strong>${money(stats.expense)}</strong></article><article><small>结余</small><strong class="${stats.balance < 0 ? 'is-negative' : ''}">${stats.balance < 0 ? '-' : ''}${money(Math.abs(stats.balance))}</strong></article>`;
  const engel = window.LedgerCore.calculateEngelCoefficient(stats.items);
  const hasEngelData = engel.percentage !== null;
  els.reportEngelValue.textContent = hasEngelData ? `${engel.percentage.toFixed(1)}%` : '暂无数据';
  els.reportEngelValue.dataset.empty = String(!hasEngelData);
  els.reportEngelFood.textContent = money(engel.foodExpense);
  els.reportEngelTotal.textContent = money(engel.totalExpense);
  els.reportEngelTrack.hidden = !hasEngelData;
  els.reportEngelBar.style.width = `${hasEngelData ? engel.percentage : 0}%`;
  if (hasEngelData) {
    els.reportEngelTrack.setAttribute('aria-valuenow', String(engel.percentage));
    els.reportEngelTrack.setAttribute('aria-valuetext', `餐饮支出占统计总支出的 ${engel.percentage.toFixed(1)}%`);
  } else {
    els.reportEngelTrack.removeAttribute('aria-valuenow');
    els.reportEngelTrack.removeAttribute('aria-valuetext');
  }
  const categoryTotals = expenses.reduce((map, item) => { map[item.category] = (map[item.category] || 0) + item.amount; return map; }, {});
  const categories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const maxCategory = categories[0]?.[1] || 1;
  const accent = settings.palette?.accent || DEFAULT_PALETTE.accent;
  const expenseColor = settings.palette?.expense || DEFAULT_PALETTE.expense;
  const chartColors = [accent, mixHex(accent, '#ffffff', .34), '#f0b64b', expenseColor, '#5f88c7', '#9b6cad'];
  const donutGroups = categories.slice(0, 5);
  if (categories.length > 5) donutGroups.push(['其他分类', categories.slice(5).reduce((sum, item) => sum + item[1], 0)]);
  let donutCursor = 0;
  const donutStops = donutGroups.map(([, amount], index) => {
    const start = donutCursor; donutCursor += stats.expense ? amount / stats.expense * 100 : 0;
    return `${chartColors[index]} ${start.toFixed(2)}% ${donutCursor.toFixed(2)}%`;
  });
  els.reportDonut.style.background = donutStops.length ? `conic-gradient(${donutStops.join(',')})` : 'var(--control-surface)';
  els.reportDonutTotal.textContent = compactMoney(stats.expense);
  els.reportDonut.setAttribute('aria-label', donutGroups.length ? donutGroups.map(([name, amount]) => `${name}${Math.round(amount / stats.expense * 100)}%`).join('，') : '本期没有支出');
  els.reportDonutLegend.innerHTML = donutGroups.length ? donutGroups.map(([name, amount], index) => `<div><i style="--legend-color:${chartColors[index]}"></i><span>${escapeHtml(name)}</span><strong>${Math.round(amount / stats.expense * 100)}%</strong></div>`).join('') : '<p>暂无支出数据</p>';
  const trendPeriods = Array.from({ length: 6 }, (_, index) => {
    const offset = index - 5;
    const reference = new Date(range.start.getFullYear(), range.start.getMonth() + offset, settings.cycleStartDay);
    const trendRange = getCycleRange(reference); return { range: trendRange, ...periodStats(trendRange) };
  });
  const trendMax = Math.max(1, ...trendPeriods.flatMap(item => [item.income, item.expense]));
  els.reportTrendChart.innerHTML = trendPeriods.map(item => {
    const incomeHeight = item.income ? Math.max(5, Math.round(item.income / trendMax * 100)) : 0;
    const expenseHeight = item.expense ? Math.max(5, Math.round(item.expense / trendMax * 100)) : 0;
    return `<div class="report-trend-column" aria-label="${item.range.start.getMonth() + 1}月，收入${money(item.income)}，支出${money(item.expense)}"><div><i class="income" style="height:${incomeHeight}%" title="收入 ${money(item.income)}"></i><i class="expense" style="height:${expenseHeight}%" title="支出 ${money(item.expense)}"></i></div><small>${item.range.start.getMonth() + 1}月</small></div>`;
  }).join('');
  els.reportExpenseTotal.textContent = `${expenses.length} 笔 / ${money(stats.expense)}`;
  els.reportCategoryList.innerHTML = categories.length ? categories.map(([name, amount]) => `<article class="report-category-item"><div><strong>${escapeHtml(name)}</strong><span>${stats.expense ? Math.round(amount / stats.expense * 100) : 0}%</span><b>${money(amount)}</b></div><i aria-hidden="true"><span style="width:${Math.max(4, Math.round(amount / maxCategory * 100))}%"></span></i></article>`).join('') : '<p class="report-empty">本期还没有支出记录。</p>';
  const largest = expenses.sort((a, b) => b.amount - a.amount)[0];
  const dailyAverage = stats.expense / daysInRange(range.start, range.end);
  const savingRate = stats.income > 0 ? (stats.balance / stats.income) * 100 : null;
  els.reportInsights.innerHTML = `<article><small>日均支出</small><strong>${money(dailyAverage)}</strong></article><article><small>最大单笔</small><strong>${largest ? money(largest.amount) : money(0)}</strong><span>${largest ? escapeHtml(largest.note || largest.subcategory || largest.category) : '暂无记录'}</span></article><article><small>结余率</small><strong class="${savingRate !== null && savingRate < 0 ? 'is-negative' : ''}">${savingRate === null ? '暂无收入' : `${savingRate.toFixed(1)}%`}</strong></article>`;
}
function openDialog(dialog) {
  if (dialog.open) return;
  playSound('open');
  dialog.showModal();
  history.pushState({ ...history.state, pocketLedgerDialog: dialog.id }, '', location.href);
  document.body.classList.add('dialog-open');
  document.documentElement.classList.add('dialog-open');
}
function openFeatureDrawer() {
  if (!drawerEls.layer.hidden) return;
  playSound('open');
  closePeriodPicker();
  drawerEls.layer.hidden = false;
  drawerEls.drawer.setAttribute('aria-hidden', 'false');
  drawerEls.openButton.setAttribute('aria-expanded', 'true');
  document.body.classList.add('drawer-open');
  document.documentElement.classList.add('drawer-open');
  requestAnimationFrame(() => drawerEls.layer.classList.add('is-open'));
  history.pushState({ ...history.state, pocketLedgerDrawer: true }, '', location.href);
  setTimeout(() => drawerEls.closeButton.focus(), 180);
}
function closeFeatureDrawer() {
  if (drawerEls.layer.hidden) return;
  if (!pendingDrawerAction) playSound('close');
  drawerEls.layer.classList.remove('is-open');
  drawerEls.drawer.setAttribute('aria-hidden', 'true');
  drawerEls.openButton.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('drawer-open');
  document.documentElement.classList.remove('drawer-open');
  window.setTimeout(() => { if (!drawerEls.layer.classList.contains('is-open')) drawerEls.layer.hidden = true; }, 220);
  if (history.state?.pocketLedgerDrawer) { drawerHistoryBackInProgress = true; history.back(); }
  else if (pendingDrawerAction) { const action = pendingDrawerAction; pendingDrawerAction = null; window.setTimeout(action, 230); }
  drawerEls.openButton.focus();
}
function runAfterDrawerClose(action) { pendingDrawerAction = action; closeFeatureDrawer(); }
function handleAppPopState() {
  if (drawerHistoryBackInProgress) {
    drawerHistoryBackInProgress = false;
    if (pendingDrawerAction) { const action = pendingDrawerAction; pendingDrawerAction = null; window.setTimeout(action, 230); }
    return;
  }
  if (!drawerEls.layer.hidden) {
    drawerEls.layer.classList.remove('is-open');
    drawerEls.drawer.setAttribute('aria-hidden', 'true');
    drawerEls.openButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
    document.documentElement.classList.remove('drawer-open');
    window.setTimeout(() => { drawerEls.layer.hidden = true; }, 220);
    drawerEls.openButton.focus();
    return;
  }
  closeOpenDialogFromHistory();
}
function closeDialog(dialog) { dialog.close(); }
function releaseDialogHistory(dialog) {
  if (!closingDialogFromHistory && history.state?.pocketLedgerDialog === dialog.id) { dialogHistoryBackInProgress = true; history.back(); }
}
function closeOpenDialogFromHistory() {
  if (dialogHistoryBackInProgress) { dialogHistoryBackInProgress = false; return; }
  const dialog = [...appDialogs].reverse().find(item => item.open); if (!dialog) return;
  closingDialogFromHistory = true; dialog.close(); closingDialogFromHistory = false;
}
function syncPageScrollLock() {
  const hasOpenDialog = appDialogs.some(dialog => dialog.open);
  document.body.classList.toggle('dialog-open', hasOpenDialog);
  document.documentElement.classList.toggle('dialog-open', hasOpenDialog);
}
function openSettings() {
  openSettingsDialog('all');
}
function openBudgetSettings() {
  openSettingsDialog('budget');
}
function openSettingsDialog(mode) {
  const budgetOnly = mode === 'budget';
  els.settingsDialog.dataset.mode = budgetOnly ? 'budget' : 'all';
  els.settingsDialogEyebrow.textContent = budgetOnly ? '本期与分类预算' : '周期与个性化';
  els.settingsDialogTitle.textContent = budgetOnly ? '预算管理' : '账本设置';
  els.settingsDialogHelp.textContent = budgetOnly ? '设置本期总预算，并按需要建立可合并多个分类的预算组。' : '在这里修改账本名称、记账周期和页面外观。所有设置只保存在当前设备。';
  els.settingsSaveButton.textContent = budgetOnly ? '保存预算' : '保存全部设置';
  els.cycleStartDay.innerHTML = Array.from({ length: 28 }, (_, index) => { const day = index + 1; return `<option value="${day}" ${day === settings.cycleStartDay ? 'selected' : ''}>${day} 号</option>`; }).join('');
  draftBudgetBranches = normalizeBudgetGroups(settings.budgetBranches).map(item => ({ ...item, categories: [...item.categories] }));
  populateBranchCategories();
  els.bookTitle.value = settings.bookTitle; els.bookStartDate.value = settings.bookStartDate || localDate(new Date());
  els.monthlyBudget.value = settings.monthlyBudget || ''; els.budgetEnabled.checked = settings.budgetEnabled !== false; els.budgetOverspendAlert.checked = settings.budgetOverspendAlert !== false; syncBudgetControls();
  pendingBackgroundImage = settings.backgroundImage || ''; pendingLedgerCardImage = settings.ledgerCardImage || '';
  els.desktopShortcutName.value = settings.desktopShortcutName || settings.bookTitle || '小账本'; pendingDesktopShortcutIcon = settings.desktopShortcutIcon || ''; els.desktopShortcutIcon.value = ''; updateDesktopShortcutPreview(); setDesktopShortcutStatus('原应用图标会保留，自定义入口不会影响账本数据。');
  els.backgroundBlur.value = String(settings.backgroundBlur || 0); updateBackgroundBlurPreview();
  els.backgroundOpacity.value = String(Math.round((settings.backgroundOpacity ?? 1) * 100)); updateBackgroundOpacityPreview();
  els.widgetContent.value = settings.widgetContent || 'quick'; els.widgetFontSize.value = String(settings.widgetFontSize || 16); els.widgetBackgroundOpacity.value = String(Math.round((settings.widgetBackgroundOpacity ?? .9) * 100)); updateWidgetSettingsPreview();
  els.soundEnabled.checked = settings.soundEnabled !== false; els.soundVolume.value = String(Math.round((settings.soundVolume ?? .3) * 100)); updateSoundVolumePreview();
  els.cropEditor.hidden = true; cropState = null;
  const palette = { ...DEFAULT_PALETTE, ...(settings.palette || {}) };
  setPaletteInputs(palette);
  const paletteMode = settings.paletteMode === 'custom' || Object.keys(DEFAULT_PALETTE).some(key => palette[key].toLowerCase() !== DEFAULT_PALETTE[key].toLowerCase()) ? 'custom' : 'default';
  els.settingsForm.querySelector(`input[name="paletteMode"][value="${paletteMode}"]`).checked = true; updatePaletteMode(false);
  const choice = els.settingsForm.querySelector(`input[name="background"][value="${settings.background}"]`);
  (choice || els.settingsForm.querySelector('input[name="background"][value="paper"]')).checked = true;
  updateBackgroundImageStatus(); updateLedgerCardImageStatus(); updatePeriodPreview(); refreshDesktopPetStatus(); activateSettingsTab(budgetOnly ? 'budget' : activeSettingsTab, false); openDialog(els.settingsDialog);
}
function activateSettingsTab(tabName, focus = true) {
  const next = ['basic', 'budget', 'theme', 'widget'].includes(tabName) ? tabName : 'basic';
  activeSettingsTab = next;
  els.settingsDialog.dataset.activeTab = next;
  els.settingsTabs.forEach(tab => {
    const selected = tab.dataset.settingsTab === next;
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  });
  els.settingsPanels.forEach(panel => {
    const selected = panel.dataset.settingsPanel === next;
    panel.hidden = !selected;
    panel.classList.toggle('is-active', selected);
  });
}
function toggleCalendarPeriodPicker() {
  if (!els.calendarPeriodPicker.hidden) { closeCalendarPeriodPicker(); return; }
  closePeriodPicker();
  calendarPeriodPickerYear = getCycleRange(viewReferenceDate).start.getFullYear();
  renderCalendarPeriodPicker();
  els.calendarPeriodPicker.hidden = false;
  els.calendarPeriodPickerButton.setAttribute('aria-expanded', 'true');
}
function closeCalendarPeriodPicker() {
  els.calendarPeriodPicker.hidden = true;
  els.calendarPeriodPickerButton.setAttribute('aria-expanded', 'false');
}
function renderCalendarPeriodPicker() {
  const viewed = getCycleRange(viewReferenceDate).start;
  els.calendarPeriodPickerYear.textContent = `${calendarPeriodPickerYear} 年`;
  els.calendarPeriodMonthGrid.innerHTML = Array.from({ length: 12 }, (_, month) => `<button type="button" data-calendar-period-month="${month}" ${viewed.getFullYear() === calendarPeriodPickerYear && viewed.getMonth() === month ? 'aria-current="date"' : ''}>${month + 1} 月</button>`).join('');
  els.calendarPeriodMonthGrid.querySelectorAll('[data-calendar-period-month]').forEach(button => button.addEventListener('click', () => {
    viewReferenceDate = new Date(calendarPeriodPickerYear, Number(button.dataset.calendarPeriodMonth), settings.cycleStartDay);
    closeCalendarPeriodPicker(); render();
  }));
}
function handleSettingsTabKeydown(event) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const tabs = els.settingsTabs;
  const current = tabs.indexOf(event.currentTarget);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
  activateSettingsTab(tabs[index].dataset.settingsTab);
}
function syncBudgetControls() {
  els.budgetControls.disabled = !els.budgetEnabled.checked;
  els.budgetControls.setAttribute('aria-disabled', String(!els.budgetEnabled.checked));
}
function updatePeriodPreview() { const range = getCycleRange(today, Number(els.cycleStartDay.value || settings.cycleStartDay)); els.periodPreview.textContent = `当前周期：${displayDate(range.start)} - ${displayDate(range.end)}`; updateBudgetPreview(); }
function updateBudgetPreview() {
  const range = getCycleRange(today, Number(els.cycleStartDay.value || settings.cycleStartDay));
  const budget = Math.max(0, Number(els.monthlyBudget.value) || 0);
  els.dailyBudgetPreview.textContent = els.budgetEnabled.checked && budget ? `初始每日预算：${money(budget / daysInRange(range.start, range.end))}。实际每日额度会按本期剩余预算动态调整。` : '预算当前关闭，已填写的金额和预算组会保留。';
  renderBudgetBranchEditor();
}
function palettePairs() {
  return [
    ['page', els.pageColor], ['ledger', els.ledgerColor], ['gauge', els.gaugeColor], ['surface', els.surfaceColor],
    ['accent', els.accentColor], ['income', els.incomeColor], ['expense', els.expenseColor]
  ];
}
function setPaletteInputs(palette) {
  palettePairs().forEach(([key, picker]) => {
    picker.value = palette[key]; const hex = document.querySelector(`#${picker.id}Hex`);
    hex.value = palette[key].toUpperCase(); hex.setAttribute('aria-invalid', 'false');
  });
  updatePresetSelection(palette);
}
function updatePresetSelection(palette) {
  document.querySelectorAll('[data-palette-preset]').forEach(button => {
    const preset = PALETTE_PRESETS[button.dataset.palettePreset];
    const selected = preset && Object.keys(DEFAULT_PALETTE).every(key => preset[key].toLowerCase() === palette[key].toLowerCase());
    button.setAttribute('aria-pressed', String(selected));
  });
}
function updatePaletteMode(resetDefault = true) {
  const mode = els.settingsForm.querySelector('input[name="paletteMode"]:checked').value;
  if (mode === 'default' && resetDefault) setPaletteInputs(DEFAULT_PALETTE);
  els.paletteOptions.hidden = mode !== 'custom';
  if (mode !== 'custom') els.paletteOptions.open = false;
  els.paletteHelp.textContent = mode === 'custom' ? '输入六位色号，例如 #2F6FCE；右侧色块会同步预览。' : '当前使用账本蓝默认配色，选择“自定义色号”即可分别修改。';
}
function setupPaletteControls() {
  document.querySelectorAll('input[name="paletteMode"]').forEach(input => input.addEventListener('change', () => updatePaletteMode(true)));
  document.querySelectorAll('[data-palette-preset]').forEach(button => button.addEventListener('click', () => {
    setPaletteInputs(PALETTE_PRESETS[button.dataset.palettePreset]);
    els.settingsForm.querySelector('input[name="paletteMode"][value="custom"]').checked = true;
    updatePaletteMode(false);
  }));
  palettePairs().forEach(([, picker]) => {
    const hex = document.querySelector(`#${picker.id}Hex`);
    picker.addEventListener('input', () => {
      hex.value = picker.value.toUpperCase(); hex.setAttribute('aria-invalid', 'false');
      updatePresetSelection(Object.fromEntries(palettePairs().map(([key, input]) => [key, input.value])));
      els.settingsForm.querySelector('input[name="paletteMode"][value="custom"]').checked = true; updatePaletteMode(false);
    });
    hex.addEventListener('input', () => {
      let value = hex.value.trim(); if (/^[0-9A-F]{6}$/i.test(value)) value = `#${value}`;
      const valid = /^#[0-9A-F]{6}$/i.test(value); hex.setAttribute('aria-invalid', String(!valid));
      if (valid) { hex.value = value.toUpperCase(); picker.value = value; updatePresetSelection(Object.fromEntries(palettePairs().map(([key, input]) => [key, input.value]))); els.settingsForm.querySelector('input[name="paletteMode"][value="custom"]').checked = true; updatePaletteMode(false); }
    });
  });
}
function populateBranchCategories() {
  const selected = new Set([...els.branchCategoryOptions.querySelectorAll('input:checked')].map(input => input.value));
  const used = new Set(draftBudgetBranches.flatMap(item => item.categories));
  els.branchCategoryOptions.innerHTML = categoryGroups.expense.map(item => {
    const unavailable = used.has(item.name);
    return `<label><input type="checkbox" name="branchGroupCategory" value="${escapeHtml(item.name)}"${selected.has(item.name) && !unavailable ? ' checked' : ''}${unavailable ? ' disabled' : ''}><span>${iconSvg(item.icon)}<b>${escapeHtml(item.label || item.name)}</b>${unavailable ? '<small>已分组</small>' : ''}</span></label>`;
  }).join('');
}
function addBudgetBranch() {
  const categories = [...els.branchCategoryOptions.querySelectorAll('input:checked:not(:disabled)')].map(input => input.value);
  const amount = Number(els.branchAmount.value);
  if (!categories.length) { alert('请至少选择一个支出分类。'); return; }
  if (!Number.isFinite(amount) || amount <= 0) { alert('请填写大于 0 的预算金额。'); els.branchAmount.focus(); return; }
  const fallbackName = categories.join('、');
  draftBudgetBranches.push({ id: `budget-group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name: els.branchName.value.trim() || fallbackName, categories, amount: Math.round(amount * 100) / 100 });
  els.branchName.value = ''; els.branchAmount.value = '';
  populateBranchCategories(); renderBudgetBranchEditor();
}
function removeBudgetBranch(id) {
  draftBudgetBranches = draftBudgetBranches.filter(item => item.id !== id);
  populateBranchCategories(); renderBudgetBranchEditor();
}
function renderBudgetBranchEditor() {
  const total = Math.max(0, Number(els.monthlyBudget.value) || 0);
  const allocated = draftBudgetBranches.reduce((sum, item) => sum + item.amount, 0);
  const difference = total - allocated;
  els.branchAllocationSummary.textContent = difference >= 0 ? `未分配 ${money(difference)}` : `超出 ${money(Math.abs(difference))}`;
  els.branchAllocationSummary.dataset.state = difference < 0 ? 'over' : 'normal';
  if (!draftBudgetBranches.length) { els.budgetBranchList.innerHTML = '<p class="branch-edit-empty">还没有预算组，可从上方选择分类并添加。</p>'; return; }
  els.budgetBranchList.innerHTML = draftBudgetBranches.map(item => `<div class="branch-edit-item"><div class="branch-edit-copy"><strong>${escapeHtml(item.name)}</strong><small>${item.categories.map(escapeHtml).join(' + ')}</small></div><span>${money(item.amount)}</span><button type="button" class="branch-remove" data-remove-branch="${escapeHtml(item.id)}" aria-label="删除${escapeHtml(item.name)}预算组">删除</button></div>`).join('');
  els.budgetBranchList.querySelectorAll('[data-remove-branch]').forEach(button => button.addEventListener('click', () => removeBudgetBranch(button.dataset.removeBranch)));
}
function applyAppearance() {
  const background = ['paper','warm','mint','photo'].includes(settings.background) ? settings.background : 'paper';
  const font = 'sans';
  const palette = { ...DEFAULT_PALETTE, ...(settings.palette || {}) };
  document.body.dataset.background = background; document.body.dataset.balanceFont = font;
  const pageColor = background === 'warm' ? '#f6eadb' : background === 'mint' ? '#eaf2fc' : palette.page;
  document.documentElement.style.setProperty('--paper', pageColor); document.body.style.setProperty('--paper', pageColor);
  document.documentElement.style.setProperty('--ledger-card', palette.ledger);
  document.documentElement.style.setProperty('--gauge-card', palette.gauge);
  document.documentElement.style.setProperty('--record-surface', palette.surface);
  document.documentElement.style.setProperty('--ledger-green', palette.accent);
  document.documentElement.style.setProperty('--ledger-green-soft', mixHex(palette.accent, '#ffffff', .84));
  document.documentElement.style.setProperty('--control-surface', mixHex(palette.accent, '#ffffff', .9));
  document.documentElement.style.setProperty('--income-color', palette.income);
  document.documentElement.style.setProperty('--expense-red', palette.expense);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pageColor);
  document.documentElement.style.setProperty('--custom-bg-image', settings.backgroundImage ? `url("${settings.backgroundImage}")` : 'none');
  document.documentElement.style.setProperty('--ledger-card-image', settings.ledgerCardImage ? `url("${settings.ledgerCardImage}")` : 'none');
  els.ledgerCard.classList.toggle('has-custom-background', Boolean(settings.ledgerCardImage));
  document.documentElement.style.setProperty('--background-blur', `${settings.backgroundBlur || 0}px`);
  document.documentElement.style.setProperty('--background-opacity', String(settings.backgroundOpacity ?? 1));
  els.appTitle.textContent = settings.bookTitle || '小账本'; document.title = settings.bookTitle || '小账本';
}
function mixHex(from, to, amount) {
  const parse = value => value.replace('#','').match(/.{2}/g).map(part => parseInt(part, 16));
  const a = parse(from); const b = parse(to);
  return `#${a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2,'0')).join('')}`;
}
function launcherShortcutPlugin() {
  return window.Capacitor?.Plugins?.LauncherShortcut?.apply ? window.Capacitor.Plugins.LauncherShortcut : null;
}
function desktopPetPlugin() {
  return window.Capacitor?.Plugins?.DesktopPet || null;
}
function setDesktopPetStatus(message, state = 'normal') {
  els.desktopPetStatus.textContent = message;
  els.desktopPetStatus.dataset.state = state;
}
function setPetdexImportStatus(message, state = 'normal') {
  els.petdexImportStatus.textContent = message;
  els.petdexImportStatus.dataset.state = state;
}
const PETDEX_ANIMATIONS = [
  ['IDLE', '待机'], ['RUNNING_RIGHT', '向右跑'], ['RUNNING_LEFT', '向左跑'],
  ['WAVING', '挥手'], ['JUMPING', '跳跃'], ['FAILED', '失败'],
  ['WAITING', '等待'], ['RUNNING', '奔跑'], ['REVIEW', '回顾']
];
const PETDEX_MOMENT_CONTROLS = {
  idle: els.petdexAnimationIdle,
  dragLeft: els.petdexAnimationDragLeft,
  dragRight: els.petdexAnimationDragRight,
  entryOpen: els.petdexAnimationEntryOpen,
  saved: els.petdexAnimationSaved
};
function setupPetdexAnimationOptions() {
  const options = PETDEX_ANIMATIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  Object.values(PETDEX_MOMENT_CONTROLS).forEach(select => { select.innerHTML = options; });
}
setupPetdexAnimationOptions();
function updatePetdexSizeValue() {
  els.petdexSizePercentValue.textContent = `${els.petdexSizePercent.value}%`;
}
function updatePetdexIdleIntervalValue() {
  els.petdexIdleIntervalSecondsValue.textContent = `${els.petdexIdleIntervalSeconds.value} 秒`;
}
function populatePetdexSettings(result) {
  const size = Math.min(140, Math.max(40, Number(result?.petdexSizePercent) || 80));
  els.petdexSizePercent.value = String(size);
  updatePetdexSizeValue();
  const idleIntervalSeconds = Math.min(120, Math.max(5, Number(result?.petdexIdleIntervalSeconds) || 30));
  els.petdexIdleIntervalSeconds.value = String(idleIntervalSeconds);
  updatePetdexIdleIntervalValue();
  Object.entries(PETDEX_MOMENT_CONTROLS).forEach(([moment, select]) => {
    const selected = String(result?.[`${moment}Animation`] || '');
    select.value = PETDEX_ANIMATIONS.some(([value]) => value === selected) ? selected : PETDEX_ANIMATIONS[0][0];
  });
}
function petdexSettingsPayload() {
  const payload = {
    sizePercent: Number(els.petdexSizePercent.value) || 80,
    idleIntervalSeconds: Number(els.petdexIdleIntervalSeconds.value) || 30
  };
  Object.entries(PETDEX_MOMENT_CONTROLS).forEach(([moment, select]) => { payload[`${moment}Animation`] = select.value; });
  return payload;
}
function setPetdexSettingsStatus(message, state = 'normal') {
  els.petdexSettingsStatus.textContent = message;
  els.petdexSettingsStatus.dataset.state = state;
}
function applyDesktopPetState(result) {
  const enabled = Boolean(result?.enabled && result?.hasPermission);
  els.desktopPetEnabled.checked = enabled;
  const petdexActive = result?.petType === 'petdex';
  els.petdexCustomization.hidden = !petdexActive;
  if (petdexActive) populatePetdexSettings(result);
  els.desktopPetName.textContent = result?.petName || '原桌宠';
  els.desktopPetPreview.src = petdexActive && result?.previewDataUrl
    ? result.previewDataUrl
    : 'assets/desktop-pet/pet-chibi-pixel-peek-left-256.png';
  els.desktopPetPreview.style.imageRendering = petdexActive ? 'auto' : 'pixelated';
  els.desktopPetSource.hidden = !petdexActive || !result?.petSourceUrl;
  if (!els.desktopPetSource.hidden) els.desktopPetSource.href = result.petSourceUrl;
  els.useOriginalPetButton.hidden = !result?.hasImportedPetdex;
  els.useOriginalPetButton.dataset.petAction = petdexActive ? 'original' : 'imported';
  els.useOriginalPetButton.textContent = petdexActive ? '换回原桌宠' : '使用已导入桌宠';
  if (result?.permissionRequired || (!result?.hasPermission && !enabled)) {
    setDesktopPetStatus('需要允许“显示在其他应用上层”，授权后桌宠才会出现。', 'warning');
  } else if (enabled) {
    setDesktopPetStatus(result?.running ? '桌宠正在屏幕左侧待命。' : '桌宠已启动，正在显示到屏幕边缘。', 'success');
  } else {
    setDesktopPetStatus('桌宠当前关闭，不会在后台运行。');
  }
}
async function applyPetdexSettings() {
  const DesktopPet = desktopPetPlugin();
  if (!DesktopPet) { setPetdexSettingsStatus('网页预览不能应用桌宠设置，请在 Android 安装版中操作。', 'warning'); return; }
  els.applyPetdexSettingsButton.disabled = true;
  els.applyPetdexSettingsButton.setAttribute('aria-busy', 'true');
  setPetdexSettingsStatus('正在应用桌宠大小和动画…');
  try {
    const result = await DesktopPet.configurePetdex(petdexSettingsPayload());
    applyDesktopPetState(result);
    setPetdexSettingsStatus('PetDex 桌宠设置已应用。', 'success');
    playSound('success');
  } catch (error) {
    setPetdexSettingsStatus(error?.message || '桌宠设置没有应用，请重试。', 'error');
  } finally {
    els.applyPetdexSettingsButton.disabled = false;
    els.applyPetdexSettingsButton.removeAttribute('aria-busy');
  }
}
async function resetPetdexSettings() {
  const DesktopPet = desktopPetPlugin();
  if (!DesktopPet) { setPetdexSettingsStatus('网页预览不能重置桌宠设置，请在 Android 安装版中操作。', 'warning'); return; }
  els.resetPetdexSettingsButton.disabled = true;
  try {
    const result = await DesktopPet.resetPetdexSettings();
    applyDesktopPetState(result);
    setPetdexSettingsStatus('已恢复为 80% 大小和 PetDex 默认动画对应。', 'success');
  } catch (error) {
    setPetdexSettingsStatus(error?.message || '桌宠设置没有重置，请重试。', 'error');
  } finally {
    els.resetPetdexSettingsButton.disabled = false;
  }
}
async function refreshDesktopPetStatus() {
  const DesktopPet = desktopPetPlugin();
  if (!DesktopPet) {
    els.desktopPetEnabled.checked = false;
    els.desktopPetEnabled.disabled = true;
    setDesktopPetStatus('网页预览不支持桌宠，请在 Android 安装版中启用。');
    return;
  }
  els.desktopPetEnabled.disabled = true;
  try { applyDesktopPetState(await DesktopPet.status()); }
  catch { setDesktopPetStatus('暂时无法读取桌宠状态，请重新打开设置。', 'error'); }
  finally { els.desktopPetEnabled.disabled = false; }
}
async function handleDesktopPetToggle() {
  const DesktopPet = desktopPetPlugin();
  if (!DesktopPet) { await refreshDesktopPetStatus(); return; }
  const shouldEnable = els.desktopPetEnabled.checked;
  els.desktopPetEnabled.disabled = true;
  setDesktopPetStatus(shouldEnable ? '正在请求系统显示权限…' : '正在关闭桌宠…');
  try {
    const result = shouldEnable ? await DesktopPet.enable() : await DesktopPet.disable();
    applyDesktopPetState(result);
    if (result?.enabled) playSound('success');
  } catch {
    els.desktopPetEnabled.checked = !shouldEnable;
    setDesktopPetStatus('桌宠操作没有完成，请检查系统悬浮窗权限。', 'error');
  } finally {
    els.desktopPetEnabled.disabled = false;
  }
}
async function handlePetdexImport() {
  const DesktopPet = desktopPetPlugin();
  const url = els.petdexPetUrl.value.trim();
  if (!DesktopPet) {
    setPetdexImportStatus('网页预览不能导入，请在 Android 安装版中操作。', 'warning');
    return;
  }
  if (!url) {
    setPetdexImportStatus('请粘贴 PetDex 桌宠页面链接。', 'error');
    els.petdexPetUrl.focus();
    return;
  }
  els.importPetdexButton.disabled = true;
  els.importPetdexButton.setAttribute('aria-busy', 'true');
  setPetdexImportStatus('正在从 PetDex 下载并检查桌宠素材…');
  try {
    const result = await DesktopPet.importPetdex({ url });
    applyDesktopPetState(result);
    els.petdexPetUrl.value = '';
    setPetdexImportStatus(`已导入并使用“${result?.petName || 'PetDex 桌宠'}”，现在可以离线显示。`, 'success');
    playSound('success');
  } catch (error) {
    setPetdexImportStatus(error?.message || 'PetDex 桌宠导入失败，请检查网络后重试。', 'error');
  } finally {
    els.importPetdexButton.disabled = false;
    els.importPetdexButton.removeAttribute('aria-busy');
  }
}
async function handlePetSourceSwitch() {
  const DesktopPet = desktopPetPlugin();
  if (!DesktopPet) return;
  const useOriginal = els.useOriginalPetButton.dataset.petAction === 'original';
  els.useOriginalPetButton.disabled = true;
  try {
    const result = useOriginal ? await DesktopPet.useOriginal() : await DesktopPet.useImported();
    applyDesktopPetState(result);
    setPetdexImportStatus(useOriginal ? '已换回原桌宠，下载的 PetDex 素材仍保留。' : `已重新使用“${result?.petName || 'PetDex 桌宠'}”。`, 'success');
  } catch (error) {
    setPetdexImportStatus(error?.message || '桌宠切换失败，请重试。', 'error');
  } finally {
    els.useOriginalPetButton.disabled = false;
  }
}
function setDesktopShortcutStatus(message, state = 'normal') {
  els.desktopShortcutStatus.textContent = message;
  els.desktopShortcutStatus.dataset.state = state;
}
function updateDesktopShortcutPreview() {
  els.desktopShortcutPreviewImage.src = pendingDesktopShortcutIcon || 'icon.svg';
  els.desktopShortcutPreviewName.textContent = els.desktopShortcutName.value.trim() || '小账本';
}
function resizeShortcutIcon(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = reject;
    image.onload = () => {
      const size = 192; const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
      const context = canvas.getContext('2d'); if (!context) { reject(new Error('canvas-unavailable')); return; }
      const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
      const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
      context.clearRect(0, 0, size, size); context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.src = source;
  });
}
async function handleDesktopShortcutIcon() {
  const file = els.desktopShortcutIcon.files[0]; if (!file) return;
  if (file.size > 8 * 1024 * 1024) { setDesktopShortcutStatus('图片太大，请选择小于 8MB 的图片。', 'error'); els.desktopShortcutIcon.value = ''; return; }
  try {
    pendingDesktopShortcutIcon = await resizeShortcutIcon(await readImageFile(file));
    updateDesktopShortcutPreview(); setDesktopShortcutStatus('已选择自定义图标，点击下方按钮添加到桌面。');
  } catch { setDesktopShortcutStatus('无法读取图片，请换一张 JPG、PNG 或 WebP 图片。', 'error'); }
}
function useOriginalDesktopIcon() {
  pendingDesktopShortcutIcon = ''; els.desktopShortcutIcon.value = ''; updateDesktopShortcutPreview();
  setDesktopShortcutStatus('已恢复原图标，点击下方按钮更新桌面入口。');
}
async function applyDesktopShortcut() {
  const name = els.desktopShortcutName.value.trim() || '小账本';
  const plugin = launcherShortcutPlugin();
  if (!plugin) { setDesktopShortcutStatus('网页预览不能修改手机桌面，请在安装版中使用。', 'error'); return; }
  els.applyDesktopShortcutButton.disabled = true; els.applyDesktopShortcutButton.setAttribute('aria-busy', 'true');
  setDesktopShortcutStatus('正在请求系统添加桌面入口…');
  try {
    const result = await plugin.apply({ name, iconDataUrl: pendingDesktopShortcutIcon });
    settings.desktopShortcutName = name; settings.desktopShortcutIcon = pendingDesktopShortcutIcon;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); playSound('success');
    setDesktopShortcutStatus(result?.state === 'updated' ? '桌面入口已更新。' : '请在系统弹窗中确认添加到主屏幕。', 'success');
  } catch {
    setDesktopShortcutStatus('当前桌面不支持自动添加，请尝试长按桌面后添加快捷方式。', 'error');
  } finally {
    els.applyDesktopShortcutButton.disabled = false; els.applyDesktopShortcutButton.removeAttribute('aria-busy');
  }
}
async function handleBackgroundImage() {
  const file = els.backgroundImage.files[0]; if (!file) return;
  if (file.size > 12 * 1024 * 1024) { alert('图片太大，请选择小于 12MB 的图片。'); els.backgroundImage.value = ''; return; }
  try { const source = await readImageFile(file); openBackgroundCrop(source, 'page'); }
  catch { alert('无法读取这张图片，请换一张 JPG、PNG 或 WebP 图片。'); }
}
function readImageFile(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = reject; reader.onload = () => resolve(reader.result); reader.readAsDataURL(file); }); }
async function handleLedgerCardImage() {
  const file = els.ledgerCardImage.files[0]; if (!file) return;
  if (file.size > 12 * 1024 * 1024) { alert('图片太大，请选择小于 12MB 的图片。'); els.ledgerCardImage.value = ''; return; }
  try {
    const source = await readImageFile(file);
    openBackgroundCrop(source, 'ledger');
  } catch { alert('无法读取这张图片，请换一张 JPG、PNG 或 WebP 图片。'); }
}
function previewLedgerCardImage(source) {
  document.documentElement.style.setProperty('--ledger-card-image', source ? `url("${source}")` : 'none');
  els.ledgerCard.classList.toggle('has-custom-background', Boolean(source));
}
function removeLedgerCardImage() { pendingLedgerCardImage = ''; els.ledgerCardImage.value = ''; previewLedgerCardImage(''); updateLedgerCardImageStatus(); }
function updateLedgerCardImageStatus() { els.ledgerCardImageStatus.textContent = pendingLedgerCardImage ? '已选择图片，保存后生效' : '当前使用主题颜色'; }
function openBackgroundCrop(source, target = 'page') {
  els.cropEditor.hidden = false; els.cropZoom.value = '1';
  els.cropFrame.classList.toggle('is-ledger-card', target === 'ledger');
  document.querySelector('#cropEditorTitle').textContent = target === 'ledger' ? '裁剪结余卡片背景' : '裁剪页面背景';
  els.applyCropButton.textContent = target === 'ledger' ? '使用这个卡片裁剪' : '使用这个裁剪';
  els.cropImage.onload = () => { cropState = { offsetX: 0, offsetY: 0, dragX: 0, dragY: 0, target }; requestAnimationFrame(updateCropPreview); };
  els.cropImage.src = source; els.cropEditor.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
}
function cropMetrics() {
  if (!cropState || !els.cropImage.naturalWidth) return null;
  const frame = els.cropFrame.getBoundingClientRect(); const zoom = Number(els.cropZoom.value);
  const baseScale = Math.max(frame.width / els.cropImage.naturalWidth, frame.height / els.cropImage.naturalHeight);
  const scale = baseScale * zoom; const width = els.cropImage.naturalWidth * scale; const height = els.cropImage.naturalHeight * scale;
  const maxX = Math.max(0, (width - frame.width) / 2); const maxY = Math.max(0, (height - frame.height) / 2);
  cropState.offsetX = Math.max(-maxX, Math.min(maxX, cropState.offsetX)); cropState.offsetY = Math.max(-maxY, Math.min(maxY, cropState.offsetY));
  return { frame, scale, width, height };
}
function updateCropPreview() {
  const metrics = cropMetrics(); if (!metrics) return;
  els.cropImage.style.width = `${metrics.width}px`; els.cropImage.style.height = `${metrics.height}px`;
  els.cropImage.style.transform = `translate(calc(-50% + ${cropState.offsetX}px), calc(-50% + ${cropState.offsetY}px))`;
  els.cropZoomValue.textContent = `${Math.round(Number(els.cropZoom.value) * 100)}%`;
}
function setupCropDrag() {
  let pointerId = null; let startX = 0; let startY = 0; let originX = 0; let originY = 0;
  els.cropFrame.addEventListener('pointerdown', event => {
    if (!cropState || pointerId !== null || event.button !== 0) return;
    pointerId = event.pointerId; startX = event.clientX; startY = event.clientY; originX = cropState.offsetX; originY = cropState.offsetY; els.cropFrame.setPointerCapture(pointerId);
  });
  els.cropFrame.addEventListener('pointermove', event => { if (event.pointerId !== pointerId) return; cropState.offsetX = originX + event.clientX - startX; cropState.offsetY = originY + event.clientY - startY; updateCropPreview(); });
  const end = event => { if (event.pointerId !== pointerId) return; if (els.cropFrame.hasPointerCapture(pointerId)) els.cropFrame.releasePointerCapture(pointerId); pointerId = null; };
  els.cropFrame.addEventListener('pointerup', end); els.cropFrame.addEventListener('pointercancel', end);
}
function applyBackgroundCrop() {
  const metrics = cropMetrics(); if (!metrics) return;
  const sx = (metrics.width / 2 - metrics.frame.width / 2 - cropState.offsetX) / metrics.scale;
  const sy = (metrics.height / 2 - metrics.frame.height / 2 - cropState.offsetY) / metrics.scale;
  const sw = metrics.frame.width / metrics.scale; const sh = metrics.frame.height / metrics.scale;
  const isLedger = cropState.target === 'ledger';
  const canvas = document.createElement('canvas'); canvas.width = isLedger ? 1400 : 900; canvas.height = isLedger ? 900 : 1600;
  canvas.getContext('2d').drawImage(els.cropImage, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  if (isLedger) {
    pendingLedgerCardImage = canvas.toDataURL('image/jpeg', .82); previewLedgerCardImage(pendingLedgerCardImage); updateLedgerCardImageStatus();
  } else {
    pendingBackgroundImage = canvas.toDataURL('image/jpeg', .82);
    els.settingsForm.querySelector('input[name="background"][value="photo"]').checked = true;
    document.documentElement.style.setProperty('--custom-bg-image', `url("${pendingBackgroundImage}")`); document.body.dataset.background = 'photo'; updateBackgroundImageStatus();
  }
  els.cropEditor.hidden = true; cropState = null;
}
function cancelBackgroundCrop() { const target = cropState?.target; els.cropEditor.hidden = true; cropState = null; if (target === 'ledger') els.ledgerCardImage.value = ''; else els.backgroundImage.value = ''; }
function updateBackgroundImageStatus() { els.backgroundImageStatus.textContent = pendingBackgroundImage ? '已选择背景图片，可重新上传替换' : '图片只保存在当前设备'; }
function updateBackgroundBlurPreview() {
  const value = Math.min(20, Math.max(0, Number(els.backgroundBlur.value) || 0));
  els.backgroundBlurValue.textContent = `${value} px`;
  els.backgroundBlur.style.setProperty('--blur-progress', `${value / 20 * 100}%`);
  document.documentElement.style.setProperty('--background-blur', `${value}px`);
}
function updateBackgroundOpacityPreview() {
  const value = Math.min(100, Math.max(20, Number(els.backgroundOpacity.value) || 100));
  els.backgroundOpacityValue.textContent = `${value}%`;
  els.backgroundOpacity.style.setProperty('--blur-progress', `${(value - 20) / 80 * 100}%`);
  document.documentElement.style.setProperty('--background-opacity', String(value / 100));
}
function updateSoundVolumePreview() { const value = Math.min(100, Math.max(0, Number(els.soundVolume.value) || 0)); els.soundVolumeValue.textContent = `${value}%`; els.soundVolume.disabled = !els.soundEnabled.checked; }
function updateWidgetSettingsPreview() {
  const fontSize = Math.min(20, Math.max(12, Number(els.widgetFontSize.value) || 16));
  const opacity = Math.min(100, Math.max(40, Number(els.widgetBackgroundOpacity.value) || 90));
  els.widgetFontSizeValue.textContent = `${fontSize}`;
  els.widgetBackgroundOpacityValue.textContent = `${opacity}%`;
}
function resetWidgetSettingsDraft() {
  els.widgetContent.value = 'quick';
  els.widgetFontSize.value = '16';
  els.widgetBackgroundOpacity.value = '90';
  updateWidgetSettingsPreview();
}
function resetAppearanceDraft() {
  els.settingsForm.querySelector('input[name="background"][value="paper"]').checked = true;
  setPaletteInputs(DEFAULT_PALETTE); els.settingsForm.querySelector('input[name="paletteMode"][value="default"]').checked = true; updatePaletteMode(false);
  pendingBackgroundImage = ''; pendingLedgerCardImage = ''; els.backgroundImage.value = ''; els.ledgerCardImage.value = ''; els.backgroundBlur.value = '0'; els.backgroundOpacity.value = '100'; updateBackgroundBlurPreview(); updateBackgroundOpacityPreview(); updateBackgroundImageStatus(); previewLedgerCardImage(''); updateLedgerCardImageStatus();
}
function handleCalculatorButton(event) {
  const action = event.currentTarget.dataset.calc;
  const value = event.currentTarget.dataset.value;
  if (action === 'digit') inputCalculatorDigit(value);
  else if (action === 'decimal') inputCalculatorDecimal();
  else if (action === 'operator') chooseCalculatorOperator(value);
  else if (action === 'backspace') backspaceCalculator();
  else if (action === 'clear') resetCalculator();
}
function handleCalculatorKeyboard(event) {
  if (!els.dialog.open) return;
  const active = document.activeElement;
  if (active && active.matches('[data-calc]')) return;
  if (active && !active.readOnly && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName)) return;
  if (/^\d$/.test(event.key)) inputCalculatorDigit(event.key);
  else if (event.key === '.') inputCalculatorDecimal();
  else if (['+', '-'].includes(event.key)) chooseCalculatorOperator(event.key === '-' ? '−' : '+');
  else if (event.key === 'Enter') { event.preventDefault(); els.form.requestSubmit(); }
  else if (event.key === 'Backspace') backspaceCalculator();
  else if (event.key === 'Escape') return;
  else return;
  event.preventDefault();
}
function inputCalculatorDigit(digit) {
  const digitsOnly = calculatorValue.replace(/[-.]/g, '');
  if (calculatorWaiting) { calculatorValue = digit; calculatorWaiting = false; }
  else if (calculatorValue === '0') calculatorValue = digit;
  else if (digitsOnly.length < 10) calculatorValue += digit;
  updateCalculatorDisplay();
}
function inputCalculatorDecimal() {
  if (calculatorWaiting) { calculatorValue = '0.'; calculatorWaiting = false; }
  else if (!calculatorValue.includes('.')) calculatorValue += '.';
  updateCalculatorDisplay();
}
function chooseCalculatorOperator(operator) {
  const current = Number(calculatorValue);
  if (calculatorOperator && !calculatorWaiting) {
    const result = calculateValues(calculatorStored, current, calculatorOperator);
    if (result === null) return;
    calculatorValue = formatCalculatorNumber(result);
    calculatorStored = result;
  } else calculatorStored = current;
  calculatorOperator = operator;
  calculatorWaiting = true;
  document.querySelector('#calculatorHistory').textContent = `${formatCalculatorNumber(calculatorStored)} ${operator}`;
  updateCalculatorDisplay(false);
}
function finishCalculator() {
  if (!calculatorOperator || calculatorStored === null) return;
  const current = Number(calculatorValue);
  const result = calculateValues(calculatorStored, current, calculatorOperator);
  if (result === null) return;
  document.querySelector('#calculatorHistory').textContent = `${formatCalculatorNumber(calculatorStored)} ${calculatorOperator} ${formatCalculatorNumber(current)} ＝`;
  calculatorValue = formatCalculatorNumber(result);
  calculatorStored = null;
  calculatorOperator = null;
  calculatorWaiting = true;
  updateCalculatorDisplay(false);
}
function calculateValues(left, right, operator) {
  let result;
  if (operator === '+') result = left + right;
  else if (operator === '−') result = left - right;
  else return null;
  return Math.round((result + Number.EPSILON) * 100) / 100;
}
function backspaceCalculator() {
  if (calculatorWaiting) return;
  calculatorValue = calculatorValue.length > 1 ? calculatorValue.slice(0, -1) : '0';
  if (calculatorValue === '-') calculatorValue = '0';
  updateCalculatorDisplay();
}
function resetCalculator() {
  calculatorValue = '0'; calculatorStored = null; calculatorOperator = null; calculatorWaiting = false;
  document.querySelector('#calculatorHistory').textContent = '直接输入金额，或进行计算';
  updateCalculatorDisplay(false);
}
function formatCalculatorNumber(value) {
  if (!Number.isFinite(Number(value))) return '0';
  return String(Math.round((Number(value) + Number.EPSILON) * 100) / 100);
}
function updateCalculatorDisplay(resetHistory = true) {
  els.amount.value = calculatorValue;
  if (resetHistory && !calculatorOperator) document.querySelector('#calculatorHistory').textContent = '直接输入金额，或进行计算';
}
function populateFilterCategories() {
  const type = document.querySelector('input[name="filterType"]:checked').value;
  const previous = els.filterCategory.value;
  const source = type === 'all' ? [...categoryGroups.expense, ...categoryGroups.income] : categoryGroups[type];
  const names = [...new Set(source.map(item => item.name))];
  els.filterCategory.innerHTML = '<option value="all">全部分类</option>' + names.map(name => `<option value="${name}">${name}</option>`).join('');
  els.filterCategory.value = names.includes(previous) ? previous : 'all';
}
function resetFilters() {
  els.searchInput.value = '';
  document.querySelector('input[name="filterType"][value="all"]').checked = true;
  els.filterDate.value = '';
  populateFilterCategories();
  els.filterCategory.value = 'all';
  document.querySelector('#filterDetails').open = false;
  render();
  els.searchInput.focus();
}
function getFilteredTransactions(range) {
  const query = els.searchInput.value.trim().toLocaleLowerCase('zh-CN');
  const type = document.querySelector('input[name="filterType"]:checked').value;
  const category = els.filterCategory.value;
  const date = els.filterDate.value;
  const startKey = range ? localDate(range.start) : ''; const endKey = range ? localDate(range.end) : '';
  return transactions.filter(item => {
    const searchable = `${item.note || ''} ${item.category || ''} ${item.subcategory || ''}`.toLocaleLowerCase('zh-CN');
    return (!range || (item.date >= startKey && item.date <= endKey)) && (!query || searchable.includes(query)) && (type === 'all' || item.type === type) && (category === 'all' || item.category === category) && (!date || item.date === date);
  });
}
function hasActiveFilters() {
  return Boolean(els.searchInput.value.trim() || els.filterDate.value || els.filterCategory.value !== 'all' || document.querySelector('input[name="filterType"]:checked').value !== 'all');
}
function formatDateHeading(dateKey) {
  const currentKey = localDate(today);
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (dateKey === currentKey) return '今天';
  if (dateKey === localDate(yesterday)) return '昨天';
  const [year, month, day] = dateKey.split('-').map(Number);
  const weekday = ['日','一','二','三','四','五','六'][new Date(year, month - 1, day).getDay()];
  return `${year} 年 ${month} 月 ${day} 日 · 周${weekday}`;
}
function renderTransaction(item) {
  const category = findCategory(item.type, item.category); const detail = item.subcategory || item.category; const title = item.note || detail;
  const flags = `${item.includeInStats ? '' : '<i>不计收支</i>'}${item.type === 'expense' && !item.includeInBudget ? '<i>不计预算</i>' : ''}`;
  return `<div class="transaction-swipe" data-swipe-id="${item.id}"><div class="swipe-delete-bg" aria-hidden="true">删除记录</div><article class="transaction"><button type="button" class="edit-card-button" data-edit="${item.id}" aria-label="修改${escapeHtml(title)}这笔记录"></button><div class="category-icon">${iconSvg(category ? category.icon : 'more')}</div><div class="transaction-copy"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(item.category)}${item.subcategory ? ` / ${escapeHtml(item.subcategory)}` : ''}${flags ? `<span class="transaction-flags">${flags}</span>` : ''}</p></div><strong class="transaction-amount ${item.type}">${item.type === 'expense' ? '−' : '+'}${money(item.amount)}</strong><button type="button" class="delete-button" data-delete="${item.id}" aria-label="删除${escapeHtml(title)}这笔记录">${iconSvg('trash')}</button></article></div>`;
}
function setBudgetMeter(track, bar, amountElement, detailElement, remaining, budget, spent, periodLabel) {
  const meter = track.closest('.mini-budget-gauge');
  const over = remaining < 0;
  meter.classList.toggle('is-alerting', over && settings.budgetOverspendAlert !== false);
  const ratio = budget > 0 ? Math.max(0, Math.min(remaining / budget, 1)) : 0;
  const state = over ? 'over' : ratio <= .2 ? 'low' : 'normal';
  meter.dataset.state = state;
  bar.style.strokeDashoffset = String(100 - Math.round((over ? 1 : ratio) * 100));
  amountElement.textContent = over ? `超 ${money(Math.abs(remaining))}` : money(remaining);
  amountElement.title = over ? `已超出 ${money(Math.abs(remaining))}` : `剩余 ${money(remaining)}`;
  detailElement.textContent = `已用 ${money(spent)} · 预算 ${money(budget)}`;
  track.setAttribute('aria-valuenow', String(Math.round(over ? 0 : ratio * 100)));
  track.setAttribute('aria-valuetext', over ? `已超出 ${money(Math.abs(remaining))}` : `剩余 ${money(remaining)}`);
}
function compactMoney(value) {
  if (value >= 10000) return `¥\u00A0${(value / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}万`;
  if (value >= 1000) return `¥\u00A0${(value / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}K`;
  return `¥\u00A0${value.toLocaleString('zh-CN', { maximumFractionDigits: value < 100 ? 1 : 0 })}`;
}
function currentCalendarMode() {
  return CALENDAR_MODES.find(item => item.id === spendingCalendarMode) || CALENDAR_MODES[0];
}
function updateCalendarModeControls(total) {
  const mode = currentCalendarMode();
  els.calendarModeTabs.forEach(button => {
    const selected = button.dataset.calendarMode === mode.id;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  els.calendarExpenseTotal.textContent = compactMoney(total);
  els.calendarExpenseTotal.setAttribute('aria-label', `本期合计${money(total)}`);
  els.calendarHelp.textContent = mode.help;
  els.spendingCalendarViewport.setAttribute('aria-label', `${mode.label}日历`);
  els.spendingCalendar.setAttribute('aria-label', `本期每日${mode.label}日历`);
}
function renderSpendingCalendar(range) {
  const startKey = localDate(range.start); const endKey = localDate(range.end);
  const periodItems = transactions.filter(item => item.date >= startKey && item.date <= endKey);
  const { total, daily: expenses } = calculateExpenseStatistics(periodItems, spendingCalendarMode);
  els.calendarPeriodLabel.textContent = `${displayDate(range.start)} - ${displayDate(range.end)}`;
  updateCalendarModeControls(total);
  const blanks = Array.from({ length: (range.start.getDay() + 6) % 7 }, () => '<span class="calendar-blank" aria-hidden="true"></span>').join('');
  const days = [];
  for (let cursor = new Date(range.start); cursor <= range.end; cursor.setDate(cursor.getDate() + 1)) {
    const date = new Date(cursor); const key = localDate(date); const spent = expenses[key] || 0;
    const dateLabel = date.getDate() === 1 || key === startKey ? `${date.getMonth() + 1}/${date.getDate()}` : String(date.getDate());
    days.push(`<div class="calendar-day${spent ? ' has-expense' : ''}${key === localDate(today) ? ' is-today' : ''}" aria-label="${displayDate(date)}${spent ? `支出${money(spent)}` : '没有支出'}"><time datetime="${key}">${dateLabel}</time><strong>${spent ? compactMoney(spent) : '无'}</strong></div>`);
  }
  els.spendingCalendar.innerHTML = blanks + days.join('');
}
function changeSpendingCalendarMode(nextMode, direction = 0, dragOffset = 0, animateChange = true) {
  if (!CALENDAR_MODES.some(item => item.id === nextMode)) return;
  if (nextMode === spendingCalendarMode) {
    els.spendingCalendar.style.transform = '';
    els.spendingCalendar.style.opacity = '';
    return;
  }
  const token = ++calendarAnimationToken;
  els.spendingCalendar.getAnimations().forEach(animation => animation.cancel());
  spendingCalendarMode = nextMode;
  localStorage.setItem(CALENDAR_MODE_KEY, spendingCalendarMode);
  const range = getCycleRange(viewReferenceDate);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motionDirection = direction || 1;
  if (!animateChange || reducedMotion || !els.spendingCalendar.animate) {
    els.spendingCalendar.style.transform = '';
    els.spendingCalendar.style.opacity = '';
    renderSpendingCalendar(range);
    return;
  }
  els.calendarModeTabs.forEach(button => {
    const selected = button.dataset.calendarMode === spendingCalendarMode;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  els.spendingCalendar.style.transform = '';
  els.spendingCalendar.style.opacity = '';
  const exitTarget = motionDirection > 0 ? -28 : 28;
  const exit = els.spendingCalendar.animate([
    { transform: `translateX(${dragOffset}px)`, opacity: Math.max(.55, 1 - Math.abs(dragOffset) / 260) },
    { transform: `translateX(${exitTarget}px)`, opacity: 0 }
  ], { duration: 90, easing: 'cubic-bezier(0.25, 1, 0.5, 1)', fill: 'forwards' });
  exit.finished.then(() => {
    if (token !== calendarAnimationToken) return;
    exit.cancel();
    renderSpendingCalendar(range);
    els.spendingCalendar.animate([
      { transform: `translateX(${-exitTarget}px)`, opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 }
    ], { duration: 180, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' });
  }).catch(() => {});
}
function setupSpendingCalendarControls() {
  els.calendarModeTabs.forEach(button => {
    button.addEventListener('click', () => {
      const currentIndex = CALENDAR_MODES.findIndex(item => item.id === spendingCalendarMode);
      const nextIndex = CALENDAR_MODES.findIndex(item => item.id === button.dataset.calendarMode);
      changeSpendingCalendarMode(button.dataset.calendarMode, Math.sign(nextIndex - currentIndex));
    });
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const currentIndex = CALENDAR_MODES.findIndex(item => item.id === spendingCalendarMode);
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = (currentIndex + offset + CALENDAR_MODES.length) % CALENDAR_MODES.length;
      changeSpendingCalendarMode(CALENDAR_MODES[nextIndex].id, offset, 0, false);
      els.calendarModeTabs[nextIndex].focus();
    });
  });
  let pointerId = null; let startX = 0; let startY = 0; let lastX = 0; let lastTime = 0; let velocity = 0; let axis = null;
  const resetDrag = () => {
    els.spendingCalendarViewport.classList.remove('is-dragging');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.spendingCalendar.style.transition = '';
      els.spendingCalendar.style.transform = '';
      els.spendingCalendar.style.opacity = '';
      return;
    }
    els.spendingCalendar.style.transition = 'transform 180ms cubic-bezier(0.25, 1, 0.5, 1), opacity 180ms cubic-bezier(0.25, 1, 0.5, 1)';
    els.spendingCalendar.style.transform = '';
    els.spendingCalendar.style.opacity = '';
    setTimeout(() => { els.spendingCalendar.style.transition = ''; }, 180);
  };
  els.spendingCalendarViewport.addEventListener('pointerdown', event => {
    if (pointerId !== null || event.button !== 0) return;
    pointerId = event.pointerId; startX = lastX = event.clientX; startY = event.clientY; lastTime = performance.now(); velocity = 0; axis = null;
    els.spendingCalendarViewport.setPointerCapture(pointerId);
  });
  els.spendingCalendarViewport.addEventListener('pointermove', event => {
    if (event.pointerId !== pointerId) return;
    const dx = event.clientX - startX; const dy = event.clientY - startY;
    if (!axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
    if (axis !== 'x') return;
    event.preventDefault();
    els.spendingCalendarViewport.classList.add('is-dragging');
    const now = performance.now(); velocity = (event.clientX - lastX) / Math.max(1, now - lastTime); lastX = event.clientX; lastTime = now;
    const currentIndex = CALENDAR_MODES.findIndex(item => item.id === spendingCalendarMode);
    const atBoundary = (currentIndex === 0 && dx > 0) || (currentIndex === CALENDAR_MODES.length - 1 && dx < 0);
    const offset = atBoundary ? dx * .3 : dx;
    els.spendingCalendar.style.transition = 'none';
    els.spendingCalendar.style.transform = `translateX(${offset}px)`;
    els.spendingCalendar.style.opacity = String(Math.max(.55, 1 - Math.abs(offset) / 260));
  });
  const finish = event => {
    if (event.pointerId !== pointerId) return;
    const dx = event.clientX - startX;
    if (els.spendingCalendarViewport.hasPointerCapture(pointerId)) els.spendingCalendarViewport.releasePointerCapture(pointerId);
    pointerId = null;
    els.spendingCalendarViewport.classList.remove('is-dragging');
    if (axis !== 'x') { axis = null; resetDrag(); return; }
    const direction = dx < 0 ? 1 : -1;
    const currentIndex = CALENDAR_MODES.findIndex(item => item.id === spendingCalendarMode);
    const nextIndex = currentIndex + direction;
    const shouldChange = nextIndex >= 0 && nextIndex < CALENDAR_MODES.length && (Math.abs(dx) >= 48 || (Math.abs(dx) >= 20 && Math.abs(velocity) > .35));
    axis = null;
    if (shouldChange) changeSpendingCalendarMode(CALENDAR_MODES[nextIndex].id, direction, dx);
    else resetDrag();
  };
  els.spendingCalendarViewport.addEventListener('pointerup', finish);
  els.spendingCalendarViewport.addEventListener('pointercancel', event => {
    if (event.pointerId !== pointerId) return;
    pointerId = null; axis = null; resetDrag();
  });
}
function renderBudget(range, budgetSummary) {
  const budget = budgetSummary.budget;
  const periodExpense = budgetSummary.spent;
  const enabled = settings.budgetEnabled !== false && Number.isFinite(budget) && budget > 0;
  els.budgetSettingsButton.hidden = !enabled; els.budgetEmpty.hidden = enabled; els.budgetMeters.hidden = !enabled;
  els.branchBudgetPanel.hidden = !enabled || !settings.budgetBranches.length;
  if (!enabled) return;
  const focusDate = isViewingCurrentPeriod() ? today : range.end; const focusKey = localDate(focusDate);
  const startKey = localDate(range.start); const endKey = localDate(range.end);
  const spentBeforeFocus = transactions.filter(item => item.includeInBudget && item.date >= startKey && item.date < focusKey).reduce((sum, item) => sum + item.amount, 0);
  const remainingDays = Math.max(1, daysInRange(focusDate, range.end));
  const dailyBudget = Math.max(0, (budget - spentBeforeFocus) / remainingDays);
  const focusExpense = transactions.filter(item => item.includeInBudget && item.date === focusKey).reduce((sum, item) => sum + item.amount, 0);
  const focusLabel = isViewingCurrentPeriod() ? '今日' : `${focusDate.getMonth() + 1}月${focusDate.getDate()}日`;
  els.dailyBudgetLabel.textContent = `${focusLabel}剩余`;
  setBudgetMeter(els.dailyBudgetTrack, els.dailyBudgetBar, els.dailyBudgetRemaining, els.dailyBudgetDetail, dailyBudget - focusExpense, dailyBudget, focusExpense, focusLabel);
  setBudgetMeter(els.monthlyBudgetTrack, els.monthlyBudgetBar, els.monthlyBudgetRemaining, els.monthlyBudgetDetail, budgetSummary.remaining, budget, periodExpense, '本期');
  const branches = settings.budgetBranches || [];
  const allocated = branches.reduce((sum, item) => sum + item.amount, 0);
  els.branchBudgetSummary.textContent = `${branches.length} 个预算组 · 未分配 ${money(Math.max(0, budget - allocated))}`;
  els.branchBudgetDashboard.innerHTML = branches.map(branch => {
    const periodItems = transactions.filter(item => item.date >= startKey && item.date <= endKey);
    const { spent, remaining, over } = calculateBudgetGroupUsage(periodItems, branch);
    const ratio = over ? Math.min(Math.abs(remaining) / branch.amount, 1) : Math.max(0, Math.min(remaining / branch.amount, 1));
    const categories = branch.categories.map(escapeHtml).join(' + ');
    return `<article class="branch-budget-item" data-state="${over ? 'over' : ratio <= .2 ? 'low' : 'normal'}"><header><h3>${escapeHtml(branch.name)}</h3><strong>${over ? `超出 ${money(Math.abs(remaining))}` : `剩余 ${money(remaining)}`}</strong></header><div class="meter-track" role="progressbar" aria-label="${escapeHtml(branch.name)}预算剩余比例" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${over ? 0 : Math.round(ratio * 100)}" aria-valuetext="${over ? `已超出 ${money(Math.abs(remaining))}` : `剩余 ${money(remaining)}`}"><span style="width:${Math.round(ratio * 100)}%"></span></div><p>${categories} · 已用 ${money(spent)} / 预算 ${money(branch.amount)}</p></article>`;
  }).join('');
}
function render() {
  const range = getCycleRange(viewReferenceDate); const startKey = localDate(range.start); const endKey = localDate(range.end);
  els.monthLabel.textContent = `${displayDate(range.start)} - ${displayDate(range.end)}`;
  els.periodPickerButton.setAttribute('aria-label', `选择账期，当前为${displayDate(range.start)}至${displayDate(range.end)}`);
  els.returnCurrentButton.hidden = isViewingCurrentPeriod();
  els.calendarPeriodPickerButton.textContent = `${range.start.getFullYear()} 年 ${range.start.getMonth() + 1} 月账期`;
  els.calendarPeriodPickerButton.setAttribute('aria-label', `选择月历账期，当前为${displayDate(range.start)}至${displayDate(range.end)}`);
  els.calendarReturnCurrentButton.hidden = isViewingCurrentPeriod();
  const current = transactions.filter(item => item.date >= startKey && item.date <= endKey);
  const budgetSummary = calculateBudgetSummary(current, settings.monthlyBudget);
  const { income, expense, balance } = budgetSummary;
  els.incomeTotal.textContent = money(income); els.expenseTotal.textContent = money(expense); els.balance.textContent = money(balance);
  const budgetEnabled = settings.budgetEnabled !== false && Number.isFinite(settings.monthlyBudget) && settings.monthlyBudget > 0;
  if (budgetEnabled) {
    const outsideBalance = budgetSummary.outsideBalance;
    els.budgetOutsideBalance.textContent = money(outsideBalance);
    els.budgetOutsideBalance.setAttribute('aria-label', `预算外结余 ${outsideBalance.toFixed(2)} 元`);
    els.budgetOutsideBalance.classList.toggle('is-negative', outsideBalance < 0);
  } else {
    els.budgetOutsideBalance.textContent = '未启用';
    els.budgetOutsideBalance.setAttribute('aria-label', '预算外结余未启用');
    els.budgetOutsideBalance.classList.remove('is-negative');
  }
  renderBudget(range, budgetSummary);
  renderSpendingCalendar(range);
  const clear = document.querySelector('#clearButton'); clear.disabled = transactions.length === 0; clear.setAttribute('aria-hidden', transactions.length === 0 ? 'true' : 'false');
  const detailFilterCount = Number(els.filterCategory.value !== 'all') + Number(Boolean(els.filterDate.value));
  els.activeFilterCount.textContent = detailFilterCount ? String(detailFilterCount) : '';
  if (!transactions.length) { els.resultSummary.textContent = ''; els.list.replaceChildren(document.querySelector('#emptyTemplate').content.cloneNode(true)); return; }
  const ordered = getFilteredTransactions(range).sort((a,b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  els.resultSummary.textContent = hasActiveFilters() ? `找到 ${ordered.length} 笔记录` : `共 ${ordered.length} 笔记录`;
  if (!ordered.length) {
    els.list.innerHTML = hasActiveFilters() ? '<div class="empty-state"><div class="empty-mark">筛</div><h3>没有符合条件的记录</h3><p>换一个关键词或清除筛选后再看看。</p><button type="button" class="reset-button no-results-reset">清除全部筛选</button></div>' : '<div class="empty-state"><div class="empty-mark">账</div><h3>这个账期还没有记录</h3><p>切换其他账期，或点击“记一笔”添加记录。</p></div>';
    els.list.querySelector('.no-results-reset')?.addEventListener('click', resetFilters);
    return;
  }
  const groups = new Map();
  ordered.forEach(item => { if (!groups.has(item.date)) groups.set(item.date, []); groups.get(item.date).push(item); });
  els.list.innerHTML = [...groups.entries()].map(([dateKey, items]) => {
    const { income: dailyIncome, expense: dailyExpense } = calculatePeriodStats(items);
    const totals = [dailyExpense ? `支出 ${money(dailyExpense)}` : '', dailyIncome ? `收入 ${money(dailyIncome)}` : ''].filter(Boolean).join(' · ');
    return `<section class="date-group" aria-labelledby="date-${dateKey}"><header class="date-heading"><h3 id="date-${dateKey}">${formatDateHeading(dateKey)}</h3><p>${totals}</p></header>${items.map(renderTransaction).join('')}</section>`;
  }).join('');
  els.list.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', () => requestDelete(button.dataset.delete, null, button)));
  els.list.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => {
    const wrapper = button.closest('.transaction-swipe');
    if (wrapper.dataset.suppressEdit === 'true') { delete wrapper.dataset.suppressEdit; return; }
    editTransaction(button.dataset.edit);
  }));
  attachSwipeHandlers();
}
function attachSwipeHandlers() {
  els.list.querySelectorAll('.transaction-swipe').forEach(wrapper => {
    const card = wrapper.querySelector('.transaction');
    let pointerId = null; let startX = 0; let startY = 0; let lastX = 0; let lastTime = 0; let velocity = 0; let horizontal = false;
    wrapper.addEventListener('pointerdown', event => {
      const control = event.target.closest('button');
      if (pointerId !== null || event.button !== 0 || (control && !control.matches('.edit-card-button'))) return;
      pointerId = event.pointerId; startX = lastX = event.clientX; startY = event.clientY; lastTime = performance.now(); velocity = 0; horizontal = false;
      wrapper.setPointerCapture(pointerId);
    });
    wrapper.addEventListener('pointermove', event => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - startX; const dy = event.clientY - startY;
      if (!horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { horizontal = true; wrapper.dataset.suppressEdit = 'true'; }
      if (!horizontal) return;
      const now = performance.now(); velocity = (event.clientX - lastX) / Math.max(1, now - lastTime); lastX = event.clientX; lastTime = now;
      const left = Math.min(0, dx); const damped = left < -132 ? -132 + (left + 132) * .25 : left;
      wrapper.classList.add('is-dragging'); card.style.transform = `translateX(${damped}px)`;
    });
    const finish = event => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - startX; const shouldDelete = horizontal && dx < -20 && (dx < -76 || velocity < -.45);
      wrapper.classList.remove('is-dragging'); card.style.transform = '';
      if (wrapper.hasPointerCapture(pointerId)) wrapper.releasePointerCapture(pointerId);
      pointerId = null;
      if (shouldDelete) requestDelete(wrapper.dataset.swipeId, wrapper, wrapper);
      if (horizontal) setTimeout(() => { delete wrapper.dataset.suppressEdit; }, 400);
    };
    wrapper.addEventListener('pointerup', finish);
    wrapper.addEventListener('pointercancel', event => {
      if (event.pointerId !== pointerId) return;
      wrapper.classList.remove('is-dragging'); card.style.transform = ''; delete wrapper.dataset.suppressEdit; pointerId = null;
    });
  });
}
function requestDelete(id, wrapper, trigger) {
  const index = transactions.findIndex(item => item.id === id); if (index < 0 || els.deleteDialog.open) return;
  const item = transactions[index]; pendingDelete = { item, index, wrapper, trigger };
  if (wrapper) { wrapper.classList.remove('is-dragging'); wrapper.querySelector('.transaction').style.transform = 'translateX(-92px)'; }
  const title = item.note || item.subcategory || item.category;
  els.deleteRecordPreview.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(item.category)} · ${item.type === 'expense' ? '支出' : '收入'} ${money(item.amount)}</span>`;
  openDialog(els.deleteDialog); els.confirmDeleteButton.focus();
}
function cancelDelete() {
  if (!pendingDelete) { closeDialog(els.deleteDialog); return; }
  const { wrapper, trigger } = pendingDelete;
  if (wrapper?.isConnected) wrapper.querySelector('.transaction').style.transform = '';
  pendingDelete = null; closeDialog(els.deleteDialog);
  if (trigger?.isConnected) trigger.focus();
}
function confirmDelete() {
  if (!pendingDelete) return;
  playSound('delete');
  const { item, index, wrapper } = pendingDelete; pendingDelete = null; closeDialog(els.deleteDialog);
  if (wrapper?.isConnected) {
    wrapper.querySelector('.transaction').style.transform = ''; wrapper.classList.add('is-removing');
  }
  window.setTimeout(() => { const currentIndex = transactions.findIndex(entry => entry.id === item.id); if (currentIndex >= 0) transactions.splice(currentIndex, 1); saveTransactions(); render(); showUndo(item, index); }, wrapper && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 180 : 0);
}
function showUndo(item, index) {
  clearTimeout(undoTimer); pendingUndo = { item, index };
  els.undoMessage.textContent = `已删除「${item.note || item.subcategory || item.category}」记录`;
  els.undoToast.hidden = false; undoTimer = setTimeout(hideUndo, 5000);
}
function hideUndo() { clearTimeout(undoTimer); undoTimer = null; pendingUndo = null; els.undoToast.hidden = true; }
function undoLastDelete() {
  if (!pendingUndo) return; const { item, index } = pendingUndo;
  transactions.splice(Math.min(index, transactions.length), 0, item); saveTransactions(); hideUndo(); render(); playSound('undo');
}
function clearAll() { if (transactions.length && confirm('确定清空全部账目吗？此操作无法撤销。')) { transactions = []; saveTransactions(); render(); } }
async function exportData() {
  const backup = { version: 4, exportedAt: new Date().toISOString(), settings, transactions, recurringBills, savingsGoals };
  const content = JSON.stringify(backup, null, 2);
  const filename = `小账本备份-${localDate(new Date())}.json`;
  const nativeExporter = window.Capacitor?.Plugins?.BackupExport;
  if (window.Capacitor?.isNativePlatform?.() && nativeExporter?.saveJson) {
    try {
      const result = await window.Capacitor.Plugins.BackupExport.saveJson({ filename, content });
      if (result?.saved) playSound('complete');
    } catch (error) {
      alert(`导出失败：${error?.message || '无法写入所选位置，请换一个文件夹重试。'}`);
    }
    return;
  }
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  playSound('complete');
}
function escapeHtml(value) { const div = document.createElement('div'); div.textContent = value; return div.innerHTML; }

let freshSelectId = 0;
function enhanceSelects() {
  document.querySelectorAll('select:not([data-fresh-select])').forEach(select => {
    select.dataset.freshSelect = 'true';
    select.classList.add('fresh-select-native');
    select.tabIndex = -1;
    const wrapper = document.createElement('div'); wrapper.className = 'fresh-select';
    select.parentNode.insertBefore(wrapper, select); wrapper.appendChild(select);
    const id = `fresh-select-${++freshSelectId}`;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'fresh-select-button'; button.setAttribute('aria-haspopup', 'listbox'); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', id);
    const menu = document.createElement('div'); menu.id = id; menu.className = 'fresh-select-menu'; menu.setAttribute('role', 'listbox');
    wrapper.appendChild(button); wrapper.appendChild(menu);
    const refresh = () => {
      button.textContent = select.selectedOptions[0]?.textContent || '请选择'; button.disabled = select.disabled;
      menu.innerHTML = [...select.options].map((option, index) => `<button type="button" class="fresh-select-option" role="option" data-option-index="${index}" aria-selected="${option.selected}">${escapeHtml(option.textContent)}</button>`).join('');
      menu.querySelectorAll('[data-option-index]').forEach(optionButton => optionButton.addEventListener('click', event => {
        event.preventDefault(); event.stopPropagation();
        select.selectedIndex = Number(optionButton.dataset.optionIndex);
        select.dispatchEvent(new Event('change', { bubbles: true }));
        refresh(); closeFreshSelect(button, menu); button.focus();
      }));
    };
    const open = () => {
      closeAllFreshSelects(button);
      refresh();
      const rect = button.getBoundingClientRect(); const menuHeight = Math.min(280, Math.max(52, select.options.length * 46 + 12));
      const below = window.innerHeight - rect.bottom; const openAbove = below < Math.min(menuHeight, 220) && rect.top > below;
      menu.dataset.direction = openAbove ? 'up' : 'down';
      menu.dataset.open = 'true'; button.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() => (menu.querySelector('[aria-selected="true"]') || menu.querySelector('.fresh-select-option'))?.focus());
    };
    button.addEventListener('click', () => button.getAttribute('aria-expanded') === 'true' ? closeFreshSelect(button, menu) : open());
    button.addEventListener('keydown', event => { if (['ArrowDown','Enter',' '].includes(event.key)) { event.preventDefault(); open(); } });
    menu.addEventListener('keydown', event => {
      const options = [...menu.querySelectorAll('.fresh-select-option')]; const current = options.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); options[(current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus(); }
      else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); document.activeElement?.click(); }
      else if (event.key === 'Escape') { event.preventDefault(); closeFreshSelect(button, menu); button.focus(); }
    });
    new MutationObserver(refresh).observe(select, { childList: true, subtree: true, attributes: true });
    select.addEventListener('change', refresh); refresh();
  });
}
function closeFreshSelect(button, menu) {
  delete menu.dataset.open;
  button.setAttribute('aria-expanded', 'false');
}
function closeAllFreshSelects(exceptButton) {
  document.querySelectorAll('.fresh-select-button[aria-expanded="true"]').forEach(button => {
    if (button !== exceptButton) closeFreshSelect(button, document.querySelector(`#${button.getAttribute('aria-controls')}`));
  });
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.fresh-select, .fresh-select-menu')) closeAllFreshSelects();
  if (!event.target.closest('.period-heading')) closePeriodPicker();
  if (!event.target.closest('.calendar-period-navigation, .calendar-period-picker')) closeCalendarPeriodPicker();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!drawerEls.layer.hidden) { event.preventDefault(); closeFeatureDrawer(); return; }
  if (!els.periodPicker.hidden) { closePeriodPicker(); els.periodPickerButton.focus(); }
  else if (!els.calendarPeriodPicker.hidden) { closeCalendarPeriodPicker(); els.calendarPeriodPickerButton.focus(); }
});

applyAppearance(); categoryPicker.reset('expense'); populateFilterCategories(); enhanceSelects(); render();
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.Capacitor?.isNativePlatform?.()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}
