# 项目开发技术文档（PROJECT）

## 1. 概述

KML 卫星地图查看器：纯前端静态网页，本地解析 KML/KMZ 并叠加到 Esri / 天地图 / 高德 / 腾讯卫星影像或高德普通地图，勾选 / 全选 / 筛选控制地块显示，可导出当前地块 CSV，点击要素选中后立即查看名称、周长、面积等信息；首尾闭合的线自动按地块处理。Esri 卫星图可叠加天地图中文注记（镇、村、社名与主要地名），天地图卫星图自带影像注记。顶栏搜索框可搜地名或经纬度（自动识别），省 / 市 / 县 / 区 / 旗等行政区名定位到当地人民政府（盟为行政公署），镇 / 乡 / 街道 / 村 / 社区名定位到镇政府、街道办事处、村委会、居委会等机构 POI；「取坐标」开启后点击地图即可读取并复制 WGS84 经纬度；默认面积单位为平方米。清空后地图平滑飞回初始全球视野。提供 Docker / 阿里云 ACR 镜像部署。站点名称默认通用，可通过 `config.js` 的 `siteName` 自定义。版本 v1.1.0。

## 2. 运行环境

| 项 | 要求 |
| --- | --- |
| 浏览器 | Edge / Chrome（推荐；Firefox 亦可用，仅失去 GBK 自动识别） |
| 网络 | 需要联网加载 Esri / 高德卫星瓦片；选用天地图注记、天地图卫星图或搜索地名时还需访问 `t0–t7.tianditu.gov.cn` / `api.tianditu.gov.cn`；选用腾讯卫星图时访问 `p0–p3.map.gtimg.com` 与 `rt0–rt3.map.gtimg.com`；未配置 tk 时普通地名搜索访问 `nominatim.openstreetmap.org` |
| 运行时 | 无（双击 index.html 即用）；可选 Node.js 用于本地预览服务 |

## 3. 模块划分（static/js/app.js）

| 区块 | 职责 |
| --- | --- |
| 全局状态 `state` | 文件集合（Map）、面积单位（默认 `m2`）、底图（esri/tdt/gaode/gaode-vec/qq）、注记来源（tdt/esri/off）、筛选关键字、当前选中记录、取坐标模式 / 搜索标记 / 拾取标记 / 搜索结果 / 拾取点 / 搜索序号 |
| 地图初始化 | Leaflet 地图、初始视野常量 `HOME_VIEW`（`[34,108]` 4 级，清空复位共用）、Esri 影像/注记层、天地图卫星影像/注记层、高德影像/注记层、高德普通地图层、天地图注记层、腾讯影像/注记层（10 层常驻按需增删）、缩放/比例尺控件 |
| GCJ-02 纠偏 | `wgs84ToGcj02`（标准火星坐标算法）、`displayGeom`（各几何类型递归偏移，切底图时重渲染） |
| 工具函数 | 数值格式化（中文千分位）、长度/面积/坐标格式化、toast、加载层、HTML 净化（剥离危险标签/事件属性/表现属性）、`stripHtml` |
| 解析链 | `decodeKml`（编码识别）→ `parseKml`（DOMParser + toGeoJSON）→ `unzipKmz`（JSZip） |
| 记录建模 | `buildRecords`（几何拆分、样式、turf 计算、默认勾选、纯文本备注）、`closedRingOf`（闭合线转面）、`ringLengthM`（周长口径）、`centroidOf`（中心点） |
| 显示规则 | `matchesFilter`（全字段子串匹配）、`recVisible`（勾选/筛选）、`applyVisibility`（统一增删图层）、`applyAllChecked`（全局全选） |
| 渲染 | `createFeatureLayer`（L.geoJSON 图层 + 信息卡，移除点击自动弹卡、点击选中即弹卡）、`rerenderFeatures`（切底图重建并恢复选中/信息卡）、`highlight`、`flyToFeature`（带 maxZoom 封顶）、`detailContent` |
| 选中状态机 | `setSelected`（同色加深覆盖层 + 行高亮，不隐藏其他要素）、`clearSelected`（移除覆盖层、关信息卡）、`ensureHalo` + `darkenHex`（同色压暗覆盖层） |
| 侧栏 | `renderSidebar`（只列面要素，含闭合线：文件分组、筛选后地块行、勾选框、统计、全选框三态）、`sidebarFaces`（当前列表地块）、`syncSideActions`（全选与导出按钮状态） |
| CSV 导出 | `descFields`（备注表格/嵌套表/键值文本拆列）、`buildCsv`（动态列并集、BOM/CRLF/引号转义/公式注入防护）、`exportCsv`（Blob 下载，导出 `recVisible` 面要素） |
| 文件加载 | `handleFiles` / `loadFile`（读文件、解析、入组、定位） |
| 搜索与拾取（v1.1.0） | `parseCoordInput`（经纬度识别）、`gcj02ToWgs84`（反变换）、`orgKind` / `isGovName` / `rankOrg`（镇村与行政区机构词缀、校验与排序）、`viewBound` / `tdtSearch` / `tdtSearchNear` / `searchOrg` / `tdtGeocodePoint` / `geocodeGov` / `geocodeName`（搜索数据源与地理编码兜底）、`drawSearchMarker` / `locateResult` / `locateCoord`（搜索标记与定位）、`drawPickMarker` / `pickAt` / `setPickMode`（取坐标）、`runSearch` / `showResults` / `hideResults`（搜索流程与候选列表）、`refreshAuxMarkers`（底图切换重画）、`copyText`（复制） |
| 事件绑定 | 上传按钮、清空、筛选输入、单位切换、底图切换、注记来源下拉、搜索框回车 / 搜索按钮 / 取坐标按钮、地图点击（取坐标或取消选中）与 Esc 分段处理、拖拽上传（dragenter/over/leave/drop 计数器防闪烁） |

