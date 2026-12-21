/** Electrical supply for the servo teaching scenes; not a regulator or battery simulator. */
export const MECHANISM_COMPONENTS = Object.freeze({
  supply_5v: {
    label: '5V 独立稳压电源', color: '#82b8a8', width: 112, height: 90,
    description: '固定 5V 教学电源：P 接舵机 VCC，N 与舵机和 Pi 共地。正极不要并接 Pi 的电源针或其他电源；不模拟电流容量、稳压瞬态与掉电。',
    terminals: [
      { id: 'P', label: '＋ 5V', x: 112, y: 26 },
      { id: 'N', label: '− GND', x: 112, y: 64 },
    ],
    defaults: { voltage: 5 },
  },
});
