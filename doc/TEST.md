# 测试文档（TEST）

## 测试环境

- 平台：Windows 10（x64）
- 浏览器：Edge（Chromium，Qoder 内置浏览器自动化实测）；v1.0.4 起截图改用本机 Chrome（`--headless=new` + CDP `Page.captureScreenshot`，因内置浏览器窗口隐藏无法取帧）
- 服务：`node scripts/serve.js` @ http://127.0.0.1:8000
- 日期：2026-12-24，版本 v1.1.0（v1.0.1–v1.0.12 用例保留为回归历史；v1.0.13 用例 82 覆盖天地图卫星；v1.0.14 用例 83 覆盖腾讯卫星；v1.0.15 用例 85 覆盖全局全选、CSV 导出与图标移除；v1.0.16 用例 87–90 覆盖 CSV 备注拆列与 Actions 实跑；v1.1.0 用例 91–93 覆盖搜索定位、点击取坐标与默认单位平方米，用例 94 覆盖 v1.1.0 Actions 实跑，用例 95 覆盖 WSL 本地打包与 ACR 推送）

> 说明：用例 1–44 是 v1.0.1 / v1.0.2 的历史记录；「白色光晕」「悬停提示层」「选中隐藏其他要素」「Esri 19 级封顶」「悬停 3 秒出卡」等行为已在 v1.0.3 变更；v1.0.3 用例 45–58 仍适用。v1.0.4 新增的注记来源改为三档下拉（原「地名标注」复选框，见用例 25 已废止）。v1.0.7 新增清空复位用例 71–72；v1.0.9 天地图 tk 改为本地 `config.js` 外置，用例 74 覆盖有/无配置两种情况；v1.0.14 底图下拉第五项为腾讯卫星图，注记来源对腾讯 / 天地图 / 高德底图仅「不显示」生效。

## 用例与实测结果

