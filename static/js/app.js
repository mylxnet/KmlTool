'use strict';

/* ================= 常量 ================= */
const ESRI_MAX_ZOOM = 18; // 19 级在乡村多为「Map data not yet available」占位图，统一封顶 18
const GAODE_MAX_ZOOM = 18;
// 天地图 tk：控制台创建「浏览器端」应用获取（域名白名单可留空）
// 本地放在项目根目录 config.js（不入库）；Docker 构建时由 Actions Secret / build 脚本注入
const TIANDITU_TK = (window.KML_CONFIG && window.KML_CONFIG.tiandituTk) || '';
// 可选站点名：config.js 的 siteName；留空时页面使用通用「卫星图」标题
const SITE_NAME = ((window.KML_CONFIG && window.KML_CONFIG.siteName) || '').trim();
const TDT_MAX_ZOOM = 18; // 19 级起返回「此级别下，该区域无影像」占位图
const tdtWmtsUrl = layer => 'https://t{s}.tianditu.gov.cn/' + layer + '_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=' + layer + '&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=' + encodeURIComponent(TIANDITU_TK);
const TDT_LABEL_URL = tdtWmtsUrl('cva');
const TDT_IMG_URL = tdtWmtsUrl('img');
const TDT_CIA_URL = tdtWmtsUrl('cia');
const QQ_MAX_ZOOM = 18; // 19 级起为占位图（约 1.2KB PNG）
// 腾讯卫星瓦片：TMS 行号（y 翻转）同时用于目录分组与文件名，x16/y16 为 16 格分组
// 示例：z16 / 3372 / 2543 / 53957_40703.jpg
const QQBase = L.TileLayer.extend({
  getTileUrl(coords) {
    const z = this._getZoomForUrl();
    const yt = Math.pow(2, z) - 1 - coords.y;
    return 'https://p' + this._getSubdomain(coords) + '.map.gtimg.com/sateTiles/' +
      z + '/' + Math.floor(coords.x / 16) + '/' + Math.floor(yt / 16) + '/' + coords.x + '_' + yt + '.jpg';
  }
});
// 腾讯注记：type=vector 实际返回透明 PNG 注记瓦片（Content-Type 标为 octet-stream，浏览器按图片解码）
const QQ_LABEL_URL = 'https://rt{s}.map.gtimg.com/tile?z={z}&x={x}&y={y}&type=vector&styleid=3&version=376';
const PALETTE = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#d81b60', '#6d4c41'];

/* ================= 全局状态 ================= */
const state = {
  files: new Map(), // id -> { id, name, group, features: [] }
  nextId: 1,
  unit: localStorage.getItem('kmlUnit') || 'm2',
  basemap: localStorage.getItem('kmlBasemap') || 'esri', // esri | tdt | gaode | gaode-vec | qq
  labels: localStorage.getItem('kmlLabels') || (TIANDITU_TK ? 'tdt' : 'esri'), // off | esri | tdt
  filter: '', // 筛选关键词（小写、已 trim）
  selected: null, // 当前选中的要素记录
  pickMode: false, // 取坐标模式
  searchMarker: null, // 搜索标记（蓝色）
  pickMarker: null, // 拾取标记（红色）
  searchResult: null, // 当前搜索结果的 WGS84 坐标与卡片内容
  pickPoint: null, // 当前拾取点的 WGS84 坐标
  seq: 0 // 搜索序号，防止旧请求覆盖新结果
};

const $ = id => document.getElementById(id);

if (!TIANDITU_TK && state.basemap === 'tdt') {
  state.basemap = 'esri';
  localStorage.setItem('kmlBasemap', 'esri');
}

if (SITE_NAME) {
  const withSite = s => s.replace(/^卫星图/, SITE_NAME + '卫星图');
  document.title = withSite(document.title);
  document.querySelectorAll('.brand, .hero-title').forEach(el => { el.textContent = withSite(el.textContent); });
}

/* ================= 地图与底图 ================= */
const HOME_VIEW = { center: [34, 108], zoom: 4 }; // 初始视野：清空后也回到这里
const map = L.map('map', { zoomControl: false, worldCopyJump: true }).setView(HOME_VIEW.center, HOME_VIEW.zoom);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);

const esriBase = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  { maxZoom: ESRI_MAX_ZOOM, attribution: '影像 © Esri, Maxar, Earthstar Geographics' }
);
const esriLabels = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  { maxZoom: ESRI_MAX_ZOOM, attribution: '注记 © Esri' }
);
const gaodeBase = L.tileLayer(
  'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
  { subdomains: ['1', '2', '3', '4'], maxZoom: GAODE_MAX_ZOOM, attribution: '影像 © 高德地图' }
);
const gaodeLabels = L.tileLayer(
  'https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
  { subdomains: ['1', '2', '3', '4'], maxZoom: GAODE_MAX_ZOOM, attribution: '注记 © 高德地图' }
);
const gaodeVec = L.tileLayer(
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
  { subdomains: ['1', '2', '3', '4'], maxZoom: GAODE_MAX_ZOOM, attribution: '地图 © 高德地图' }
);
// 天地图注记：CGCS2000≈WGS84，可直接叠在 Esri 影像上；未配置 tk 时不创建
const tdtLabels = TIANDITU_TK
  ? L.tileLayer(TDT_LABEL_URL, {
      subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
      maxZoom: ESRI_MAX_ZOOM, attribution: '注记 © 天地图'
    })
  : null;
// 天地图卫星：CGCS2000≈WGS84，不做 GCJ-02 偏移；未配置 tk 时不创建
const tdtSat = TIANDITU_TK
  ? L.tileLayer(TDT_IMG_URL, {
      subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
      maxZoom: TDT_MAX_ZOOM, attribution: '影像 © 天地图'
    })
  : null;
const tdtSatLabels = TIANDITU_TK
  ? L.tileLayer(TDT_CIA_URL, {
      subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
      maxZoom: TDT_MAX_ZOOM, attribution: '注记 © 天地图'
    })
  : null;
// 腾讯卫星图（GCJ-02）：p0–p3 子域，18 级封顶；注记层用 tms 翻转 y 取瓦片
const qqBase = new QQBase('', {
  subdomains: ['0', '1', '2', '3'], maxZoom: QQ_MAX_ZOOM, attribution: '影像 © 腾讯地图'
});
const qqLabels = L.tileLayer(QQ_LABEL_URL, {
  subdomains: ['0', '1', '2', '3'], tms: true, maxZoom: QQ_MAX_ZOOM, attribution: '注记 © 腾讯地图'
});

let tdtWarned = false;
if (tdtSat) tdtSat.on('tileerror', () => {
  if (tdtWarned || state.basemap !== 'tdt') return;
  tdtWarned = true;
  toast('天地图瓦片加载失败，请确认 tk 已开通影像与影像注记服务', true);
});

let qqWarned = false;
qqBase.on('tileerror', () => {
  if (qqWarned || state.basemap !== 'qq') return;
  qqWarned = true;
  toast('腾讯地图影像仅覆盖中国境内，境外或网络受限区域可能空白', true);
});

function isGcjBasemap() {
  return state.basemap === 'gaode' || state.basemap === 'gaode-vec' || state.basemap === 'qq';
}
function currentMaxZoom() {
  if (state.basemap === 'tdt') return TDT_MAX_ZOOM;
  if (state.basemap === 'qq') return QQ_MAX_ZOOM;
  return state.basemap === 'esri' ? ESRI_MAX_ZOOM : GAODE_MAX_ZOOM;
}

function applyTiles() {
  [esriBase, esriLabels, gaodeBase, gaodeLabels, gaodeVec, tdtLabels, tdtSat, tdtSatLabels, qqBase, qqLabels].forEach(l => { if (l) map.removeLayer(l); });
  if (state.basemap === 'qq') {
    qqBase.addTo(map);
    if (state.labels !== 'off') qqLabels.addTo(map); // 腾讯注记只与腾讯影像配套，tms 对齐
  } else if (state.basemap === 'tdt') {
    if (tdtSat) tdtSat.addTo(map);
    if (tdtSatLabels && state.labels !== 'off') tdtSatLabels.addTo(map);
  } else if (state.basemap === 'gaode') {
    gaodeBase.addTo(map);
    if (state.labels !== 'off') gaodeLabels.addTo(map);
  } else if (state.basemap === 'gaode-vec') {
    gaodeVec.addTo(map); // 普通地图自带注记
  } else {
    esriBase.addTo(map);
    if (state.labels === 'tdt' && tdtLabels) tdtLabels.addTo(map);
    else if (state.labels !== 'off') esriLabels.addTo(map);
  }
}

