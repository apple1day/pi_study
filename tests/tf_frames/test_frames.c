#include <assert.h>
#include <stdlib.h>
#include <unistd.h>
#include "esp_camera.h"
#include "frames.h"

enum scenario { STOP_TIMEOUT, STOP_FRAME, FAIL_TIMEOUT, NO_CARD, STILL, STOP_EARLY };
static enum scenario scenario;
static int64_t now, start, stop;
static unsigned grabs, returned;
static uint8_t data[] = { 0xff, 0xd8, 0, 0xff, 0xd9 };
static camera_fb_t fb = { .width=640, .height=480, .format=PIXFORMAT_JPEG,
                          .buf=data, .len=sizeof data };

int64_t rec_time_us(void) { return now; }
void wait_tick(void) { now += 10000; }
bool available_bytes(uint64_t *room)
{
    *room = UINT64_MAX;
    return scenario != NO_CARD || grabs == 1;
}
bool stop_requested(uint32_t *ms)
{
    if (!stop || now < stop) return false;
    *ms = (uint32_t)(stop / 1000);
    return true;
}
camera_fb_t *esp_camera_fb_get(void)
{
    fb.timestamp.tv_sec = now / 1000000;
    fb.timestamp.tv_usec = now % 1000000;
    if (++grabs > 1 || scenario == STOP_EARLY) {
        assert(grabs <= 2);
        if (scenario == STOP_TIMEOUT || scenario == STOP_FRAME || scenario == STOP_EARLY)
            stop = now + 50000;
        now += 4000000; // simulate a blocking capture with a concurrent key task
        if (scenario == STOP_TIMEOUT || scenario == FAIL_TIMEOUT) return NULL;
    }
    now += 10000;
    return &fb;
}
void esp_camera_fb_return(camera_fb_t *p)
{
    assert(p == &fb);
    returned++;
}

int main(void)
{
    char work[] = "/tmp/pi-frames-XXXXXX";
    assert(mkdtemp(work) && chdir(work) == 0);
    static mov_sample_t samples[MAX_FRAMES];
    for (scenario = STOP_TIMEOUT; scenario <= STOP_EARLY; ++scenario) {
        recorder_t r = {0};
        now = start = ((int64_t)UINT32_MAX - 80) * 1000; // millis wrap during stop
        grabs = returned = stop = 0;
        clip_t clip = collect_frames(&r, scenario == STILL ? NULL : samples, 1);
        bool ok = rec_close(&r, clip.result != REC_ERROR, clip.duration_ms);
        assert(returned == grabs - (scenario == STOP_TIMEOUT || scenario == FAIL_TIMEOUT));
        if (scenario == STOP_EARLY) {
            assert(!ok && r.frames == 0 && !r.temp[0] && clip.result == REC_OK);
        } else if (scenario == FAIL_TIMEOUT || scenario == NO_CARD) {
            assert(!ok && clip.result == REC_ERROR && r.frames == 1);
            assert(access(r.final, F_OK) != 0 && unlink(r.temp) == 0);
        } else {
            assert(ok && r.frames == 1 && clip.result == REC_OK);
            if (scenario == STILL) assert(grabs == 1 && r.bytes == sizeof data);
            else assert(grabs == 2 && clip.duration_ms == 150 && now - start > 4000000);
            assert(unlink(r.final) == 0);
        }
    }
    assert(chdir("/") == 0 && rmdir(work) == 0);
    puts("TF capture loop tests passed");
    return 0;
}
