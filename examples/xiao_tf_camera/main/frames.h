#pragma once
#include "recorder.h"

// Platform hooks. The button task latches the stop time independently of
// blocking camera and FAT operations. Millisecond differences tolerate rollover.
bool stop_requested(uint32_t *stop_ms);
bool available_bytes(uint64_t *room);
void wait_tick(void);

typedef struct {
    rec_result_t result;
    uint32_t duration_ms;
} clip_t;

clip_t collect_frames(recorder_t *r, mov_sample_t *index, uint32_t seed);
