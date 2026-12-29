// A host-only substitute for the IDF camera, used with -Itests/tf_frames.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <sys/time.h>

enum { PIXFORMAT_JPEG };
typedef struct {
    uint8_t *buf;
    size_t len, width, height;
    int format;
    struct timeval timestamp;
} camera_fb_t;

camera_fb_t *esp_camera_fb_get(void);
void esp_camera_fb_return(camera_fb_t *fb);
