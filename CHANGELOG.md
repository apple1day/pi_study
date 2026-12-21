# 更新记录

## 1.0.0 — 2026-12-21

### 初始功能

- 树莓派 4B 40 针排针教学界面、物理号 / BCM 号与引脚状态查询。
- 元件盒、SVG 电路接线、拖动、参数编辑、撤销与重做。
- 简化电路模型与 LED、电阻、按钮、蜂鸣器、舵机、BME280 / OLED 入门模型。
- Python 教学子集解释器，支持文档列出的 `gpiozero`、`RPi.GPIO`、`smbus2` 部分接口。
- 七个可修改、可运行的课程，程序输出、接线诊断与实验指南。
- 运行 / 暂停 / 继续 / 停止、0.1 秒仿真步进和速度调整。
- 浏览器草稿、当前项目 JSON 导入导出、Python 文件下载和手动学习记录。
- 53 项电路、运行器与课程联调测试。

### GitHub 源码整理

- 导入 `apple1day/pi_study`，补全中文 README、使用手册、课程、硬件、Python API、架构、开发、测试和模拟范围文档。
- 添加 `npm run serve`、`npm run check` 与仓库信息；保留无第三方 npm 依赖的运行方式。
- 将帮助弹窗的源码下载改为 GitHub 仓库及 main 分支 ZIP，避免提交过期源码压缩包。
- 排除站点部署身份、本地环境与缓存；静态页面发布与仓库提交分别管理。

### 当前限制

本版本不仿真 Raspberry Pi OS、完整 CPU / 内存或 CPython。传感器、显示屏、电气求值和调度的具体范围见 [SIMULATION_LIMITS.md](docs/SIMULATION_LIMITS.md)。