/* ================= GCJ-02 偏移（高德 / 腾讯瓦片为火星坐标，KML 是 WGS84） ================= */
function gcjTransformLat(x, y) {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320.0 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function gcjTransformLng(x, y) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

function wgs84ToGcj02(lng, lat) {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lng, lat];
  const a = 6378245.0;
  const ee = 0.00669342162296594323;
  let dLat = gcjTransformLat(lng - 105.0, lat - 35.0);
  let dLng = gcjTransformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((a / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return [lng + dLng, lat + dLat];
}

/* 当前底图为高德 / 腾讯时，把几何坐标整体偏移到 GCJ-02 再渲染 */
function displayGeom(geom) {
  if (!isGcjBasemap() || !geom) return geom;
  const pt = c => wgs84ToGcj02(c[0], c[1]).concat(c.slice(2));
  const clone = { type: geom.type, coordinates: null };
  switch (geom.type) {
    case 'Point': clone.coordinates = pt(geom.coordinates); break;
    case 'MultiPoint':
    case 'LineString': clone.coordinates = geom.coordinates.map(pt); break;
    case 'MultiLineString':
    case 'Polygon': clone.coordinates = geom.coordinates.map(r => r.map(pt)); break;
    case 'MultiPolygon': clone.coordinates = geom.coordinates.map(p => p.map(r => r.map(pt))); break;
    default: clone.coordinates = geom.coordinates;
  }
  return clone;
}

/* ================= 工具函数 ================= */
const NUM = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });

function fmtLen(m) {
  if (m == null) return '—';
  if (m >= 1000) return `${NUM.format(m / 1000)} 公里`;
  return `${NUM.format(m)} 米`;
}

function fmtArea(m2, unit) {
  if (m2 == null) return '—';
  let v, suffix;
  switch (unit) {
    case 'ha': v = m2 / 1e4; suffix = '公顷'; break;
    case 'mu': v = m2 / 666.6667; suffix = '亩'; break;
    case 'km2': v = m2 / 1e6; suffix = '平方公里'; break;
    default: v = m2; suffix = '平方米';
  }
  return `${NUM.format(v)} ${suffix}`;
}

function fmtCoord(c) {
  if (!c) return '—';
  return `${c[0].toFixed(6)}, ${c[1].toFixed(6)}`;
}

let toastTimer = null;
function toast(msg, isError) {
  const el = $('toast');
  el.textContent = msg;
  el.className = isError ? 'error show' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 4200);
}

/* HTML 描述净化：去掉脚本等危险内容与自带表现样式，防注入并统一外观 */
const DESC_DROP_ATTRS = new Set(['style', 'bgcolor', 'color', 'face', 'size', 'width', 'height', 'border', 'align', 'valign', 'cellpadding', 'cellspacing', 'background', 'class', 'id']);

function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,style,link,meta,base,form,input,button,select,textarea,img,svg,video,audio').forEach(n => n.remove());
  doc.body.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) {
      const name = a.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') n.removeAttribute(a.name);
      else if (name === 'href' && /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name);
      else if (DESC_DROP_ATTRS.has(name)) n.removeAttribute(a.name);
    }
  });
  doc.body.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  return doc.body.innerHTML;
}

function stripHtml(html) {
  if (!html) return '';
  const d = document.createElement('div');
  d.innerHTML = sanitizeHtml(html);
  return d.textContent || '';
}

/* ================= 解析 ================= */
function parseKml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('XML 解析失败');
  const fc = toGeoJSON.kml(doc);
  if (!fc || !fc.features || !fc.features.length) throw new Error('文件中没有可显示的要素');
  return fc;
}

/* 编码兼容：优先按 XML 声明的 encoding 解码，UTF-8 结果含乱码时再试 GB18030/GBK */
function decodeKml(buf) {
  const head = new TextDecoder('ascii').decode(buf.slice(0, 512));
  const m = /<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(head);
  const declared = (m ? m[1] : 'utf-8').toLowerCase();
  let lastErr = null;
  const tryDecode = enc => {
    try {
      const t = new TextDecoder(enc).decode(buf);
      const clean = t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t;
      parseKml(clean);
      return clean;
    } catch (e) { lastErr = e; return null; }
  };
  if (declared !== 'utf-8' && declared !== 'utf8') {
    const t = tryDecode(declared);
    if (t != null) return t;
  }
  const t = tryDecode('utf-8');
  if (t != null && !t.includes('\uFFFD')) return t;
  for (const enc of ['gb18030', 'gbk']) {
    const t2 = tryDecode(enc);
    if (t2 != null) return t2;
  }
  if (t != null) return t;
  throw lastErr || new Error('无法识别文件编码');
}

async function unzipKmz(buf) {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files).filter(n => !zip.files[n].dir && /\.kml$/i.test(n));
  if (!names.length) throw new Error('压缩包内未找到 KML 文件');
  const target = names.find(n => /doc\.kml$/i.test(n)) || names[0];
  return decodeKml(await zip.file(target).async('uint8array'));
}

/* ================= 建模 ================= */
function typeLabel(type) {
  if (/Polygon/.test(type)) return '面';
  if (/LineString/.test(type)) return '线';
  return '点';
}

/* 周长：面取外边界长度（多面为各面外边界之和），线取总长度 */
function ringLengthM(geom) {
  const rings = geom.type === 'Polygon'
    ? [geom.coordinates[0]]
    : geom.coordinates.map(c => c[0]);
  let total = 0;
  for (const r of rings) {
    const closed = r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]
      ? r : r.concat([r[0]]);
    total += turf.length({ type: 'LineString', coordinates: closed }, { units: 'kilometers' }) * 1000;
  }
  return total;
}

