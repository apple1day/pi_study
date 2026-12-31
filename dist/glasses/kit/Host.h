// SPDX-License-Identifier: MIT
#pragma once
#include <Arduino.h>

// The PC sends a whole 12 x 8 frame as 'M' (main) or 'E' (extended),
// then exactly 96 RGB111 digits (0..7). No heap allocation on Uno.
static char frames[2][96];
static char pendingFrame[96];
static int stream = -1, cursor = 0;
static int version = 0;
static bool validFrame[2], pendingAck[2];

inline void startPort() { Serial.begin(9600); }
inline int receiveFrame() {
  while (Serial.available()) {
    int c = Serial.read();
    if (c == 'M' || c == 'E') {
      stream = c == 'E';
      cursor = 0;
    } else if (stream >= 0 && c >= '0' && c <= '7') {
      pendingFrame[cursor++] = c - '0';
      if (cursor == 96) {
        memcpy(frames[stream], pendingFrame, 96);
        validFrame[stream] = true;
        pendingAck[stream] = true;
        version = (version + 1) % 1000;
        stream = -1;
      }
    } else {
      stream = -1;
    }
  }
  return version;
}
inline int framePixel(int screen, int pixel, int test) {
  if (screen < 0 || screen > 1 || pixel < 0 || pixel >= 96) return 0;
  if (validFrame[screen]) return frames[screen][pixel];
  int x = pixel % 12, y = pixel / 12;
  if (screen) return y >= 7 - (x * 3 + 1) % 7 ? 3 : 1;
  if (test) return x < 4 ? 4 : (x < 8 ? 2 : 1);
  return (x / 2 + y / 2) % 2 ? 5 : 3;
}
inline void report(int mode, int left, int right, int exposure) {
  Serial.print(F("MODE=")); Serial.print(mode);
  Serial.print(F("  A0=")); Serial.print(left);
  Serial.print(F("  A1=")); Serial.print(right);
  Serial.print(F("  A2=")); Serial.println(exposure);
}

// Stop-and-wait host protocol. Acknowledge only the channel actually drawn.
// This confirms completed SPI writes, not physical LCD scanout.
inline void frameDone(int screen) {
  if (screen < 0 || screen > 1 || !pendingAck[screen]) return;
  pendingAck[screen] = false;
  Serial.println(screen ? F("FRAME_DONE E") : F("FRAME_DONE M"));
}