| # | 用例 | 预期 | 实测结果 | 结论 |
| --- | --- | --- | --- | --- |
| 1 | 打开页面初始状态 | 卫星底图 + 首页主题面板 + 清空禁用 | 界面完整，署名「v1.0.2 by Mr lin」显示；底图/单位下拉在顶栏，侧栏隐藏 | 通过 |
| 2 | 上传 sample.kml（5 要素：面/点/线/多几何×2） | 全部解析入列，数值与 turf 预期一致 | 5 个要素；地块A 面积 2,375.82 公顷、周长 19.65 公里；长安街段 4.69 公里 | 通过 |
| 3 | 悬停提示层 | 悬停要素显示半透明详情，移开自动消失 | 地块A 提示层含类型/周长/面积/中心/备注，背景 rgba(18,24,34,0.82)、无箭头、mouseout 后 350ms 消失 | 通过 |
| 4 | 选中要素（点击） | 只显示该要素 + 白色光晕 + 信息卡 + 侧栏行高亮 | 选中地块A：其余 4 要素全部隐藏、光晕层存在、信息卡开启、行 active；真实 DOM 点击（SVG path 上 mousedown/up/click）同样生效 | 通过 |
| 5 | 取消选中：再点同一要素 | 取消并恢复全部显示 | 再次点击后 selected=null，全部要素回到地图 | 通过 |
| 6 | 取消选中：点地图空白 | 同上 | 地图容器空白处真实点击后取消并恢复（要素层 bubblingMouseEvents:false 不误触） | 通过 |
| 7 | 取消选中：Esc | 同上 | keydown Escape 后取消并恢复 | 通过 |
| 8 | 取消选中：信息卡 × | 同上 | closePopup 触发 popupclose 联动取消并恢复 | 通过 |
| 9 | 选中互斥切换 | 点 A 再点 B，只剩 B 选中 | 开发区（1）选中时地块A 等其余全部隐藏，光晕在 B 上 | 通过 |
| 10 | 切换底图：Esri ↔ 高德 | 瓦片源切换、坐标纠偏、选中保持 | 高德下 127 个 style=6 + 115 个 style=8 瓦片请求；切 Esri 后瓦片源切换；选中地块A 跨切换保持（光晕/信息卡/其余隐藏均在） | 通过 |
| 11 | GCJ-02 纠偏数值 | 高德下天安门点偏移约 0.006° | 渲染坐标 [116.40371356979992, 39.910127493782966] 与算法预期逐位相等；切回 Esri 还原 [116.39747, 39.908724] | 通过 |
| 12 | 底图选择记忆 | 刷新后保持上次底图 | localStorage kmlBasemap 持久化，重载后下拉框与渲染一致 | 通过 |
| 13 | 双击定位 + 缩放封顶（高德） | 飞至微小地块，zoom ≤ 18 | 从 zoom 15 双击「微小地块」行，moveend 时 zoom=18（fitBounds 本需约 21 级被钳制） | 通过 |
| 14 | 双击定位 + 缩放封顶（Esri） | zoom ≤ 19 | 同场景切 Esri 后 zoom=19，截图确认 19 级瓦片正常渲染（20 米比例尺），无空白 | 通过 |
| 15 | 单击侧栏行 | 仅选中，不缩放 | zoom 保持 11 不变，选中态切换 | 通过 |
| 16 | 侧栏只列地块 | 只列面要素、仅名称 | sample.kml 只列 3 行（地块A/开发区（1）/开发区（2）），点、线不在列；统计「3 个地块」 | 通过 |
| 17 | 无地块文件进列表 | 只有点/线的文件不显示侧栏条目 | 闭合线示例.kmz（1 个线要素）加载后侧栏不出现其分组 | 通过 |
| 18 | 单位切换刷新信息卡 | 选中态下切单位即时刷新 | 23.76 平方公里 → 2,375.82 公顷（信息卡打开状态即时更新），localStorage 同步 | 通过 |
| 19 | KMZ 解压（sample.kmz，内嵌 doc.kml） | 自动解压并读取 | 上海三角地块 1,059.52 公顷、14.84 公里；外滩点正常 | 通过 |
| 20 | KML 样式还原 | 红/绿样式按 KML 定义渲染 | 地块A 红色、开发区绿色；无样式 KMZ 走调色板（蓝） | 通过 |
| 21 | 备注 HTML 渲染与 XSS 拦截 | 表格正常显示；script/onerror/img 被移除 | 开发区表格文字完整；`window.__xss1/2` 未定义；信息卡内无 script、无 img | 通过 |
| 22 | GBK 编码 KML（sample_gbk.kml） | 中文名正确解码 | 名称「地块B」显示正确，面积 760.54 公顷 | 通过 |
| 23 | 文件显隐（眼睛） | 图层从地图移除/恢复 | 隐藏后该文件全部要素离图（`.every(!hasLayer)` 为真），恢复后回图 | 通过 |
| 24 | 移除文件 / 清空 | 回到空状态 | 移除后 files 减一；清空后 files=0、上传卡片重现、统计「0 个地块」 | 通过 |
| 25 | 地名标注开关 | 注记层随开关增删 | v1.0.2–v1.0.3 为「地名标注」复选框，当时实测通过；v1.0.4 改为「注记来源」三档下拉（见 #59） | 已废止 |
| 26 | 错误文件拦截 | 非 KML/KMZ 忽略；坏 XML 报错 | bad.txt 被忽略；fake.kml 提示「解析失败：XML 解析失败」 | 通过 |
| 27 | 界面视觉 | 截图核对布局/配色/署名 | 三张当时截图（shot_05/06/07）逐一核对；shot_06/07 随 v1.0.3 改造已删除，shot_05 已重拍 | 通过 |
| 28 | 默认底图（清空 localStorage 后刷新） | 默认 Esri 卫星图 | `state.basemap='esri'`、下拉框显示「Esri 卫星图」、瓦片请求为 arcgisonline | 通过 |
| 29 | 首页主题 | 半透明主题面板 + 署名，无选择文件按钮 | 标题「卫星图 KML 定位查询」、副标题操作提示、署名「v1.0.2 by Mr lin」；`rgba(255,255,255,0.45)` + `blur(6px)`、`pointer-events:none`；`#btn-browse` 不存在；右下角署名 v1.0.2 | 通过 |
| 30 | 默认全部勾选 | 上传后所有地块勾选且全部要素上图 | sample.kml：3 行复选框均勾选，5/5 要素在图上（3 面 + 1 点 + 1 线） | 通过 |
| 31 | 勾选显隐 | 取消勾选隐藏、重勾显示 | 取消「地块A」勾选后其图层离图，重勾后回图 | 通过 |
| 32 | 筛选：名称 | 只列匹配地块并显示在图上 | 输入「开发区」→ 侧栏 2 行、地图只剩开发区（1）（2），统计「匹配 2 个地块」 | 通过 |
| 33 | 筛选：仅点/线匹配 | 地表显示匹配要素，侧栏无行 | 输入「天安门」→ 地图只显示天安门点，侧栏 0 行、统计「匹配 0 个地块」 | 通过 |
| 34 | 筛选：周长/坐标/备注 | 任意格式化信息与原始数值均可匹配 | 「19.65」→ 地块A（周长 19.65 公里）；「39.925」→ 地块A（中心纬度）；「测试矩形」→ 地块A（备注） | 通过 |
| 35 | 清空筛选恢复勾选 | 恢复勾选显示状态 | 清空筛选后 5 个要素全部回图，3 行勾选状态与之前一致 | 通过 |
| 36 | 筛选排除选中要素 | 自动取消选中 | 选中地块A 后输入不匹配关键字 → 图层离图且 selected=null；清空筛选后图层回图 | 通过 |
| 37 | （v1.0.2 历史）选中后悬停 3 秒出信息卡 | 选中即高亮、无信息卡；停留 3 秒出卡并保持 | 当时实测通过；v1.0.3 已改为点击即弹卡，此机制整体移除（见 #45） | 已废弃 |
| 38 | （v1.0.2 历史）行点击 / 双击选中 3 秒出卡 | 同上 | 当时实测通过；v1.0.3 起点击/双击立即弹卡 | 已废弃 |
| 39 | 高德普通地图（webrd） | 矢量地图 + 注记、GCJ 纠偏、选中保持 | webrd 瓦片 20 个加载；天安门渲染坐标 [116.40371356979992, 39.910127493782966] 与 `wgs84ToGcj02(116.39747, 39.908724)` 逐位相等；跨 esri→gaode-vec→esri→gaode-vec 三次切换，选中/光晕/行高亮均保持 | 通过 |
| 40 | 勾选状态跨底图保持 | 未勾选地块切换底图后仍不显示 | 取消地块A 勾选后切底图，`checked=false` 且图层不在图上 | 通过 |
| 41 | 取消选中全路径（回归） | 同 v1.0.1 四种方式 | 再点同一要素、地图空白点击、Esc、信息卡 × 均取消并关卡、移光晕；取消勾选选中要素也自动取消 | 通过 |
| 42 | 单位切换刷新信息卡（含筛选态） | 即时刷新、localStorage 同步 | 筛选激活时选中开发区（1），切「亩」后信息卡变为 17,831.62 亩，行与统计保持；`kmlUnit=mu` | 通过 |
| 43 | 回归：KMZ / GBK / 显隐 / 标注 / 清空 | 同 v1.0.1 | sample.kmz 上海三角地块 1,059.52 公顷；sample_gbk.kml 地块B 760.54 公顷；眼睛显隐正常；标注开关正常；清空后 files=0、筛选框清空、上传主题重现；`window.__xss1/2` 未定义 | 通过 |
| 44 | 界面视觉（v1.0.2） | 截图核对首页/筛选/出卡/普通地图 | 当时四张截图（shot_08–11）逐一核对；shot_10 随 v1.0.3 改造已删除，shot_08 已按 v1.0.3 重拍 | 通过 |
| 45 | 点击要素即选中 + 立即弹卡（v1.0.3） | 单击选中、信息卡立即出现、行高亮、无白边 | 点击「地块A（矩形）」：`state.selected` 立即为该记录，`isPopupOpen()` 为 true，同色覆盖层存在，侧栏行含 selected 类；信息卡内容为周长 19.65 公里 / 面积 35,637.24 亩 | 通过 |
| 46 | 悬停不再显示任何浮层 | 悬停只高亮，无 tooltip、无 popup | 对地块 A 触发 mouseover 300ms 后：`.leaflet-tooltip` 数量 0、`isPopupOpen()` false | 通过 |
| 47 | 选中同色加深、无白色描边 | 覆盖层为原色压暗、无 #ffffff | 选中地块 A：原线色 #e60000 → 覆盖层 `color`/`fillColor` = #a10000，`weight` 5（原 3 + 2），填充 0.58，无白色描边 | 通过 |
| 48 | 信息卡避让左侧栏（v1.0.3） | 卡片不被半透明侧栏遮挡 | 当时选中开发区（1）后信息卡 `getBoundingClientRect().left = 330`（侧栏右缘 312px）；v1.0.6 起点击地块会先居中，卡片随地块居中显示（见 #69/#70） | 通过 |
| 49 | 面积单位切换原地刷新（v1.0.3） | 信息卡保持打开、内容即时更新、选中不丢失、无异常 | 亩 → 平方米：selected 仍为地块 A，popup 打开，内容文本变化；`window.onerror` 无记录 | 通过 |
| 50 | 切底图选中 + 信息卡保持（v1.0.3） | 切换后选中、覆盖层、信息卡均恢复 | Esri → 高德卫星 → Esri：每次切换后 selected=地块A、halo 存在、popup 打开 | 通过 |
| 51 | 取消选中全路径（v1.0.3） | 再点同一要素 / 空白 / Esc / × 均取消 | 四种方式均使 selected=null、覆盖层移除、popup 关闭；地图空白点击走 `map.on('click')`，不误触要素 | 通过 |
| 52 | 闭合线按面（闭合线示例.kmz） | 侧栏出现 1 个地块、面类型、有面积周长、可勾选筛选 | 单 Placemark「示例边界」：类型面、面积 226.51 公顷、周长 7.18 公里，入侧栏默认勾选并填充（线色 25% 透明）；点击选中/信息卡正常 | 通过 |
| 53 | 非闭合线不入栏 | 长安街段只上图、无侧栏行 | sample.kml 的「长安街段:线」`row = null`，地图正常渲染 | 通过 |
| 54 | 多文件组合回归（v1.0.3） | 两文件 8 要素、4 个地块行 | sample.kml + sample_tiny.kml：5 要素（3 面/1 点/1 线）+ 1 微小地块；侧栏 4 行；类型标注正确 | 通过 |
| 55 | 筛选回归（v1.0.3） | 只列/只显示匹配项 | 输入「19.65」：侧栏仅地块A、地图仅地块A（点/线/其余面均隐藏）；清空后恢复 | 通过 |
| 56 | Esri 缩放封顶 18（v1.0.3） | 定位不超过 18，18 级为真实影像 | `getBoundsZoom(bounds, false, 18) = 18`；实取乡村 19 级瓦片仅 2.5KB「Map data not yet available」占位图，18 级 13–15KB 真实影像；高德卫星 18 级正常 | 通过 |
| 57 | 备注区紧凑化（v1.0.3） | 表格无彩色底/白框、留白紧凑 | 注入含 bgcolor/style/width 的表格备注：渲染后标签无这些属性，td 背景透明、文字继承、`padding: 2px 6px`、1px 半透明底边；截图中「开发区说明」表格紧凑无底色 | 通过 |
| 58 | 界面视觉（v1.0.3） | 截图核对首页/信息卡/高德选中态 | shot_08（首页 v1.0.3 署名）、shot_12（同色加深 + 紧凑信息卡 + 卡避让侧栏）、shot_05（高德卫星选中态重拍）逐一核对，均符合设计 | 通过 |
| 59 | 注记来源下拉（v1.0.4） | 三档可选，默认天地图，attribution 显示天地图 | 顶栏出现「注记来源」下拉（天地图注记 / Esri 注记 / 不显示），默认选中「天地图注记」；attribution 显示「注记 © 天地图」；选择写入 `kmlLabels` | 通过 |
| 60 | 天地图注记加载（z16，通用乡村区域） | 注记瓦片加载成功、请求为 16 级 | 页面 8/8 天地图瓦片 `naturalWidth>0`，URL 均为 `t{0-7}.tianditu.gov.cn/cva_w/wmts ... TILEMATRIX=16`；影像与注记同框，村镇名与 POI 正常显示 | 通过 |
| 61 | 18 级注记按原生层级（v1.0.5） | 18 级请求 TILEMATRIX=18、字号与 17 级一致 | 地图 zoom=18 时注记瓦片全部为 `TILEMATRIX=18`、渲染尺寸 256px（原生）；无头 Chrome 实拍：注记 28/28 加载，乡村仅 3 个原生小号 POI 图标，无 2 倍放大文字。对照：17 级约 7/25 瓦片有内容、18 级仅零星 POI（数据限制）。v1.0.4 曾用 17 级放大沿用，v1.0.5 按用户要求取消 | 通过 |
| 62 | 注记三档切换 | 天地图 / Esri / 不显示 分别对应瓦片层 | tdt：仅天地图瓦片 8 张、无 Esri 注记；esri：仅 Esri 注记 8 张、无天地图；off：两者皆无（0 张）；切回 tdt 恢复 | 通过 |
| 63 | 高德底图不使用天地图注记 | 高德卫星 / 普通地图用自带注记 | 切高德卫星：高德注记瓦片 12 张、天地图 0 张；切回 Esri：天地图注记恢复 | 通过 |
| 64 | 天地图注记与 Esri 影像对齐 | 村镇名落在对应聚落上、无 300–500 米偏移 | 截图 shot_13（z16 通用样例区域）：村名与 POI 落在对应居民点/院落；瓦片级合成核对（Esri 影像 + cva 注记）同样贴合。天地图 CGCS2000≈WGS84，无偏移 | 通过 |
| 65 | file:// 双击打开时注记可用 | 无 Referer 场景 tk 仍放行 | 无头 Chrome 打开 `file:///E:/app/kml/index.html`：8/8 天地图瓦片加载成功；curl 对照：无 Referer、`Referer: null`、`file://` 均返回 200 | 通过 |
| 66 | 选中 / 信息卡回归（v1.0.4–v1.0.5） | 加载 KMZ、点击行出卡、放大 18 级保持 | 注入 sample.kmz：侧栏 1 个地块、首页主题隐藏；点击行后信息卡打开（面积 1,059.52 公顷等）；放大至 18 级 popup 仍打开、注记按原生 18 级加载 | 通过 |
| 67 | 界面视觉（v1.0.4–v1.0.5） | 截图核对注记叠加效果 | shot_13_tdt_labels.png（1440×900，Esri 影像 + 天地图注记 + 注记来源下拉）核对：注记清晰可读、与影像同位、顶栏布局正常 | 通过 |
| 68 | 注记字号不放大（v1.0.5） | 任何缩放级别注记字号保持不变 | 无头 Chrome 1440×900、通用乡村区域 z18：注记瓦片 28/28 为 18 级、Esri 影像 28/28；截图中仅原生尺寸 POI 图标（约 11px），无放大文字；z16 注记字号与 z18 一致 | 通过 |
| 69 | 点击侧栏地块自动居中（v1.0.6） | 地块外接矩形中心落到屏幕中央、缩放不变 | 无头 Chrome 实测 sample.kml：zoom 13 点击「地块A（矩形）」行，1.5s 后地图中心与 `layer.getBounds().getCenter()` 误差 0，zoom 保持 13，信息卡打开、行高亮；截图中红色地块中心位于 (≈720, ≈470)，即屏幕中央 | 通过 |
| 70 | 点击地图地块居中 / 点线不移动（v1.0.6） | 面居中、点线不移动 | 对地块 A 的 SVG path 派发真实 click：中心误差 4.1e-5°（popup 自动避让后的米级微调）、信息卡打开；天安门点与长安街段点击后地图中心位移 0，仅弹卡选中 | 通过 |
| 71 | 清空回初始视野（v1.0.7） | 清空后飞回初始全球视野、首页面板重现 | 无头 Chrome 1440×900：加载示例地块，视图移至 `[35.70, 103.25]` 12 级后点「清空」，1.8s 后 center=`[34, 108]`、zoom=4、files=0、selected=null、筛选框空、信息卡关闭、侧栏隐藏、上传首页显示、「清空」禁用；截图与首页一致 | 通过 |
| 72 | 清空保留偏好（v1.0.7） | 底图 / 注记 / 单位不变 | 清空前为 Esri 卫星 + 天地图注记 + 公顷，清空后 `labels=tdt`、`unit=ha`、`basemap=esri`，天地图注记仍在地图上；`window.__errs` 无记录 | 通过 |
| 73 | Docker 部署文件（v1.0.8） | 文件齐全、COPY 路径存在、脚本可用 | 静态核对：`deploy/` 下 Dockerfile、nginx.conf、docker-compose.yml、build/push 两套脚本齐全；Dockerfile COPY 的 `index.html` 与 `static/` 均存在；`.dockerignore` 未排除 `deploy/nginx.conf`；PowerShell 脚本纯 ASCII；compose 端口/健康检查/重启策略配置正确。**镜像构建与容器运行未验证（本机无 Docker）** | 静态通过 |
| 74 | tk 外置 config.js（v1.0.9） | 有配置启用天地图注记；缺配置回退 Esri 且不影响使用 | 无头 Chrome：有 `config.js` 时 `KML_CONFIG` 为对象、tk 长度 32、注记下拉可用、默认 `tdt`、70 张瓦片中 35 张来自 tianditu；移除 `config.js` 后 `KML_CONFIG` 为 undefined、「天地图注记」禁用、`labels=esri`、天地图瓦片 0 张；仍能加载 sample.kml（1 文件 3 个地块），`window.__errs` 为空 | 通过 |
| 75 | GitHub Actions 工作流静态核对（v1.0.9） | 触发条件、Secret 引用、构建路径正确 | 静态核对 `.github/workflows/acr.yml`：`v*` 标签与 workflow_dispatch 触发；用 `secrets.TIANDITU_TK` 生成 `config.js`；镜像名来自 `secrets.ACR_REGISTRY/ACR_NAMESPACE`；`build-push-action` context `.`、file `deploy/Dockerfile`、push=true、标签为 tag + latest。首轮实跑（run #1/#2）因未配 Secrets、ACR 拒绝 buildx 默认 provenance 而失败，v1.0.10 已关闭 `provenance`/`sbom` 修复 | 静态通过 |
| 76 | GitHub Actions 实跑推 ACR（v1.0.10） | workflow 成功构建并推送镜像，镜像内含注入的 config.js | 推送 tag v1.0.10 触发 run 45402313832，结论 success；ACR `mylxnet/kml-viewer` 由首次推送自动创建，标签为 `latest`、`v1.0.10`；manifest 为 OCI image manifest（非 index，provenance 已关闭）；下载镜像层核对：`/usr/share/nginx/html/config.js` 含 `window.KML_CONFIG`、tk 长度 32 且与本地 `config.js` 一致；`index.html` 标题与署名均为 v1.0.10（该旧仓库运行记录已随 v1.0.11 仓库重建移除） | 通过 |
| 77 | 站点名脱敏与 siteName（v1.0.11） | 无配置时标题通用；配置 siteName 后前缀生效；文档截图不含地域名 | 无头 Chrome 1440×900：无 `siteName` 时 title「卫星图 KML 定位查询 v1.0.11」、brand「卫星图」、hero「卫星图 KML 定位查询」；临时写入 `siteName:'示例镇'` 后 title「示例镇卫星图 KML 定位查询 v1.0.11」、brand「示例镇卫星图」、hero「示例镇卫星图 KML 定位查询」；7 张文档截图均改用 `sample.kml`/`sample.kmz` 通用样例，顶栏与信息卡无地域名，`Runtime.exceptionThrown` 0 条 | 通过 |
| 78 | 重建仓库后 Actions 实跑（v1.0.11） | 新仓库为空时推送 main + tag，workflow 成功并产出 v1.0.11/latest | 2026-11-24 旧仓库删除后同名重建，写入 5 个 Secrets；推送 tag v1.0.11（commit 204ec8f）触发 run 45405215908，结论 success | 通过 |
| 79 | ACR 镜像重建与脱敏核验（v1.0.11） | 删除旧 ACR 仓库后重跑，镜像只剩脱敏版本且层内无地名 | registry 接口不支持整仓删除（DELETE 返回 401/404，仅授予 pull），由用户在 ACR 控制台删除 `mylxnet/kml-viewer`；重跑 run 45405215908（attempt 2）结论 success，ACR 自动重建仓库，标签列表仅 `latest`、`v1.0.11`，两者 manifest 均 200；逐层解压扫描：`v1.0.10` 曾有两层含真实站点名，重建后两层均 `siteName=false` 且版本为 v1.0.11 | 通过 |
| 80 | 手机端布局与信息卡避让（v1.0.12） | ≤768px 工具栏两行、侧栏底部抽屉、信息卡不越界、桌面样式不变 | 无头 Chrome 移动仿真 390×844（DPR1 + touch）：toolbar 92px、下拉组 370×32、sidebar 374×354（42dvh）、地块行 42px、筛选框 16px、`scrollWidth=390` 无横向溢出；加载 sample.kml 后点头行，信息卡 rect（left 97 / top 100 / right 292 / bottom 253）在视口内且位于工具栏下方、抽屉上方，地块中心 y=266 落在可见区；360×640 下 `scrollWidth=360`、sidebar 344×269；切回 1440×900：toolbar 56、sidebar 300、筛选 13px，均无溢出；`Runtime.exceptionThrown` 0 条 | 通过 |
| 81 | v1.0.12 Actions 实跑与 ACR 推送 | 推送 tag 后构建成功，产出 v1.0.12 与 latest | 推送 commit b625dc7 与 tag v1.0.12，触发 run 45415825844，结论 success；日志中 build-push 步骤推送 `kml-viewer:v1.0.12` 与 `kml-viewer:latest`，同一 digest `sha256:08f2b673453164ccbed81c58cfa3c94fe2bcdc385cb8777473dfd070d9b3e5d0`，镜像标签 `org.opencontainers.image.version=v1.0.12` | 通过 |
| 82 | 天地图卫星图接入（v1.0.13） | 新增第四底图、WGS84 免纠偏、18 级封顶、注记开关、无 tk 回退 | 无头 Chrome 1440×900：底图下拉四项 `esri/tdt/gaode/gaode-vec`；切到 tdt 后 `img_w` 与 `cia_w` 请求均 200（各 300+ 次，失败 0），`displayGeom([116.391213,39.90727])` 原样返回，切 gaode 时为 `116.397454,39.908671`（说明 tdt 未误做 GCJ 偏移）；`cia_w` 图层数：开=1、选「不显示注记」=0、再开=1；`localStorage.kmlBasemap=tdt` 记住选择；无 tk 副本中该项 `disabled`、选中值回退 `esri`；手机 390 宽 `scrollWidth=390` 无溢出；`Runtime.exceptionThrown` 0。瓦片实测：z18 影像 18.4KB 真实图，z19/z20 均 4.7KB 占位图（提示「此级别下，该区域无影像」），cia 19/20 为 213B 空图 | 通过 |
| 83 | 腾讯卫星图接入（v1.0.14） | 新增第五底图、GCJ-02 纠偏、注记开关、18 级封顶、无需密钥 | 无头 Chrome 1440×900（通用 config，无站点名）：底图下拉五项 `esri/tdt/gaode/gaode-vec/qq`；切 qq 后腾讯影像 / 注记图层各 1，`displayGeom({type:'Point',coordinates:[116.391213,39.90727]})` 返回 `[116.397454,39.908671]`，与 `wgs84ToGcj02` 逐位一致，切回 Esri 返回原坐标；z18 下 sat 35 张、label 35 张请求均 200，全程 sat 240 / label 233 张全 200，458 条 `ERR_ABORTED` 均为缩放动画中 Leaflet 主动取消的旧瓦片（非加载失败）；`labels=off` 后腾讯注记图层 0、影像保留；`localStorage.kmlBasemap=qq` 记住选择；手机 390 宽 `scrollWidth=390`、工具栏 92px、抽屉 374px 无溢出；`Runtime.exceptionThrown` 0。瓦片实测：z18 影像 10.9KB 真实图，z19/20 为 1.2KB 占位图；注记 z16 10.5KB、z18 4.7KB 透明 PNG（256×256，透明通道），z19 169B 空图 | 通过 |
| 84 | v1.0.14 Actions 实跑与 ACR 推送 | 推送 main + tag v1.0.14 后构建成功，产出 v1.0.14 与 latest | main `aace91f..4e406b1`，tag v1.0.14 触发 run 45591544304，结论 success；日志中 build-push 步骤推送 `kml-viewer:v1.0.14` 与 `kml-viewer:latest`，同一 digest `sha256:a8d800473ac9cf05aeaef055dde46e38c881355bb9ca9d8bdec4ce65161c2727`，镜像标签 `org.opencontainers.image.version=v1.0.14`，provenance/sbom 均 disabled | 通过 |
| 85 | 全局全选 + CSV 导出 + 图标移除（v1.0.15） | 侧栏三态全选、筛选口径不变、CSV 内容/编码/转义正确、按钮禁用态、手机无溢出 | 无头 Chrome 1440×900 上传 sample.kml（3 个面）：无 `.icon-btn`，文件头仅「sample.kml（3）」；全选框默认勾选，点击→全不选（地图移除、导出禁用、无半选），再点→全选；单行取消→半选；筛选「地块A」剩 1 行未勾选时导出仍可用、点全选后该行勾选；筛选「开发区」2 行点击全不选后地图仍显示（筛选优先）、可导出；清空筛选后全不选→地图无地块、导出禁用；CSV 以 BOM 开头、CRLF 结尾、表头 10 列、3 行数据，面积/周长 2 位、中心经纬度 6 位，`=SUM(A1)` 名称导出为 `'=SUM(A1)`，多行备注压成单空格；真实点击下载得 `kml_plots_20261125_1927.csv`（4 行含表头，BOM 正确）；390×844 下 `scrollWidth=390`、导出按钮在视口内；`Runtime.exceptionThrown` 0 条；截图品牌强制改为通用「卫星图」后保存 `shot_19_csv_sidebar.png` | 通过 |
| 86 | v1.0.15 Actions 实跑与 ACR 推送 | 推送 main + tag v1.0.15 后构建成功，产出 v1.0.15 与 latest | main `e003f31..bb7176f`，tag v1.0.15 触发 run 45606055300，结论 success（11:36:47–11:37:22Z）；build-push 步骤推送 `kml-viewer:v1.0.15` 与 `kml-viewer:latest`，同一 digest `sha256:57b0bc3c6ee02b856c38ead6ac54788d692763ff18c6c612d2bb04eb4ef5b6b2`，镜像标签 `org.opencontainers.image.version=v1.0.15`，provenance/sbom 均 disabled | 通过 |
| 87 | CSV 备注拆列：表格（v1.0.16） | 表格行按「标签=值」拆列、自由文本保留「备注」、动态列并集/去重/防注入、筛选子集表头正确 | 无头 Chrome 1440×900 加载 `test/sample.kml` + `test/sample_remark.kml`（临时文件已改为正式样例）：表头 14 列，固定 10 列后依次为「用地类型、备注(表)、权属、`'=SUM(A1)`」；5 个面各 1 行，地块A 仅备注「测试矩形地块，位于北京西北部」，开发区（1）（2）备注「开发区说明」、用地类型「工业」、备注(表)「含两个地块」，乙地块备注「单格行 附注文字」、权属「集体；国有」（重复标签合并）、公式标签值为「公式标签」，丙地块仅「纯文本备注」；筛选「乙地块」→ 12 列 1 行且动态列只剩「权属、`'=SUM(A1)`」，筛选「丙地块」→ 10 列 1 行（表头不变）；筛选「工业」（表格值）仍命中 2 行、导出 12 列，说明筛选口径未受影响；真实点击「导出 CSV」下载得 `kml_plots_20261125_1954.csv`（6 行含表头、14 列、BOM 正确）；BOM/CRLF 校验通过、`document.title` 含 v1.0.16、`Runtime.exceptionThrown` 0 条 | 通过 |
| 88 | CSV 备注拆列：空格分隔键值文本（v1.0.16） | 「序号 + 键 值 …」按字段拆列、`<空>` 输出空、连续键按空值、单行/逐行/单列表格三种写法一致 | 无头 Chrome 1440×900 加载 `test/sample_remark_text.kml`（甲整段单行、丁逐行、戊单列表格且含空值单元格）：表头 27 列，固定 10 列后为「序号、FID、BH、XZQDM、XZQMC、Proj_name、St_time、Ed_time、Area、Curse_type、SYQK、SJDL、BAWJ、BZ、XZ、XZC、BGBH」；甲序号/ BH 为 13 位编号、FID=8、XZQDM=123456、XZQMC=示例县串、Proj_name=示例养殖场、St_time/Ed_time 为 `<空>` → 空、Area=0.022509、Curse_type/SYQK/SJDL/BAWJ/BZ 为连续空值键；丁逐行结构结果一致；戊以单列表格逐行「FID 10」「BH …」呈现，序号/FID/BH/XZQMC/Ed_time/Curse_type/SJDL/XZ/BGBH 正确、缺失字段为空；三者自由备注列为空；再加载 `test/sample_remark.kml` 与 `test/sample.kml` 后动态列并集 31 列、8 行（表格与自由文本回归正常）；真实点击「导出 CSV」下载得 `kml_plots_20261125_2003.csv`（3 行含表头、27 列、BOM 正确），导出提示为「已导出 3 个地块（27 列）」；`Runtime.exceptionThrown` 0 条 | 通过 |
| 89 | CSV 备注拆列：外层序号 + 内嵌键值表（v1.0.16） | 表格优先取键值、包装行不拍平、单行交替键值成对拆、序号不误判、与信息卡表格一致 | 无头 Chrome 1440×900 加载 `test/sample_remark_nested.kml`（己=外层单格序号行 + 内嵌 16 行两列表，庚=单列单格表，辛=单行 11 格「序号 键 值 …」交替）：表头 27 列，固定 10 列后为「序号、FID、BH、XZQDM、XZQMC、Proj_name、St_time、Ed_time、Area、Curse_type、SYQK、SJDL、BAWJ、BZ、XZ、XZC、BGBH」；己 17 项（序号=1234567890123、FID=8、BH=同序号、XZQDM=123456、St_time/Ed_time 及 5 个连续空键为空、Area=0.022509、XZ=示例镇、XZC=示例村、BGBH=2020001），庚 7 项，辛 6 项（FID=10、BGBH=2020003），顺序按表格显示、备注列为空；信息卡内层表 16 行、首项 FID，键序与 CSV 一致；用同构的真实 KMZ（3 地块）实测：27 列 3 行、信息卡两层表、真实点击下载 BOM/27 列/3 行、提示「已导出 3 个地块（27 列）」；`test/sample.kml` + 表格 + 文本 + 嵌套四文件并集 31 列 11 行；`Runtime.exceptionThrown` 0 条 | 通过 |
| 90 | v1.0.16 Actions 实跑与 ACR 推送 | 推送 main + tag v1.0.16 后构建成功，产出 v1.0.16 与 latest | main `8070e45..4ef7ee5`（19 文件 +374/−61），annotated tag v1.0.16 触发 run 45615388535，结论 success（job 139209319290 全部步骤成功）；build-push 步骤推送 `kml-viewer:v1.0.16` 与 `kml-viewer:latest`，同一 digest `sha256:ed01e3000f13aa588ed548ab9656488f0c748d0a420bc81f37684c7dc912435a`，容器配置 digest `sha256:d5618838f8a9c912c9da07ec858e2a9e09901c207910143809fcc9a469454cc0`，镜像标签 `org.opencontainers.image.version=v1.0.16`，provenance/sbom 均 disabled | 通过 |

