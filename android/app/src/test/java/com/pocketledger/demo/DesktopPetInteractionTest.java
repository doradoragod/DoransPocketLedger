package com.pocketledger.demo;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class DesktopPetInteractionTest {
    @Test
    public void edgePetRequiresStandingTapBeforeOpeningEntry() {
        DesktopPetInteraction interaction = new DesktopPetInteraction();

        assertEquals(DesktopPetInteraction.Action.SHOW_STANDING, interaction.onTap());
        assertEquals(DesktopPetInteraction.State.STANDING, interaction.state());
        assertEquals(DesktopPetInteraction.Action.OPEN_ENTRY, interaction.onTap());
        assertEquals(DesktopPetInteraction.State.ENTRY_OPEN, interaction.state());
    }

    @Test
    public void draggingAlwaysUsesStandingPoseThenReturnsToPeek() {
        DesktopPetInteraction interaction = new DesktopPetInteraction();

        assertEquals(DesktopPetInteraction.Action.SHOW_STANDING, interaction.onDragStart());
        assertEquals(DesktopPetInteraction.State.STANDING, interaction.state());
        assertEquals(DesktopPetInteraction.Action.SNAP_AND_PEEK, interaction.onDragEnd());
        assertEquals(DesktopPetInteraction.State.PEEK, interaction.state());
    }

    @Test
    public void dismissedEntryReturnsPetToPeek() {
        DesktopPetInteraction interaction = new DesktopPetInteraction();
        interaction.onTap();
        interaction.onTap();

        interaction.onEntryClosed();

        assertEquals(DesktopPetInteraction.State.PEEK, interaction.state());
    }

    @Test
    public void persistentPetOpensEntryOnFirstTapAndNeverReturnsToPeek() {
        DesktopPetInteraction interaction = new DesktopPetInteraction(true);

        assertEquals(DesktopPetInteraction.State.STANDING, interaction.state());
        assertEquals(DesktopPetInteraction.Action.OPEN_ENTRY, interaction.onTap());
        assertEquals(DesktopPetInteraction.State.ENTRY_OPEN, interaction.state());

        interaction.onEntryClosed();
        assertEquals(DesktopPetInteraction.State.STANDING, interaction.state());

        interaction.onDragStart();
        assertEquals(DesktopPetInteraction.Action.SNAP_AND_STAND, interaction.onDragEnd());
        assertEquals(DesktopPetInteraction.State.STANDING, interaction.state());
    }
}