## 4. 数据模型

```js
// 文件记录
{ id, name, group: L.featureGroup, features: [record] }

// 要素记录
{
  name,            // 名称（未命名兜底；MultiGeometry 拆分为「名称（1）」…）
  desc,            // 备注（净化后渲染）
  plainDesc,       // 备注纯文本（供筛选匹配）
  style,           // { stroke, fill, strokeOpacity, fillOpacity, strokeWidth }
  geometry,        // GeoJSON geometry（始终为原始 WGS84 坐标）
  type,            // '点' | '线' | '面'
  areaM2,          // 面积（平方米，仅面）
  perimeterM,      // 周长/长度（米，面与线）
  centroid,        // [经度, 纬度]
  checked,         // 勾选框状态（默认 true，决定是否显示在地图）
  layer,           // L.geoJSON 图层引用（渲染坐标按底图偏移）
  row,             // 侧栏行元素引用（仅面要素有）
  fileGroup, fileId, _halo  // 文件组引用、所属文件 id、选中同色覆盖层引用
}
```

## 5. 关键实现细节

### 5.1 编码识别（decodeKml）

1. 读前 512 字节，正则取 `<?xml ... encoding="..."?>`;
2. 声明非 UTF-8 时优先按声明解码并试解析；
3. 再试 UTF-8，结果含 `\uFFFD`（乱码特征）则视为编码不符；
4. 依次回退 GB18030 → GBK（Chromium 的 TextDecoder 支持）；
5. 全部失败抛出最后错误。

### 5.2 样式还原（pickStyle）

togeojson 会把 KML `<Style>`（aabbggrr 颜色、透明度）转成属性 `stroke`/`fill`（#rrggbb 字符串）与 `stroke-opacity`/`fill-opacity`（0-1）。无样式要素回退到 8 色调色板，按文件序号错开。

### 5.3 渲染与交互

