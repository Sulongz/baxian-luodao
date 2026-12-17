// 用实际地形与场景碰撞体寻路。路径只负责走近，互动仍要满足对应的距离。
import { CAVE, caveLocal, walkable } from "./terrain.js";

const ramp = { x: CAVE.x - CAVE.ax * 10, z: CAVE.z - CAVE.az * 10 };
function insideCave(point) {
  const { along, lat } = caveLocal(point.x, point.z);
  return along >= -5 && along <= CAVE.depth && Math.abs(lat) <= CAVE.halfW;
}

export function blocked(x, z, obstacles, margin = 0.36) {
  for (const o of obstacles) {
    const dx = x - o.x, dz = z - o.z;
    if (o.box) {
      const c = Math.cos(o.ry), s = Math.sin(o.ry);
      if (Math.abs(dx * c - dz * s) < o.hw + margin &&
          Math.abs(dx * s + dz * c) < o.hd + margin) return true;
    } else if (o.r && dx * dx + dz * dz < (o.r + margin) ** 2) return true;
  }
  return false;
}

const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

// 队列按预计总路长排序。允许加入更短的新记录，取出时丢弃旧记录。
function push(queue, item) {
  let i = queue.length;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (queue[parent].score <= item.score) break;
    queue[i] = queue[parent];
    i = parent;
  }
  queue[i] = item;
}
function pop(queue) {
  const first = queue[0], last = queue.pop();
  if (!queue.length) return first;
  let i = 0;
  while (2 * i + 1 < queue.length) {
    let child = 2 * i + 1;
    if (child + 1 < queue.length && queue[child + 1].score < queue[child].score) child++;
    if (last.score <= queue[child].score) break;
    queue[i] = queue[child];
    i = child;
  }
  queue[i] = last;
  return first;
}

export function createNavigator(obstaclesNear, terrain = walkable) {
  const valid = (x, z) => terrain(x, z) && !blocked(x, z, obstaclesNear(x, z));
  // 高山边缘的可走阈值很窄；用更密的采样，避免平滑后跨过一小段陡坡。
  function clear(a, b, step = 0.12) {
    const steps = Math.ceil(dist(a, b) / step);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!valid(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }
  function smooth(path) {
    const points = [];
    for (let i = 0; i < path.length - 1;) {
      let j = i + 1, high = path.length - 1;
      while (j < high) {
        const mid = Math.ceil((high + j) / 2);
        if (clear(path[i], path[mid])) j = mid;
        else high = mid - 1;
      }
      points.push({ x: path[j].x, z: path[j].z });
      i = j;
    }
    return points;
  }
  function route(from, goal, radius = 0.2) {
    // 贴着物体手动停下时，物理边界比引导路径的安全边距少 6 厘米。
    // 允许朝外走出这层余量，但不能穿过实体或跳过地形检查。
    if (!valid(from.x, from.z)) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const exit = { x: from.x + Math.sin(a) * 0.2, z: from.z + Math.cos(a) * 0.2 };
        const x = (exit.x + from.x) / 2, z = (exit.z + from.z) / 2;
        if (!terrain(x, z) || blocked(x, z, obstaclesNear(x, z), 0.299) || !valid(exit.x, exit.z)) continue;
        const rest = route(exit, goal, radius);
        return rest && [exit, ...rest];
      }
      return null;
    }
    // 从洞壁背面接近时，先走到缓坡下端，避免绕着不可攀爬的洞壁搜索。
    if (terrain === walkable && insideCave(from) !== insideCave(goal) && dist(from, goal) > 18) {
      const approach = search(from, ramp, 1);
      if (approach) {
        const rest = search(approach.at(-1) || from, goal, radius);
        if (rest) return approach.concat(rest);
      }
    }
    return search(from, goal, radius);
  }
  function search(from, goal, radius) {
    const length = dist(from, goal);
    if (length <= radius) return [];
    const last = {
      x: goal.x + (from.x - goal.x) * radius / length,
      z: goal.z + (from.z - goal.z) * radius / length,
    };
    if (clear(from, last)) return [last];
    const start = { x: from.x, z: from.z, cost: 0, score: length, key: 0 };
    const best = new Map([[0, start]]), open = [start], closed = new Set();
    const spacing = length < 12 ? 0.5 : 1;
    for (let count = 0; open.length && count < 8000; count++) {
      const p = pop(open);
      if (best.get(p.key) !== p || closed.has(p.key)) continue;
      closed.add(p.key);
      const d = dist(p, goal);
      if (d <= radius || (d <= spacing * 1.5 && clear(p, goal))) {
        const path = [];
        if (d > radius) path.push(goal);
        for (let a = p; a; a = a.prev) path.push(a);
        return smooth(path.reverse());
      }
      for (const [dx, dz] of directions) {
        const key = p.key + dx * 4096 + dz;
        const cost = p.cost + spacing * (dx && dz ? Math.SQRT2 : 1);
        if (closed.has(key) || (best.has(key) && best.get(key).cost <= cost + 1e-6)) continue;
        const x = p.x + dx * spacing, z = p.z + dz * spacing;
        const next = { x, z };
        // 端点和中点都可走还不够：山坡的斜率阈值可能在两点之间短暂越界。
        if (!valid(x, z) || !clear(p, next, 0.12)) continue;
        next.cost = cost; next.key = key; next.prev = p; next.score = cost + 1.22 * Math.hypot(goal.x - x, goal.z - z);
        best.set(key, next);
        push(open, next);
      }
    }
    return null;
  }
  return { route, clear, valid };
}
