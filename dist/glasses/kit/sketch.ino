// SPDX-License-Identifier: MIT
#include "Display.h"
#include "Host.h"

// D2/D3: Type-C detect, D4: video lock, D5: extended, D6: shutter.
// Active low inputs. MOSI = D11, SCK = D13, D/C = D9.
void setup() {
  startPort();
  pinMode(2, INPUT_PULLUP);
  pinMode(3, INPUT_PULLUP);
  pinMode(4, INPUT_PULLUP);
  pinMode(5, INPUT_PULLUP);
  pinMode(6, INPUT_PULLUP);
  pinMode(12, INPUT_PULLUP);
  pinMode(7, OUTPUT);
  pinMode(A3, OUTPUT); // camera TRIG
  pinMode(A5, OUTPUT); // camera CLK
  beginLCD(10, 9);     // left CS
  beginLCD(8, 9);      // right CS
}

void loop() {
  int left, right, exposure, usbL, usbR, video, extend, shutter, test;
  int mode, previous = -1, previousFrame = -1, previousTest = -1;
  int lastL = -1, lastR = -1, lastExposure = -1, generation;
  int i, x, y, pixel, eye, cs;
  unsigned int color;
  const unsigned int green = 0x07E0;
  const unsigned int white = 0xFFFF;
  while (true) {
    usbL = digitalRead(2) == LOW;
    usbR = digitalRead(3) == LOW;
    video = digitalRead(4) == LOW;
    extend = digitalRead(5) == LOW;
    shutter = digitalRead(6) == LOW;
    test = digitalRead(12) == LOW;
    left = analogRead(A0);
    right = analogRead(A1);
    exposure = analogRead(A2);
    generation = receiveFrame();

    // 0 off, 1 HUD, 2 charging, 3 mirror, 4 extended, 5 camera
    mode = 1;
    if (usbL || usbR) {
      mode = 2;
      if (video) {
        mode = 3;
        if (extend) mode = 4;
      }
    } else if (left + right == 0) mode = 0;
    if (shutter && mode != 0) mode = 5;
    digitalWrite(7, mode == 5);

    if (previous != mode || previousFrame != generation ||
        previousTest != test || (mode == 5 && lastExposure != exposure)) {
      report(mode, left, right, exposure);
      // Only the 12 x 8 pixel region changes during continuous video.
      if (previous != mode) {
        lastL = -1;
        for (eye = 0; eye < 2; eye++) {
          cs = 10;
          if (eye == 1) cs = 8;
          box(cs, 0, 0, 240, 320, 0);
          if (mode == 1 || mode == 2) {
            if (mode == 1) label(cs, 18, 22, 3, green, "MONO HUD");
            else label(cs, 18, 22, 3, green, "CHARGING");
            box(cs, 18, 60, 204, 2, green);
            label(cs, 18, 86, 5, green, "200 m");
            label(cs, 18, 145, 3, green, "TURN RIGHT");
            box(cs, 28, 187, 10, 45, green);
            box(cs, 28, 187, 142, 10, green);
            for (i = 0; i < 5; i++) box(cs, 149 + i * 8, 172 + i * 4, 8, 40 - i * 8, green);
          }
          if (mode == 3) label(cs, 18, 22, 3, white, "PC MIRROR");
          if (mode == 4) label(cs, 18, 22, 3, white, "PC EXTEND");
          if (mode == 5) label(cs, 18, 22, 3, green, "CAM 12x8");
        }
      }

      if (mode >= 3) {
        if (mode == 5) digitalWrite(A3, HIGH);
        for (i = 0; i < 96; i++) {
          x = 12 + (i % 12) * 18;
          y = 80 + ((i - i % 12) / 12) * 18;
          if (mode == 5) {
            pixel = analogRead(A4);
            color = (pixel - pixel % 16) * 2;
            digitalWrite(A5, HIGH);
            digitalWrite(A5, LOW);
          } else {
            pixel = framePixel(extend, i, test);
            color = 0;
            if (pixel >= 4) color = color + 0xF800;
            if (pixel % 4 >= 2) color = color + 0x07E0;
            if (pixel % 2 == 1) color = color + 0x001F;
          }
          box(10, x, y, 17, 17, color);
          box(8, x, y, 17, 17, color);
        }
        digitalWrite(A3, LOW);
      }
      previous = mode;
      previousFrame = generation;
      previousTest = test;
      lastExposure = exposure;
    }

    if (mode != 0 && (lastL != left || lastR != right)) {
      for (eye = 0; eye < 2; eye++) {
        cs = 10;
        if (eye == 1) cs = 8;
        box(cs, 18, 255, 204, 47, 0);
        label(cs, 18, 255, 2, green, "L");
        label(cs, 18, 282, 2, green, "R");
        box(cs, 40, 257, left / 6, 10, green);
        box(cs, 40, 284, right / 6, 10, green);
      }
      lastL = left;
      lastR = right;
    }
    if (mode == 3 || mode == 4) frameDone(extend);
    delay(50);
  }
}
