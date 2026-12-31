// The two ports feed a single simulated power/video mux. Only one is active.
export function initialState() {
  return {
    mode: 'standalone', side: 'left', left: 82, right: 78,
    brightness: 80, camera: false, hud: 'overview', photo: null, transferred: null,
    desktop: 'landscape', extended: 'dashboard', minutes: 0
  };
}

export function output(state) {
  const port = state.mode === 'standalone' ? null : state.side;
  const rgb = state.mode === 'mirror' || state.mode === 'extend';
  const power = Boolean(port || state.left + state.right > 0);
  const content = !power ? null : !rgb ? state.hud :
    state.mode === 'mirror' ? state.desktop : state.extended;
  const charging = Boolean(port && (state.left < 100 || state.right < 100));
  return { port, rgb, power, charging, content, camera: power && state.camera };
}

export function connect(state, mode, side = state.side) {
  if (!['standalone', 'charge', 'mirror', 'extend'].includes(mode) ||
      !['left', 'right'].includes(side)) return state;
  const next = { ...state, mode, side };
  if (!output(next).power) next.camera = false;
  return next;
}

// Illustrative rates in percentage points per hour, per equal-capacity cell.
// External power covers the load. Without it the other cell takes over on depletion.
export function advance(state, minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return state;
  const { port, rgb, camera } = output(state);
  let { left, right } = state;
  if (port) {
    const gain = (rgb ? 36 : 60) * minutes / 60;
    left = Math.min(100, left + gain);
    right = Math.min(100, right + gain);
  } else {
    const draw = (12 + state.brightness * 0.14 + (camera ? 10 : 0)) * minutes / 60;
    const shared = Math.min(draw, left, right);
    const remainder = (draw - shared) * 2;
    left = Math.max(0, left - shared - remainder);
    right = Math.max(0, right - shared - remainder);
  }
  const next = { ...state, left, right, minutes: state.minutes + minutes };
  if (!output(next).power) next.camera = false;
  return next;
}
