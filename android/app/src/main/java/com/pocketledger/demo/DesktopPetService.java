package com.pocketledger.demo;

import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.content.ContextCompat;
import java.util.concurrent.ThreadLocalRandom;

public class DesktopPetService extends Service {
    public static final String ACTION_STOP = "com.pocketledger.demo.desktop_pet.STOP";
    public static final String ACTION_SAVED = "com.pocketledger.demo.desktop_pet.SAVED";
    public static final String ACTION_DISMISSED = "com.pocketledger.demo.desktop_pet.DISMISSED";
    public static final String ACTION_RELOAD = "com.pocketledger.demo.desktop_pet.RELOAD";
    private static final String CHANNEL_ID = "desktop_pet";
    private static final int NOTIFICATION_ID = 2204;
    private static final String PREFS = "pocket_ledger_native";
    private static final String ENABLED = "desktop_pet_enabled";
    private static final int PEEK_WIDTH_DP = 82;
    private static final int PEEK_HEIGHT_DP = 118;
    private static final int PEEK_EDGE_OFFSET_DP = -4;
    private static final int STANDING_EDGE_TRANSLATION_DP = 31;
    private static volatile boolean running;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager windowManager;
    private WindowManager.LayoutParams overlayParams;
    private FrameLayout overlayView;
    private ImageView characterView;
    private DesktopPetInteraction interaction = new DesktopPetInteraction();
    private DesktopPetDragDirectionTracker dragDirectionTracker = new DesktopPetDragDirectionTracker(2f);
    private PetdexPetSettings petdexSettings = PetdexPetSettings.defaults();
    private ValueAnimator positionAnimator;
    private int touchSlop;
    private float touchDownRawX;
    private float touchDownRawY;
    private int touchDownWindowX;
    private int touchDownWindowY;
    private boolean dragging;
    private boolean dockedOnLeft = true;

    private final Runnable blinkRunnable = new Runnable() {
        @Override
        public void run() {
            blinkOnce();
            scheduleBlink();
        }
    };
    private final Runnable collapseRunnable = this::collapseToPeek;

    public static void start(Context context) {
        Intent intent = new Intent(context, DesktopPetService.class);
        ContextCompat.startForegroundService(context, intent);
    }

    public static void stop(Context context) {
        context.startService(new Intent(context, DesktopPetService.class).setAction(ACTION_STOP));
    }

    public static void notifySaved(Context context) {
        if (!isEnabled(context) || !canDrawOverlays(context)) return;
        Intent intent = new Intent(context, DesktopPetService.class).setAction(ACTION_SAVED);
        ContextCompat.startForegroundService(context, intent);
    }

    public static void notifyDismissed(Context context) {
        if (!isEnabled(context) || !canDrawOverlays(context)) return;
        Intent intent = new Intent(context, DesktopPetService.class).setAction(ACTION_DISMISSED);
        ContextCompat.startForegroundService(context, intent);
    }

    public static void reload(Context context) {
        if (!isEnabled(context) || !canDrawOverlays(context)) return;
        Intent intent = new Intent(context, DesktopPetService.class).setAction(ACTION_RELOAD);
        ContextCompat.startForegroundService(context, intent);
    }

