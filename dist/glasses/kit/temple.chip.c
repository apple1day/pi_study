// SPDX-License-Identifier: MIT
// One glasses temple per instance. USB_N is an active-low plug detector.
// SET and SOC use Wokwi's 0..5 V analog range to encode 0..1023 charge units.
// Rates are deliberately accelerated. This logic model does not simulate
// battery chemistry, charge current, USB-PD negotiation, or video transport.
#include "wokwi-api.h"
#include <stdlib.h>

enum { FULL = 1023, CHARGE_STEP = 12, DRAIN_STEP = 3 };

typedef struct {
  pin_t vcc, gnd, usb_n, set, soc, present_n, chg;
  int charge, last_set;
  timer_t periodic;
} temple_t;

static bool powered(const temple_t *t) {
  return pin_read(t->vcc) == HIGH && pin_read(t->gnd) == LOW;
}

static void drive_outputs(const temple_t *t) {
  bool supply = powered(t);
  bool plugged = supply && pin_read(t->usb_n) == LOW;
  pin_write(t->present_n, plugged ? LOW : HIGH);
  pin_write(t->chg, plugged && t->charge < FULL ? HIGH : LOW);
  pin_dac_write(t->soc, supply ? t->charge * 5.0f / FULL : 0.0f);
}

// Plug and supply edges refresh the indicators without adding a charge step.
static void on_edge(void *user_data, pin_t pin, uint32_t value) {
  (void)pin;
  (void)value;
  drive_outputs(user_data);
}

static void sample(void *user_data) {
  temple_t *t = user_data;
  // Removing either supply reference freezes this temple's internal state.
  if (powered(t)) {
    float volts = pin_adc_read(t->set);
    int setting = !(volts > 0) ? 0 : volts >= 5 ? FULL : (int)(volts * FULL / 5 + 0.5f);
    // Measure the deadband from the last accepted dial value, not the SOC.
    if (t->last_set < 0 || abs(setting - t->last_set) > 2) {
      t->last_set = setting;
      t->charge = setting;
    } else {
      t->charge += pin_read(t->usb_n) == LOW ? CHARGE_STEP : -DRAIN_STEP;
      if (t->charge > FULL) t->charge = FULL;
      if (t->charge < 0) t->charge = 0;
    }
  }
  drive_outputs(t);
}

static void first_sample(void *user_data) {
  temple_t *t = user_data;
  sample(t);
  timer_start(t->periodic, 1000000, true);
}

void chip_init(void) {
  temple_t *t = calloc(1, sizeof(*t));
  if (!t) return;
  // Provisional 80% prevents a false empty-battery reading at startup.
  // Allow 100 ms for the external potentiometer to initialize.
  t->charge = 818;
  t->last_set = -1;
  t->vcc = pin_init("VCC", INPUT_PULLDOWN);
  t->gnd = pin_init("GND", INPUT_PULLUP);
  t->usb_n = pin_init("USB_N", INPUT_PULLUP);
  t->set = pin_init("SET", ANALOG);
  t->soc = pin_init("SOC", ANALOG);
  t->present_n = pin_init("PRESENT_N", OUTPUT_HIGH);
  t->chg = pin_init("CHG", OUTPUT_LOW);

  pin_watch_config_t watch = { .edge = BOTH, .pin_change = on_edge, .user_data = t };
  pin_watch(t->usb_n, &watch);
  pin_watch(t->vcc, &watch);
  pin_watch(t->gnd, &watch);
  drive_outputs(t);

  // timer_init is valid only in chip_init. Wokwi timer_start uses microseconds.
  timer_config_t periodic = { .callback = sample, .user_data = t };
  timer_config_t initial = { .callback = first_sample, .user_data = t };
  t->periodic = timer_init(&periodic);
  timer_start(timer_init(&initial), 100000, false);
}
