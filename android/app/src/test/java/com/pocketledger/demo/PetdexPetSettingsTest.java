package com.pocketledger.demo;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.EnumMap;
import org.junit.Test;

public class PetdexPetSettingsTest {
    @Test
    public void clampsIdleIntervalToSupportedRange() {
        PetdexPetSettings tooShort = PetdexPetSettings.create(
            80,
            1,
            new EnumMap<>(PetdexPetSettings.Moment.class)
        );
        PetdexPetSettings tooLong = PetdexPetSettings.create(
            80,
            999,
            new EnumMap<>(PetdexPetSettings.Moment.class)
        );

        assertEquals(5, tooShort.idleIntervalSeconds());
        assertEquals(120, tooLong.idleIntervalSeconds());
        assertEquals(30, PetdexPetSettings.defaults().idleIntervalSeconds());
    }

    @Test
    public void timelineReportsWhenOneAnimationCycleFinishes() {
        PetdexSpriteAnimation.Timeline timeline = new PetdexSpriteAnimation.Timeline();

        for (int frame = 1; frame < PetdexSpriteAnimation.State.IDLE.frames; frame += 1) {
            assertFalse(timeline.advance());
        }
        assertTrue(timeline.advance());
        assertEquals(0, timeline.frame());
    }
}
