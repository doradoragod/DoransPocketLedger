package com.pocketledger.demo;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class DesktopPetDragDirectionTrackerTest {
    @Test
    public void followsRecentMovementInsteadOfNetDistanceFromTouchDown() {
        DesktopPetDragDirectionTracker tracker = new DesktopPetDragDirectionTracker(2f);
        tracker.reset(100f);

        assertEquals(DesktopPetDragDirectionTracker.Direction.RIGHT, tracker.update(140f));
        assertEquals(DesktopPetDragDirectionTracker.Direction.LEFT, tracker.update(130f));
    }

    @Test
    public void ignoresTinyHorizontalJitterAtDirectionBoundary() {
        DesktopPetDragDirectionTracker tracker = new DesktopPetDragDirectionTracker(2f);
        tracker.reset(100f);

        assertEquals(DesktopPetDragDirectionTracker.Direction.UNCHANGED, tracker.update(101f));
        assertEquals(DesktopPetDragDirectionTracker.Direction.RIGHT, tracker.update(103f));
        assertEquals(DesktopPetDragDirectionTracker.Direction.UNCHANGED, tracker.update(102f));
        assertEquals(DesktopPetDragDirectionTracker.Direction.LEFT, tracker.update(100f));
    }
}
