package com.pocketledger.demo;

final class DesktopPetInteraction {
    enum State { PEEK, STANDING, ENTRY_OPEN }
    enum Action { SHOW_STANDING, OPEN_ENTRY, SNAP_AND_PEEK, SNAP_AND_STAND, NONE }

    private final boolean persistentStanding;
    private State state;

    DesktopPetInteraction() {
        this(false);
    }

    DesktopPetInteraction(boolean persistentStanding) {
        this.persistentStanding = persistentStanding;
        state = persistentStanding ? State.STANDING : State.PEEK;
    }

    State state() {
        return state;
    }

    Action onTap() {
        if (state == State.PEEK) {
            state = State.STANDING;
            return Action.SHOW_STANDING;
        }
        if (state == State.STANDING) {
            state = State.ENTRY_OPEN;
            return Action.OPEN_ENTRY;
        }
        return Action.NONE;
    }

    Action onDragStart() {
        state = State.STANDING;
        return Action.SHOW_STANDING;
    }

    Action onDragEnd() {
        state = persistentStanding ? State.STANDING : State.PEEK;
        return persistentStanding ? Action.SNAP_AND_STAND : Action.SNAP_AND_PEEK;
    }

    void onEntryClosed() {
        state = persistentStanding ? State.STANDING : State.PEEK;
    }
}
