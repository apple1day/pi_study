#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint32_t size, ms;
} mov_sample_t;

typedef struct {
    FILE *file;
    mov_sample_t *samples;
    uint32_t capacity, count, bytes;
    uint16_t width, height;
} mov_t;

// Marker check only. The camera supplies complete, matching, standalone JPEGs.
bool mov_is_jpeg(const uint8_t *jpeg, size_t bytes);

// Silent QuickTime Photo-JPEG. Caller owns a new empty seekable binary file
// (no append) and the sample array until finish. No allocation or frame copy.
// On failure discard this session, close the file and keep it as a temporary.
bool mov_begin(mov_t *m, FILE *file, mov_sample_t *samples, uint32_t capacity,
               uint16_t width, uint16_t height);
// Timestamps are strictly increasing milliseconds on one monotonic clock.
// The first frame is presented at movie time 0.
bool mov_frame(mov_t *m, const uint8_t *jpeg, size_t bytes, uint32_t timestamp_ms);
// Pass the time capture stopped (>= last timestamp). Caller syncs and closes.
bool mov_finish(mov_t *m, uint32_t stop_ms);
