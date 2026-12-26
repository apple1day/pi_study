/* Wokwi Elements · https://github.com/wokwi/wokwi-elements/tree/34a216f66ec3b862c57e52d2232a9e39b108a4c7
The MIT License (MIT)

Copyright (c) 2020 Uri Shaked

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/

// CSS px. Coordinates follow the upstream pinInfo order except for numeric keys.
// UNO: GND.1 / GND.2 / GND.3 share ground, A4.2 aliases A4 and A5.2 aliases A5.
// Button: 1.l connects to 1.r, 2.l connects to 2.r. Pressing joins both rows.
// ILI9341 screen = [x, y, width, height]. Pot knob = [centerX, centerY] for a pointer overlay.
export const geometry = {
  uno: {
    width: 274.318, height: 201.6,
    pins: {
      '0': [255.5, 9],
      '1': [246, 9],
      '2': [236.5, 9],
      '3': [227, 9],
      '4': [217.5, 9],
      '5': [208, 9],
      '6': [198.5, 9],
      '7': [189, 9],
      '8': [173, 9],
      '9': [163, 9],
      '10': [153.5, 9],
      '11': [144, 9],
      '12': [134.5, 9],
      '13': [125, 9],
      'A5.2': [87, 9],
      'A4.2': [97, 9],
      'AREF': [106, 9],
      'GND.1': [115.5, 9],
      'IOREF': [131, 191.5],
      'RESET': [140.5, 191.5],
      '3.3V': [150, 191.5],
      '5V': [160, 191.5],
      'GND.2': [169.5, 191.5],
      'GND.3': [179, 191.5],
      'VIN': [188.5, 191.5],
      'A0': [208, 191.5],
      'A1': [217.5, 191.5],
      'A2': [227, 191.5],
      'A3': [236.5, 191.5],
      'A4': [246, 191.5],
      'A5': [255.5, 191.5],
    },
  },
  ili9341: {
    width: 175.748, height: 293.291,
    screen: [8, 28, 159, 212],
    pins: {
      'VCC': [48.3, 287.2],
      'GND': [57.9012, 287.2],
      'CS': [67.5024, 287.2],
      'RST': [77.1036, 287.2],
      'D/C': [86.7048, 287.2],
      'MOSI': [96.306, 287.2],
      'SCK': [105.9072, 287.2],
      'LED': [115.5084, 287.2],
      'MISO': [125.1096, 287.2],
    },
  },
  switch: {
    width: 32.126, height: 34.885,
    pins: {
      '1': [6.5, 34],
      '2': [16, 34],
      '3': [25.5, 34],
    },
  },
  pot: {
    width: 75.591, height: 75.591,
    knob: [37.795, 30.236],
    pins: {
      'GND': [29, 68.5],
      'SIG': [39, 68.5],
      'VCC': [49, 68.5],
    },
  },
  led: {
    width: 40, height: 50,
    pins: {
      'A': [25, 42],
      'C': [15, 42],
    },
  },
  button: {
    width: 67.283, height: 45.354,
    pins: {
      '1.l': [0, 13],
      '2.l': [0, 32],
      '1.r': [67, 13],
      '2.r': [67, 32],
    },
  },
  resistor: {
    width: 59.131, height: 11.339,
    pins: {
      '1': [0, 5.65],
      '2': [58.8, 5.65],
    },
  },
};
