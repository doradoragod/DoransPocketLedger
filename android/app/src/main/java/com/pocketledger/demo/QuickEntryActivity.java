package com.pocketledger.demo;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.Toast;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

public class QuickEntryActivity extends Activity {
    public static final String EXTRA_PET_MODE = "desktop_pet_quick_mode";
    public static final String EXTRA_WIDGET_MODE = "widget_quick_mode";
    public static final String EXTRA_DEFAULT_TYPE = "quick_entry_default_type";
    public static final String EXTRA_ANCHOR_X = "quick_entry_anchor_x";
    public static final String EXTRA_ANCHOR_Y = "quick_entry_anchor_y";
    public static final String EXTRA_ANCHOR_LEFT = "quick_entry_anchor_left";
    private final Calendar selectedDate = Calendar.getInstance();
    private final Map<String, String[]> expenseCategories = new LinkedHashMap<>();
    private final Map<String, String[]> incomeCategories = new LinkedHashMap<>();
    private EditText amountInput;
    private EditText noteInput;
    private Spinner categoryInput;
    private Spinner subcategoryInput;
    private Switch includeInStats;
    private Switch includeInBudget;
    private Button expenseButton;
    private Button incomeButton;
    private Button dateButton;
    private Button saveButton;
    private LinearLayout sheet;
    private View dragHeader;
    private Window quickEntryWindow;
    private int activeDragPointerId = -1;
    private float dragStartRawX;
    private float dragStartRawY;
    private int dragStartWindowX;
    private int dragStartWindowY;
    private int dragStartScreenX;
    private int dragStartScreenY;
    private boolean income = false;
    private boolean petMode = false;
    private boolean widgetMode = false;
    private boolean savedRecord = false;
    private int accentColor;
    private int surfaceColor;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        petMode = getIntent().getBooleanExtra(EXTRA_PET_MODE, false);
        widgetMode = getIntent().getBooleanExtra(EXTRA_WIDGET_MODE, false);
        setContentView(R.layout.activity_quick_entry);
        Window window = getWindow();
        quickEntryWindow = window;
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        setFinishOnTouchOutside(true);

