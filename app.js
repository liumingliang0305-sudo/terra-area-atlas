import { summary, profileContent } from "./profile.js";
import { projector, prepare } from "./project.js";
import {
  geoOrthographic,
  geoPath,
  geoDistance,
  geoGraticule10,
  geoGraticule,
} from "d3-geo";
import { feature } from "topojson-client";
import {
  createIcons,
  Search,
  Info,
  Maximize,
  Layers,
  Plus,
  Minus,
  LocateFixed,
  Rotate3d,
  Mouse,
  X,
  ChevronRight,
  ChartNoAxesColumn,
  ArrowUpRight,
  ChevronLeft,
  Globe,
  MapPin,
  ArrowRight,
  Compass,
} from "lucide";
const icons = {
  Search,
  Info,
  Maximize,
  Layers,
  Plus,
  Minus,
  LocateFixed,
  Rotate3d,
  Mouse,
  X,
  ChevronRight,
  ChartNoAxesColumn,
  ArrowUpRight,
  ChevronLeft,
  Globe,
  MapPin,
  ArrowRight,
  Compass,
};
const $ = (id) => document.getElementById(id),
  canvas = $("earth"),
  ctx = canvas.getContext("2d"),
  projection = geoOrthographic().precision(0.22),
  path = geoPath(projection, ctx);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  wrap = (x) => ((x + 540) % 360) - 180,
  rad = Math.PI / 180;
const colors = [
  "#375594",
  "#347aae",
  "#239aa7",
  "#30b5a1",
  "#68ceb0",
  "#9ce0bc",
];
const sources = {
  un: "联合国 · 2025 版",
  wb: "世界银行 · 2023",
  geo: "边界估算",
  us: "美国人口普查局 · 2010",
  cn: "省级土地面积汇编",
  city: "地级土地面积汇编",
  va: "梵蒂冈官方资料",
  symbol: "岛礁示意，暂无数值",
};
let w,
  h,
  dpr,
  cx,
  cy,
  base,
  mobile,
  r,
  lon = 109,
  lat = 28,
  z = 1,
  group = "world",
  selected = "CHN",
  places,
  children = {},
  byId = {},
  layers = {},
  low,
  disputes,
  dashes,
  terrain,
  hit = [],
  columns,
  hitKey,
  zoomTimer,
  zooming = false,
  anim,
  spin = false,
  request = 0,
  frame = 0;
const worldGrid = geoGraticule10(),
  fineGrid = geoGraticule().step([2, 2])();
const fmt = (p) =>
  p.a === null
    ? "—"
    : (p.s === "geo" ? "≈ " : "") + p.a.toLocaleString("en-US");
const flag = (p) =>
  p.f ? '<img class="flag" alt="" src="flags/' + p.f + '.svg">' : "";
const get = async (file) => {
  const res = await fetch(file + ".json");
  if (!res.ok) throw Error(file);
  return res.json();
};
function unpack(t) {
  return t.objects.land.geometries.map((g) => ({
    id: g.id,
    parts: prepare(feature(t, g).geometry),
  }));
}
let lastView = "",
  lastShading = "",
  project,
  graticule,
  disputedPath,
  dashPath;
const cached = new WeakMap();
// The grid only filters candidates. Canvas checks the exact original outline.
const cellSize = 24;

const shades = document.createElement("canvas"),
  shade = shades.getContext("2d");
