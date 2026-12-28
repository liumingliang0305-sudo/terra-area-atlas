import profiles from "./profiles.json";

const catalog = "https://hzf.mofcom.gov.cn/channel/gbdqzn.shtml";

export function summary(place) {
  const p = profiles[place.id];
  if (!p)
    return place.p === "world"
      ? '<small class="noProfile">暂无单独的国别资料</small>'
      : "";
  const title = p.capital ? "国情与经贸" : "地区经贸指南";
  const brief = p.capital
    ? [
        p.capital.length > 12 ? p.location : p.capital,
        p.language.split("、")[0],
      ].join(" · ")
    : "商务部";
  return `<button id="profile" aria-haspopup="dialog">
    <span class="brief">${brief}</span>
    <strong>${title}<i data-lucide="chevron-right"></i></strong>
    ${p.industry ? `<span class="economy">${p.trade ? "2025 年对华贸易额" : "产业举例"}<b>${p.trade || p.industry}</b></span>` : ""}
  </button>`;
}

export function profileContent(place, places) {
  const p = profiles[place.id];
  const link = (href, text) =>
    `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}<i data-lucide="arrow-up-right"></i></a>`;
  const row = (label, value) =>
    value ? `<dt>${label}</dt><dd>${value}</dd>` : "";
  const china = place.id === "CHN";
  const facts = p.capital
    ? `<dl>
    ${row("首都", p.capital)}${row("人口", p.population)}${row("常用语言", p.language)}
    ${row("节日示例", p.holiday)}${row("产业与物产", p.industry)}
  </dl>`
    : "";
  let trade = "";
  if (p.trade) {
    const [outgoing, incoming] = p.flows || [];
    const share =
      p.flows && Number(outgoing) / (Number(outgoing) + Number(incoming));
    trade = `<div class="trade">
      <div>2025 年双边贸易额<strong>${p.trade}</strong></div>
      ${
        p.flows
          ? `<div class="split"><b style="width:${share * 100}%"></b></div>
        <div class="amounts"><span>中国出口 ${outgoing} 亿美元</span><span>中国进口 ${incoming} 亿美元</span></div>`
          : ""
      }
    </div>`;
  }
  if (p.goods)
    trade += `<dl>${row("中国出口举例", p.goods[0])}${row("中国进口举例", p.goods[1])}</dl>`;
  const guide = p.guide ? link(p.guide, "投资合作指南 · PDF") : "";
  const resources = china
    ? `<h3>商务部 · 地区指南</h3>
       <div class="out">${["810000", "820000", "710000"].map((id) => link(profiles[id].guide, places[id].n + " · PDF")).join("")}</div>
       <p>三家网站的国别栏目主要介绍境外目的地。选择其他国家，可查看当地节日、产业及与中国的贸易情况。</p>`
    : `${
        p.consular
          ? `<div class="out">
       ${link(p.overview, "外交部 · 国家概况")}${link(p.relations, "外交部 · 双边关系")}
       ${link(p.consular, "领事服务网 · 概况与安全提醒")}</div>`
          : ""
      }
       <h3>商务部 · 投资合作</h3>
       ${p.note ? `<p>${p.note[1]} ${link(p.guide + "#page=" + p.note[0], "2025 年版 · 第 " + p.note[0] + " 页")}</p>` : ""}
       ${guide ? "" : "<p>官网目录中暂未匹配到单独指南。</p>"}
       <div class="out">${guide}${p.green ? link(p.green, "绿色指南 · PDF") : ""}</div>`;
  return `<div class="country">
    <div class="intro"><img class="flag" src="flags/${place.f || places.CHN.f}.svg" alt="">
    <div><strong>${place.n}</strong><span>${p.location || places.CHN.n}</span></div></div>
    ${facts}${trade}${resources}
    <div class="footnote">${p.updated ? "外交部概况更新于 " + p.updated + "。出行前请查看最新安全提醒。" : "地区资料以商务部指南标明的年份为准。"} ${p.guide || china ? "PDF 无法打开时，请查" : "更多地区见"}${link(catalog, "商务部目录")}。</div>
  </div>`;
}
