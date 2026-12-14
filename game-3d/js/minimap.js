// 小地图：只画玩家在哪、各区在哪个方向。点开是大地图，点区域只是“标个目标”，不会瞬移。
// 上面一半是纯函数（Node 可测），下面是画图。
import { ZONE_ORDER, ZONE_POINTS, heightAt, zoneAt, inland, pathDist, waterLevelAt } from "./terrain.js";

// 地图范围（世界坐标）：北（-z）在上，东（+x）在右
export const MAP = { minX: -186, maxX: 194, minZ: -306, maxZ: 74 };
export function worldToMap(x, z, w, h = w) {
  return [(x - MAP.minX) / (MAP.maxX - MAP.minX) * w, (z - MAP.minZ) / (MAP.maxZ - MAP.minZ) * h];
}
export function mapToWorld(u, v, w, h = w) {
  return [MAP.minX + u / w * (MAP.maxX - MAP.minX), MAP.minZ + v / h * (MAP.maxZ - MAP.minZ)];
}
// 方位字：从 (x0,z0) 看 (x1,z1) 在哪边。北是 -z。
const DIRS = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
export function bearingWord(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  if (Math.hypot(dx, dz) < 4) return "就在这儿";
  const a = Math.atan2(dx, -dz); // 0 = 北，顺时针
  const i = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return DIRS[i];
}
// 距离说成小朋友看得懂的话
export function distWord(d) {
  if (d < 6) return "很近";
  if (d < 25) return "不远";
  if (d < 60) return "走一会儿";
  return "比较远";
}
// 每个区的方向表
export function zoneList(px, pz, here = null) {
  return ZONE_ORDER.map((zone) => {
    const [x, z] = ZONE_POINTS[zone];
    const d = Math.hypot(x - px, z - pz);
    return { zone, x, z, d: Math.round(d), dir: here === zone ? "你在这儿" : bearingWord(px, pz, x, z), near: distWord(d), here: here === zone };
  });
}
// 罗盘箭头的角度（屏幕上，0 = 朝上，顺时针，弧度）
export function arrowAngle(px, pz, tx, tz) { return Math.atan2(tx - px, -(tz - pz)); }
// 小圆图上，超出圆的目标贴在边上
export function clampToRing(u, v, cx, cy, r) {
  const dx = u - cx, dy = v - cy, d = Math.hypot(dx, dy);
  if (d <= r) return { u, v, out: false };
  return { u: cx + dx / d * r, v: cy + dy / d * r, out: true };
}

// 区域颜色（国风色）
export const ZONE_COLORS = {
  "海滩": "#e8d39a", "林缘": "#8fbf6a", "溪谷": "#6fbfa8", "密林": "#3f7a4f",
  "桃林": "#e69fb0", "竹海": "#5aa86c",
  "礁石岸": "#a7b6bd", "山脚": "#b8a882", "山洞": "#5b5560", "山腰": "#8e8a84",
};

// ---------- 画图（浏览器里） ----------
let baseCanvas = null;
export function islandImage(size = 320) {
  if (baseCanvas && baseCanvas.width === size) return baseCanvas;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"); const img = g.createImageData(size, size);
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ZC = {}; for (const k in ZONE_COLORS) ZC[k] = hex(ZONE_COLORS[k]);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [x, z] = mapToWorld(i + 0.5, j + 0.5, size);
    const h = heightAt(x, z), k = (j * size + i) * 4;
    let col;
    if (h < -0.05) { const d = Math.min(1, -h / 4); col = [Math.round(120 - 90 * d), Math.round(196 - 110 * d), Math.round(214 - 70 * d)]; }
    else {
      const lv = waterLevelAt(x, z);
      if (lv !== null && lv > h) col = [96, 178, 200];
      else {
        col = ZC[zoneAt(x, z)] || [200, 200, 180];
        const sh = Math.max(-0.25, Math.min(0.25, (heightAt(x + 1.5, z - 1.5) - h) * 0.12));
        const lit = 1 + sh + Math.min(0.15, h * 0.006);
        col = col.map((v) => Math.max(0, Math.min(255, v * lit)));
        if (inland(x, z) < 2.5) col = col.map((v, n) => v * 0.6 + [250, 240, 210][n] * 0.4);
        if (pathDist(x, z) < 1.4) col = [236, 214, 160];
      }
    }
    img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = h < -3.5 ? 0 : 255;
  }
  g.putImageData(img, 0, 0);
  baseCanvas = c; return c;
}

// 小圆图：整岛缩小，玩家是一个带朝向的红点，目标是金点；markers 为主线任务标记（杨戬/七仙/仙舟）
export function drawMini(cv, p, heading, target, markers = null) {
  const S = cv.width, g = cv.getContext("2d");
  g.clearRect(0, 0, S, S);
  g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
  g.fillStyle = "#2b6f8f"; g.fillRect(0, 0, S, S);
  g.drawImage(islandImage(), 0, 0, S, S);
  const [u, v] = worldToMap(p.x, p.z, S);
  if (markers && markers.length) {
    for (const mk of markers) {
      const [mx, my] = worldToMap(mk.x, mk.z, S);
      g.fillStyle = mk.color || "#ffd36a";
      g.strokeStyle = "#1b1410"; g.lineWidth = 1.4;
      g.beginPath(); g.arc(mx, my, mk.r || 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
  if (target) {
    const [tu, tv] = worldToMap(target.x, target.z, S);
    g.strokeStyle = "rgba(255,226,140,.9)"; g.lineWidth = 2; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(u, v); g.lineTo(tu, tv); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#ffd36a"; g.beginPath(); g.arc(tu, tv, 4.5, 0, Math.PI * 2); g.fill();
  }
  g.translate(u, v); g.rotate(Math.PI - heading); // 世界朝向 → 屏幕（北在上）
  g.fillStyle = "#c8281e"; g.strokeStyle = "#fff8e6"; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 5); g.lineTo(0, 2.5); g.lineTo(-5.5, 5); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.strokeStyle = "rgba(217,180,90,.95)"; g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#fff8e6"; g.font = `bold ${Math.round(S * 0.11)}px sans-serif`; g.textAlign = "center"; g.fillText("北", S / 2, S * 0.13);
}