        bindViews();
        buildCategories();
        applyPalette();
        bindActions();
        setType(widgetMode && "income".equals(getIntent().getStringExtra(EXTRA_DEFAULT_TYPE)));
        updateDateLabel();
        if (petMode || widgetMode) applyPetMode();
        if (petMode) positionPetBubble(window);
        else if (widgetMode) positionWidgetBubble(window);
        else {
            window.setGravity(Gravity.BOTTOM);
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT);
        }
        if (petMode || widgetMode) animateCompactBubble();
        if (petMode || widgetMode) bindCompactBubbleDrag();
        amountInput.requestFocus();
        amountInput.postDelayed(() -> ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(amountInput, InputMethodManager.SHOW_IMPLICIT), 180);
    }

    private void bindViews() {
        sheet = findViewById(R.id.quick_entry_sheet);
        dragHeader = findViewById(R.id.quick_entry_drag_header);
        amountInput = findViewById(R.id.quick_entry_amount);
        noteInput = findViewById(R.id.quick_entry_note);
        categoryInput = findViewById(R.id.quick_entry_category);
        subcategoryInput = findViewById(R.id.quick_entry_subcategory);
        includeInStats = findViewById(R.id.quick_entry_include_stats);
        includeInBudget = findViewById(R.id.quick_entry_include_budget);
        expenseButton = findViewById(R.id.quick_entry_expense);
        incomeButton = findViewById(R.id.quick_entry_income);
        dateButton = findViewById(R.id.quick_entry_date);
        saveButton = findViewById(R.id.quick_entry_save);
    }

    private void buildCategories() {
        expenseCategories.put("餐饮", new String[] { "早餐", "午餐", "晚餐", "外卖", "饮料", "零食", "买菜" });
        expenseCategories.put("交通", new String[] { "公交地铁", "打车", "加油", "停车", "火车机票", "维修保养" });
        expenseCategories.put("购物", new String[] { "日用品", "服饰", "数码", "家居", "美妆", "网购" });
        expenseCategories.put("住房", new String[] { "房租房贷", "水电燃气", "物业", "网络话费", "维修" });
        expenseCategories.put("娱乐", new String[] { "影音会员", "游戏", "运动", "旅行", "聚会" });
        expenseCategories.put("医疗", new String[] { "药品", "看诊", "体检", "保险" });
        expenseCategories.put("教育", new String[] { "书籍", "课程", "考试", "文具" });
        expenseCategories.put("人情", new String[] { "红包", "礼物", "请客", "捐赠" });
        expenseCategories.put("其他", new String[] { "宠物", "手续费", "税费", "其他支出" });
        incomeCategories.put("工资", new String[] { "基本工资", "补贴", "加班费" });
        incomeCategories.put("奖金", new String[] { "绩效奖金", "年终奖", "项目奖金" });
        incomeCategories.put("兼职", new String[] { "兼职收入", "自由职业", "稿费" });
        incomeCategories.put("理财", new String[] { "利息", "基金股票", "分红", "其他收益" });
        incomeCategories.put("报销", new String[] { "差旅报销", "办公报销", "其他报销" });
        incomeCategories.put("退款", new String[] { "购物退款", "服务退款", "押金退回" });
        incomeCategories.put("红包", new String[] { "红包", "礼金", "转账" });
        incomeCategories.put("其他", new String[] { "出售闲置", "意外收入", "其他收入" });
    }

    private void bindActions() {
        findViewById(R.id.quick_entry_close).setOnClickListener(view -> finish());
        expenseButton.setOnClickListener(view -> setType(false));
        incomeButton.setOnClickListener(view -> setType(true));
        includeInStats.setOnCheckedChangeListener((button, checked) -> syncInclusionControls());
        dateButton.setOnClickListener(view -> new DatePickerDialog(this, (picker, year, month, day) -> {
            selectedDate.set(year, month, day); updateDateLabel();
        }, selectedDate.get(Calendar.YEAR), selectedDate.get(Calendar.MONTH), selectedDate.get(Calendar.DAY_OF_MONTH)).show());
        categoryInput.setOnItemSelectedListener(new SimpleItemSelectedListener(this::updateSubcategories));
        saveButton.setOnClickListener(view -> saveRecord());
    }

    private void applyPetMode() {
        ((View) expenseButton.getParent()).setVisibility(View.GONE);
        subcategoryInput.setVisibility(View.GONE);
        ((View) dateButton.getParent()).setVisibility(View.GONE);
        noteInput.setVisibility(View.GONE);
        includeInStats.setVisibility(View.GONE);
        includeInBudget.setVisibility(View.GONE);
        sheet.setElevation(dp(12));
    }

    private void positionPetBubble(Window window) {
        window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        int screenHeight = getResources().getDisplayMetrics().heightPixels;
        int width = Math.min(dp(312), screenWidth - dp(24));
        int anchorX = getIntent().getIntExtra(EXTRA_ANCHOR_X, screenWidth / 2);
        int anchorY = getIntent().getIntExtra(EXTRA_ANCHOR_Y, screenHeight / 2);
        boolean anchorLeft = getIntent().getBooleanExtra(EXTRA_ANCHOR_LEFT, true);
        int x = anchorLeft ? anchorX + dp(38) : anchorX - width - dp(38);
        x = clamp(x, dp(12), screenWidth - width - dp(12));
        int y = clamp(anchorY - dp(72), dp(36), screenHeight - dp(390));

        window.setGravity(Gravity.TOP | Gravity.START);
        WindowManager.LayoutParams params = window.getAttributes();
        params.width = width;
        params.height = WindowManager.LayoutParams.WRAP_CONTENT;
        params.x = x;
        params.y = y;
        window.setAttributes(params);
        sheet.setTag(R.id.quick_entry_sheet, anchorLeft);
    }

    private void positionWidgetBubble(Window window) {
        window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        window.setGravity(Gravity.CENTER);
        WindowManager.LayoutParams params = window.getAttributes();
        params.width = Math.min(dp(320), screenWidth - dp(24));
        params.height = WindowManager.LayoutParams.WRAP_CONTENT;
        params.y = -dp(84);
        window.setAttributes(params);
    }

    private void animateCompactBubble() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O && !android.animation.ValueAnimator.areAnimatorsEnabled()) return;
        sheet.post(() -> {
            boolean fromLeft = !petMode || Boolean.TRUE.equals(sheet.getTag(R.id.quick_entry_sheet));
            sheet.setPivotX(fromLeft ? 0f : sheet.getWidth());
            sheet.setPivotY(sheet.getHeight() * .58f);
            sheet.setAlpha(0f);
            sheet.setScaleX(.86f);
            sheet.setScaleY(.86f);
            sheet.animate()
                .alpha(1f).scaleX(1f).scaleY(1f)
                .setDuration(180)
                .setInterpolator(new android.view.animation.DecelerateInterpolator())
                .start();
        });
    }

    private void bindCompactBubbleDrag() {
        dragHeader.setOnTouchListener((view, event) -> {
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                activeDragPointerId = event.getPointerId(0);
                dragStartRawX = event.getRawX();
                dragStartRawY = event.getRawY();
                WindowManager.LayoutParams params = quickEntryWindow.getAttributes();
                dragStartWindowX = params.x;
                dragStartWindowY = params.y;
                int[] location = new int[2];
                quickEntryWindow.getDecorView().getLocationOnScreen(location);
                dragStartScreenX = location[0];
                dragStartScreenY = location[1];
                view.setPressed(true);
                return true;
            }
            if (activeDragPointerId < 0) return false;
            int pointerIndex = event.findPointerIndex(activeDragPointerId);
            if (pointerIndex < 0) return true;
            if (action == MotionEvent.ACTION_MOVE) {
                WindowManager.LayoutParams params = quickEntryWindow.getAttributes();
                int screenWidth = getResources().getDisplayMetrics().widthPixels;
                int screenHeight = getResources().getDisplayMetrics().heightPixels;
                int margin = dp(8);
                int windowWidth = params.width > 0 ? params.width : sheet.getWidth();
                int windowHeight = Math.max(sheet.getHeight(), dp(220));
                int deltaX = Math.round(event.getRawX() - dragStartRawX);
                int deltaY = Math.round(event.getRawY() - dragStartRawY);
                int nextScreenX = clamp(dragStartScreenX + deltaX, margin, Math.max(margin, screenWidth - windowWidth - margin));
                int nextScreenY = clamp(dragStartScreenY + deltaY, margin, Math.max(margin, screenHeight - windowHeight - margin));
                params.x = dragStartWindowX + nextScreenX - dragStartScreenX;
                params.y = dragStartWindowY + nextScreenY - dragStartScreenY;
                quickEntryWindow.setAttributes(params);
                return true;
            }
            if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                activeDragPointerId = -1;
                view.setPressed(false);
                return true;
            }
            return true;
        });
    }

    private void setType(boolean isIncome) {
        income = isIncome;
        includeInBudget.setEnabled(!income);
        includeInBudget.setChecked(!income);
        syncInclusionControls();
        styleTypeButton(expenseButton, !income);
        styleTypeButton(incomeButton, income);
        updateCategories();
    }

    private void syncInclusionControls() {
        boolean budgetAvailable = !income && includeInStats.isChecked();
        if (!budgetAvailable) includeInBudget.setChecked(false);
        includeInBudget.setEnabled(budgetAvailable);
    }

    private void updateCategories() {
        Map<String, String[]> source = income ? incomeCategories : expenseCategories;
        categoryInput.setAdapter(spinnerAdapter(source.keySet().toArray(new String[0])));
        updateSubcategories();
    }

    private void updateSubcategories() {
        Map<String, String[]> source = income ? incomeCategories : expenseCategories;
        String category = categoryInput.getSelectedItem() == null ? source.keySet().iterator().next() : categoryInput.getSelectedItem().toString();
        subcategoryInput.setAdapter(spinnerAdapter(source.get(category)));
    }

    private ArrayAdapter<String> spinnerAdapter(String[] items) {
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, items);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        return adapter;
    }

    private void saveRecord() {
        double amount;
        try { amount = Double.parseDouble(amountInput.getText().toString().trim()); }
        catch (Exception error) { amount = 0; }
        if (amount <= 0) {
            amountInput.setError("请输入大于 0 的金额");
            amountInput.requestFocus();
            return;
        }
        try {
            JSONObject record = new JSONObject();
            record.put("id", UUID.randomUUID().toString());
            boolean compactMode = petMode || widgetMode;
            record.put("type", compactMode ? "expense" : (income ? "income" : "expense"));
            if (widgetMode && income) record.put("type", "income");
            record.put("amount", Math.round(amount * 100d) / 100d);
            record.put("category", categoryInput.getSelectedItem().toString());
            record.put("subcategory", compactMode || subcategoryInput.getSelectedItem() == null ? "" : subcategoryInput.getSelectedItem().toString());
            record.put("date", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(compactMode ? new Date() : selectedDate.getTime()));
            record.put("note", compactMode ? "" : noteInput.getText().toString().trim());
            record.put("includeInStats", compactMode || includeInStats.isChecked());
            record.put("includeInBudget", compactMode || (!income && includeInBudget.isChecked()));
            if (widgetMode && income) record.put("includeInBudget", false);
            record.put("createdAt", System.currentTimeMillis());
            QuickEntryStore.enqueueRecord(this, record);
            savedRecord = true;
            DesktopPetService.notifySaved(this);
            Toast.makeText(this, "已保存这笔账单", Toast.LENGTH_SHORT).show();
            finish();
        } catch (Exception error) {
            Toast.makeText(this, "保存失败，请重试", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onDestroy() {
        if (petMode && isFinishing() && !savedRecord) DesktopPetService.notifyDismissed(this);
        super.onDestroy();
    }

    private void updateDateLabel() {
        dateButton.setText(new SimpleDateFormat("M月d日 · E", Locale.CHINA).format(selectedDate.getTime()));
    }

    private void applyPalette() {
        accentColor = QuickEntryStore.color(this, "accent", "#2F6FCE");
        surfaceColor = QuickEntryStore.color(this, "surface", "#FFFEFA");
        sheet.setBackground(rounded(surfaceColor, 24));
        saveButton.setBackground(rounded(accentColor, 14));
        saveButton.setTextColor(Color.WHITE);
        includeInStats.setThumbTintList(ColorStateList.valueOf(accentColor));
        includeInBudget.setThumbTintList(ColorStateList.valueOf(accentColor));
    }

    private void styleTypeButton(Button button, boolean selected) {
        button.setBackground(rounded(selected ? accentColor : blend(accentColor, Color.WHITE, 0.88f), 12));
        button.setTextColor(selected ? Color.WHITE : accentColor);
    }

    private GradientDrawable rounded(int color, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(radiusDp * getResources().getDisplayMetrics().density);
        return drawable;
    }

    private int blend(int from, int to, float amount) {
        int r = Math.round(Color.red(from) + (Color.red(to) - Color.red(from)) * amount);
        int g = Math.round(Color.green(from) + (Color.green(to) - Color.green(from)) * amount);
        int b = Math.round(Color.blue(from) + (Color.blue(to) - Color.blue(from)) * amount);
        return Color.rgb(r, g, b);
    }

    private int clamp(int value, int minimum, int maximum) {
        return Math.max(minimum, Math.min(value, maximum));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static class SimpleItemSelectedListener implements android.widget.AdapterView.OnItemSelectedListener {
        private final Runnable action;
        SimpleItemSelectedListener(Runnable action) { this.action = action; }
        public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) { action.run(); }
        public void onNothingSelected(android.widget.AdapterView<?> parent) { }
    }
}
