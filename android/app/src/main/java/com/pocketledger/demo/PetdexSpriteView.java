package com.pocketledger.demo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Handler;
import android.os.Looper;
import androidx.appcompat.widget.AppCompatImageView;
import java.io.File;

final class PetdexSpriteView extends AppCompatImageView {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
    private final Rect source = new Rect();
    private final RectF destination = new RectF();
    private final Bitmap sheet;
    private final int cellWidth;
    private final int cellHeight;
    private final PetdexSpriteAnimation.Timeline timeline = new PetdexSpriteAnimation.Timeline();
    private boolean peekMode;
    private boolean idlePlayback;
    private long idleIntervalMs = PetdexPetSettings.DEFAULT_IDLE_INTERVAL_SECONDS * 1000L;

    private final Runnable nextFrame = new Runnable() {
        @Override public void run() {
            boolean completedCycle = timeline.advance();
            invalidate();
            scheduleNextFrame(completedCycle && idlePlayback ? idleIntervalMs : timeline.state().frameDurationMs());
        }
    };

    PetdexSpriteView(Context context, File spriteFile, int version) {
        super(context);
        sheet = BitmapFactory.decodeFile(spriteFile.getAbsolutePath());
        if (sheet == null || !PetdexPetSpec.isSupportedGeometry(sheet.getWidth(), sheet.getHeight(), version)) {
            throw new IllegalArgumentException("Unsupported PetDex sprite");
        }
        cellWidth = PetdexPetSpec.cellWidth(sheet.getWidth());
        cellHeight = PetdexPetSpec.cellHeight(sheet.getHeight(), version);
        paint.setFilterBitmap(true);
        setContentDescription("PetDex 记账桌宠");
    }

    void setState(PetdexSpriteAnimation.State next) {
        boolean wasIdlePlayback = idlePlayback;
        idlePlayback = false;
        boolean stateChanged = timeline.select(next);
        if (stateChanged) {
            invalidate();
        }
        if (stateChanged || wasIdlePlayback) scheduleNextFrame();
    }

    void setIdleIntervalSeconds(int seconds) {
        int safeSeconds = Math.max(
            PetdexPetSettings.MIN_IDLE_INTERVAL_SECONDS,
            Math.min(PetdexPetSettings.MAX_IDLE_INTERVAL_SECONDS, seconds)
        );
        idleIntervalMs = safeSeconds * 1000L;
    }

    void setIdleState(PetdexSpriteAnimation.State next) {
        idlePlayback = true;
        timeline.select(next);
        timeline.restart();
        invalidate();
        scheduleNextFrame();
    }

    void setPeekMode(boolean peek) {
        peekMode = peek;
        invalidate();
    }

    void release() {
        handler.removeCallbacksAndMessages(null);
        if (!sheet.isRecycled()) sheet.recycle();
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        scheduleNextFrame();
    }

    @Override protected void onDetachedFromWindow() {
        handler.removeCallbacksAndMessages(null);
        super.onDetachedFromWindow();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (sheet.isRecycled() || getWidth() <= 0 || getHeight() <= 0) return;
        PetdexSpriteAnimation.State state = timeline.state();
        int safeFrame = Math.min(timeline.frame(), state.frames - 1);
        source.set(
            safeFrame * cellWidth,
            state.row * cellHeight,
            (safeFrame + 1) * cellWidth,
            (state.row + 1) * cellHeight
        );
        float targetHeight = peekMode ? getHeight() * 1.34f : getHeight() * .96f;
        float targetWidth = targetHeight * cellWidth / (float) cellHeight;
        float left = peekMode ? -targetWidth * .25f : (getWidth() - targetWidth) / 2f;
        float top = peekMode ? (getHeight() - targetHeight) * .42f : (getHeight() - targetHeight) / 2f;
        destination.set(left, top, left + targetWidth, top + targetHeight);
        canvas.drawBitmap(sheet, source, destination, paint);
    }

    private void scheduleNextFrame() {
        scheduleNextFrame(timeline.state().frameDurationMs());
    }

    private void scheduleNextFrame(long delayMs) {
        handler.removeCallbacks(nextFrame);
        if (isAttachedToWindow()) handler.postDelayed(nextFrame, delayMs);
    }
}
