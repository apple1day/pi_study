#include "frames.h"
#include "esp_camera.h"

clip_t collect_frames(recorder_t *r, mov_sample_t *index, uint32_t seed)
{
    const bool video = index != NULL;
    int64_t first_us = 0;
    uint32_t stop_ms = 0;
    rec_result_t result = REC_OK;
    while (result == REC_OK && (!video || !stop_requested(&stop_ms))) {
        int64_t tick = rec_time_us();
        if (r->frames >= MAX_FRAMES || (r->frames && tick - first_us >= MAX_MS * 1000LL)) {
            result = REC_LIMIT;
            break;
        }
        camera_fb_t *fb = esp_camera_fb_get();
        // A stop during a blocking grab wins even if that grab timed out.
        // An earlier write or sync failure, in contrast, must never be hidden.
        if (video && stop_requested(&stop_ms)) {
            if (fb) esp_camera_fb_return(fb);
            break;
        }
        if (!fb) {
            result = REC_ERROR;
            break;
        }
        int64_t stamp = (int64_t)fb->timestamp.tv_sec * 1000000 + fb->timestamp.tv_usec;
        if (!r->frames) first_us = stamp;
        uint64_t room;
        if (fb->format != PIXFORMAT_JPEG || fb->width != 640 || fb->height != 480 ||
            stamp < first_us || !available_bytes(&room)) {
            result = REC_ERROR;
        } else {
            result = rec_append(r, index, seed, fb->buf, fb->len,
                                (uint32_t)((stamp - first_us) / 1000), room);
        }
        esp_camera_fb_return(fb);
        if (!video || result != REC_OK) break;
        // Pace one buffer. A slow card lowers the frame rate.
        while (!stop_requested(&stop_ms) && rec_time_us() - tick < 100000)
            wait_tick();
    }
    uint32_t duration = 0;
    if (r->frames) {
        if (video && stop_requested(&stop_ms)) duration = stop_ms - (uint32_t)(first_us / 1000);
        else duration = (uint32_t)((rec_time_us() - first_us) / 1000);
        if (!duration) duration = 1;
        if (duration > MAX_MS) duration = MAX_MS;
    }
    return (clip_t){ .result = result, .duration_ms = duration };
}
