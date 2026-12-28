// Cache unit vectors once per polygon. A rotation then needs only a change
// of basis. D3 still resolves polygons crossing the horizon or screen edges.
import { geoStream } from "d3-geo";
const rad = Math.PI / 180;
export function prepare(geometry) {
  const groups =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return groups.map((coordinates) => {
    let minX = 1,
      minY = 1,
      minZ = 1,
      maxX = -1,
      maxY = -1,
      maxZ = -1;
    const rings = coordinates.map((ring) => {
      const data = new Float64Array((ring.length - 1) * 3);
      for (let i = 0, j = 0; i < ring.length - 1; i++) {
        const a = ring[i][0] * rad,
          b = ring[i][1] * rad;
        const c = Math.cos(b),
          x = c * Math.cos(a),
          y = c * Math.sin(a),
          z = Math.sin(b);
        data[j++] = x;
        data[j++] = y;
        data[j++] = z;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        minZ = Math.min(minZ, z);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        maxZ = Math.max(maxZ, z);
      }
      return data;
    });
    const x = (maxX + minX) / 2,
      y = (maxY + minY) / 2,
      z = (maxZ + minZ) / 2;
    // For a convex spherical cap, every minor arc stays in the cap.
    const len = Math.hypot(x, y, z);
    let dot = 1;
    for (const ring of rings)
      for (let i = 0; i < ring.length; i += 3)
        dot = Math.min(
          dot,
          (ring[i] * x + ring[i + 1] * y + ring[i + 2] * z) / len,
        );
    return {
      x: x / len,
      y: y / len,
      z: z / len,
      radius: dot > 0 ? Math.sqrt(Math.max(0, 2 - 2 * dot)) + 1e-7 : 2,
      rings,
      geo: { type: "Polygon", coordinates },
    };
  });
}
export function projector(projection, lon, lat, cx, cy, r, w, h) {
  const sin = Math.sin(lon * rad),
    cos = Math.cos(lon * rad),
    sn = Math.sin(lat * rad),
    cs = Math.cos(lat * rad);
  let outline,
    started = false,
    left,
    right,
    top,
    bottom,
    boxes;
  function add(x, y) {
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  function bounds() {
    if (right >= left) boxes.push(left, top, right, bottom);
    left = top = Infinity;
    right = bottom = -Infinity;
  }
  const stream = projection.stream({
    polygonStart() {},
    polygonEnd() {
      bounds();
    },
    lineStart() {
      started = false;
    },
    lineEnd() {
      if (started) outline.closePath();
    },
    point(x, y) {
      add(x, y);
      if (started) outline.lineTo(x, y);
      else {
        outline.moveTo(x, y);
        started = true;
      }
    },
  });
  // Same spherical midpoint error and subdivision criteria as geoPath.
  function subdivide(x0, y0, z0, x1, y1, z1, depth) {
    const dx = x1 - x0,
      dy = y1 - y0,
      d2 = dx * dx + dy * dy;
    if (d2 * r * r <= 0.1936 || !depth) return;
    const dot = x0 * x1 + y0 * y1 + z0 * z1;
    const k = 1 / Math.sqrt(2 + 2 * dot);
    const x = (x0 + x1) * k,
      y = (y0 + y1) * k,
      z = (z0 + z1) * k;
    const a = x - x0,
      b = y - y0,
      d = dy * a - dx * b;
    if (
      d * d * r * r > 0.0484 * d2 ||
      Math.abs((dx * a + dy * b) / d2 - 0.5) > 0.3 ||
      dot < 0.8660254037844386
    ) {
      subdivide(x0, y0, z0, x, y, z, depth - 1);
      add(cx + r * x, cy + r * y);
      outline.lineTo(cx + r * x, cy + r * y);
      subdivide(x, y, z, x1, y1, z1, depth - 1);
    }
  }
  return function project(parts, target) {
    outline = target;
    boxes = [];
    left = top = Infinity;
    right = bottom = -Infinity;
    for (const part of parts) {
      const along = cos * part.x + sin * part.y,
        depth = cs * along + sn * part.z,
        k = part.radius;
      if (depth < -k) continue;
      const x = cx + r * (cos * part.y - sin * part.x),
        y = cy + r * (sn * along - cs * part.z),
        s = k * r;
      if (x + s < 0 || x - s > w || y + s < 0 || y - s > h) continue;
      if (depth <= k || x - s < 0 || x + s > w || y - s < 0 || y + s > h) {
        geoStream(part.geo, stream);
        continue;
      }
      for (const ring of part.rings) {
        let px, py, pz;
        for (let i = 0; i <= ring.length; i += 3) {
          const j = i === ring.length ? 0 : i;
          const u = ring[j],
            v = ring[j + 1],
            b = ring[j + 2];
          const a = cos * u + sin * v,
            X = cos * v - sin * u,
            Y = sn * a - cs * b,
            Z = cs * a + sn * b;
          add(cx + r * X, cy + r * Y);
          if (i === 0) outline.moveTo(cx + r * X, cy + r * Y);
          else {
            if (((X - px) ** 2 + (Y - py) ** 2) * r * r > 0.1936)
              subdivide(px, py, pz, X, Y, Z, 16);
            if (i !== ring.length) outline.lineTo(cx + r * X, cy + r * Y);
          }
          px = X;
          py = Y;
          pz = Z;
        }
        outline.closePath();
      }
      bounds();
    }
    return boxes;
  };
}
