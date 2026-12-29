#pragma once

#include <stdbool.h>
#include <stdint.h>
#include <stdatomic.h>

enum { CAM_OFF, CAM_IDLE, CAM_PHOTO, CAM_VIDEO, CAM_STOP };
enum { SHUTTER_DEBOUNCE_US = 30000, SHUTTER_HOLD_US = 2000000 };

typedef struct {
    bool down, raw, pending, armed;
    int edge_mode;
    int64_t first_edge_us, changed_us, pressed_us;
} shutter_t;

// Start disarmed and wait for a stable release, even if held during boot.
#define SHUTTER_INIT { .down = true, .raw = true }

// Single polling task, independent of blocking camera and storage operations.
// The capture task consumes requests and returns mode to CAM_IDLE when done.
static inline void shutter_poll(shutter_t *s, atomic_int *mode, bool raw_pressed, int64_t now_us)
{
    if (s->armed && atomic_load(mode) != CAM_IDLE) s->armed = false;
    if (raw_pressed != s->raw) {
        s->raw = raw_pressed;
        s->changed_us = now_us;
        if (!s->pending) {
            s->pending = true;
            s->first_edge_us = now_us;
            s->edge_mode = atomic_load(mode);
        }
    }
    if (s->pending) {
        if (now_us - s->changed_us < SHUTTER_DEBOUNCE_US) return;
        s->pending = false;
        if (s->down != s->raw) {
            s->down = s->raw;
            if (s->down) {
                // A press that started while busy must not turn into a new shot.
                if (s->edge_mode == CAM_VIDEO) {
                    int expected = CAM_VIDEO;
                    atomic_compare_exchange_strong(mode, &expected, CAM_STOP);
                }
                s->armed = s->edge_mode == CAM_IDLE && atomic_load(mode) == CAM_IDLE;
                s->pressed_us = s->changed_us;
            }
        }
    }

    if (!s->armed) return;
    // Count from the last press bounce to the first release edge. Release
    // chatter or its debounce delay must not turn a short click into video.
    bool held = (s->down ? now_us : s->first_edge_us) - s->pressed_us >= SHUTTER_HOLD_US;
    if (held || !s->down) {
        int expected = CAM_IDLE;
        atomic_compare_exchange_strong(mode, &expected, held ? CAM_VIDEO : CAM_PHOTO);
        s->armed = false;
    }
}