| 91 | 搜索定位：镇村机构 + 候选列表 + 视野优先（v1.1.0） | 自动判断经纬度 / 地名；镇村名定位到镇政府 / 村委会；同名候选列地址；搜索后飞到 16 级；不改动地块列表与勾选 | 本机预览 + 真实浏览器（`http://127.0.0.1:8000/index.html`，config.js 为浏览器端 tk）：`title` 为「卫星图 KML 定位查询 v1.1.0」，默认底图 Esri、注记天地图；上传 `test/sample.kml` 侧栏 3 个地块；搜索 `天荒坪镇` → 自动定位天荒坪镇人民政府（119.616636, 30.522789），信息卡显示来源天地图，地图飞到 16 级（中心 119.6166, 30.5228），选中态与侧栏统计保持；全国视图搜 `余村` → 定位第一条并在下方列出 5 条候选（余村村民委员会×3、庆余村村民委员会、长余村村民委员会），Esc 先关候选列表、标记保留；把地图移到安吉一带再搜 `余村` → 只返回安吉余村村委会（119.6099, 30.5261）；视野在杭州搜 `西湖街道` → 杭州西湖街道办事处（灵隐路18-1号）；视野在北京搜 `温泉镇` → 海淀温泉镇人民政府；带全名 `北京市昌平区小汤山镇`、`浙江省湖州市安吉县天荒坪镇余村` 均可命中机构；命令行直接请求天地图返回 403 code 301012（浏览器端 tk 只能在网页内调用）；未配置 tk（演示页 `__demo.setTk('')`）时镇村名提示需配置 tk 且不返回偏位结果；坐标用例 `116.397,39.907`、`39.907, 116.397`、`39.907 80`→经度80纬度39.907、`经度 116.397 纬度 39.907`、`lng:116.397 lat:39.907`、`39°54'26"N 116°23'29"E`、`N39.907 E116.397` 均正确，`999, 39` 提示坐标格式错误；`Runtime.exceptionThrown` / 控制台错误 0 条 | 通过 |
| 92 | 点击取坐标 + GCJ-02 反算 + Esc / 清空 / 底图切换（v1.1.0） | 取坐标卡片显示 WGS84 经纬度并可复制；高德 / 腾讯底图反算 WGS84；Esc 顺序正确；清空移除标记；底图切换重绘标记 | 正式页（Esri 底图）：点「取坐标」后按钮变「取坐标中…」、`body.picking` 十字光标；地图点击 39.9,116.4 → 卡片显示经度 116.400000 / 纬度 39.900000 / 坐标系 WGS84，含「复制经纬度」按钮；切换到高德底图后模拟点击 `wgs84ToGcj02(116.4, 39.9)` = 116.406243, 39.901404 的点 → 反算结果为 116.4, 39.9（误差约 10⁻⁸ 米）；搜索标记与拾取标记切底图后仍存在且 WGS84 值不变；Esc 第一次退出取坐标（标记保留）、第二次清拾取标记、第三次清搜索标记、第四次取消地块选中；点「清空」后搜索标记 / 拾取标记 / 取坐标模式 / 文件全部清空；整合演示页桌面 1280×800 与手机 390×760 截图核对顶栏与卡片布局，无溢出 | 通过 |
| 93 | 默认面积单位改为平方米（v1.1.0） | 清空 localStorage 后默认单位下拉与信息卡 / CSV 均为平方米，切换其他单位后记忆 | 清除 `kmlUnit` 后刷新正式页：`state.unit='m2'`、面积单位下拉选中「平方米」、选项顺序为平方米 / 公顷 / 亩 / 平方公里；上传 `test/sample.kml` 点击地块A：信息卡面积显示「23,758,158.2 平方米」；`buildCsv()` 表头含「面积(平方米)、面积(当前单位)、面积单位」，该行面积(当前单位)=23758158.20、面积单位=平方米；切换单位仍写入 `localStorage.kmlUnit`（旧用户已记住的单位不受影响） | 通过 |

