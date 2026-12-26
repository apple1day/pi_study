// SPDX-License-Identifier: MIT
// Teaching sensor for Wokwi. EXP and PIX use the simulator's 0..5 V ADC range.
// TRIG samples one exposure. Read PIX, then raise CLK for each following pixel.
#include "wokwi-api.h"
#include <stdlib.h>

static const char *const scene =
    "333333333333"
    "333933333993"
    "339993333993"
    "398889333333"
    "388888939933"
    "888888898893"
    "111111111111"
    "222222222222";

enum { PIXEL_COUNT = 12 * 8 };

typedef struct {
  pin_t vcc, gnd, exp, pix, trig, clk;
  unsigned index, exposure;
} camera_t;

static void on_edge(void *user_data, pin_t pin, uint32_t value) {
  camera_t *cam = user_data;
  if (!pin_read(cam->vcc) || pin_read(cam->gnd)) {
    cam->index = PIXEL_COUNT;
  } else if (pin == cam->trig) {
    if (value == HIGH) {
      float volts = pin_adc_read(cam->exp);
      cam->exposure = !(volts > 0) ? 0 : volts >= 5 ? 1023 : (unsigned)(volts * 1023 / 5 + 0.5f);
      cam->index = 0;
    } else {
      cam->index = PIXEL_COUNT;
    }
  } else if (pin == cam->clk && cam->index < PIXEL_COUNT) {
    ++cam->index;
  }

  unsigned level = 0;
  if (cam->index < PIXEL_COUNT) {
    level = (scene[cam->index] - '0') * cam->exposure / 9;
  }
  pin_dac_write(cam->pix, level * 5.0f / 1023);
}

void chip_init(void) {
  camera_t *cam = calloc(1, sizeof(*cam));
  if (!cam) return;
  cam->index = PIXEL_COUNT;
  cam->vcc = pin_init("VCC", INPUT_PULLDOWN);
  cam->gnd = pin_init("GND", INPUT_PULLUP);
  cam->exp = pin_init("EXP", ANALOG);
  cam->pix = pin_init("PIX", ANALOG);
  cam->trig = pin_init("TRIG", INPUT_PULLDOWN);
  cam->clk = pin_init("CLK", INPUT_PULLDOWN);
  pin_dac_write(cam->pix, 0);

  pin_watch_config_t watch = { .edge = BOTH, .pin_change = on_edge, .user_data = cam };
  pin_watch(cam->trig, &watch);
  pin_watch(cam->vcc, &watch);
  pin_watch(cam->gnd, &watch);
  watch.edge = RISING;
  pin_watch(cam->clk, &watch);
}
