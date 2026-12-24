/* 复制本文件为 config.js，填入天地图「浏览器端」tk 即可启用天地图注记、天地图卫星图与地名 / 机构搜索
   （控制台需勾选影像 img、影像注记 cia 与地名搜索服务；省市县机构搜索兜底的地理编码也使用同一 tk）。
   config.js 已被 .gitignore 忽略，不会进入仓库；留空则自动使用 Esri 注记、隐藏天地图卫星图，机构搜索不可用。
   siteName 为可选站点名（如自用乡镇名），留空时标题显示「卫星图」。 */
window.KML_CONFIG = {
  tiandituTk: '',
  siteName: ''
};