| 94 | v1.1.0 Actions 实跑与 ACR 推送 | 推送 main + tag v1.1.0 后构建成功，产出 v1.1.0 与 latest | main `986b109..5c6ef29`，annotated tag v1.1.0 触发 run 51508979665（Build and Push to ACR #6，对比 v1.0.16 为 31s），页面状态 completed successfully；工作流 build-push 步骤按 metadata-action 标签推送 `kml-viewer:v1.1.0` 与 `kml-viewer:latest`（后续 WSL 本地推送覆盖同名标签，最终 digest 见用例 95） | 通过 |

| 95 | WSL 本地打包并推送 ACR（v1.1.0） | WSL Docker 构建镜像、容器可访问、`v1.1.0` / `latest` 推送到 ACR 并回读 digest | WSL Ubuntu 22.04（Docker 29.8.1，overlayfs）在 `/mnt/e/app/mkltool` 构建：首次 `docker build` 产出带 attestation 的 manifest list，推 ACR 报 `unknown manifest class for application/vnd.oci.empty.v1+json`；改用 `docker buildx build --provenance=false --sbom=false --platform linux/amd64 --load` 重建后推送成功。镜像标签 `org.opencontainers.image.version=1.1.0`、约 71 MB；本地起容器映射 18080→80：首页 HTTP 200、标题含 v1.1.0、含 `search-input` 与 `btn-pick`、`static/js/app.js` 含 `parseCoordInput`、`/config.js` 93 字节、`index.html` 返回 `Cache-Control: no-cache`。ACR 回读：`v1.1.0` 与 `latest` 同一 digest `sha256:e30b813a6c0cb976faf67260fe1d40ea1e7bb0b7c83d54fffbbbafe7caf809c5`，媒体类型 `application/vnd.oci.image.manifest.v1+json`（无 attestation）；`build.sh` / `build.ps1` 已补 `--provenance=false --sbom=false` | 通过 |