function centroidOf(geom) {
  if (geom.type === 'Point') return geom.coordinates;
  if (geom.type === 'MultiPoint') {
    const n = geom.coordinates.length;
    const s = geom.coordinates.reduce((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
    return [s[0] / n, s[1] / n];
  }
  try {
    return turf.centroid({ type: 'Feature', properties: {}, geometry: geom }).geometry.coordinates;
  } catch (e) { return null; }
}

/* KML 样式（togeojson 输出 #rrggbb 及 0-1 透明度），无样式时用调色板 */
function pickStyle(props, paletteIndex) {
  const fallback = PALETTE[paletteIndex % PALETTE.length];
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const col = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  return {
    stroke: col(props.stroke, fallback),
    fill: col(props.fill, fallback),
    strokeOpacity: num(props['stroke-opacity'], 1),
    fillOpacity: num(props['fill-opacity'], 0.35),
    strokeWidth: num(props['stroke-width'], 2)
  };
}

/* 首尾重合（1 米内）的线按面处理：常见于用线画的边界（如闭合线示例.kmz） */
function closedRingOf(geom) {
  if (geom.type !== 'LineString') return null;
  const c = geom.coordinates;
  if (c.length < 4) return null;
  try {
    if (turf.distance(c[0], c[c.length - 1], { units: 'meters' }) > 1) return null;
  } catch (e) { return null; }
  return { type: 'Polygon', coordinates: [c] };
}

/* 要素 → 展示记录（MultiGeometry 拆分为多个记录） */
function buildRecords(fc, paletteIndex) {
  const records = [];
  for (const feat of fc.features) {
    const props = feat.properties || {};
    const name = String(props.name || '').trim() || '未命名';
    // toGeoJSON 会把含 CDATA 的 description 解析成 {@type, value} 对象
    const rawDesc = props.description || '';
    const desc = typeof rawDesc === 'string' ? rawDesc : String(rawDesc.value || '');
    const style = pickStyle(props, paletteIndex);
    const parts = [];
    if (feat.geometry && feat.geometry.type === 'GeometryCollection') {
      feat.geometry.geometries.forEach(g => parts.push(g));
    } else if (feat.geometry) {
      parts.push(feat.geometry);
    }
    parts.forEach((geom, i) => {
      const ring = closedRingOf(geom);
      const g = ring || geom;
      const isArea = g.type === 'Polygon' || g.type === 'MultiPolygon';
      const isLine = g.type === 'LineString' || g.type === 'MultiLineString';
      const recStyle = ring
        ? { ...style, fill: style.stroke, fillOpacity: 0.25 } // 闭合线无填充定义，用线色做半透明填充
        : style;
      records.push({
        name: parts.length > 1 ? `${name}（${i + 1}）` : name,
        desc,
        plainDesc: stripHtml(desc),
        style: recStyle,
        geometry: g,
        type: typeLabel(g.type),
        areaM2: isArea ? turf.area({ type: 'Feature', properties: {}, geometry: g }) : null,
        perimeterM: (isArea || isLine) ? (isArea ? ringLengthM(g) : turf.length({ type: 'Feature', properties: {}, geometry: g }, { units: 'kilometers' }) * 1000) : null,
        centroid: centroidOf(g),
        checked: true, // 勾选框默认全部勾选（显示）
        layer: null, row: null, fileGroup: null, fileId: null, _halo: null
      });
    });
  }
  return records;
}

/* ================= 渲染 ================= */
// 左侧留出侧栏宽度（300px + 边距），信息卡不被半透明侧栏遮住
const POPUP_OPTS = {
  className: 'pp-card', maxWidth: 340, autoPan: true, keepInView: true,
  autoPanPaddingTopLeft: L.point(330, 72), autoPanPaddingBottomRight: L.point(12, 56)
};

/* 手机端信息卡限宽，并避开顶部工具栏与底部抽屉 */
function syncPopupLayout(rec) {
  const popup = rec.layer && rec.layer.getPopup && rec.layer.getPopup();
  if (!popup) return;
  const mobile = isMobileView();
  popup.options.maxWidth = mobile ? Math.max(240, window.innerWidth - 56) : 340;
  popup.options.autoPanPaddingTopLeft = mobile ? L.point(12, 100) : L.point(330, 72);
  popup.options.autoPanPaddingBottomRight = mobile ? L.point(12, sheetHeight() + 16) : L.point(12, 56);
}

function openCard(rec) {
  syncPopupLayout(rec);
  rec.layer.openPopup();
}

function createFeatureLayer(rec) {
  const layer = L.geoJSON(
    { type: 'Feature', properties: {}, geometry: displayGeom(rec.geometry) },
    {
      bubblingMouseEvents: false,
      style: () => ({
        color: rec.style.stroke,
        weight: rec.style.strokeWidth,
        opacity: rec.style.strokeOpacity,
        fillColor: rec.style.fill,
        fillOpacity: Math.min(0.45, rec.style.fillOpacity)
      }),
      pointToLayer: (f, latlng) => L.circleMarker(latlng, {
        radius: 7, color: '#ffffff', weight: 2,
        fillColor: rec.style.fill, fillOpacity: 1,
        bubblingMouseEvents: false
      })
    }
  );
  layer.bindPopup(() => detailContent(rec), POPUP_OPTS);
  layer.off('click', layer._openPopup); // 弹卡统一由选中流程处理，避免自动弹卡与取消冲突
  layer.on('click', () => {
    if (state.selected === rec) clearSelected();
    else { setSelected(rec); openCard(rec); centerOnRecord(rec); }
  });
  layer.on('popupclose', () => {
    // 仅当图层仍在地图上才视为用户关闭；底图切换重建时旧层已移除，不应误清选中
    if (state.selected === rec && map.hasLayer(layer)) clearSelected();
  });
  layer.on('mouseover', () => highlight(rec, true));
  layer.on('mouseout', () => highlight(rec, false));
  rec.layer = layer;
  return layer;
}

/* 选中：同色加深覆盖整个要素；点击选中即弹出信息卡 */
function setSelected(rec) {
  if (state.selected === rec) return;
  if (state.selected) clearSelected();
  state.selected = rec;
  ensureHalo(rec);
  setActiveRow(rec);
}

/* 取消选中：再点同一要素 / 点地图空白 / Esc / 信息卡 × 均走这里 */
function clearSelected() {
  const rec = state.selected;
  if (!rec) return;
  state.selected = null;
  rec.layer.closePopup();
  if (rec._halo) { rec._halo.remove(); rec._halo = null; }
  setActiveRow(null);
}

function darkenHex(hex, f) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = s => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}

/* 选中覆盖层：同色压暗后整体加深（面=半透明深色填充，线=加粗，点=加深圆点） */
function ensureHalo(rec) {
  if (rec._halo) { rec._halo.remove(); rec._halo = null; }
  const geom = displayGeom(rec.geometry);
  const deepStroke = darkenHex(rec.style.stroke, 0.7);
  const deepFill = darkenHex(rec.style.fill || rec.style.stroke, 0.7);
  const opts = rec.type === '点'
    ? {
        interactive: false,
        pointToLayer: (f, latlng) => L.circleMarker(latlng, {
          radius: 10, color: deepStroke, weight: 2,
          fillColor: deepFill, fillOpacity: 0.95, interactive: false
        })
      }
    : {
        interactive: false,
        style: {
          color: deepStroke,
          weight: rec.style.strokeWidth + 2,
          opacity: 1,
          fillColor: deepFill,
          fillOpacity: rec.type === '面' ? Math.min(0.7, Math.max(0.5, rec.style.fillOpacity + 0.25)) : 0
        }
      };
  const overlay = L.geoJSON({ type: 'Feature', properties: {}, geometry: geom }, opts);
  rec.fileGroup.addLayer(overlay);
  rec._halo = overlay;
  rec.layer.bringToFront();
}

function highlight(rec, on) {
  if (state.selected === rec || !rec.layer) return; // 选中要素由同色覆盖层表达，不做悬停样式
  if (on) {
    rec.layer.setStyle({
      weight: rec.style.strokeWidth + 2,
      fillOpacity: Math.min(0.65, rec.style.fillOpacity + 0.2)
    });
    rec.layer.bringToFront();
  } else {
    rec.layer.setStyle({
      weight: rec.style.strokeWidth,
      fillOpacity: Math.min(0.45, rec.style.fillOpacity)
    });
  }
  if (rec.row) rec.row.classList.toggle('active', on);
}

function setActiveRow(rec) {
  document.querySelectorAll('.feat-row.selected').forEach(r => r.classList.remove('selected'));
  if (rec && rec.row) rec.row.classList.add('selected');
}

const MOBILE_VIEW = window.matchMedia('(max-width: 768px)');
const isMobileView = () => MOBILE_VIEW.matches;

function sheetHeight() {
  if (!isMobileView()) return 0;
  const el = $('sidebar');
  if (!el || el.classList.contains('hidden')) return 0;
  return el.getBoundingClientRect().height;
}

/* 手机上底部抽屉会遮住下半屏，把目标点映射到可见区域中心 */
function centerForVisibleMap(center) {
  const sh = sheetHeight();
  if (!sh) return center;
  const z = map.getZoom();
  return map.unproject(map.project(center, z).add([0, sh / 2]), z);
}

function boundsOptions(extra) {
  const opts = Object.assign({ maxZoom: currentMaxZoom() }, extra);
  const sh = sheetHeight();
  if (sh) opts.paddingBottomRight = [0, sh + 12];
  return opts;
}

function flyToFeature(rec) {
  const b = rec.layer.getBounds();
  const mz = currentMaxZoom(); // 封顶在卫星图有瓦片的层级，避免放大后空白
  if (rec.type === '点') {
    map.flyTo(centerForVisibleMap(b.getCenter()), Math.max(map.getZoom(), 15), { maxZoom: mz });
  } else {
    map.flyToBounds(b.pad(0.5), boundsOptions());
  }
}

/* 点击地块：把地块外接矩形中心平移到可见区域中央（缩放不变）；点、线不处理 */
function centerOnRecord(rec) {
  if (rec.type !== '面') return;
  map.flyTo(centerForVisibleMap(rec.layer.getBounds().getCenter()), map.getZoom(), { animate: true, duration: 0.6 });
}

function detailContent(rec) {
  const el = document.createElement('div');
  el.className = 'pp';
  const title = document.createElement('div');
  title.className = 'pp-title';
  title.textContent = rec.name;
  el.appendChild(title);
  const grid = document.createElement('div');
  grid.className = 'pp-grid';
  const rows = [
    ['类型', rec.type],
    ['周长', fmtLen(rec.perimeterM)],
    ['面积', fmtArea(rec.areaM2, state.unit)],
    ['中心', fmtCoord(rec.centroid)]
  ].filter(r => r[1] !== '—' || r[0] === '类型');
  rows.forEach(([k, v]) => {
    const ks = document.createElement('span'); ks.className = 'k'; ks.textContent = k;
    const vs = document.createElement('span'); vs.textContent = v;
    grid.append(ks, vs);
  });
  el.appendChild(grid);
  if (rec.desc) {
    const d = document.createElement('div');
    d.className = 'pp-desc';
    d.innerHTML = sanitizeHtml(rec.desc);
    el.appendChild(d);
  }
  return el;
}

/* ================= 显示规则：勾选框 + 筛选 ================= */

/* 筛选匹配：名称、备注、类型、文件名、周长、面积、中心坐标（含原始数值） */
function matchesFilter(rec) {
  if (!state.filter) return true;
  const f = state.files.get(rec.fileId);
  const nums = [rec.perimeterM, rec.areaM2]
    .filter(v => v != null)
    .map(v => v.toFixed(2));
  const hay = [
    rec.name, rec.plainDesc, rec.type, f ? f.name : '',
    fmtLen(rec.perimeterM), fmtArea(rec.areaM2, state.unit), fmtCoord(rec.centroid),
    nums.join(' ')
  ].join(' ').toLowerCase();
  return hay.indexOf(state.filter) >= 0;
}

/* 单个要素是否应显示：筛选时按匹配，否则按勾选 */
function recVisible(rec) {
  if (!state.files.has(rec.fileId)) return false;
  return state.filter ? matchesFilter(rec) : rec.checked;
}

function applyVisibility() {
  state.files.forEach(f => {
    f.group.addTo(map);
    f.features.forEach(rec => {
      if (!rec.layer) return;
      const v = state.filter ? matchesFilter(rec) : rec.checked;
      if (v && !map.hasLayer(rec.layer)) map.addLayer(rec.layer);
      else if (!v && map.hasLayer(rec.layer)) map.removeLayer(rec.layer);
    });
  });
  if (state.selected && !map.hasLayer(state.selected.layer)) clearSelected();
}

/* 底图切换后重建全部要素层（坐标体系可能变了），并按显示规则恢复 */
function rerenderFeatures() {
  const selectedRec = state.selected;
  const wasPopupOpen = !!(selectedRec && selectedRec.layer && selectedRec.layer.isPopupOpen());
  state.selected = null;
  state.files.forEach(f => {
    map.removeLayer(f.group);
    const ng = L.featureGroup();
    f.features.forEach(rec => {
      rec.fileGroup = ng;
      rec._halo = null;
      createFeatureLayer(rec).addTo(ng);
      rec.row = null;
    });
    f.group = ng;
  });
  applyVisibility();
  renderSidebar();
  if (selectedRec && state.files.has(selectedRec.fileId)) {
    if (recVisible(selectedRec)) {
      setSelected(selectedRec);
      if (wasPopupOpen) openCard(selectedRec); // 信息卡跨底图切换保持可见
    }
  }
}

/* ================= 侧栏（只列地块） ================= */
/* 侧栏当前列表中的地块：所有文件的面，筛选时只留匹配行 */
function sidebarFaces() {
  const out = [];
  state.files.forEach(f => {
    f.features.forEach(rec => {
      if (rec.type !== '面') return;
      if (state.filter && !matchesFilter(rec)) return;
      out.push(rec);
    });
  });
  return out;
}

function applyAllChecked(on) {
  sidebarFaces().forEach(rec => { rec.checked = on; });
  applyVisibility();
  renderSidebar();
}

/* 全选框三态与导出按钮可用状态，跟随当前列表 */
function syncSideActions() {
  const faces = sidebarFaces();
  const n = faces.filter(rec => rec.checked).length;
  const all = $('check-all');
  all.disabled = faces.length === 0;
  all.checked = faces.length > 0 && n === faces.length;
  all.indeterminate = n > 0 && n < faces.length;
  $('btn-export-csv').disabled = !faces.some(recVisible);
}

function renderSidebar() {
  const listEl = $('file-list');
  listEl.innerHTML = '';
  let total = 0;
  state.files.forEach(fileRec => {
    let faces = fileRec.features.filter(r => r.type === '面');
    if (state.filter) faces = faces.filter(matchesFilter); // 筛选时列表只留匹配行
    if (!faces.length) return; // 没有（匹配的）地块的文件不进列表
    const box = document.createElement('div');
    box.className = 'file-item';

    const head = document.createElement('div');
    head.className = 'file-head';
    const title = document.createElement('span');
    title.className = 'file-title';
    title.textContent = `${fileRec.name}（${faces.length}）`;
    title.title = fileRec.name;
    head.appendChild(title);
    box.appendChild(head);

    faces.forEach(rec => {
      const row = document.createElement('div');
      row.className = 'feat-row';
      if (state.selected === rec) row.classList.add('selected');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'feat-check';
      cb.checked = rec.checked;
      cb.title = '勾选后在地图显示';
      cb.addEventListener('click', e => e.stopPropagation()); // 不触发行选中
      cb.addEventListener('change', () => {
        rec.checked = cb.checked;
        applyVisibility();
        syncSideActions();
      });
      const sw = document.createElement('span');
      sw.className = 'feat-swatch';
      sw.style.background = rec.style.fill;
      const nm = document.createElement('span');
      nm.className = 'feat-name';
      nm.textContent = rec.name;
      nm.title = rec.name;
      row.append(cb, sw, nm);
      row.addEventListener('click', () => {
        if (state.selected === rec) clearSelected();
        else { setSelected(rec); openCard(rec); centerOnRecord(rec); }
      });
      row.addEventListener('dblclick', () => {
        setSelected(rec);
        openCard(rec);
        flyToFeature(rec);
      });
      row.addEventListener('mouseenter', () => highlight(rec, true));
      row.addEventListener('mouseleave', () => highlight(rec, false));
      rec.row = row;
      box.appendChild(row);
      total++;
    });

    listEl.appendChild(box);
  });

  $('stat-line').textContent = state.filter
    ? `匹配 ${total} 个地块`
    : (total ? `${total} 个地块` : '0 个地块');
  updateEmptyState();
  syncSideActions();
}

/* 搜索 / 取坐标进行中时，空状态首页面板让位，不遮挡地图与信息卡 */
function auxActive() {
  return !!(state.searchResult || state.searchMarker || state.pickMode || state.pickPoint || state.pickMarker
    || !$('search-results').classList.contains('hidden'));
}

function updateEmptyState() {
  const empty = state.files.size === 0;
  $('dropzone').classList.toggle('hidden', !empty || auxActive());
  $('sidebar').classList.toggle('hidden', empty);
  document.body.classList.toggle('has-files', !empty);
  $('btn-clear').disabled = empty;
}


/* ================= CSV 导出（当前可显示地块：筛选优先，否则按勾选） ================= */
const UNIT_LABEL = { ha: '公顷', mu: '亩', m2: '平方米', km2: '平方公里' };

function csvCell(v) {
  let s = v == null ? '' : String(v);
  s = s.replace(/\s+/g, ' ').trim();
  if (/^[=+\-@]/.test(s)) s = "'" + s; // 防 Excel 公式注入
  return '"' + s.replace(/"/g, '""') + '"';
}

function csvNum(v, digits) {
  return v == null || !isFinite(v) ? '""' : '"' + Number(v).toFixed(digits) + '"';
}

/* 备注拆列：优先按 HTML 表格取键值（含嵌套表、单行交替键值），无表格时按「序号 + 键 值 …」文本解析 */
const REMARK_KEY_RE = /^[A-Za-z][A-Za-z0-9_.]{0,19}$/;
const REMARK_SERIAL_RE = /^[0-9][0-9A-Za-z_-]{2,}$/;
const REMARK_EMPTY = new Set(['<空>', '空', 'NULL', 'null', 'None', '-']);

function remarkVal(s) {
  const v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return REMARK_EMPTY.has(v) ? '' : v;
}

function addRemarkField(fields, key, val) {
  if (!fields.has(key)) { fields.set(key, val); return; }
  const prev = fields.get(key);
  if (!val || prev === val) return;
  fields.set(key, prev ? prev + '；' + val : val);
}

/* 一行内按「键 值」扫描；连续两个键视为前一个键的值为空（如 Curse_type SYQK SJDL） */
function scanRemarkTokens(tokens, fields) {
  let pending = null;
  tokens.forEach(tok => {
    if (REMARK_KEY_RE.test(tok)) {
      if (pending != null) addRemarkField(fields, pending, '');
      pending = tok;
    } else if (pending != null) {
      addRemarkField(fields, pending, remarkVal(tok));
      pending = null;
    }
  });
  if (pending != null) addRemarkField(fields, pending, '');
}

function descFields(html) {
  const fields = new Map();
  const note = [];
  if (!html) return { fields, note: '' };
  const doc = new DOMParser().parseFromString(sanitizeHtml(html), 'text/html');
  const flat = s => s.replace(/\s+/g, ' ').trim();
  const rowTexts = [];
  let serial = '';

  const takeSerial = text => {
    if (serial || !REMARK_SERIAL_RE.test(text)) return false;
    serial = text;
    return true;
  };
  // 包装行（单元格里再套表格）不按文本取，避免把子表拍平成一串
  const isWrapperRow = tr => [...tr.cells].some(c => c.querySelector('table'));
  // 一行里多组「键 值」交替（表格导出常见），成对拆列；首格非键时视为序号
  const takePairs = cells => {
    if (cells.length < 3) return false;
    const leadSerial = !REMARK_KEY_RE.test(cells[0]) && REMARK_KEY_RE.test(cells[1]);
    const start = leadSerial ? 1 : 0;
    for (let i = start; i < cells.length; i += 2) {
      if (!REMARK_KEY_RE.test(cells[i])) return false;
    }
    if (leadSerial && !takeSerial(cells[0])) rowTexts.push(cells[0]);
    for (let i = start; i < cells.length; i += 2) {
      addRemarkField(fields, cells[i], i + 1 < cells.length ? remarkVal(cells[i + 1]) : '');
    }
    return true;
  };

  const tables = [...doc.body.querySelectorAll('table')];
  tables.forEach(t => {
    [...t.rows].forEach(tr => {
      if (isWrapperRow(tr)) return;
      const cells = [...tr.cells].map(c => flat(c.textContent));
      if (!cells.length) return;
      if (cells.length === 1) {
        const text = cells[0];
        if (!text) return;
        if (takeSerial(text)) return;
        if (REMARK_KEY_RE.test(text.split(/\s+/)[0])) scanRemarkTokens(text.split(/\s+/), fields);
        else rowTexts.push(text);
        return;
      }
      if (cells.length >= 3 && cells.every(c => REMARK_KEY_RE.test(c))) {
        cells.forEach(k => addRemarkField(fields, k, ''));
        return;
      }
      if (takePairs(cells)) return;
      if (!cells[0]) {
        const text = cells.filter(Boolean).join(' ');
        if (text) rowTexts.push(text);
        return;
      }
      addRemarkField(fields, cells[0], remarkVal(cells.slice(1).join(' ')));
    });
  });
  tables.forEach(t => t.remove());

  // 保留换行后再取表格外的文本，避免整段被拍平成一个空格分隔串
  const markup = doc.body.innerHTML
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n');
  const tmp = doc.createElement('div');
  tmp.innerHTML = markup;
  const rest = (tmp.textContent || '').replace(/\r/g, '').split('\n').map(flat).filter(Boolean);
  const lines = rowTexts.concat(rest);
  const textFields = new Map();
  const textNote = [];
  lines.forEach((line, idx) => {
    const colon = line.match(/^([^：:\s]{1,12})[：:]\s*(.+)$/);
    if (colon) { addRemarkField(textFields, colon[1], remarkVal(colon[2])); return; }
    if (!serial && idx === 0 && REMARK_SERIAL_RE.test(line)) { serial = line; return; } // 首行单独一行是序号
    const tokens = line.split(/\s+/);
    const keyCount = tokens.filter(t => REMARK_KEY_RE.test(t)).length;
    if (!keyCount) { textNote.push(line); return; }
    if (!REMARK_KEY_RE.test(tokens[0]) && keyCount >= 2 && REMARK_SERIAL_RE.test(tokens[0])) {
      // 形如「序号 FID 8 BH …」：首段为序号，其余按键值扫描
      if (!serial) serial = tokens[0]; else textNote.push(tokens[0]);
      scanRemarkTokens(tokens.slice(1), textFields);
    } else {
      scanRemarkTokens(tokens, textFields);
    }
  });

  const merged = new Map();
  if (serial && (fields.size || textFields.size >= 2)) merged.set('序号', serial);
  fields.forEach((v, k) => addRemarkField(merged, k, v));
  // 文字键值至少识别出两个字段才拆列，避免把普通句子误判成键值
  if (textFields.size >= 2) {
    textFields.forEach((v, k) => addRemarkField(merged, k, v));
    note.push(...textNote);
  } else {
    note.push(...lines);
  }
  return { fields: merged, note: note.join(' ') };
}

function exportableFaces() {
  return sidebarFaces().filter(recVisible);
}

const CSV_BASE_HEAD = [
  '文件名', '名称', '类型', '周长(米)', '面积(平方米)', '面积(当前单位)',
  '面积单位', '中心经度', '中心纬度', '备注'
];

function buildCsv() {
  const unitName = UNIT_LABEL[state.unit] || UNIT_LABEL.ha;
  const div = state.unit === 'mu' ? 666.6667
    : state.unit === 'm2' ? 1
    : state.unit === 'km2' ? 1e6
    : 1e4;
  const rows = [];
  state.files.forEach(f => {
    f.features.forEach(rec => {
      if (rec.type !== '面' || !recVisible(rec)) return;
      rows.push({ file: f.name, rec, desc: descFields(rec.desc) });
    });
  });
  // 动态列：导出范围内所有表格标签的并集，按首次出现排序
  const labels = [];
  const seen = new Set();
  rows.forEach(r => r.desc.fields.forEach((v, k) => {
    if (!seen.has(k)) { seen.add(k); labels.push(k); }
  }));
  const used = new Set(CSV_BASE_HEAD);
  const colName = new Map();
  labels.forEach(k => {
    let name = k;
    while (used.has(name)) name += '(表)';
    used.add(name);
    colName.set(k, name);
  });
  const head = CSV_BASE_HEAD.concat(labels.map(k => colName.get(k)));
  const lines = [head.map(csvCell).join(',')];
  rows.forEach(({ file, rec, desc }) => {
    const c = rec.centroid;
    const cells = [
      csvCell(file), csvCell(rec.name), csvCell(rec.type),
      csvNum(rec.perimeterM, 2),
      csvNum(rec.areaM2, 2),
      csvNum(rec.areaM2 == null ? null : rec.areaM2 / div, 2),
      csvCell(unitName),
      csvNum(c ? c[0] : null, 6),
      csvNum(c ? c[1] : null, 6),
      csvCell(desc.note)
    ];
    labels.forEach(k => cells.push(csvCell(desc.fields.get(k) || '')));
    lines.push(cells.join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function exportCsv() {
  const n = exportableFaces().length;
  if (!n) { toast('没有可导出的地块', true); return; }
  const d = new Date();
  const p = v => String(v).padStart(2, '0');
  const name = 'kml_plots_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
    '_' + p(d.getHours()) + p(d.getMinutes()) + '.csv';
  const csv = buildCsv();
  const headLine = csv.slice(1, csv.indexOf('\r\n'));
  const cols = headLine.split('","').length;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`已导出 ${n} 个地块（${cols} 列）`);
}

/* ================= 文件加载 ================= */
async function handleFiles(fileList) {
  const all = [...fileList];
  const files = all.filter(f => /\.(kml|kmz)$/i.test(f.name));
  if (all.length !== files.length) toast(`已忽略 ${all.length - files.length} 个非 KML/KMZ 文件`, true);
  if (!files.length) return;
  for (const f of files) {
    try {
      await loadFile(f);
    } catch (err) {
      console.error(err);
      toast(`「${f.name}」解析失败：${err.message || '未知错误'}`, true);
    }
  }
}

async function loadFile(file) {
  $('loading-text').textContent = `正在解析 ${file.name} …`;
  $('loading').classList.remove('hidden');
  await new Promise(r => setTimeout(r, 30)); // 让加载层先渲染
  const buf = await file.arrayBuffer();
  let fc;
  try {
    if (/\.kmz$/i.test(file.name)) {
      fc = parseKml(await unzipKmz(buf));
    } else {
      fc = parseKml(decodeKml(buf));
    }
  } finally {
    $('loading').classList.add('hidden');
  }

  const fileRec = {
    id: state.nextId++,
    name: file.name,
    group: L.featureGroup(),
    features: buildRecords(fc, state.files.size)
  };
  if (!fileRec.features.length) {
    toast(`「${file.name}」没有可显示的地理要素`, true);
    return;
  }
  fileRec.features.forEach(rec => {
    rec.fileId = fileRec.id;
    rec.fileGroup = fileRec.group;
    createFeatureLayer(rec).addTo(fileRec.group);
  });
  fileRec.group.addTo(map);
  state.files.set(fileRec.id, fileRec);
  applyVisibility();
  renderSidebar();
  map.flyToBounds(fileRec.group.getBounds().pad(0.3), boundsOptions());
  toast(`已加载「${file.name}」：${fileRec.features.length} 个要素`);
}

/* ================= 事件绑定 ================= */
const unitSel = $('sel-unit');
if ([...unitSel.options].some(o => o.value === state.unit)) unitSel.value = state.unit; // 与 localStorage 恢复的单位同步
unitSel.addEventListener('change', e => {
  state.unit = e.target.value;
  localStorage.setItem('kmlUnit', state.unit);
  state.files.forEach(f => f.features.forEach(rec => {
    if (!rec.layer) return;
    rec.layer.setPopupContent(() => detailContent(rec)); // 打开状态下 Leaflet 会即时刷新布局
  }));
  if (state.filter) { renderSidebar(); applyVisibility(); } // 面积/周长格式变了，筛选结果可能变化
});

const basemapSel = $('sel-basemap');
const tdtBaseOption = [...basemapSel.options].find(o => o.value === 'tdt');
if (!tdtSat) {
  tdtBaseOption.disabled = true;
  tdtBaseOption.title = '未配置天地图 tk';
}
if ([...basemapSel.options].some(o => o.value === state.basemap)) basemapSel.value = state.basemap;

const labelsSel = $('sel-labels');
const LABELS_HINT = labelsSel.title;
function syncLabelsHint() {
  if (state.basemap === 'tdt') labelsSel.title = '天地图卫星图自带注记；选「不显示注记」可隐藏';
  else if (state.basemap === 'qq') labelsSel.title = '腾讯卫星图自带腾讯注记；选「不显示注记」可隐藏';
  else labelsSel.title = LABELS_HINT;
}
syncLabelsHint();

basemapSel.addEventListener('change', e => {
  state.basemap = e.target.value;
  localStorage.setItem('kmlBasemap', state.basemap);
  applyTiles();
  rerenderFeatures();
  syncLabelsHint();
  refreshAuxMarkers(); // 搜索 / 拾取标记按新底图坐标系重画
});

const tdtOption = [...labelsSel.options].find(o => o.value === 'tdt');
if (!tdtLabels) {
  tdtOption.disabled = true;
  tdtOption.title = '未配置天地图 tk';
  if (state.labels === 'tdt') state.labels = 'esri';
}
if ([...labelsSel.options].some(o => o.value === state.labels)) labelsSel.value = state.labels;
labelsSel.addEventListener('change', e => {
  state.labels = e.target.value;
  localStorage.setItem('kmlLabels', state.labels);
  applyTiles();
});

const filterInput = $('filter-input');
filterInput.addEventListener('input', () => {
  state.filter = filterInput.value.trim().toLowerCase();
  renderSidebar();
  applyVisibility();
});

const checkAll = $('check-all');
checkAll.addEventListener('change', () => applyAllChecked(checkAll.checked));
$('btn-export-csv').addEventListener('click', exportCsv);

/* 取消选中：点地图空白处或按 Esc */
map.on('click', e => {
  if (state.pickMode) { pickAt(e.latlng); return; }
  hideResults();
  clearSelected();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  // Esc 顺序：搜索结果列表 → 取坐标模式 → 拾取标记 → 搜索标记 → 取消地块选中
  if (!$('search-results').classList.contains('hidden')) { hideResults(); return; }
  if (state.pickMode) { setPickMode(false); return; }
  if (state.pickMarker) { state.pickMarker.remove(); state.pickMarker = null; state.pickPoint = null; updateEmptyState(); return; }
  if (state.searchMarker) { state.searchMarker.remove(); state.searchMarker = null; state.searchResult = null; updateEmptyState(); return; }
  clearSelected();
});

const fileInput = $('file-input');
$('btn-upload').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  handleFiles(fileInput.files);
  fileInput.value = '';
});

$('btn-clear').addEventListener('click', () => {
  state.files.forEach(f => map.removeLayer(f.group));
  state.files.clear();
  state.selected = null;
  state.filter = '';
  filterInput.value = '';
  if (state.searchMarker) { state.searchMarker.remove(); state.searchMarker = null; }
  state.searchResult = null;
  if (state.pickMarker) { state.pickMarker.remove(); state.pickMarker = null; }
  state.pickPoint = null;
  if (state.pickMode) setPickMode(false);
  hideResults();
  map.closePopup();
  renderSidebar();
  map.flyTo(HOME_VIEW.center, HOME_VIEW.zoom, { animate: true, duration: 0.8 });
  toast('已清空所有图层');
});

/* 拖拽上传 */
let dragDepth = 0;
window.addEventListener('dragenter', e => {
  e.preventDefault();
  if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
    dragDepth++;
    $('drag-overlay').classList.add('show');
  }
});
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('dragleave', e => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) $('drag-overlay').classList.remove('show');
});
window.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  $('drag-overlay').classList.remove('show');
  if (e.dataTransfer && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
});