    public static void setEnabled(Context context, boolean enabled) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(ENABLED, enabled).apply();
    }

    public static boolean isEnabled(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(ENABLED, false);
    }

    public static boolean isRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        running = true;
        if (isEnabled(this) && canDrawOverlays(this)) addOverlay();
        else stopSelf();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            setEnabled(this, false);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!isEnabled(this) || !canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_RELOAD.equals(action)) {
            removeOverlay();
            addOverlay();
            return START_STICKY;
        }
        if (overlayView == null) addOverlay();
        if (ACTION_SAVED.equals(action)) showHappyFeedback();
        else if (ACTION_DISMISSED.equals(action)) {
            interaction.onEntryClosed();
            collapseToPeek();
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void addOverlay() {
        if (overlayView != null) return;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);

        overlayView = new FrameLayout(this);
        overlayView.setClipChildren(false);
        overlayView.setClipToPadding(false);

        PetdexPetStore.Metadata petdex = PetdexPetStore.hasActivePetdex(this) ? PetdexPetStore.current(this) : null;
        try {
            characterView = petdex == null
                ? new ImageView(this)
                : new PetdexSpriteView(this, petdex.spriteFile, petdex.spriteVersion);
        } catch (RuntimeException error) {
            PetdexPetStore.useOriginal(this);
            characterView = new ImageView(this);
        }
        petdexSettings = isPetdexCharacter() ? PetdexPetStore.settings(this) : PetdexPetSettings.defaults();
        interaction = new DesktopPetInteraction(isPetdexCharacter());
        if (!isPetdexCharacter()) characterView.setImageResource(R.drawable.pet_chibi_pixel_peek_left);
        characterView.setScaleType(ImageView.ScaleType.FIT_START);
        characterView.setContentDescription("记账桌宠");
        characterView.setClickable(true);
        touchSlop = ViewConfiguration.get(this).getScaledTouchSlop();
        dragDirectionTracker = new DesktopPetDragDirectionTracker(dp(2));
        characterView.setOnTouchListener(this::handleCharacterTouch);
        overlayView.addView(characterView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
        overlayParams = new WindowManager.LayoutParams(
            dp(PEEK_WIDTH_DP),
            dp(PEEK_HEIGHT_DP),
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        );
        overlayParams.gravity = Gravity.TOP | Gravity.START;
        overlayParams.x = dp(PEEK_EDGE_OFFSET_DP);
        overlayParams.y = Math.max(dp(80), getResources().getDisplayMetrics().heightPixels / 3);
        overlayParams.windowAnimations = 0;

        try {
            windowManager.addView(overlayView, overlayParams);
            if (isPetdexCharacter()) showStandingResource(false);
            else showPeekResource(R.drawable.pet_chibi_pixel_peek_left);
            scheduleBlink();
        } catch (RuntimeException error) {
            overlayView = null;
            characterView = null;
            setEnabled(this, false);
            stopSelf();
        }
    }

    private boolean handleCharacterTouch(View view, MotionEvent event) {
        if (overlayParams == null || windowManager == null) return false;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                touchDownRawX = event.getRawX();
                touchDownRawY = event.getRawY();
                touchDownWindowX = overlayParams.x;
                touchDownWindowY = overlayParams.y;
                dragDirectionTracker.reset(event.getRawX());
                dragging = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                float deltaX = event.getRawX() - touchDownRawX;
                float deltaY = event.getRawY() - touchDownRawY;
                if (!dragging && Math.hypot(deltaX, deltaY) > touchSlop) {
                    dragging = true;
                    handler.removeCallbacks(collapseRunnable);
                    characterView.animate().cancel();
                    interaction.onDragStart();
                    showStandingResource(false);
                    characterView.setTranslationX(0f);
                    touchDownWindowX = overlayParams.x - Math.round(deltaX);
                    touchDownWindowY = overlayParams.y - Math.round(deltaY);
                }
                if (dragging) {
                    if (isPetdexCharacter()) {
                        DesktopPetDragDirectionTracker.Direction direction = dragDirectionTracker.update(event.getRawX());
                        if (direction == DesktopPetDragDirectionTracker.Direction.RIGHT) {
                            setPetdexMoment(PetdexPetSettings.Moment.DRAG_RIGHT);
                        } else if (direction == DesktopPetDragDirectionTracker.Direction.LEFT) {
                            setPetdexMoment(PetdexPetSettings.Moment.DRAG_LEFT);
                        }
                    }
                    overlayParams.x = touchDownWindowX + Math.round(deltaX);
                    overlayParams.y = touchDownWindowY + Math.round(deltaY);
                    clampOverlayPosition();
                    windowManager.updateViewLayout(overlayView, overlayParams);
                }
                return true;
            case MotionEvent.ACTION_UP:
                if (!dragging) handleCharacterClick();
                else {
                    DesktopPetInteraction.Action action = interaction.onDragEnd();
                    if (action == DesktopPetInteraction.Action.SNAP_AND_PEEK
                        || action == DesktopPetInteraction.Action.SNAP_AND_STAND) snapToNearestEdge();
                }
                dragging = false;
                return true;
            case MotionEvent.ACTION_CANCEL:
                if (dragging) {
                    DesktopPetInteraction.Action action = interaction.onDragEnd();
                    if (action == DesktopPetInteraction.Action.SNAP_AND_PEEK
                        || action == DesktopPetInteraction.Action.SNAP_AND_STAND) snapToNearestEdge();
                }
                dragging = false;
                return true;
            default:
                return false;
        }
    }

    private void handleCharacterClick() {
        pressFeedback();
        DesktopPetInteraction.Action action = interaction.onTap();
        if (action == DesktopPetInteraction.Action.SHOW_STANDING) {
            showStandingResource(true);
            handler.removeCallbacks(collapseRunnable);
            handler.postDelayed(collapseRunnable, 5200);
        } else if (action == DesktopPetInteraction.Action.OPEN_ENTRY) {
            openQuickEntry();
        }
    }

    private void openQuickEntry() {
        handler.removeCallbacks(collapseRunnable);
        setPetdexMoment(PetdexPetSettings.Moment.ENTRY_OPEN);
        Intent intent = new Intent(this, QuickEntryActivity.class)
            .putExtra(QuickEntryActivity.EXTRA_PET_MODE, true)
            .putExtra(QuickEntryActivity.EXTRA_ANCHOR_X, overlayParams.x + overlayParams.width / 2)
            .putExtra(QuickEntryActivity.EXTRA_ANCHOR_Y, overlayParams.y + overlayParams.height / 2)
            .putExtra(QuickEntryActivity.EXTRA_ANCHOR_LEFT, dockedOnLeft)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try {
            startActivity(intent);
        } catch (RuntimeException error) {
            interaction.onEntryClosed();
            collapseToPeek();
        }
    }

    private void showStandingResource(boolean animate) {
        if (characterView == null || overlayParams == null) return;
        if (overlayView != null) overlayView.setVisibility(View.VISIBLE);
        handler.removeCallbacks(collapseRunnable);
        int expandedSizeDp = DesktopPetLayout.expandedSizeDp(
            isPetdexCharacter(),
            petdexSettings.sizePercent()
        );
        applyOverlayBounds(expandedSizeDp, expandedSizeDp);
        overlayParams.x = dockedOnLeft ? 0 : getResources().getDisplayMetrics().widthPixels - overlayParams.width;
        clampOverlayPosition();
        windowManager.updateViewLayout(overlayView, overlayParams);
        characterView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        if (isPetdexCharacter()) {
            ((PetdexSpriteView) characterView).setPeekMode(false);
            setPetdexMoment(PetdexPetSettings.Moment.IDLE);
        } else {
            characterView.setImageResource(R.drawable.pet_chibi_pixel_normal_256);
        }
        characterView.setTranslationX(isPetdexCharacter() ? 0f : (dockedOnLeft
            ? -dp(STANDING_EDGE_TRANSLATION_DP)
            : dp(STANDING_EDGE_TRANSLATION_DP)));
        characterView.setAlpha(1f);
        characterView.setScaleX(dockedOnLeft ? 1f : -1f);
        characterView.setScaleY(1f);
        if (animate && animationsEnabled()) {
            overlayView.animate().cancel();
            overlayView.setPivotX(dockedOnLeft ? 0f : overlayParams.width);
            overlayView.setPivotY(overlayParams.height * .55f);
            overlayView.setAlpha(.72f);
            overlayView.setScaleX(.86f);
            overlayView.setScaleY(.86f);
            overlayView.animate()
                .alpha(1f).scaleX(1f).scaleY(1f)
                .setDuration(190)
                .setInterpolator(new DecelerateInterpolator())
                .start();
        }
    }

    private void snapToNearestEdge() {
        if (overlayParams == null || overlayView == null) return;
        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        int startX = overlayParams.x;
        dockedOnLeft = startX + overlayParams.width / 2 <= screenWidth / 2;
        int targetX = dockedOnLeft ? 0 : screenWidth - overlayParams.width;
        if (positionAnimator != null) positionAnimator.cancel();
        if (!animationsEnabled() || startX == targetX) {
            overlayParams.x = targetX;
            windowManager.updateViewLayout(overlayView, overlayParams);
            collapseToPeek();
            return;
        }
        positionAnimator = ValueAnimator.ofInt(startX, targetX);
        positionAnimator.setDuration(220);
        positionAnimator.setInterpolator(new DecelerateInterpolator());
        positionAnimator.addUpdateListener(animation -> {
            if (overlayView == null || overlayParams == null) return;
            overlayParams.x = (int) animation.getAnimatedValue();
            windowManager.updateViewLayout(overlayView, overlayParams);
        });
        positionAnimator.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(android.animation.Animator animation) {
                positionAnimator = null;
                collapseToPeek();
            }
        });
        positionAnimator.start();
    }

    private void collapseToPeek() {
        if (characterView == null) return;
        if (overlayView != null) overlayView.setVisibility(View.VISIBLE);
        interaction.onEntryClosed();
        handler.removeCallbacks(collapseRunnable);
        if (isPetdexCharacter()) {
            showStandingResource(false);
            return;
        }
        if (!animationsEnabled()) {
            showPeekResource(R.drawable.pet_chibi_pixel_peek_left);
            return;
        }
        characterView.animate().cancel();
        characterView.animate()
            .translationX(dockedOnLeft ? -dp(48) : dp(48))
            .alpha(0f)
            .setDuration(150)
            .setInterpolator(new DecelerateInterpolator())
            .withEndAction(() -> {
                showPeekResource(R.drawable.pet_chibi_pixel_peek_left);
                characterView.setAlpha(0f);
                characterView.animate().alpha(1f).setDuration(110).start();
            })
            .start();
    }

    private void showPeekResource(int drawable) {
        if (isPetdexCharacter()) {
            showStandingResource(false);
            return;
        }
        characterView.animate().cancel();
        if (overlayView != null) {
            overlayView.animate().cancel();
            overlayView.setAlpha(1f);
            overlayView.setScaleX(1f);
            overlayView.setScaleY(1f);
        }
        applyOverlayBounds(PEEK_WIDTH_DP, PEEK_HEIGHT_DP);
        if (overlayParams != null) {
            int screenWidth = getResources().getDisplayMetrics().widthPixels;
            overlayParams.x = dockedOnLeft
                ? dp(PEEK_EDGE_OFFSET_DP)
                : screenWidth - overlayParams.width - dp(PEEK_EDGE_OFFSET_DP);
            clampPeekVerticalPosition();
            windowManager.updateViewLayout(overlayView, overlayParams);
        }
        characterView.setScaleType(ImageView.ScaleType.FIT_START);
        if (isPetdexCharacter()) {
            ((PetdexSpriteView) characterView).setPeekMode(true);
            setPetdexMoment(PetdexPetSettings.Moment.IDLE);
        } else {
            characterView.setImageResource(drawable);
        }
        characterView.setTranslationX(0f);
        characterView.setAlpha(1f);
        characterView.setScaleX(dockedOnLeft ? 1f : -1f);
        characterView.setScaleY(1f);
    }

    private void blinkOnce() {
        if (characterView == null) return;
        if (isPetdexCharacter()) return;
        if (interaction.state() == DesktopPetInteraction.State.PEEK) characterView.setImageResource(R.drawable.pet_chibi_pixel_peek_left_blink);
        else if (interaction.state() == DesktopPetInteraction.State.STANDING) characterView.setImageResource(R.drawable.pet_chibi_pixel_blink_256);
        else return;
        handler.postDelayed(() -> {
            if (characterView == null) return;
            if (interaction.state() == DesktopPetInteraction.State.PEEK) characterView.setImageResource(R.drawable.pet_chibi_pixel_peek_left);
            else if (interaction.state() == DesktopPetInteraction.State.STANDING) characterView.setImageResource(R.drawable.pet_chibi_pixel_normal_256);
        }, 180);
    }

    private void scheduleBlink() {
        handler.removeCallbacks(blinkRunnable);
        if (isPetdexCharacter()) return;
        long delay = ThreadLocalRandom.current().nextLong(4200, 7801);
        handler.postDelayed(blinkRunnable, delay);
    }

    private void showHappyFeedback() {
        if (characterView == null) return;
        if (overlayView != null) overlayView.setVisibility(View.VISIBLE);
        handler.removeCallbacks(collapseRunnable);
        interaction.onEntryClosed();
        interaction.onTap();
        characterView.animate().cancel();
        showStandingResource(false);
        characterView.setAlpha(1f);
        if (isPetdexCharacter()) setPetdexMoment(PetdexPetSettings.Moment.SAVED);
        else characterView.setImageResource(R.drawable.pet_chibi_pixel_happy_256);
        handler.postDelayed(() -> {
            if (characterView == null) return;
            interaction.onEntryClosed();
            if (isPetdexCharacter()) showStandingResource(false);
            else showPeekResource(R.drawable.pet_chibi_pixel_peek_left_happy);
            handler.postDelayed(() -> {
                if (characterView != null && interaction.state() == DesktopPetInteraction.State.PEEK && !isPetdexCharacter()) {
                    characterView.setImageResource(R.drawable.pet_chibi_pixel_peek_left);
                }
            }, 650);
        }, 700);
    }

    private void pressFeedback() {
        if (!animationsEnabled() || overlayView == null) return;
        overlayView.animate().cancel();
        overlayView.animate().scaleX(.96f).scaleY(.96f).setDuration(70).withEndAction(() ->
            overlayView.animate().scaleX(1f).scaleY(1f).setDuration(90).start()
        ).start();
    }

    private boolean isPetdexCharacter() {
        return characterView instanceof PetdexSpriteView;
    }

    private void setPetdexState(PetdexSpriteAnimation.State state) {
        if (isPetdexCharacter()) ((PetdexSpriteView) characterView).setState(state);
    }

    private void setPetdexMoment(PetdexPetSettings.Moment moment) {
        if (!isPetdexCharacter()) return;
        PetdexSpriteView spriteView = (PetdexSpriteView) characterView;
        if (moment == PetdexPetSettings.Moment.IDLE) {
            spriteView.setIdleIntervalSeconds(petdexSettings.idleIntervalSeconds());
            spriteView.setIdleState(petdexSettings.animation(moment));
        } else {
            spriteView.setState(petdexSettings.animation(moment));
        }
    }

    private boolean animationsEnabled() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled();
    }

    private void applyOverlayBounds(int widthDp, int heightDp) {
        if (overlayParams == null || overlayView == null || windowManager == null) return;
        overlayParams.width = dp(widthDp);
        overlayParams.height = dp(heightDp);
        clampOverlayPosition();
        windowManager.updateViewLayout(overlayView, overlayParams);
    }

    private void clampOverlayPosition() {
        if (overlayParams == null) return;
        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        int screenHeight = getResources().getDisplayMetrics().heightPixels;
        overlayParams.x = Math.max(0, Math.min(overlayParams.x, screenWidth - overlayParams.width));
        overlayParams.y = Math.max(0, Math.min(overlayParams.y, screenHeight - overlayParams.height));
    }

    private void clampPeekVerticalPosition() {
        if (overlayParams == null) return;
        int screenHeight = getResources().getDisplayMetrics().heightPixels;
        overlayParams.y = Math.max(0, Math.min(overlayParams.y, screenHeight - overlayParams.height));
    }

    private Notification buildNotification() {
        Intent stopIntent = new Intent(this, DesktopPetService.class).setAction(ACTION_STOP);
        PendingIntent stopPendingIntent = PendingIntent.getService(
            this,
            2205,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        return builder
            .setSmallIcon(android.R.drawable.ic_menu_edit)
            .setContentTitle("记账桌宠正在待命")
            .setContentText("点击屏幕边缘的角色即可快速记账")
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "关闭桌宠", stopPendingIntent)
            .build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "记账桌宠",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("保持记账桌宠显示在屏幕边缘");
        channel.setShowBadge(false);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static boolean canDrawOverlays(Context context) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context);
    }

    private void removeOverlay() {
        handler.removeCallbacksAndMessages(null);
        if (positionAnimator != null) {
            positionAnimator.cancel();
            positionAnimator = null;
        }
        if (characterView instanceof PetdexSpriteView) ((PetdexSpriteView) characterView).release();
        if (overlayView != null && windowManager != null) {
            try { windowManager.removeView(overlayView); }
            catch (RuntimeException ignored) { }
        }
        overlayView = null;
        characterView = null;
        overlayParams = null;
    }

    @Override
    public void onDestroy() {
        removeOverlay();
        running = false;
        stopForeground(true);
        super.onDestroy();
    }
}