## 数值核对方式

`test/make_samples.mjs` 用与 app.js 完全相同的 turf 口径输出预期值（面积 m²、周长 m），实测弹窗显示值与预期四舍五入后一致（如 19,646.89 m → 19.65 公里；23,758,158.20 m² → 2,375.82 公顷）。GCJ-02 纠偏用页面内算法函数 `wgs84ToGcj02` 双向核对（渲染坐标与函数输出逐位相等）。备注拆列样例：`test/sample_remark.kml`（表格、重复标签、公式注入标签、单格行、纯文本备注）、`test/sample_remark_text.kml`（空格分隔的「序号 + 键 值」单行/逐行/单列表格三种写法、`<空>` 与连续空值键）与 `test/sample_remark_nested.kml`（外层单格序号 + 内嵌两列表、单列单格表、单行多格交替键值）。

## 已知限制（与 PROJECT_STATE 一致）

- 面周长只计外边界；跨 180° 经线要素显示异常；
- 高德 / 腾讯瓦片 GCJ-02 纠偏为近似转换（米级误差），仅中国范围内生效；
- 腾讯卫星图仅覆盖中国境内，18 级封顶（19 级起 1.2KB 占位图、注记 169B 空图）；腾讯注记只随腾讯底图显示，「注记来源」选天地图 / Esri 对其无效，仅「不显示」可隐藏；注记瓦片响应头为 `application/octet-stream`（实为 PNG），依赖浏览器按内容解码；
- GroundOverlay / gx:Track 不渲染；
- Firefox 无 GBK 解码器，GBK 文件会乱码或报错（建议 Edge/Chrome）；
- 拖拽遮罩的视觉反馈依赖真实拖拽，自动化仅验证了 drop 事件链路；
- 筛选基于「当前单位下格式化的数值文本」匹配，切换面积单位后同一数字关键字可能不再命中（属预期）；
- CSV 备注拆列：嵌套表按内层「键 | 值」行解析，外层只取单格序号（包装行不再拍平）；合并单元格（rowspan/colspan）不展开，按单元格原文本计；一行内交替键值要求奇数位均为 ASCII 键，否则按「首格=列名」处理；序号只认数字型编号；空格分隔文本按「ASCII 键 + 下一段值」切分，值本身若以大写字母开头（形如键）可能被误判为新键，值内含空格时会被拆开；不同地块字段不一致时动态列按并集展开，缺字段为空单元格（均属预期）；
- 点击居中按整页屏幕中心计算（地图满屏，x≈720），侧栏浮层不影响结果；点、线点击不居中；双击侧栏行的 `flyToBounds` 会覆盖单击的居中动画；
- 清空仅移除图层并把视野飞回初始全球视野（`[34,108]` 4 级），底图 / 注记来源 / 面积单位偏好跨清空保留；
- Docker 镜像构建已由 GitHub Actions 实跑验证（v1.0.16，run 45615388535）；开发机未安装 Docker，容器运行与 nginx 配置仍属静态核对，未做本地容器实跑；
- 手机端不显示 Leaflet +/- 与比例尺，依赖双指缩放；底部抽屉固定 42dvh（最高 380px），横屏或超矮屏时可见地图区会变小；手机浏览器不支持拖拽上传，使用顶部「上传 KML / KMZ」按钮；
- 天地图卫星图依赖 tk 且需在控制台勾选影像与影像注记服务；公开影像仅到 18 级，19 级起为占位图；影像自身有数十米级配准偏差，本版未做按米平移标定；
- Actions 首轮实跑暴露 ACR 对 buildx 默认 provenance 的兼容问题（`unknown manifest class for application/vnd.oci.empty.v1+json`），v1.0.10 已关闭 `provenance`/`sbom` 并实跑通过；后续若改动构建步骤，需保留这两项关闭；
- 天地图乡村注记稀疏（17 级约 7/25 瓦片有内容，18 级仅零星 POI）；注记按原生层级显示、字号不放大，放大到 18 级后乡村地名会变少（数据限制）；tk 为个人「浏览器端」密钥，失效时仅注记缺失；
- Qoder 内置浏览器窗口不可见时截图报 `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`，v1.0.4 起的页面截图改用本机 Chrome 无头 + CDP 完成；
- 自动化测试钩子 `window.__kml` 仅暴露只读状态与函数引用，不影响正常使用。
