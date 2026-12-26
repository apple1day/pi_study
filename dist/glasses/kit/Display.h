#pragma once

#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>

// Arduino Uno hardware SPI: D11 MOSI, D13 SCK. Separate CS, shared D/C.
// The upstream driver's static cached address window can be stale after a CS
// change. Always send both coordinates to the selected controller.
namespace Glasses {
class Panel : public Adafruit_ILI9341 {
 public:
  Panel(uint8_t cs, uint8_t dc) : Adafruit_ILI9341(cs, dc) {}

  void setAddrWindow(uint16_t x, uint16_t y, uint16_t w, uint16_t h) override {
    writeCommand(ILI9341_CASET);
    SPI_WRITE16(x);
    SPI_WRITE16(x + w - 1);
    writeCommand(ILI9341_PASET);
    SPI_WRITE16(y);
    SPI_WRITE16(y + h - 1);
    writeCommand(ILI9341_RAMWR);
  }
};

static uint8_t pins[2];
static Panel *panels[2] = {nullptr, nullptr};

inline Panel *find(uint8_t cs) {
  for (uint8_t i = 0; i < 2; ++i)
    if (panels[i] && pins[i] == cs) return panels[i];
  return nullptr;
}

// Construct each panel once and avoid heap allocation on the Uno.
template <uint8_t Slot>
inline Panel *create(uint8_t cs, uint8_t dc) {
  static Panel panel(cs, dc);
  pins[Slot] = cs;
  panels[Slot] = &panel;
  return &panel;
}

template <typename T>
inline void printAt(uint8_t cs, int16_t x, int16_t y, uint8_t scale, uint16_t color, T value) {
  Panel *panel = find(cs);
  if (!panel) return;
  panel->setCursor(x, y);
  panel->setTextColor(color);  // transparent background
  panel->setTextSize(scale);
  panel->print(value);
}
}  // namespace Glasses

inline void beginLCD(uint8_t cs, uint8_t dc) {
  if (!Glasses::panels[0]) {
    // Deselect BOTH panels before hardware SPI starts, including Uno SS.
    digitalWrite(10, HIGH);
    digitalWrite(8, HIGH);
    pinMode(10, OUTPUT);
    pinMode(8, OUTPUT);
  }
  Glasses::Panel *panel = Glasses::find(cs);
  if (!panel) {
    if (Glasses::panels[1]) return;
    panel = Glasses::panels[0] ? Glasses::create<1>(cs, dc) : Glasses::create<0>(cs, dc);
  }
  panel->begin();
  panel->setTextWrap(false);
  panel->fillScreen(0);
}

inline void box(uint8_t cs, int16_t x, int16_t y, int16_t w, int16_t h, uint16_t color) {
  Glasses::Panel *panel = Glasses::find(cs);
  if (panel && w > 0 && h > 0) panel->fillRect(x, y, w, h, color);
}

inline void label(uint8_t cs, int16_t x, int16_t y, uint8_t scale, uint16_t color, const char *text) {
  Glasses::printAt(cs, x, y, scale, color, text);
}

inline void numberAt(uint8_t cs, int16_t x, int16_t y, uint8_t scale, uint16_t color, long value) {
  Glasses::printAt(cs, x, y, scale, color, value);
}