- 每条记录 = 一个 `L.geoJSON`（FeatureGroup），避免手写坐标翻转出错；
- 渲染几何经 `displayGeom()`：高德两类底图与腾讯卫星图时整体偏移到 GCJ-02，Esri / 天地图时原样；计算（面积/周长/中心）始终用原始 WGS84 几何；
- 面填充透明度上限 0.45，悬停时线宽 +2、填充 +0.2，`bringToFront` 防遮挡（选中态跳过悬停高亮）；悬停不弹任何浮层；
- 信息卡（`bindPopup`，半透明深色、带 ×）内容由 `detailContent()` 构建；`bindPopup` 后执行 `layer.off('click', layer._openPopup)` 拆除 Leaflet 自带点击弹卡；
- 点击要素 / 侧栏行 → 选中并立即 `openPopup()`；面要素再调 `centerOnRecord()` 平滑平移到屏幕中央（`flyTo` 外接矩形中心、保持当前 zoom、0.6s），点 / 线不移动；再点同一要素 / 点空白 / Esc / 点 × → `clearSelected()`；
- 选中视觉：`ensureHalo()` 用 `darkenHex(原色, 0.7)` 生成同色加深覆盖层（面=半透明深色填充 0.5–0.7、线=线宽 +2、点=半径 10 圆点），`interactive:false` 不拦截点击，`bringToFront` 置顶；
- 双击侧栏行 → 选中并 `flyToBounds(bounds.pad(0.5), { maxZoom: currentMaxZoom() })` 封顶（Esri / 高德 / 腾讯均 18），点为 flyTo 到 zoom≥15；乡村区域 Esri 19 级为占位图，故上限 18；
- 要素层 `bubblingMouseEvents:false`，地图空白点击与 Esc 触发取消选中；
- `popupclose` 联动取消，但仅当 `map.hasLayer(layer)` 时生效——底图切换重建（旧层移除）触发的 popupclose 不清选中；切换前信息卡已打开则重建后自动重开；
- 面积单位切换只 `setPopupContent()` 原地刷新（打开状态 Leaflet 即时重排），不关卡重开，避免 popupclose 误清选中；
- 清空 → `state.files.forEach(map.removeLayer)`、取消选中、清筛选框后 `flyTo(HOME_VIEW.center, HOME_VIEW.zoom, 0.8s)` 平滑飞回初始全球视野，空状态主题面板重现；底图 / 注记来源 / 面积单位偏好不重置。

### 5.4 显示规则（勾选 + 全选 + 筛选）

- `recVisible(rec) = state.filter ? matchesFilter(rec) : rec.checked`；
- `matchesFilter` 把名称、`plainDesc`、类型、文件名、格式化周长/面积/中心坐标及原始数值拼接为小写串做子串匹配；
- `applyVisibility()` 每次全量遍历：文件组入图后逐要素按可见规则增删；末尾若选中要素已不在图上则 `clearSelected()`；
- 筛选激活时侧栏只列命中地块，统计显示「匹配 N 个地块」；筛选临时覆盖勾选，清空后恢复；
- 全局全选框只作用于 `sidebarFaces()`（当前列表），三态由已勾选行数决定；筛选时点击仅更新 `rec.checked`，地图与导出仍按筛选结果。

### 5.11 搜索定位与坐标拾取（v1.1.0）