const relief = new Image();
relief.onload = () => {
  const c = document.createElement("canvas");
  c.width = relief.width;
  c.height = relief.height;
  const t = c.getContext("2d");
  t.drawImage(relief, 0, 0);
  const pixels = t.getImageData(0, 0, c.width, c.height).data;
  terrain = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < terrain.length; i++) terrain[i] = pixels[4 * i];
  schedule();
};
function resize() {
  w = innerWidth;
  h = innerHeight;
  mobile = w <= 760;
  dpr = Math.min(devicePixelRatio, 2);
  cx = mobile ? w / 2 : (w + document.querySelector("main").offsetWidth) / 2;
  cy = mobile ? (h - 99) / 2 : h * 0.493;
  base = mobile
    ? Math.min(w * 0.452, (h - 320) * 0.48)
    : Math.min((w - 2 * (cx - w / 2) - 140) * 0.475, (h - 184) / 2);
  base = Math.max(88, base);
  for (const el of [canvas, $("stars")]) {
    el.width = w * dpr;
    el.height = h * dpr;
    el.getContext("2d").scale(dpr, dpr);
  }
  projection.translate([cx, cy]).clipExtent([
    [0, 0],
    [w, h],
  ]);
  const sky = $("stars").getContext("2d"),
    gradient = sky.createRadialGradient(cx, cy, 0, cx, cy, base * 1.75);
  gradient.addColorStop(0, "#102b46");
  gradient.addColorStop(0.64, "#09192b");
  gradient.addColorStop(1, "#050a14");
  sky.fillStyle = gradient;
  sky.fillRect(0, 0, w, h);
  let seed = 421;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 760; i++) {
    let x = random() * w,
      y = random() * h,
      v = random() ** 4;
    sky.fillStyle = "rgba(189,224,255," + (0.1 + 0.62 * v) + ")";
    sky.beginPath();
    sky.arc(x, y, 0.25 + v * 0.8, 0, 7);
    sky.fill();
    if (v > 0.955) {
      sky.shadowColor = "#8ee6ff";
      sky.shadowBlur = 7;
      sky.fill();
      sky.shadowBlur = 0;
    }
  }
  if (low) draw();
}
function color(p) {
  if (!p.a) return "#70818d";
  const thresholds =
    p.p === "world"
      ? [50000, 200000, 600000, 2000000, 6000000]
      : [0.025, 0.08, 0.18, 0.38, 0.7].map((x) => children[p.p][0].a * x);
  return colors[thresholds.filter((i) => p.a >= i).length];
}
function outlinePath(obj) {
  const shape = new Path2D();
  path.context(shape)(obj);
  path.context(ctx);
  return shape;
}
function drawTerrain() {
  // Inverse orthographic projection of Natural Earth's shaded relief.
  const res = Math.min(1.5, 1800 / Math.min(w, 2 * r)),
    x0 = Math.max(0, cx - r),
    y0 = Math.max(0, cy - r);
  const key = [lon, lat, r, w, h, cx, cy].join();
  if (lastShading !== key) {
    lastShading = key;
    const W = (shades.width = Math.ceil((Math.min(w, cx + r) - x0) * res)),
      H = (shades.height = Math.ceil((Math.min(h, cy + r) - y0) * res));
    let pixels = shade.createImageData(W, H),
      buf = pixels.data;
    const sn = Math.sin(lat * rad),
      cs = Math.cos(lat * rad),
      tw = relief.width,
      th = relief.height;
    for (let y = 0; y < H; y++) {
      const b = (cy - y0 - y / res) / r;
      for (let x = 0; x < W; x++) {
        const a = (x / res + x0 - cx) / r,
          v = 1 - a * a - b * b;
        if (v <= 0) continue;
        const depth = Math.sqrt(v);
        let i =
          Math.floor(
            (lon / 360 +
              1.5 +
              Math.atan2(a, depth * cs - b * sn) / (2 * Math.PI)) *
              tw,
          ) % tw;
        let j = Math.floor(
          (0.5 - Math.asin(depth * sn + b * cs) / Math.PI) * th,
        );
        let m = terrain[j * tw + i] - 205,
          off = 4 * (y * W + x);
        buf[off] = buf[off + 1] = buf[off + 2] = m > 0 ? 255 : 0;
        buf[off + 3] = Math.min(Math.abs(m) * 1.8, 105);
      }
    }
    shade.putImageData(pixels, 0, 0);
  }
  ctx.globalAlpha = clamp(1 - r / 3200, 0, 0.83);
  ctx.drawImage(shades, x0, y0, shades.width / res, shades.height / res);
  ctx.globalAlpha = 1;
}
function label(text, x, y, size, fill, bold = false) {
  ctx.font = (bold ? "600 " : "500 ") + size + 'px "PingFang SC",sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = "rgba(5,26,44,.55)";
  ctx.lineWidth = 2.7;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
function draw(fast = false) {
  if (!low) return;
  r = base * z;
  const view = [lon, lat, r, cx, cy, w, h, z > 5].join();
  if (view !== lastView) {
    projection.scale(r).rotate([-lon, -lat]);
    lastView = view;
    project = projector(projection, lon, lat, cx, cy, r, w, h);
    graticule = disputedPath = dashPath = null;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = "round";
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = "#102948";
  ctx.shadowColor = "#229bee99";
  ctx.shadowBlur = 46 * dpr;
  ctx.fill();
  ctx.shadowColor = "#41c9ffc9";
  ctx.shadowBlur = 11 * dpr;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();
  const sea = ctx.createRadialGradient(
    cx - 0.22 * r,
    cy - 0.39 * r,
    0.06 * r,
    cx,
    cy,
    r,
  );
  sea.addColorStop(0, "#225679");
  sea.addColorStop(0.7, "#123958");
  sea.addColorStop(1, "#0d223f");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);
  if ($("grid").checked) {
    graticule ??= outlinePath(z > 5 ? fineGrid : worldGrid);
    ctx.strokeStyle = "#8bdaf139";
    ctx.lineWidth = 0.65;
    ctx.stroke(graticule);
  }
  const nextHit = view + "|" + group + "|" + (fast || !layers.world);
  const rebuild = hitKey !== nextHit;
  if (rebuild) {
    columns = Math.ceil(w / cellSize);
    hit = Array.from({ length: columns * Math.ceil(h / cellSize) }, () => []);
    hitKey = nextHit;
  }
  const current = byId[group],
    parents =
      group === "world"
        ? ["world"]
        : current.p === "world"
          ? ["world", group]
          : ["world", current.p, group];
  const detailed = (!fast && layers.world) || low;
  let labels = [],
    top;
  for (const key of parents) {
    const active = key === group;
    const list = key === "world" ? detailed : layers[key];
    for (const f of list || []) {
      const p = byId[f.id];
      if (!p) continue;
      const focus = p.id === selected && active;
      let entry = cached.get(f);
      if (entry?.view !== view) {
        entry = { view, outline: new Path2D() };
        entry.boxes = project(f.parts, entry.outline);
        entry.p = p;
        cached.set(f, entry);
      }
      const outline = entry.outline;
      if (focus) top = outline;
      const dim = !active;
      const fill = dim ? "#23485b" : focus ? "#f6ae50" : color(p);
      ctx.fillStyle = fill;
      ctx.fill(outline);
      ctx.strokeStyle = dim ? "#60879a" : "#bbf0ee";
      ctx.lineWidth = dim ? 0.48 : fast ? 0.55 : 0.78;
      ctx.stroke(outline);
      if (dim && p.id !== group && p.id !== current.p && z > 1.3)
        labels.push(p);
      if (active) labels.push(p);
      if (
        rebuild &&
        (active ||
          (key === "world" && p.id !== group && p.id !== current?.p) ||
          (key === current?.p && p.id !== group))
      ) {
        const b = entry.boxes;
        for (let i = 0; i < b.length; i += 4) {
          const x0 = Math.max(0, Math.floor((b[i] - 0.01) / cellSize)),
            x1 = Math.min(
              columns - 1,
              Math.floor((b[i + 2] + 0.01) / cellSize),
            );
          const y0 = Math.max(0, Math.floor((b[i + 1] - 0.01) / cellSize)),
            y1 = Math.min(
              Math.ceil(h / cellSize) - 1,
              Math.floor((b[i + 3] + 0.01) / cellSize),
            );
          for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
              const cell = hit[y * columns + x];
              if (cell[cell.length - 1] !== entry) cell.push(entry);
            }
        }
      }
    }
  }
  if (!fast && r < 3200 && terrain && $("terrain").checked) drawTerrain();
  if (top) {
    ctx.shadowColor = "#ffc65e";
    ctx.shadowBlur = 6 * dpr;
    ctx.strokeStyle = "#ffe1a6";
    ctx.lineWidth = 1.7;
    ctx.stroke(top);
    ctx.shadowBlur = 0;
  }
  ctx.setLineDash([4, 3]);
  disputedPath ??= outlinePath(disputes);
  ctx.strokeStyle = "#fff4d5";
  ctx.lineWidth = 0.95;
  ctx.stroke(disputedPath);
  ctx.setLineDash([]);
  dashPath ??= outlinePath(dashes);
  ctx.fillStyle = "#fff4c3";
  ctx.fill(dashPath);
  ctx.strokeStyle =
    group === "CHN" || selected === "CHN" ? "#ffd08a" : "#cdf5ee";
  ctx.lineWidth = 1.25;
  ctx.stroke(dashPath);
  const shadow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [s, v] of [
    [0, "#02183300"],
    [0.62, "#00193709"],
    [0.87, "#00143040"],
    [0.964, "#0215358a"],
    [0.986, "#18649c88"],
    [1, "#9ceaffcc"],
  ])
    shadow.addColorStop(s, v);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, w, h);
  const light = ctx.createLinearGradient(
    cx - r * 0.6,
    cy - r,
    cx + r * 0.6,
    cy + r,
  );
  light.addColorStop(0, "#b8fdff36");
  light.addColorStop(0.44, "#18416900");
  light.addColorStop(1, "#00071e5c");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  if ($("labels").checked) {
    let rects = [];
    labels.sort(
      (a, b) =>
        (b.id === selected) - (a.id === selected) ||
        (b.p === group) - (a.p === group) ||
        b.a - a.a,
    );
    for (const p of labels) {
      const focus = p.id === selected && p.p === group;
      const dist = geoDistance([lon, lat], p.c);
      if ((dist > 1.34 && !focus) || dist > 1.545) continue;
      let [x, y] = projection(p.c);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      let text = p.n.replace(/(壮族|维吾尔|回族)?自治区|特别行政区/g, "");
      const size = focus
        ? mobile
          ? 15
          : 20
        : mobile
          ? 10
          : p.a > 2800000 && group === "world"
            ? 14
            : 12;
      const showValue =
        $("values").checked &&
        p.a &&
        p.p === group &&
        (focus || (Math.sqrt(p.a) * r) / 6371 > (mobile ? 53 : 76));
      const value = showValue ? fmt(p) + " km²" : "";
      const width =
          Math.max(text.length * size, value.length * (mobile ? 5.4 : 6.5)) +
          10,
        height = size + 10 + (showValue ? 16 : 0);
      if (
        !focus &&
        (Math.hypot(
          Math.abs(x - cx) + width / 2,
          Math.abs(y - cy) + height / 2,
        ) >
          r - 5 ||
          x < width / 2 ||
          x > w - width / 2 ||
          y < (mobile ? 118 : 80) ||
          y > h - (mobile ? 210 : 65))
      )
        continue;
      if (
        !focus &&
        ((Math.sqrt(p.a || 0) * r) / 6371 < (mobile ? 18 : 27) ||
          rects.some(
            ([a, b, c, d]) =>
              Math.abs(x - a) < (width + c) / 2 &&
              Math.abs(y - b) < (height + d) / 2,
          ))
      )
        continue;
      if (focus && p.a < 4500000 && (Math.sqrt(p.a || 0) * r) / 6371 < 24) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 7);
        ctx.fillStyle = "#f8ae4d";
        ctx.fill();
        ctx.strokeStyle = "white";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        y -= 22;
      }
      rects.push([x, y, width, height]);
      ctx.shadowColor = "#001325aa";
      ctx.shadowBlur = 3;
      label(
        text,
        x,
        y - (showValue ? 6 : 0),
        size,
        focus ? "#fff8e6" : p.p !== group ? "#bccfde" : "#f1fffc",
        focus,
      );
      if (showValue)
        label(value, x, y + size * 0.68, mobile ? 9 : 11, "#f7fcff");
      ctx.shadowBlur = 0;
    }
    if (
      (group === "CHN" || group === "world" || byId[group]?.p === "CHN") &&
      r > 510
    ) {
      for (const [name, pt, min] of [
        ["台湾省", [120.95, 23.7], 510],
        ["钓鱼岛", [123.475, 25.75], 700],
        ["赤尾屿", [124.56, 25.92], 2700],
        ["黄岩岛", [117.77, 15.15], 650],
        ["曾母暗沙", [112.26, 3.97], 690],
        ["西沙群岛", [112.1, 16.6], 630],
        ["南沙群岛", [114.3, 9.4], 620],
        ["东沙群岛", [116.7, 20.7], 1100],
        ["中沙群岛", [114.4, 15.6], 1100],
      ]) {
        if (
          r < min ||
          geoDistance(pt, [lon, lat]) > 1.28 ||
          (name === "台湾省" && group === "world")
        )
          continue;
        const [x, y] = projection(pt),
          width = name.length * 11 + 8;
        if (
          x < 0 ||
          x > w ||
          y < 0 ||
          y > h ||
          rects.some(
            ([a, b, c, d]) =>
              Math.abs(x - a) < (width + c) / 2 &&
              Math.abs(y - b) < (20 + d) / 2,
          )
        )
          continue;
        label(name, x, y, 10, "#e1f1f4");
        rects.push([x, y, width, 20]);
      }
    }
    for (let [name, pt] of [
      ["太  平  洋", [-162, 9]],
      ["印  度  洋", [79, -16]],
      ["大  西  洋", [-35, 19]],
      ["北  冰  洋", [40, 83]],
      ["南 海", [114, 13]],
    ]) {
      if (
        geoDistance(pt, [lon, lat]) > 1.21 ||
        z > 5 ||
        (name === "南 海" && z < 1.4)
      )
        continue;
      const [x, y] = projection(pt);
      if (
        !rects.some(
          ([a, b, c]) => Math.abs(x - a) < c / 2 + 38 && Math.abs(y - b) < 20,
        )
      )
        label(name, x, y, mobile ? 10 : 13, "#99c8e8");
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 7);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#93eaffbf";
  ctx.stroke();
  $("coords").textContent =
    Math.abs(lat).toFixed(2) +
    "° " +
    (lat < 0 ? "S" : "N") +
    "  /  " +
    Math.abs(lon).toFixed(2) +
    "° " +
    (lon < 0 ? "W" : "E");
}
function schedule() {
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw(!!(anim || spin || zooming || pointers.size));
    });
}
const rank = () =>
  group === "world"
    ? children.world.filter((p) => p.s !== "geo")
    : children[group];
