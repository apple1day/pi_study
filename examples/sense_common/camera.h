#pragma once

#include "driver/gpio.h"
#include "esp_camera.h"

// XIAO ESP32-S3 Sense expansion board. GPIO21 is TF CS, not the front LED.
#define KEY GPIO_NUM_2
#define LED GPIO_NUM_4
#define EJECT_KEY GPIO_NUM_0

static const camera_config_t cam = {
    .pin_pwdn=-1, .pin_reset=-1, .pin_xclk=10, .pin_sccb_sda=40, .pin_sccb_scl=39,
    .pin_d0=15, .pin_d1=17, .pin_d2=18, .pin_d3=16, .pin_d4=14,
    .pin_d5=12, .pin_d6=11, .pin_d7=48, .pin_vsync=38, .pin_href=47, .pin_pclk=13,
    .xclk_freq_hz=20000000, .ledc_timer=LEDC_TIMER_0, .ledc_channel=LEDC_CHANNEL_0,
    .pixel_format=PIXFORMAT_JPEG, .frame_size=FRAMESIZE_VGA, .jpeg_quality=14,
    .fb_count=1, .fb_location=CAMERA_FB_IN_PSRAM, .grab_mode=CAMERA_GRAB_WHEN_EMPTY,
};