- 坐标识别 `parseCoordInput(text)`：规范化全角数字 / 中文标点 / 度分秒符号后，依次识别带经度 / 纬度标识（`经度 … 纬度 …`、`lng:… lat:…`）、N/S/E/W 半球字母（DMS 与十进制）、纯数字两数；顺序规则：有数绝对值 >90 则为经度，否那么仅一个在 73–136 范围内则为经度，否则默认「经度, 纬度」；最后校验经度 ±180、纬度 ±90，非法返回 `null` 并由调用方区分「数字但格式错」与地名；
- 镇村机构：`orgKind(name)` 返回 `{ kind, suffixes }`（镇 / 乡 → `['人民政府','']`；街道 → `['办事处','']`；村 → `['村民委员会','村委会','']`；社区 → `['居民委员会','居委会','']`）；`viewBound()` 取当前视野（≥约 20° 经度 × 15° 纬度时返回 `null` 视为全国）；`tdtSearch(keyword, bound)` 调 `https://api.tianditu.gov.cn/v2/search?postStr=…&type=query&tk=`（`postStr = { keyWord, mapBound, level: 12, queryType: 1, start: 0, count: 10 }`，响应 `pois[].lonlat`、`address`）；`tdtSearchNear()` 先视野内后全国；`rankOrg(list, raw, center)` 评分：名称以机构名结尾 0 / 含机构名 30 / 其他 100，不以去尾镇村名开头 +50，全名正好是「XX人民政府 / 政府 / 行政公署」-20，同名 -10；同级按距 `center` 远近再按接口顺序；有机构名结果时只保留机构名结果；
- 行政区机构：`orgKind(name)` 对省 / 自治区 / 特别行政区 / 市 / 自治州 / 盟 / 县 / 自治县 / 区 / 旗结尾返回 `admin: true` 与 `suffixes`（自治区 / 省 / 市 / 州 / 县 / 区 / 旗 → `['人民政府','']`；盟 → `['行政公署','']`；特别行政区 → `['政府','']`）；`isGovName(raw, name)` 只接受名称正好为 `raw + 人民政府 / 政府 / 行政公署` 的结果，排除近名县市（安吉县 → 吉县人民政府）与驻外办事处；`searchOrg()` 对行政区先查当前视野、无校验通过结果再查全国；POI 未命中时 `geocodeGov()` 调 `https://api.tianditu.gov.cn/geocoder?ds={"keyWord":…}&tk=`：先查「名称 + 政府后缀」，仅 `level === '兴趣点'` 时采用真实机构坐标，否则退回 `keyWord = 名称` 的行政区划中心点（通常即政府驻地，卡片注明「行政区划中心点」）；仍无结果时按普通地名继续搜索；
- 普通地名：`TIANDITU_TK` 存在先 `tdtSearchNear(raw)`（同名完全匹配优先），无结果或未配置时 `geocodeName(raw)`（Nominatim，带署名）；无 tk 且为机构名时提示需配置 tk；
- 定位与标记：`locateResult(r)` / `locateCoord(c)` 写 `state.searchResult = { lng, lat, fit, name, rows, note }`（WGS84）；`drawSearchMarker(fly)` 在 `displayLatLng()` 坐标放蓝色圆点标记，`bindPopup(makeAuxCard, auxPopupOpts()).openPopup()`，`flyTo(centerForVisibleMap(pos), 16)`（bbox 范围大时 `flyToBounds`、`maxZoom ≤ 15`）；`showResults()` 列前 5 条候选；
- 取坐标：`setPickMode(on)` 切换按钮高亮、`body.picking` 十字光标；地图 click 在拾取模式走 `pickAt(latlng)`：高德 / 腾讯底图用 `gcj02ToWgs84()` 反算 WGS84，写 `state.pickPoint`；`drawPickMarker()` 在 `displayLatLng()` 处放红色圆点标记 + 卡片（经度 / 纬度 / 坐标系 / 底图说明 / 复制按钮 `copyText`）；
- 交互与清理：地图 click 非拾取模式只 `hideResults()` + `clearSelected()`；Esc 依次关候选列表 → 退出取坐标 → 清拾取标记 → 清搜索标记 → 取消地块选中；底图切换 `refreshAuxMarkers()`；清空移除两种标记并退出取坐标；
- 默认单位：`state.unit` 默认 `m2`，`fmtArea` 默认分支为平方米，CSV `面积(当前单位)` 随之变为平方米。

### 5.10 CSV 导出

