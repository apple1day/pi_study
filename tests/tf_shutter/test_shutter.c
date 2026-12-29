#include <assert.h>
#include <stdio.h>
#include "../../examples/sense_common/shutter.h"

static atomic_int mode;
static shutter_t s;

static void poll_at(int64_t us, bool pressed, int expected)
{
    shutter_poll(&s, &mode, pressed, us);
    assert(atomic_load(&mode) == expected);
}

static void ready(void)
{
    s = (shutter_t)SHUTTER_INIT;
    mode = CAM_IDLE;
    poll_at(0, false, CAM_IDLE);
    poll_at(30000, false, CAM_IDLE);
}

static void boot_and_bounce(void)
{
    s = (shutter_t)SHUTTER_INIT;
    mode = CAM_IDLE;
    poll_at(0, true, CAM_IDLE);
    poll_at(3000000, true, CAM_IDLE);
    poll_at(3100000, false, CAM_IDLE);
    poll_at(3130000, false, CAM_IDLE);
    poll_at(3200000, true, CAM_IDLE);
    poll_at(3229999, false, CAM_IDLE);  // too short
    poll_at(3260000, false, CAM_IDLE);
    poll_at(3300000, true, CAM_IDLE);
    poll_at(3310000, false, CAM_IDLE);
    poll_at(3320000, true, CAM_IDLE);
    poll_at(3350000, true, CAM_IDLE);
    poll_at(3400000, false, CAM_IDLE);
    poll_at(3410000, true, CAM_IDLE);
    poll_at(3420000, false, CAM_IDLE);
    poll_at(3449999, false, CAM_IDLE);
    poll_at(3450000, false, CAM_PHOTO);
    mode = CAM_IDLE;
    poll_at(3500000, false, CAM_IDLE);
}

static void threshold(void)
{
    ready();
    poll_at(100000, true, CAM_IDLE);
    poll_at(130000, true, CAM_IDLE);
    poll_at(2099999, false, CAM_IDLE);
    poll_at(2100001, true, CAM_IDLE);  // release bounces across two seconds
    poll_at(2110000, false, CAM_IDLE);
    poll_at(2140000, false, CAM_PHOTO);

    ready();
    poll_at(100000, true, CAM_IDLE);
    poll_at(130000, true, CAM_IDLE);
    poll_at(2100000, false, CAM_IDLE);
    poll_at(2130000, false, CAM_VIDEO);
}

static void record_and_stop(void)
{
    ready();
    const int64_t base = INT64_C(5000000000);  // after 32-bit microsecond rollover
    poll_at(base, true, CAM_IDLE);
    poll_at(base + 30000, true, CAM_IDLE);
    poll_at(base + 1999999, true, CAM_IDLE);
    poll_at(base + 2000000, true, CAM_VIDEO);
    poll_at(base + 4100000, true, CAM_VIDEO);
    poll_at(base + 4200000, false, CAM_VIDEO);
    poll_at(base + 4230000, false, CAM_VIDEO);
    poll_at(base + 4300000, true, CAM_VIDEO);
    poll_at(base + 4329999, true, CAM_VIDEO);
    poll_at(base + 4330000, true, CAM_STOP);
    poll_at(base + 4340000, false, CAM_STOP);
    poll_at(base + 4370000, false, CAM_STOP); // stop latched during a blocking write
    mode = CAM_IDLE;
    poll_at(base + 4400000, false, CAM_IDLE);
}

static void ignore_busy(void)
{
    const int busy[] = { CAM_OFF, CAM_PHOTO, CAM_VIDEO, CAM_STOP };
    for (size_t i = 0; i < sizeof busy / sizeof *busy; i++) {
        ready();
        mode = busy[i];
        poll_at(100000, true, busy[i]);
        mode = CAM_IDLE;                    // capture ends during debounce
        poll_at(110000, false, CAM_IDLE);
        poll_at(120000, true, CAM_IDLE);
        poll_at(150000, true, CAM_IDLE);
        poll_at(2200000, true, CAM_IDLE);
        poll_at(2300000, false, CAM_IDLE);
        poll_at(2330000, false, CAM_IDLE);
        poll_at(2400000, true, CAM_IDLE);   // next independent press still works
        poll_at(2430000, true, CAM_IDLE);
        poll_at(2500000, false, CAM_IDLE);
        poll_at(2530000, false, CAM_PHOTO);
    }
}

int main(void)
{
    boot_and_bounce();
    threshold();
    record_and_stop();
    ignore_busy();
    puts("Sense shutter tests passed");
    return 0;
}
