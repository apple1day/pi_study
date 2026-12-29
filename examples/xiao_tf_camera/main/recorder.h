#pragma once

#include "mov.h"

#ifndef TF_ROOT
#define TF_ROOT "/tf"
#endif

// At 10 fps, at most 24 kB of PSRAM for the index. Allow for its on-disk
// representation, stdio buffering and FAT cluster rounding before each write.
enum { MAX_FRAMES = 3000, MAX_MS = 300000, RESERVE_BYTES = 256 * 1024 };
typedef enum { REC_OK, REC_LOW_SPACE, REC_LIMIT, REC_ERROR } rec_result_t;

typedef struct {
    char temp[32], final[32];
    FILE *file;
    mov_t mov;
    uint32_t frames, bytes, largest_frame;
    int64_t write_us, max_write_us, sync_us, max_sync_us, seal_us;
    unsigned syncs;
    bool failed;
} recorder_t;

// Monotonic platform clock, supplied by the firmware or host test.
int64_t rec_time_us(void);

// Zero-init once per capture. A non-null index selects video and must hold
// MAX_FRAMES entries. The first append creates the temporary file.
rec_result_t rec_append(recorder_t *r, mov_sample_t *index, uint32_t seed,
                        const uint8_t *data, size_t len, uint32_t ms, uint64_t free_bytes);
// Call even after failure. Only publish complete, synced, verified output.
bool rec_close(recorder_t *r, bool publish, uint32_t stop_ms);
