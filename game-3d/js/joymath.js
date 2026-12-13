// 摇杆数学（纯函数，Node 可测）
// 手指相对摇杆中心的偏移 (dx, dy，屏幕坐标，y 向下) -> 力度 mag(0..1，含死区) 与单位方向 (x, y)
export function joyVector(dx, dy, R, dead = 0.18) {
  const L = Math.hypot(dx, dy);
  const k = L > R ? R / L : 1;
  const kx = dx * k, ky = dy * k;
  const m = Math.min(1, L / R);
  const mag = m < dead ? 0 : (m - dead) / (1 - dead);
  return { mag, x: L > 1e-3 ? dx / L : 0, y: L > 1e-3 ? dy / L : 0, knobX: kx, knobY: ky };
}
// 摇杆方向 -> 世界里的走向（相对镜头）。镜头朝向 yaw：前方 (sin yaw, cos yaw)，画面右方 (-cos yaw, sin yaw)
export function joyWorldDir(yaw, jx, jy) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const mx = fx * -jy + -fz * jx, mz = fz * -jy + fx * jx;
  const L = Math.hypot(mx, mz) || 1;
  return [mx / L, mz / L];
}
export const JOY_RUN = 0.92;
export function joySpeed(mag) { return mag <= 0 ? 0 : mag > JOY_RUN ? 5.2 : 1.3 + mag * 2.4; }