const breakdown = (id) =>
  id === "CHN"
    ? "省级"
    : id === "USA"
      ? "各州"
      : /^\d/.test(id)
        ? ["110000", "120000", "310000", "500000"].includes(id)
          ? "区县"
          : "市级"
        : "分区";
function row(p, i) {
  return (
    '<button class="row ' +
    (p.id === selected ? "active" : "") +
    '" data-place="' +
    p.id +
    '"><span class="index">' +
    (p.a ? i + 1 : "–") +
    "</span>" +
    (flag(p) || '<i style="background:' + color(p) + '"></i>') +
    '<span class="name">' +
    p.n +
    '</span><span class="value">' +
    fmt(p) +
    "</span></button>"
  );
}
function update() {
  const p = byId[selected],
    parent = byId[group],
    showing = selected === group;
  const canDrill = children[selected] && !showing;
  let crumb = "";
  if (parent)
    crumb =
      '<div class="crumb"><button id="up"><i data-lucide="chevron-left"></i>返回' +
      (parent.p === "world" ? "全球" : byId[parent.p].n) +
      "</button><span> / </span>" +
      parent.n +
      " · " +
      breakdown(group) +
      "</div>";
  const info = flag(p) || '<i data-lucide="map-pin"></i>';
  const name = p.p === "world" ? p.e : byId[p.p].n;
  const text = canDrill
    ? "查看" + breakdown(p.id) + "分布"
    : showing
      ? "返回" + (parent.p === "world" ? "全球" : byId[parent.p].n) + "视图"
      : "定位到此区域";
  $("detail").innerHTML =
    crumb +
    '<div class="identity">' +
    info +
    '<div><h1 title="' +
    p.n +
    '">' +
    p.n +
    "</h1><small>" +
    name +
    '</small></div></div><div class="meta"><span>' +
    (["city", "cn"].includes(p.s)
      ? "土地面积"
      : p.s === "geo"
        ? "估算面积"
        : "总面积") +
    '</span><button id="origin">' +
    sources[p.s] +
    '<i data-lucide="info"></i></button></div><div class="num">' +
    fmt(p) +
    " <span>km²</span></div>" +
    summary(p) +
    '<button id="enter">' +
    text +
    '<i data-lucide="arrow-right"></i></button>';
  $("origin").onclick = showInfo;
  if ($("profile"))
    $("profile").onclick = () => {
      openDialog(
        p.p === "world" ? "国情与经贸" : "地区经贸指南",
        profileContent(p, byId),
      );
      createIcons({ icons });
    };
  if (parent) $("up").onclick = () => go(group, parent.p, parent.p !== "world");
  $("enter").onclick = () =>
    canDrill
      ? go(selected, selected, true)
      : showing
        ? $("up").click()
        : locate(p, true);
  $("listTitle").textContent =
    (parent ? breakdown(group) : "全球") + "面积排行";
  $("rows").innerHTML = rank().slice(0, 5).map(row).join("");
  $("scale").style.background =
    "linear-gradient(90deg," + colors.join(",") + ")";
  const max = rank()[0].a;
  $("ticks").innerHTML = (
    parent
      ? [
          0,
          ...[0.025, 0.08, 0.18, 0.38, 0.7].map((v) =>
            (max * v >= 10000
              ? Number(((max * v) / 10000).toFixed(1)) + "万"
              : Number((max * v).toFixed(1))
            ).toString(),
          ),
        ]
      : ["0", "5万", "20万", "60万", "200万", "600万+"]
  )
    .map((t) => "<span>" + t + "</span>")
    .join("");
  document.querySelector(".key").style.visibility = showing
    ? "hidden"
    : "visible";
  createIcons({ icons });
}
function openDialog(title, html) {
  $("title").textContent = title;
  const body = document.querySelector("article");
  body.innerHTML = html;
  body.scrollTop = 0;
  $("modal").showModal();
}
function showInfo() {
  openDialog("数据说明", $("sources").innerHTML);
}
function showRank() {
  openDialog($("listTitle").textContent + " · km²", rank().map(row).join(""));
}
function fly(x, y, next) {
  cancelAnimationFrame(anim);
  stopSpin();
  const start = performance.now(),
    dx = wrap(x - lon),
    dy = y - lat,
    [a, b, c] = [lon, lat, z];
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 1
    : Math.min(950, 400 + Math.abs(dx) * 3);
  function move(now) {
    const t = clamp((now - start) / duration, 0, 1),
      u = t * t * (3 - 2 * t);
    lon = wrap(a + dx * u);
    lat = b + dy * u;
    z = c * (next / c) ** u;
    if (t < 1) anim = requestAnimationFrame(move);
    else anim = 0;
    schedule();
  }
  anim = requestAnimationFrame(move);
}
function fit(p) {
  const [left, bottom, right, top] = p.b;
  let dx = (right - left) * Math.cos(((bottom + top) * rad) / 2),
    dy = top - bottom;
  if (p.id === "JPN") {
    dx = 17;
    dy = 19;
  }
  if (p.id === "CHN") {
    dx = 56;
    dy = 44;
  }
  return clamp(
    Math.min(
      mobile ? w * 0.82 : w - 2 * (cx - w / 2) - 175,
      mobile ? h - 338 : h - 220,
    ) /
      base /
      rad /
      Math.max(dx, dy),
    1.28,
    350,
  );
}
function locate(p, zoom) {
  const [x, y] = p.id === "CHN" ? [105, 31] : p.c;
  fly(
    x,
    y,
    zoom
      ? fit(p)
      : Math.max(1, Math.min(fit(p), p.a < 100000 ? 8 : p.a < 600000 ? 3 : 1)),
  );
}
function status(text = "") {
  $("status").hidden = !text;
  $("status").textContent = text;
}
async function load(key) {
  if (layers[key]) return;
  const topology = await get("geo/" + key);
  if (key !== "world") {
    layers[key] = unpack(topology);
    return;
  }
  // Let the browser handle input between batches while the full map decodes.
  const land = [];
  let deadline = performance.now() + 10;
  for (const geo of topology.objects.land.geometries) {
    land.push({ id: geo.id, parts: prepare(feature(topology, geo).geometry) });
    if (performance.now() > deadline) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      deadline = performance.now() + 10;
    }
  }
  layers.world = land;
}
async function go(id, key = byId[id].p, zoom = false, keep = false) {
  const token = ++request;
  clearTimeout(zoomTimer);
  zooming = false;
  $("hint").hidden = true;
  $("results").hidden = true;
  $("modal").close();
  $("q").blur();
  $("q").value = "";
  if (key !== "world" && !layers[key]) {
    status("正在加载" + byId[key].n + "边界…");
    const ok = await Promise.all([
      load(key),
      ...(byId[key].p === "world" ? [] : [load(byId[key].p)]),
    ]).catch(() => false);
    if (token !== request) return;
    if (!ok) {
      status("边界加载失败，请重新选择");
      return;
    }
  }
  status();
  group = key;
  selected = id;
  update();
  schedule();
  if (!keep) locate(byId[id], zoom || key !== "world");
}
function reset() {
  go("CHN", "world", false, true);
  fly(109, 28, 1);
}
function pick(x, y) {
  if (Math.hypot(x - cx, y - cy) > r) return;
  const cell =
    hit[Math.floor(y / cellSize) * columns + Math.floor(x / cellSize)];
  if (!cell) return;
  for (let i = cell.length - 1; i >= 0; i--) {
    if (ctx.isPointInPath(cell[i].outline, x * dpr, y * dpr)) return cell[i].p;
  }
}
function stopSpin() {
  spin = false;
  $("spin").classList.remove("on");
}
function stop() {
  cancelAnimationFrame(anim);
  anim = 0;
  stopSpin();
  clearTimeout(zoomTimer);
  zooming = false;
}
function zoomBy(factor, x = cx, y = cy) {
  stop();
  $("hint").hidden = true;
  const next = clamp(z * factor, 0.72, 420);
  if (Math.hypot(x - cx, y - cy) < base * z * 0.97) {
    let pt = projection.invert([x, y]);
    if (pt) {
      lon = wrap(lon + wrap(pt[0] - lon) * (1 - z / next));
      lat = clamp(lat + (pt[1] - lat) * (1 - z / next), -89.99, 89.99);
    }
  }
  z = next;
  projection.scale(base * z).rotate([-lon, -lat]);
  zooming = true;
  schedule();
  zoomTimer = setTimeout(() => {
    zooming = false;
    draw();
    if (!$("auto").checked) return;
    const p = pick(x, y) || pick(cx, cy);
    if (
      factor > 1 &&
      p &&
      children[p.id] &&
      z >= Math.max(group === "world" ? 1.7 : 4, fit(p) * 0.84)
    )
      go(p.id, p.id, false, true);
    else if (factor < 1 && group !== "world" && z < fit(byId[group]) * 0.74)
      go(group, byId[group].p, false, true);
  }, 170);
}
const pointers = new Map();
let moved = false,
  dist = 0;
