# 眼镜实验的开源元器件图形

本目录适配自 [wokwi/wokwi-elements](https://github.com/wokwi/wokwi-elements/tree/34a216f66ec3b862c57e52d2232a9e39b108a4c7) 的 SVG 模板及 `pinInfo`。使用固定提交 `34a216f66ec3b862c57e52d2232a9e39b108a4c7`，保留 [MIT 许可](LICENSE) 和 Uri Shaked 的版权声明。各 SVG 和 `geometry.js` 也内嵌许可，离线分发请一并保留。

| 本地资源 | 上游来源 |
| --- | --- |
| `uno.svg` | [arduino-uno-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/arduino-uno-element.ts) |
| `ili9341.svg` | [ili9341-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/ili9341-element.ts) |
| `switch.svg`、`switch-on.svg` | [slide-switch-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/slide-switch-element.ts) |
| `pot.svg` | [potentiometer-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/potentiometer-element.ts) |
| `led.svg`、`led-on.svg` | [led-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/led-element.ts) |
| `button.svg`、`button-on.svg` | [pushbutton-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/pushbutton-element.ts) |
| `resistor.svg` | [resistor-element.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/resistor-element.ts) |

UNO 排针图案还使用 [pins-female.ts](https://github.com/wokwi/wokwi-elements/blob/34a216f66ec3b862c57e52d2232a9e39b108a4c7/src/patterns/pins-female.ts)。电位器图形的原始来源为 [FreeSVG](https://freesvg.org/potentiometer)，见上游注释。

## 适配方式

- 从 Lit 模板提取静态 SVG，按 96 CSS px/in 换算毫米，去除事件处理器和界面绑定。按下按钮、合上开关、点亮红色 LED 分别使用第二个图形。电阻色环采用 330 Ω 的橙、橙、棕、金。
- [geometry.js](geometry.js) 记录原始尺寸和针脚坐标，单位为 CSS 像素，相对于元件左上角。图形与端子一起缩放。UNO 的三处 GND 为同一地线，A4.2、A5.2 分别与 A4、A5 共用信号。按钮同一编号的左右两个脚始终导通。
- `ili9341.screen` 对应原组件的像素画布在竖放电路板上的矩形区域，依次为左、上、宽、高。显示缓冲区原生为 240 × 320 像素。电位器的指针另行叠加，`pot.knob` 给出旋转中心，0 至 1023 对应 −135° 至 +135°。
- 图形和针脚定义来自 Wokwi Elements。导线、电源、代码执行和显示器的响应由实验程序处理。本目录不包含 Wokwi 在线仿真服务。
