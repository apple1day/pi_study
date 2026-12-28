// Emit an instrumented sketch for the existing Wokwi project. No desktop input.
// Keep the actual ILI9341 driver, pins and main drawing loop for both passes.
import {readFileSync} from 'node:fs';
const kit = file => readFileSync(new URL('../dist/glasses/kit/'+file,import.meta.url),'utf8');
const src = kit('sketch.ino')
  .replace('#include "Host.h"', kit('Host.h').replace('#pragma once',''))
  .replace('  while (true) {',`  int sample = 0;
  unsigned long started = 0;
  while (true) {
    if (sample == 1 || sample == 9) started = millis();`)
  .replace('    generation = receiveFrame();',`    generation = receiveFrame();
    if (sample < 33) {
      // Force mirror and supply an already decoded alternating frame.
      video = 1; usbL = 1; extend = 0; shutter = 0;
      validFrame[0] = true;
      for (int n = 0; n < 96; n++) frames[0][n] = (n + sample) % 8;
      generation = sample + 1;
    }`)
  .replace('if (previous != mode) {','if (previous != mode || sample <= 8) {')
  .replace('    delay(50);',`    delay(50);
    if (sample < 33) {
      if (sample == 8 || sample == 32) {
        unsigned long elapsed = millis() - started;
        Serial.print(sample == 8 ? F("FULL 8 pairs ms=") : F("PARTIAL 24 pairs ms="));
        Serial.println(elapsed);
        Serial.flush();
      }
      sample++;
    }`);
if (!src.includes('sample <= 8') || !src.includes('sample < 33') || !src.includes('unsigned long started')) {
  throw new Error('The sketch changed. Review the benchmark instrumentation.');
}
process.stdout.write(src);
