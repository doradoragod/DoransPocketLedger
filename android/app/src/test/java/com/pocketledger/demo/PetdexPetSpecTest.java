package com.pocketledger.demo;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.EnumMap;

import org.junit.Test;

public class PetdexPetSpecTest {
    @Test
    public void acceptsPetdexPageLinksAndPlainSlugs() {
        assertEquals("yuexinmiao", PetdexPetSpec.parseSlug("https://petdex.dev/pets/yuexinmiao"));
        assertEquals("yuexinmiao", PetdexPetSpec.parseSlug("https://petdex.dev/zh/pets/yuexinmiao"));
        assertEquals("yuexinmiao", PetdexPetSpec.parseSlug("yuexinmiao"));
    }

    @Test
    public void rejectsNonPetdexAndMalformedLinks() {
        assertNull(PetdexPetSpec.parseSlug("http://petdex.dev/pets/yuexinmiao"));
        assertNull(PetdexPetSpec.parseSlug("https://example.com/pets/yuexinmiao"));
        assertNull(PetdexPetSpec.parseSlug("https://petdex.dev/collections/yuexinmiao"));
        assertNull(PetdexPetSpec.parseSlug("../yuexinmiao"));
    }

    @Test
    public void recognisesClassicAndHatchSpriteGeometry() {
        assertEquals(9, PetdexPetSpec.rowsForVersion(1));
        assertEquals(11, PetdexPetSpec.rowsForVersion(2));
        assertEquals(192, PetdexPetSpec.cellWidth(1536));
        assertEquals(208, PetdexPetSpec.cellHeight(1872, 1));
        assertEquals(208, PetdexPetSpec.cellHeight(2288, 2));
        assertEquals(1, PetdexPetSpec.detectVersion(1536, 1872));
        assertEquals(2, PetdexPetSpec.detectVersion(1536, 2288));
        assertEquals(-1, PetdexPetSpec.detectVersion(1536, 2000));
        assertEquals(-1, PetdexPetSpec.rowsForVersion(3));
    }

    @Test
    public void mapsBookkeepingMomentsToOfficialPetdexRows() {
        assertEquals(0, PetdexSpriteAnimation.State.IDLE.row);
        assertEquals(1, PetdexSpriteAnimation.State.RUNNING_RIGHT.row);
        assertEquals(2, PetdexSpriteAnimation.State.RUNNING_LEFT.row);
        assertEquals(3, PetdexSpriteAnimation.State.WAVING.row);
        assertEquals(4, PetdexSpriteAnimation.State.JUMPING.row);
        assertEquals(5, PetdexSpriteAnimation.State.FAILED.row);
        assertEquals(6, PetdexSpriteAnimation.State.WAITING.row);
        assertEquals(6, PetdexSpriteAnimation.State.IDLE.frames);
        assertEquals(8, PetdexSpriteAnimation.State.RUNNING_RIGHT.frames);
    }

    @Test
    public void repeatedDragEventsDoNotRestartTheCurrentPetdexAnimation() {
        PetdexSpriteAnimation.Timeline timeline = new PetdexSpriteAnimation.Timeline();

        assertTrue(timeline.select(PetdexSpriteAnimation.State.RUNNING_RIGHT));
        timeline.advance();
        assertEquals(1, timeline.frame());

        assertFalse(timeline.select(PetdexSpriteAnimation.State.RUNNING_RIGHT));
        assertEquals(1, timeline.frame());
    }

    @Test
    public void petdexUsesEightyPercentOfTheOriginalStandingSize() {
        assertEquals(170, DesktopPetLayout.expandedSizeDp(false, 80));
        assertEquals(136, DesktopPetLayout.expandedSizeDp(true, 80));
        assertEquals(102, DesktopPetLayout.expandedSizeDp(true, 60));
    }

    @Test
    public void petdexSettingsValidateSizeAndMapEveryVisibleMoment() {
        EnumMap<PetdexPetSettings.Moment, String> selected = new EnumMap<>(PetdexPetSettings.Moment.class);
        selected.put(PetdexPetSettings.Moment.IDLE, "REVIEW");
        selected.put(PetdexPetSettings.Moment.DRAG_LEFT, "RUNNING_LEFT");
        selected.put(PetdexPetSettings.Moment.DRAG_RIGHT, "RUNNING_RIGHT");
        selected.put(PetdexPetSettings.Moment.ENTRY_OPEN, "WAITING");
        selected.put(PetdexPetSettings.Moment.SAVED, "JUMPING");

        PetdexPetSettings settings = PetdexPetSettings.create(160, selected);

        assertEquals(140, settings.sizePercent());
        assertEquals(PetdexSpriteAnimation.State.REVIEW, settings.animation(PetdexPetSettings.Moment.IDLE));
        assertEquals(PetdexSpriteAnimation.State.WAITING, settings.animation(PetdexPetSettings.Moment.ENTRY_OPEN));
        assertEquals(PetdexSpriteAnimation.State.JUMPING, settings.animation(PetdexPetSettings.Moment.SAVED));
    }

    @Test
    public void invalidAnimationNamesFallBackWithoutChangingOtherMappings() {
        EnumMap<PetdexPetSettings.Moment, String> selected = new EnumMap<>(PetdexPetSettings.Moment.class);
        selected.put(PetdexPetSettings.Moment.IDLE, "NOT_A_PETDEX_ANIMATION");
        selected.put(PetdexPetSettings.Moment.DRAG_LEFT, "WAVING");

        PetdexPetSettings settings = PetdexPetSettings.create(20, selected);

        assertEquals(40, settings.sizePercent());
        assertEquals(PetdexSpriteAnimation.State.IDLE, settings.animation(PetdexPetSettings.Moment.IDLE));
        assertEquals(PetdexSpriteAnimation.State.WAVING, settings.animation(PetdexPetSettings.Moment.DRAG_LEFT));
    }
}