- 范围：`exportableFaces()` 即 `sidebarFaces().filter(recVisible)`；筛选激活时导出全部匹配行，否则导出已勾选行；
- 固定列：文件名、名称、类型、周长(米)、面积(平方米)、面积(当前单位)、面积单位、中心经度、中心纬度、备注（备注 = 表格外的自由文本）；
- 备注拆列：`descFields(desc)` 优先按表格取键值，无表格再按文本解析——
  - HTML 表格：遍历全部 `<table>`（含嵌套）；单元格里再套表格的包装行不拍平文本，由内层表格逐行按「首格=列名、其余格合并为值」取键值（值单元格为空时保留空值）；外层单格且为数字编号的行记为「序号」；单格行以 ASCII 键开头时按「键 值 / 空键」拆，普通文字留作备注；一行多格呈「键 值 键 值」交替时按对拆列，首格非键视为序号；
  - 空格分隔文本（无表格时）：形如「序号 FID 8 BH … XZQMC 示例县 …」，首段数字编号作为「序号」列，其余按「键 值」扫描；连续两个 ASCII 键视为前一个键值为空；`<空>`/`空`/`NULL`/`null`/`None`/`-` 输出空单元格；行首「键：值」也识别；
  - 序号只认数字型编号（`^[0-9][0-9A-Za-z_-]{2,}$`），避免「单格行」等文字被误当序号；表格字段单个也成列，文本键值至少识别出 2 个字段才拆（否则整段留「备注」）；同一要素内重复列名以「；」合并；动态列取导出范围内标签并集、按首次出现顺序排在固定列之后，缺字段输出空串；标签与固定列重名时该表格列加 `(表)` 后缀（`while` 去重）；
- 数值口径：面积与周长 2 位小数；面积(当前单位)按 1 亩 = 666.6667 m²、1 公顷 = 1e4 m²、1 km² = 1e6 m² 换算；中心坐标为 WGS84 原始值的经度/纬度，6 位小数；
- 文件格式：`\ufeff` BOM + CRLF，所有字段加双引号并转义内部引号；备注与单元格空白压成单空格；
- 安全：文本字段与动态列名以 `= + - @` 开头时前置 `'`，避免 Excel 公式注入；下载用 Blob + 临时 `<a download>`，不发起网络请求；
- 文件名 `kml_plots_YYYYMMDD_HHmm.csv`（本地时间）；无可导出地块时按钮禁用。

### 5.5 周长口径

面只算外边界环（地块惯例）；多面为各面外边界之和；不闭合环自动闭合后计算。

### 5.6 GCJ-02 偏移（wgs84ToGcj02）

标准算法：a=6378245.0、ee=0.00669342162296594323、transformLat/transformLng 多项式。仅对中国范围（经度 72.004–137.8347、纬度 0.8293–55.8271）内的坐标偏移；高度维保留。北京地区偏移量约 0.006°（数百米），不做纠偏在高德 / 腾讯底图上要素会明显错位。

### 5.7 闭合线按面处理（closedRingOf）

- 判定条件：几何为 `LineString`、点数 ≥ 4、首尾点 `turf.distance` ≤ 1 米；
- 转换：`{ type:'Polygon', coordinates:[原坐标数组] }`，原始坐标不变，仅类型升级；
- 派生：记录 `type='面'`，计算 `areaM2`/`perimeterM`/`centroid`，`recStyle` 用线色作 25% 透明填充；侧栏行、勾选、筛选、选中覆盖层均按面工作；
- 反例：首尾未闭合的线仍为 `type='线'`，只渲染不入侧栏。

### 5.8 天地图注记层（tdtLabels）