/* ================= 搜索定位与坐标拾取（v1.1.0 新增） ================= */

/* GCJ-02 → WGS84：迭代反变换，误差小于 1 厘米 */
function gcj02ToWgs84(lng, lat) {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lng, lat];
  let wLng = lng, wLat = lat;
  for (let i = 0; i < 8; i++) {
    const g = wgs84ToGcj02(wLng, wLat);
    const dLng = g[0] - lng, dLat = g[1] - lat;
    wLng -= dLng; wLat -= dLat;
    if (Math.abs(dLng) < 1e-9 && Math.abs(dLat) < 1e-9) break;
  }
  return [wLng, wLat];
}

/* WGS84 坐标 → 当前底图显示坐标（高德 / 腾讯底图需转 GCJ-02） */
function displayLatLng(lng, lat) {
  const c = isGcjBasemap() ? wgs84ToGcj02(lng, lat) : [lng, lat];
  return L.latLng(c[1], c[0]);
}

/* ---------- 经纬度识别 ---------- */
const COORD_NUM_RE = /\d+(?:\.\d+)?/g;

function normalizeCoordText(s) {
  return String(s)
    .replace(/[\uFF10-\uFF19]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[，、；]/g, ',')
    .replace(/[：]/g, ':')
    .replace(/[°º]/g, '°')
    .replace(/[′’']/g, "'")
    .replace(/[″”"]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function finalizeCoord(lng, lat) {
  if (!isFinite(lng) || !isFinite(lat)) return null;
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  return { lng, lat };
}

/* 输入文本 → { lng, lat } 或 null（null 表示不是坐标，按地名搜索） */
function parseCoordInput(input) {
  if (!input) return null;
  let text = normalizeCoordText(input);

  // 1) 带经度 / 纬度标识：lng:116.39 lat:39.9 或 经度 116.39 纬度 39.9
  const mLng = text.match(/(?:经度|lng|lon|longitude)\s*[:=]?\s*(-?\d+(?:\.\d+)?)/i);
  const mLat = text.match(/(?:纬度|lat|latitude)\s*[:=]?\s*(-?\d+(?:\.\d+)?)/i);
  if (mLng && mLat) return finalizeCoord(parseFloat(mLng[1]), parseFloat(mLat[1]));

  // 2) 带半球字母（N/S/E/W）：支持 DMS 与十进制，字母可在数字前或后
  if (/[NSEW]/i.test(text)) {
    let lng = null, lat = null;
    const re = /([^NSEW]*?)\s*([NSEW])\s*/gi;
    let m;
    while ((m = re.exec(text))) {
      let numPart = m[1];
      const hemi = m[2].toUpperCase();
      if (!numPart.trim()) {
        // 字母在前（如 N39.907）：取后面到下一个字母前的数字段
        const rest = text.slice(re.lastIndex);
        const stop = rest.search(/[NSEW]/i);
        const chunk = stop >= 0 ? rest.slice(0, stop) : rest;
        numPart = chunk;
        re.lastIndex += chunk.length;
      }
      const nums = (numPart.match(COORD_NUM_RE) || []).map(Number);
      if (!nums.length) continue;
      const val = nums[0] + (nums[1] || 0) / 60 + (nums[2] || 0) / 3600;
      if (hemi === 'E' || hemi === 'W') lng = hemi === 'W' ? -val : val;
      else lat = hemi === 'S' ? -val : val;
    }
    return finalizeCoord(lng, lat);
  }

  // 3) 纯数字：只能有 2 个
  const nums = (text.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);

  if (nums.length !== 2) return null;
  const [a, b] = nums;
  if (Math.abs(a) > 180 || Math.abs(b) > 180) return null;

  // 顺序判断：有一个超过 90 → 它是经度
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) return finalizeCoord(a, b);
  if (Math.abs(b) > 90 && Math.abs(a) <= 90) return finalizeCoord(b, a);
  // 都在 90 内：按中国范围判断
  const aInLng = Math.abs(a) >= 73 && Math.abs(a) <= 136;
  const bInLng = Math.abs(b) >= 73 && Math.abs(b) <= 136;
  if (aInLng && !bInLng) return finalizeCoord(a, b);
  if (bInLng && !aInLng) return finalizeCoord(b, a);
  // 默认「经度, 纬度」
  return finalizeCoord(a, b);
}

/* ---------- 镇村 / 行政区机构识别与关键词 ---------- */
/* 输入以省 / 自治区 / 市 / 州 / 盟 / 县 / 区 / 旗 / 镇 / 乡 / 街道 / 村 / 社区结尾时，
   目标是当地政府或村居机构 POI；admin 标记行政区（找不到机构时继续按普通地名搜索） */
function orgKind(name) {
  if (/社区$/.test(name)) return { kind: '居委会', suffixes: ['居民委员会', '居委会', ''] };
  if (/村$/.test(name)) return { kind: '村委会', suffixes: ['村民委员会', '村委会', ''] };
  if (/街道$/.test(name)) return { kind: '街道办', suffixes: ['办事处', ''] };
  if (/镇$/.test(name)) return { kind: '镇政府', suffixes: ['人民政府', ''] };
  if (/乡$/.test(name)) return { kind: '乡政府', suffixes: ['人民政府', ''] };
  if (/特别行政区$/.test(name)) return { kind: '特区政府', suffixes: ['政府', ''], admin: true };
  if (/自治区$/.test(name)) return { kind: '自治区人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/省$/.test(name)) return { kind: '省人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/自治州$/.test(name)) return { kind: '自治州人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/盟$/.test(name)) return { kind: '盟行政公署', suffixes: ['行政公署', ''], admin: true };
  if (/市$/.test(name)) return { kind: '市人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/自治县$/.test(name)) return { kind: '自治县人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/县$/.test(name)) return { kind: '县人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/自治旗$/.test(name)) return { kind: '自治旗人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/旗$/.test(name)) return { kind: '旗人民政府', suffixes: ['人民政府', ''], admin: true };
  if (/区$/.test(name)) return { kind: '区人民政府', suffixes: ['人民政府', ''], admin: true };
  return null;
}

const ORG_RE = /(人民政府|政府|行政公署|办事处|村民委员会|村委会|居民委员会|居委会)/;
const ORG_END_RE = /(人民政府|政府|行政公署|办事处|村民委员会|村委会|居民委员会|居委会)[）)]?$/;

/* 行政区结果校验：名称必须正好是本级政府（如 安吉县人民政府、锡林郭勒盟行政公署），
   排除模糊匹配到的近名县市（「安吉县」→「吉县人民政府」）与驻外办事处（「广西壮族自治区人民政府驻北京办事处」） */
function isGovName(raw, name) {
  return name === raw + '人民政府' || name === raw + '政府' || name === raw + '行政公署';
}

/* 机构排序：
   1. 名称以机构名结尾（如 小汤山镇人民政府、余村村委会）最优先；名称含机构名次之；其他最后；
   2. 同级时名称以去掉结尾的镇村名开头优先；
   3. 再按离当前视野中心近的优先（仅在看局部视野时有意义）；
   4. 最后保持接口返回顺序。
   有机构名结果时只返回机构名结果，候选列表更干净。 */
function rankOrg(list, raw, center) {
  const base = raw.replace(/(镇|乡|街道|村|社区)$/, '');
  const dist2 = r => center
    ? Math.pow((r.lng - center.lng) * Math.cos(center.lat * Math.PI / 180), 2) + Math.pow(r.lat - center.lat, 2)
    : 0;
  const exactGov = r => (r.name === raw + '人民政府' || r.name === raw + '政府' || r.name === raw + '行政公署');
  const score = r => {
    let s = 0;
    if (ORG_END_RE.test(r.name)) s += 0;
    else if (ORG_RE.test(r.name)) s += 30;
    else s += 100;
    if (base && !r.name.startsWith(base)) s += 50;
    if (exactGov(r)) s -= 20;
    if (r.name === raw) s -= 10;
    return s;
  };
  const ranked = list
    .map((r, i) => ({ r, s: score(r), d: dist2(r), i }))
    .sort((a, b) => (a.s - b.s) || (a.d - b.d) || (a.i - b.i))
    .map(x => x.r);
  const orgs = ranked.filter(r => ORG_RE.test(r.name));
  return orgs.length ? orgs : ranked;
}

/* 当前地图视野范围 "minx,miny,maxx,maxy"，用于先搜当前视野内的同名镇村；
   视野太大（如全国视图）时返回 null，直接全国搜索 */
function viewBound() {
  const b = map.getBounds();
  const west = Math.max(-180, b.getWest()), east = Math.min(180, b.getEast());
  const south = Math.max(-90, b.getSouth()), north = Math.min(90, b.getNorth());
  if (!(east > west) || !(north > south)) return null;
  if (east - west > 20 || north - south > 15) return null;
  return [west, south, east, north].map(v => v.toFixed(6)).join(',');
}

/* ---------- 天地图地名搜索 V2.0（镇村名 / 普通地名的首选来源） ---------- */
async function tdtSearch(keyword, bound) {
  const postStr = JSON.stringify({
    keyWord: keyword,
    mapBound: bound || '-180,-90,180,90',
    level: 12,
    queryType: 1, // 普通搜索：返回 POI（含镇政府、村委会、居委会等）
    start: 0,
    count: 10
  });
  const url = 'https://api.tianditu.gov.cn/v2/search?' + new URLSearchParams({
    postStr, type: 'query', tk: TIANDITU_TK
  }).toString();
  let res;
  try { res = await fetch(url); } catch (e) { throw new Error('天地图地名搜索网络错误'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !Array.isArray(data.pois)) {
    const msg = data && (data.msg || (data.status && data.status.infocode)) || ('HTTP ' + res.status);
    throw new Error('天地图地名搜索失败：' + msg);
  }
  return data.pois.map(p => {
    const parts = String(p.lonlat || '').split(',').map(Number);
    const addr = [p.address, p.county, p.city, p.province].filter((v, i, a) => v && a.indexOf(v) === i).join(' ');
    return {
      name: String(p.name || '').trim(),
      addr,
      lng: parts[0],
      lat: parts[1],
      source: '天地图',
      bbox: null
    };
  }).filter(r => r.name && isFinite(r.lng) && isFinite(r.lat));
}

/* 先搜当前视野范围，视野内无结果再全国搜索（同名镇村时优先本地） */
async function tdtSearchNear(keyword) {
  const bound = viewBound();
  if (bound) {
    const list = await tdtSearch(keyword, bound);
    if (list.length) return list;
  }
  return tdtSearch(keyword);
}

/* 机构搜索：先用「名称 + 机构后缀」查询（如 天荒坪镇人民政府、浙江省人民政府），无结果再退回原名；
   行政区先用当前视野、无校验通过结果再搜全国，只保留正好是本级政府的结果 */
async function searchOrg(raw, info) {
  if (!info.admin) {
    for (const suf of info.suffixes) {
      let list = [];
      try { list = await tdtSearchNear(raw + suf); } catch (e) { continue; }
      if (list.length) return rankOrg(list, raw, viewBound() ? map.getCenter() : null);
    }
    return [];
  }
  const sufs = info.suffixes.filter(Boolean);
  for (const suf of sufs) {
    const kw = raw + suf;
    const bound = viewBound();
    if (bound) {
      let local = [];
      try { local = await tdtSearch(kw, bound); } catch (e) { local = []; }
      const validLocal = rankOrg(local, raw, map.getCenter()).filter(r => isGovName(raw, r.name));
      if (validLocal.length) return validLocal;
    }
    let list = [];
    try { list = await tdtSearch(kw); } catch (e) { list = []; }
    const valid = rankOrg(list, raw, null).filter(r => isGovName(raw, r.name));
    if (valid.length) return valid;
  }
  return [];
}

/* 天地图地理编码单点查询：返回坐标与是否为兴趣点（真实机构 POI） */
async function tdtGeocodePoint(keyword) {
  const ds = JSON.stringify({ keyWord: keyword });
  const url = 'https://api.tianditu.gov.cn/geocoder?' + new URLSearchParams({ ds, tk: TIANDITU_TK }).toString();
  let data = null;
  try {
    const res = await fetch(url);
    data = await res.json().catch(() => null);
  } catch (e) { data = null; }
  const loc = data && data.location;
  if (!loc) return null;
  const lng = parseFloat(loc.lon), lat = parseFloat(loc.lat);
  if (!isFinite(lng) || !isFinite(lat)) return null;
  return { lng, lat, poi: loc.level === '兴趣点' };
}

/* 行政区机构兜底：POI 搜不到或模糊匹配到近名县市时，用天地图地理编码取政府坐标；
   先查「名称 + 政府后缀」，只有命中兴趣点才采用（如 安吉县 → 安吉县人民政府）；
   否则退回行政区划中心点（通常即政府驻地，如 长阳土家族自治县），避免模糊匹配到外县市 */
async function geocodeGov(raw, info) {
  const suf = info.suffixes.find(Boolean) || '';
  const name = raw + suf;
  const pt = await tdtGeocodePoint(name);
  if (pt && pt.poi) return { name, addr: '', lng: pt.lng, lat: pt.lat, source: '天地图', bbox: null };
  const center = await tdtGeocodePoint(raw);
  if (center) return { name, addr: '行政区划中心点', lng: center.lng, lat: center.lat, source: '天地图', bbox: null };
  if (pt) return { name, addr: '行政区划中心点', lng: pt.lng, lat: pt.lat, source: '天地图', bbox: null };
  return null;
}

/* ---------- OpenStreetMap Nominatim（未配置 tk 时的普通地名兜底） ---------- */
async function geocodeName(q) {
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-CN&q=' + encodeURIComponent(q);
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('地名服务返回 ' + res.status);
  const list = await res.json();
  return list.map(it => ({
    name: it.name || String(it.display_name || '').split(',')[0],
    addr: it.display_name || '',
    lng: parseFloat(it.lon),
    lat: parseFloat(it.lat),
    source: 'OpenStreetMap',
    bbox: it.boundingbox
  }));
}

/* ---------- 搜索 / 拾取信息卡、标记与定位 ---------- */
function auxPopupOpts() {
  const mobile = isMobileView();
  const th = Math.round($('toolbar').getBoundingClientRect().height) || 56;
  return {
    className: 'pp-card popup-wide',
    maxWidth: mobile ? Math.max(240, window.innerWidth - 56) : 340,
    autoPan: true, keepInView: true,
    autoPanPaddingTopLeft: mobile ? L.point(12, th + 12) : L.point(330, 72),
    autoPanPaddingBottomRight: mobile ? L.point(12, sheetHeight() + 16) : L.point(12, 56)
  };
}

function makeAuxCard(rec) {
  const el = document.createElement('div');
  el.className = 'pp';
  const title = document.createElement('div');
  title.className = 'pp-title';
  title.textContent = rec.name;
  el.appendChild(title);
  const grid = document.createElement('div');
  grid.className = 'pp-grid';
  rec.rows.forEach(([k, v]) => {
    const ks = document.createElement('span'); ks.className = 'k'; ks.textContent = k;
    const vs = document.createElement('span'); vs.textContent = v;
    grid.append(ks, vs);
  });
  el.appendChild(grid);
  if (rec.note) {
    const n = document.createElement('div');
    n.className = 'pp-note';
    n.textContent = rec.note;
    el.appendChild(n);
  }
  if (rec.copy) {
    const actions = document.createElement('div');
    actions.className = 'pp-actions';
    const btnCopy = document.createElement('button');
    btnCopy.type = 'button';
    btnCopy.className = 'pp-btn';
    btnCopy.textContent = '复制经纬度';
    btnCopy.addEventListener('click', () => copyText(rec.copy));
    actions.appendChild(btnCopy);
    el.appendChild(actions);
  }
  return el;
}

function copyText(text) {
  const done = () => toast('已复制：' + text);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}

function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  if (ok) done(); else toast('复制失败，请手动选中坐标复制', true);
}

/* 搜索标记：坐标始终按 WGS84 保存，按当前底图转换显示位置；搜索后统一飞到 16 级 */
function drawSearchMarker(fly) {
  if (state.searchMarker) { state.searchMarker.remove(); state.searchMarker = null; }
  const r = state.searchResult;
  if (!r) { updateEmptyState(); return; }
  const pos = displayLatLng(r.lng, r.lat);
  const m = L.circleMarker(pos, {
    radius: 8, color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1
  }).addTo(map);
  m.bindPopup(() => makeAuxCard(r), auxPopupOpts()).openPopup();
  state.searchMarker = m;
  updateEmptyState();
  if (!fly) return;
  if (r.fit) {
    const sw = displayLatLng(r.fit[0], r.fit[1]);
    const ne = displayLatLng(r.fit[2], r.fit[3]);
    map.flyToBounds(L.latLngBounds(sw, ne), boundsOptions({ maxZoom: Math.min(15, currentMaxZoom()), padding: [30, 30] }));
  } else {
    map.flyTo(centerForVisibleMap(pos), 16);
  }
}

function locateResult(r) {
  const note = [r.addr, r.source === 'OpenStreetMap' ? '地名数据 © OpenStreetMap 贡献者'
    : r.source === '天地图' ? '地名数据 © 天地图' : ''].filter(Boolean).join('　—　');
  let fit = null;
  if (r.bbox) {
    const span = Math.max(Math.abs(+r.bbox[1] - +r.bbox[0]), Math.abs(+r.bbox[3] - +r.bbox[2]));
    if (span > 0.02) fit = [+r.bbox[2], +r.bbox[0], +r.bbox[3], +r.bbox[1]]; // 西, 南, 东, 北
  }
  state.searchResult = {
    lng: r.lng, lat: r.lat, fit,
    name: r.name,
    rows: [['经度', r.lng.toFixed(6)], ['纬度', r.lat.toFixed(6)], ['来源', r.source || '手动输入']],
    note
  };
  drawSearchMarker(true);
}

function locateCoord(c) {
  state.searchResult = {
    lng: c.lng, lat: c.lat, fit: null,
    name: '坐标定位',
    rows: [['经度', c.lng.toFixed(6)], ['纬度', c.lat.toFixed(6)], ['来源', '手动输入']],
    note: '按 WGS84 坐标处理，与 KML 坐标一致；高德 / 腾讯底图已自动纠偏显示。'
  };
  drawSearchMarker(true);
}

/* 拾取标记：红色，卡片显示 WGS84 坐标并可复制；高德 / 腾讯底图反算为 WGS84 */
function drawPickMarker() {
  if (state.pickMarker) { state.pickMarker.remove(); state.pickMarker = null; }
  const p = state.pickPoint;
  if (!p) { updateEmptyState(); return; }
  const rec = {
    name: '坐标拾取',
    rows: [['经度', p.lng.toFixed(6)], ['纬度', p.lat.toFixed(6)], ['坐标系', 'WGS84']],
    note: isGcjBasemap()
      ? '当前为高德 / 腾讯底图（GCJ-02），已反算为 WGS84，与 KML 坐标一致。'
      : '当前底图为 WGS84 体系，直接读取。',
    copy: p.lng.toFixed(6) + ', ' + p.lat.toFixed(6)
  };
  const m = L.circleMarker(displayLatLng(p.lng, p.lat), {
    radius: 7, color: '#fff', weight: 2, fillColor: '#e53935', fillOpacity: 1
  }).addTo(map);
  m.bindPopup(() => makeAuxCard(rec), auxPopupOpts()).openPopup();
  state.pickMarker = m;
  updateEmptyState();
}

function pickAt(latlng) {
  let wLng = latlng.lng, wLat = latlng.lat;
  if (isGcjBasemap()) {
    const w = gcj02ToWgs84(latlng.lng, latlng.lat);
    wLng = w[0]; wLat = w[1];
  }
  state.pickPoint = { lng: wLng, lat: wLat };
  drawPickMarker();
}

function setPickMode(on) {
  state.pickMode = !!on;
  const btn = $('btn-pick');
  btn.classList.toggle('active', state.pickMode);
  document.body.classList.toggle('picking', state.pickMode);
  btn.textContent = state.pickMode ? '取坐标中…' : '取坐标';
  if (state.pickMode) hideResults();
  updateEmptyState();
}

/* 底图切换后按新坐标系重画搜索 / 拾取标记 */
function refreshAuxMarkers() {
  if (state.searchResult) drawSearchMarker(false);
  if (state.pickPoint) drawPickMarker();
}

/* ---------- 搜索流程与结果列表 ---------- */
const searchInput = $('search-input');
const btnSearch = $('btn-search');
const resultsEl = $('search-results');

function hideResults() {
  resultsEl.classList.add('hidden');
  resultsEl.innerHTML = '';
  updateEmptyState();
}

function showResults(list) {
  resultsEl.innerHTML = '';
  list.forEach(r => {
    const item = document.createElement('div');
    item.className = 'sr-item';
    const nm = document.createElement('div');
    nm.className = 'sr-name';
    nm.textContent = r.name;
    const ad = document.createElement('div');
    ad.className = 'sr-addr';
    ad.textContent = r.addr || '';
    item.append(nm, ad);
    item.addEventListener('click', () => {
      hideResults();
      locateResult(r);
      toast('已定位到：' + r.name);
    });
    resultsEl.appendChild(item);
  });
  resultsEl.classList.remove('hidden');
  updateEmptyState();
}

function showResultTip(text) {
  resultsEl.innerHTML = '';
  const tip = document.createElement('div');
  tip.className = 'sr-tip';
  tip.textContent = text;
  resultsEl.appendChild(tip);
  resultsEl.classList.remove('hidden');
  updateEmptyState();
}

async function runSearch() {
  const raw = searchInput.value.trim();
  if (!raw) { toast('请输入地名或经纬度', true); return; }
  const seq = ++state.seq;
  hideResults();

  // 1) 经纬度：不联网，直接定位
  const coord = parseCoordInput(raw);
  if (coord) {
    locateCoord(coord);
    toast(`已定位到坐标：经度 ${coord.lng.toFixed(6)}，纬度 ${coord.lat.toFixed(6)}`);
    return;
  }
  // 看起来像数字但解析失败：提示格式问题，不当成地名请求
  if (/^[-+\d\s.,;°'"NSEWlnglat:经度纬]+$/i.test(normalizeCoordText(raw)) && /\d/.test(raw)) {
    toast('坐标格式不正确，请检查经度（−180–180）与纬度（−90–90）', true);
    return;
  }

  const org = orgKind(raw);
  btnSearch.disabled = true;
  try {
    // 2) 镇村名 / 省市县等行政区：定位到当地政府或村居机构 POI（需要天地图 tk）
    if (org) {
      if (!TIANDITU_TK) {
        toast('镇村与省市县机构搜索需要天地图 tk：请把浏览器端 tk 填入 config.js 并刷新页面', true);
        return;
      }
      showResultTip('正在搜索「' + raw + '」的' + org.kind + '…');
      const list = await searchOrg(raw, org);
      if (seq !== state.seq) return;
      hideResults();
      if (list.length) {
        locateResult(list[0]);
        toast('已定位到：' + list[0].name);
        if (list.length > 1) showResults(list.slice(0, 5)); // 多条候选：可点选切换同名政府 / 镇村
        return;
      }
      if (org.admin) {
        // 行政区 POI 未命中：用天地图地理编码取政府驻地，避免模糊匹配偏到别的县市
        showResultTip('正在查询「' + raw + '」的' + org.kind + '…');
        const g = await geocodeGov(raw, org);
        if (seq !== state.seq) return;
        hideResults();
        if (g) {
          locateResult(g);
          toast('已定位到：' + g.name);
          return;
        }
        // 仍无结果：不报错，继续走普通地名搜索
      } else {
        toast('未找到「' + raw + '」的' + org.kind + '，可加上县名再试（如：安吉县' + raw + '）', true);
        return;
      }
    }

    // 3) 普通地名：有 tk 先用天地图，否则用 Nominatim
    if (TIANDITU_TK) {
      showResultTip('正在搜索「' + raw + '」…');
      let list = [];
      try {
        list = await tdtSearchNear(raw);
      } catch (e) {
        list = [];
      }
      if (seq !== state.seq) return;
      if (list.length) {
        const exact = r => (r.name === raw ? 0 : 1);
        list.sort((a, b) => exact(a) - exact(b));
        hideResults();
        locateResult(list[0]);
        toast('已定位到：' + list[0].name);
        if (list.length > 1) showResults(list.slice(0, 5));
        return;
      }
    }
    showResultTip('正在搜索「' + raw + '」…');
    const list = await geocodeName(raw);
    if (seq !== state.seq) return;
    hideResults();
    if (!list.length) {
      toast('未找到「' + raw + '」，请尝试更完整的名称（如：县名 + 镇名 + 村名）', true);
      return;
    }
    locateResult(list[0]);
    toast('已定位到：' + list[0].name);
    if (list.length > 1) showResults(list.slice(0, 5));
  } catch (err) {
    if (seq !== state.seq) return;
    hideResults();
    toast((err && err.message) || '搜索失败：网络错误', true);
  } finally {
    btnSearch.disabled = false;
  }
}

btnSearch.addEventListener('click', runSearch);
searchInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
});
$('btn-pick').addEventListener('click', () => setPickMode(!state.pickMode));

/* ================= 初始化 ================= */
applyTiles();
renderSidebar();

/* 浏览器自动化测试钩子 */
window.__kml = { state, map, applyTiles, rerenderFeatures, setSelected, clearSelected, applyVisibility, matchesFilter, flyToFeature, displayGeom, wgs84ToGcj02, gcj02ToWgs84, sidebarFaces, applyAllChecked, descFields, buildCsv, exportCsv, parseCoordInput, orgKind, isGovName, rankOrg, viewBound, tdtSearch, tdtSearchNear, searchOrg, tdtGeocodePoint, geocodeGov, locateResult, locateCoord, pickAt, setPickMode, runSearch };