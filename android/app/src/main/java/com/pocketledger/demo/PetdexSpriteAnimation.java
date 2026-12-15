package com.pocketledger.demo;

final class PetdexSpriteAnimation {
    enum State {
        IDLE(0, 6, 1100),
        RUNNING_RIGHT(1, 8, 1060),
        RUNNING_LEFT(2, 8, 1060),
        WAVING(3, 4, 700),
        JUMPING(4, 5, 840),
        FAILED(5, 8, 1220),
        WAITING(6, 6, 1010),
        RUNNING(7, 6, 820),
        REVIEW(8, 6, 1030);

        final int row;
        final int frames;
        final int durationMs;

        State(int row, int frames, int durationMs) {
            this.row = row;
            this.frames = frames;
            this.durationMs = durationMs;
        }

        int frameDurationMs() {
            return Math.max(60, durationMs / frames);
        }
    }

    static final class Timeline {
        private State state = State.IDLE;
        private int frame;

        State state() {
            return state;
        }

        int frame() {
            return frame;
        }

        boolean select(State next) {
            State selected = next == null ? State.IDLE : next;
            if (state == selected) return false;
            state = selected;
            frame = 0;
            return true;
        }

        boolean advance() {
            frame += 1;
            if (frame < state.frames) return false;
            frame = 0;
            return true;
        }

        void restart() {
            frame = 0;
        }
    }

    private PetdexSpriteAnimation() { }
}