- 地址：`https://t{0-7}.tianditu.gov.cn/cva_w/wmts?...TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=...`，`subdomains: ['0'..'7']`；
- 创建条件：`TIANDITU_TK` 非空才创建 `tdtLabels`，否则为 `null`，下拉中「天地图注记」禁用并在 `state.labels='tdt'` 时回退 `'esri'`；
- tk 来源：`window.KML_CONFIG.tiandituTk`（项目根目录 `config.js`，不入库；`config.example.js` 为模板；Docker 构建时由 Actions Secret / 本地脚本注入），未定义视为空；可选 `window.KML_CONFIG.siteName` 前置到页面标题与品牌，留空显示通用「卫星图」；
- `applyTiles()` 规则：Esri 底图下 `state.labels==='tdt'` 用天地图注记、`'esri'` 用 Esri 注记、`'off'` 无注记；高德底图始终用高德自带注记；
- `maxZoom: 18`、不设 `maxNativeZoom`：注记按天地图原生层级显示，18 级字号与低级一致、不放大（乡村 18 级仅有零星 POI，属数据限制）；
- 坐标系：CGCS2000（≈WGS84），直接叠在 Esri 影像上无偏移；空瓦片（213B 透明 PNG）属正常，不报错。

### 5.9 腾讯卫星图（qq）

- 影像：`https://p{0-3}.map.gtimg.com/sateTiles/{z}/{x16}/{yt16}/{x}_{yt}.jpg`，`yt = 2^z−1−y` 为 TMS 行号，`x16/yt16` 为 16 格分组；标准 `{x}/{y}` 模板无法表达，故 `QQBase = L.TileLayer.extend({ getTileUrl })` 自定义；
- 注记：`https://rt{0-3}.map.gtimg.com/tile?z={z}&x={x}&y={y}&type=vector&styleid=3&version=376`，`tms: true` 翻转 y；实际返回 256×256 透明 PNG（Content-Type 为 `application/octet-stream`，浏览器按图片解码）；
- 坐标系：GCJ-02，`isGcjBasemap()` 含 `qq`，渲染前 `displayGeom()` 偏移；计算仍用 WGS84；
- 缩放：`QQ_MAX_ZOOM=18`，19 级起影像为约 1.2KB 占位图、注记 169B 空图；
- 注记开关：`state.labels === 'off'` 时隐藏腾讯注记，其余两档对腾讯底图均显示腾讯自带注记；
- 覆盖：仅中国境内；无 tk / Referer 校验；首次瓦片失败弹一次提示。

## 6. 构建与发布

无前端构建。发布即分发静态目录；版本号需同步 `index.html`（title、署名）与文档。打包/发布动作须经用户确认后执行。

Docker / ACR：

- `deploy/Dockerfile`：`nginx:1.27-alpine`，COPY `index.html`、`config.js` 与 `static/`，带 HEALTHCHECK，暴露 80；
- `deploy/nginx.conf`：`index.html`、`config.js` 与 `static/js|css` 不缓存（升级镜像立即生效），`static/libs/` 30 天 immutable，开启 gzip；
- `.github/workflows/acr.yml`：推送 `v*` 标签自动构建并推送 ACR；显式关闭 `provenance`/`sbom`（ACR 不接受 buildx 默认证明清单）；
- `deploy/docker-compose.yml`：镜像由 `KML_IMAGE` 指定（默认 ACR 占位地址），端口 `KML_PORT`（默认 8080→80），`restart: unless-stopped`；
- `deploy/docker-compose.1panel.yml`：1Panel 编排专用，固定镜像地址与端口，内置健康检查与日志轮转，可选挂载 `config.js`；
- `deploy/build.ps1|sh`、`push-acr.ps1|sh`：参数化 Registry / Namespace / Repo / Tag，默认 `registry.cn-hangzhou.aliyuncs.com`；
- 根目录 `.dockerignore` 排除文档、测试、脚本与部署脚本，构建上下文最小化；
- 完整流程见 `doc/DEPLOY.md` 方式四；1Panel 面板部署见方式五。

## 7. 代码规范

- 注释与文档一律中文；无第三方构建链；
- 用户数据入 DOM 一律 `textContent`，唯一 innerHTML 入口经过 `sanitizeHtml`；
- 常量集中（调色板、数字格式器、瓦片 URL、缩放上限、单位换算）。

## 8. 测试

见 `doc/TEST.md`（用例、实测结果、已知限制）；样例与预期值生成脚本 `test/make_samples.mjs`。