canvas.onpointerdown = (e) => {
  stop();
  $("hint").hidden = true;
  canvas.setPointerCapture(e.pointerId);
  if (!pointers.size) moved = false;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    moved = true;
    const [a, b] = pointers.values();
    dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
};
canvas.onpointermove = (e) => {
  const x = e.clientX,
    y = e.clientY;
  if (!pointers.has(e.pointerId)) {
    if (anim || spin || zooming || mobile) return;
    if (!low) return;
    const p = pick(x, y),
      tip = $("hint");
    tip.hidden = !p;
    if (p) {
      if (tip.dataset.placeId !== p.id) {
        tip.dataset.placeId = p.id;
        tip.innerHTML = p.n + "<span>" + fmt(p) + " km²</span>";
      }
      tip.style.left = Math.min(w - tip.offsetWidth - 12, x + 15) + "px";
      tip.style.top = Math.max(10, y - tip.offsetHeight - 12) + "px";
    }
    canvas.style.cursor = p ? "pointer" : "grab";
    return;
  }
  const [a, b] = pointers.get(e.pointerId);
  if (!moved && Math.hypot(x - a, y - b) < 4) return;
  moved = true;
  pointers.set(e.pointerId, [x, y]);
  if (pointers.size === 2) {
    const [u, v] = pointers.values(),
      d = Math.hypot(u[0] - v[0], u[1] - v[1]);
    if (d && dist) zoomBy(d / dist, (u[0] + v[0]) / 2, (u[1] + v[1]) / 2);
    dist = d;
    return;
  }
  lon = wrap(lon - (x - a) / r / rad / Math.max(0.21, Math.cos(lat * rad)));
  lat = clamp(lat + (y - b) / r / rad, -89.99, 89.99);
  schedule();
};
canvas.onpointerleave = () => {
  $("hint").hidden = true;
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId);
  if (!moved && e.type === "pointerup") {
    const p = pick(e.clientX, e.clientY);
    if (p) {
      if (p.id === selected && children[p.id]) go(p.id, p.id, true);
      else go(p.id, p.p, false, true);
    }
  }
  schedule();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  if (low)
    zoomBy(
      Math.exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -180, 180) * 0.0028),
      e.clientX,
      e.clientY,
    );
};
canvas.ondblclick = (e) => zoomBy(1.65, e.clientX, e.clientY);
$("plus").onclick = () => zoomBy(1.55);
$("minus").onclick = () => zoomBy(1 / 1.55);
$("home").onclick = $("reset").onclick = reset;
$("all").onclick = showRank;
$("info").onclick = showInfo;
$("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
if (!document.fullscreenEnabled) $("full").hidden = true;
$("spin").onclick = () => {
  if (spin) {
    stopSpin();
    schedule();
    return;
  }
  stop();
  spin = true;
  $("spin").classList.add("on");
  let prev = performance.now();
  function rotate(now) {
    if (!spin) return;
    lon = wrap(lon + (Math.min(100, now - prev) * 0.004) / z);
    prev = now;
    draw(true);
    requestAnimationFrame(rotate);
  }
  requestAnimationFrame(rotate);
};
$("layers").onclick = () => {
  $("settings").hidden = !$("settings").hidden;
};
$("settings").onchange = schedule;
$("close").onclick = () => $("modal").close();
$("modal").onclick = (e) => {
  if (e.target === $("modal")) $("modal").close();
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#search")) $("results").hidden = true;
  if (!e.target.closest("#settings,#layers")) $("settings").hidden = true;
});
document.addEventListener("click", (e) => {
  const item = e.target.closest("[data-place]");
  if (item) go(item.dataset.place);
});
$("q").onfocus = $("q").oninput = () => {
  const term = $("q")
      .value.trim()
      .toLowerCase()
      .replace("加州", "加利福尼亚州"),
    box = $("results");
  box.hidden = !term;
  if (!term || !places) return;
  const list = places.filter((p) => p.search.includes(term));
  const score = (p) =>
    p.n === term || p.id.toLowerCase() === term || p.e.toLowerCase() === term
      ? 4
      : p.n.startsWith(term) || p.e.toLowerCase().startsWith(term)
        ? 3
        : 1;
  list.sort((a, b) => score(b) - score(a) || b.a - a.a);
  box.innerHTML =
    list
      .slice(0, 30)
      .map(
        (p) =>
          '<button data-place="' +
          p.id +
          '">' +
          flag(p) +
          p.n +
          "<span>" +
          (byId[p.p]?.n || p.id) +
          "</span></button>",
      )
      .join("") || "<p>未找到匹配的地区</p>";
};
window.onkeydown = (e) => {
  if ($("modal").open) return;
  if (e.key === "Escape") {
    $("results").hidden = $("settings").hidden = true;
    $("q").blur();
  }
  if (document.activeElement === $("q")) {
    if (e.key === "Enter" && !$("results").hidden)
      $("results").querySelector("button")?.click();
    return;
  }
  if (e.key === "/") {
    e.preventDefault();
    $("q").focus();
  }
  if (!low) return;
  if (e.key === "+" || e.key === "=") zoomBy(1.55);
  if (e.key === "-") zoomBy(1 / 1.55);
  if (e.key.startsWith("Arrow")) {
    stop();
    lon = wrap(
      lon + (((e.key === "ArrowRight") - (e.key === "ArrowLeft")) * 9) / z,
    );
    lat = clamp(
      lat + (((e.key === "ArrowUp") - (e.key === "ArrowDown")) * 9) / z,
      -89,
      89,
    );
    schedule();
  }
};
window.onresize = resize;
document
  .querySelectorAll("header button,#tools button,#all")
  .forEach((b) => (b.disabled = true));
resize();
Promise.all(["places", "low", "dashes", "disputed"].map(get))
  .then(([index, t, j, d]) => {
    places = index;
    dashes = j;
    disputes = d;
    for (let p of places) {
      p.search = [p.n, p.e, p.id, p.f].join("\0").toLowerCase();
      byId[p.id] = p;
      (children[p.p] ??= []).push(p);
    }
    for (let list of Object.values(children)) list.sort((a, b) => b.a - a.a);
    low = unpack(t);
    status();
    update();
    draw();
    document
      .querySelectorAll("header button,#tools button,#all")
      .forEach((b) => (b.disabled = false));
    relief.src = "relief.jpg";
    load("world")
      .then(schedule)
      .catch(() => status("精细边界未载入，请刷新重试"));
  })
  .catch((err) => {
    console.error(err);
    status("地图载入失败，请刷新页面");
  });
