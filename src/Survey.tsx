// The toy survey page (玩具調查): the catalog (src/SurveyCatalog.tsx), the statistics, the vehicles, three charts and the sources.
// Everything here is rendered at build time; the charts are plain SVG and tables made of links (?cat=vehicle#catalog), so they read and work
// without JavaScript. With it, src/survey-client.tsx catches those links and filters the catalog in place. Colours are tokens (--sv-* in tokens.css).
import type { CSSProperties, ReactNode } from "react";
import type { SurveyAward, SurveyItem, SurveyPage } from "./types";
import { SV, Shelf, SurveyBrowser, type CatalogItem } from "./SurveyCatalog";
import {
  AWARD_IDS,
  TIERS,
  VEHICLE_SUBS,
  CLASSIC_YEAR,
  awardYearTable,
  bandPath,
  brandAwardMatrix,
  bubbleLayout,
  countBy,
  emptyState,
  SURVEY_PAGES,
  luckyPick,
  shelfPick,
  perYear,
  sankeyLayout,
  surveyHref,
  synonymLookup,
  yearLabel,
} from "./survey-core.mjs";

type Filter = Partial<ReturnType<typeof emptyState>>;
const hrefFor = (path: string, f: Filter) => surveyHref(path, { ...emptyState(), ...f }, "#catalog");
const yearParam = (year: number) => (year === 0 ? CLASSIC_YEAR : String(year));
const cut = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const OUTSIDE = { rel: "noopener noreferrer nofollow" };

/** A horizontal bar per row, each row a link to the catalog filtered by it. Narrow viewBox, so the text stays readable on a phone. */
function Bars({ rows, label, labelW = 124 }: { rows: { key: string; label: string; full?: string; value: number; href: string; cls?: string }[]; label: string; labelW?: number }) {
  const W = 360;
  const rowH = 22;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const room = W - labelW - 44;
  return (
    <svg className="sv-chart sv-bars" viewBox={`0 0 ${W} ${rows.length * rowH + 4}`} role="group" aria-label={label}>
      {rows.map((r, i) => {
        const w = Math.max(1, (r.value / max) * room);
        return (
          <a key={r.key} href={r.href} data-sv="" aria-label={`${r.full ?? r.label}：${r.value} 件`}>
            <title>{`${r.full ?? r.label}：${r.value} 件`}</title>
            <g transform={`translate(0 ${i * rowH})`}>
              <rect className="sv-hit" x="0" y="1" width={W} height={rowH - 2} />
              <text className="sv-label" x={labelW - 6} y="15" textAnchor="end">
                {cut(r.label, labelW > 130 ? 22 : 18)}
              </text>
              <rect className={`sv-fill ${r.cls ?? ""}`} x={labelW} y="4" width={w.toFixed(1)} height="14" rx="2" />
              <text className="sv-value" x={(labelW + w + 5).toFixed(1)} y="15">
                {r.value}
              </text>
            </g>
          </a>
        );
      })}
    </svg>
  );
}

/** The awards' colours, as words (never colour alone). */
function AwardLegend({ awards }: { awards: SurveyAward[] }) {
  return (
    <ul className="sv-legend">
      {awards.map((a) => (
        <li key={a.id}>
          <span className={`sv-dot sv-a-${a.id}`} aria-hidden="true" />
          {a.name}
        </li>
      ))}
    </ul>
  );
}

/** Items per year as columns, each split by award (the colours of the legend). A column is a link to that year. */
function YearColumns({ path, items, awards }: { path: string; items: SurveyItem[]; awards: SurveyAward[] }) {
  const rows = perYear(items);
  const W = 360;
  const H = 210;
  const left = 30;
  const bottom = 40;
  const top = 8;
  const max = Math.max(1, ...rows.map((r: { total: number }) => r.total));
  const step = max > 300 ? 100 : 50;
  const ceil = Math.ceil(max / step) * step;
  const colW = (W - left - 4) / rows.length;
  const y = (v: number) => top + (H - top - bottom) * (1 - v / ceil);
  const ticks = Array.from({ length: ceil / step + 1 }, (_, i) => i * step);
  const name = (id: string) => awards.find((a) => a.id === id)?.name ?? id;
  return (
    <svg className="sv-chart sv-columns" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="每年件數，依獎項分色">
      {ticks.map((t) => (
        <g key={t}>
          <line className="sv-grid" x1={left} x2={W - 2} y1={y(t)} y2={y(t)} />
          <text className="sv-axis" x={left - 4} y={y(t) + 3} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {rows.map((r: { year: number; total: number; byAward: Record<string, number> }, i: number) => {
        const x = left + i * colW + colW * 0.15;
        let acc = 0;
        const detail = AWARD_IDS.filter((a: string) => r.byAward[a]).map((a: string) => `${name(a)} ${r.byAward[a]}`).join("、");
        return (
          <a key={r.year} href={hrefFor(path, { year: yearParam(r.year) })} data-sv="" aria-label={`${yearLabel(r.year)}：${r.total} 件（${detail}）`}>
            <title>{`${yearLabel(r.year)}：${r.total} 件（${detail}）`}</title>
            <rect className="sv-hit" x={left + i * colW} y={top} width={colW} height={H - top - bottom} />
            {AWARD_IDS.map((a: string) => {
              const v = r.byAward[a] ?? 0;
              if (!v) return null;
              const y0 = y(acc + v);
              const h = y(acc) - y0;
              acc += v;
              return <rect key={a} className={`sv-fill sv-a-${a}`} x={x.toFixed(1)} y={y0.toFixed(1)} width={(colW * 0.7).toFixed(1)} height={Math.max(0.5, h).toFixed(1)} />;
            })}
            <text className="sv-axis" transform={`translate(${(x + colW * 0.35).toFixed(1)} ${H - bottom + 10}) rotate(-50)`} textAnchor="end">
              {r.year === 0 ? "經典" : r.year}
            </text>
          </a>
        );
      })}
    </svg>
  );
}

/** A table that may be wider than a phone: it scrolls sideways inside its own box (focusable, so the keys scroll it too). */
function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sv-scroll" tabIndex={0} role="region" aria-label={label}>
      {children}
    </div>
  );
}

/** Award x year counts: the overview of the whole list, every number a link to that award and year. */
function AwardYearTable({ path, items, awards }: { path: string; items: SurveyItem[]; awards: SurveyAward[] }) {
  const { years, rows } = awardYearTable(items);
  return (
    <Scroll label="各獎項每年件數">
      <table className="sv-table">
        <thead>
          <tr>
            <th scope="col">{SV.year}</th>
            {awards.map((a) => (
              <th key={a.id} scope="col">
                <span className={`sv-dot sv-a-${a.id}`} aria-hidden="true" />
                {a.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((year: number, yi: number) => (
            <tr key={year}>
              <th scope="row">
                <a href={hrefFor(path, { year: yearParam(year) })} data-sv="">
                  {yearLabel(year)}
                </a>
              </th>
              {rows.map((row: { award: string; cells: number[] }) => {
                const n = row.cells[yi] ?? 0;
                return <td key={row.award}>{n ? <a href={hrefFor(path, { award: row.award, year: yearParam(year) })} data-sv="">{n}</a> : <span className="sv-zero">·</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Bubbles per category, area by count; each bubble is a link to the category. */
function BubbleMap({ path, page }: { path: string; page: SurveyPage }) {
  const W = 420;
  const groups = page.categories.map((c) => ({ id: c.id, label: c.short, full: c.label, count: page.items.filter((it) => it.cat === c.id).length }));
  const nodes = bubbleLayout(groups, { w: W, h: W });
  const total = page.items.length;
  return (
    <svg className="sv-chart sv-bubbles" viewBox={`0 0 ${W} ${W}`} role="group" aria-label="各類別件數的泡泡圖">
      {nodes.map((n: { id: string; label: string; full: string; count: number; x: number; y: number; r: number }) => {
        const size = Math.max(10, Math.min(16, n.r / 3.4));
        const pct = Math.round((n.count / total) * 100);
        return (
          <a key={n.id} href={hrefFor(path, { cat: n.id })} data-sv="" aria-label={`${n.label}：${n.count} 件，${pct}%`}>
            <title>{`${n.label}：${n.count} 件（${pct}%）`}</title>
            <g transform={`translate(${n.x} ${n.y})`}>
              <circle className="sv-bubble" r={n.r} />
              <text className="sv-bubble-label" y={-size * 0.25} textAnchor="middle" style={{ fontSize: size }}>
                {n.label}
              </text>
              <text className="sv-bubble-count" y={size * 1.05} textAnchor="middle" style={{ fontSize: size * 0.85 }}>
                {n.count}
              </text>
            </g>
          </a>
        );
      })}
    </svg>
  );
}

/** Award -> category -> tier as a flow. Nodes are links (award, category, tier), bands are links to award + category (mouse only, to keep Tab short). */
function Sankey({ path, page }: { path: string; page: SurveyPage }) {
  const L = 124;
  const R = 104;
  const inner = 640 - L - R;
  const H = 560;
  const nodeW = 12;
  const columns = [
    { key: "award", ids: AWARD_IDS },
    { key: "cat", ids: page.categories.map((c) => c.id) },
    { key: "tier", ids: TIERS.map((t: { id: string }) => t.id) },
  ];
  const { nodes, links } = sankeyLayout(page.items, columns, { w: inner, h: H, nodeW });
  const award = (id: string) => page.awards.find((a) => a.id === id)?.name ?? id;
  const cat = (id: string) => page.categories.find((c) => c.id === id)?.short ?? id;
  const tier = (id: string) => TIERS.find((t: { id: string }) => t.id === id)?.label ?? id;
  const nameOf = [award, cat, tier];
  const filterOf = (col: number, id: string): Filter => (col === 0 ? { award: id } : col === 1 ? { cat: id } : { tier: id });
  return (
    <svg className="sv-chart sv-sankey" viewBox={`0 0 640 ${H}`} role="group" aria-label="獎項、類別、等級的流向圖">
      <g transform={`translate(${L} 0)`}>
        {links.map((l: { col: number; from: string; to: string; count: number; x0: number; x1: number; y0: number; y1: number; width: number }) => {
          const text = l.col === 0 ? `${award(l.from)} → ${cat(l.to)}：${l.count} 件` : `${cat(l.from)} → ${tier(l.to)}：${l.count} 件`;
          const href = l.col === 0 ? hrefFor(path, { award: l.from, cat: l.to }) : hrefFor(path, { cat: l.from, tier: l.to });
          return (
            <a key={`${l.col}-${l.from}-${l.to}`} href={href} data-sv="" tabIndex={-1} aria-hidden="true">
              <path className={`sv-band ${l.col === 0 ? `sv-a-${l.from}` : `sv-tier-${l.to}`}`} d={bandPath(l)} strokeWidth={l.width}>
                <title>{text}</title>
              </path>
            </a>
          );
        })}
        {nodes.map((n: { col: number; id: string; x: number; y: number; h: number; count: number }) => {
          const name = nameOf[n.col]!(n.id);
          const cls = n.col === 0 ? `sv-a-${n.id}` : n.col === 2 ? `sv-tier-${n.id}` : "sv-mid";
          const ty = n.y + n.h / 2 + 4;
          const label =
            n.col === 0 ? (
              <text className="sv-label" x={n.x - 6} y={ty} textAnchor="end">
                {cut(name, 9)} {n.count}
              </text>
            ) : (
              <text className="sv-label sv-halo" x={n.x + nodeW + 5} y={ty}>
                {name} {n.count}
              </text>
            );
          return (
            <a key={`${n.col}-${n.id}`} href={hrefFor(path, filterOf(n.col, n.id))} data-sv="" aria-label={`${name}：${n.count} 件`}>
              <title>{`${name}：${n.count} 件`}</title>
              <rect className={`sv-node sv-fill ${cls}`} x={n.x} y={n.y} width={nodeW} height={Math.max(1, n.h)} />
              {label}
            </a>
          );
        })}
      </g>
    </svg>
  );
}

/** The brands with the most items against the awards: who shows up where. Numbers are links (brand + award). */
function BrandAwardTable({ path, page }: { path: string; page: SurveyPage }) {
  const rows = brandAwardMatrix(page.items, 20);
  const max = Math.max(1, ...rows.flatMap((r: { byAward: Record<string, number> }) => Object.values(r.byAward)));
  return (
    <Scroll label="品牌與獎項">
      <table className="sv-table sv-matrix">
        <thead>
          <tr>
            <th scope="col">{SV.brand}</th>
            {page.awards.map((a) => (
              <th key={a.id} scope="col">
                <span className={`sv-dot sv-a-${a.id}`} aria-hidden="true" />
                {a.name}
              </th>
            ))}
            <th scope="col">合計</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r: { brand: string; count: number; byAward: Record<string, number> }) => (
            <tr key={r.brand}>
              <th scope="row">
                <a href={hrefFor(path, { brand: r.brand })} data-sv="">
                  {r.brand}
                </a>
              </th>
              {page.awards.map((a) => {
                const n = r.byAward[a.id] ?? 0;
                return (
                  <td key={a.id} className={n ? "sv-heat" : undefined} style={n ? ({ "--heat": `${Math.round(12 + (n / max) * 60)}%` } as CSSProperties) : undefined}>
                    {n ? <a href={hrefFor(path, { brand: r.brand, award: a.id })} data-sv="">{n}</a> : <span className="sv-zero">·</span>}
                  </td>
                );
              })}
              <td>{r.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Award x category counts: the numbers behind the flow chart, for reading. */
function AwardCategoryTable({ path, page }: { path: string; page: SurveyPage }) {
  return (
    <Scroll label="獎項與類別">
      <table className="sv-table">
        <thead>
          <tr>
            <th scope="col">{SV.cat}</th>
            {page.awards.map((a) => (
              <th key={a.id} scope="col">
                {a.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.categories.map((c) => (
            <tr key={c.id}>
              <th scope="row">{c.short}</th>
              {page.awards.map((a) => {
                const n = page.items.filter((it) => it.cat === c.id && it.award === a.id).length;
                return <td key={a.id}>{n ? <a href={hrefFor(path, { award: a.id, cat: c.id })} data-sv="">{n}</a> : <span className="sv-zero">·</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** The vehicle rule as the owner wrote it: what counts as a vehicle, which theme, and the exact patterns. */
function VehicleRule({ rules }: { rules: Record<string, { source: string; flags: string }> | null }) {
  return (
    <>
      <p>
        一件玩具算「車輛」的規則：類別是「交通工具／火車／軌道」，或是名稱符合下面任何一組關鍵字。符合哪一組，就放進那個主題（可以同時在好幾個主題）；是交通工具類但四組都不符合的，放在「遙控車／F1／積木車」。只看名稱，不看說明，所以會有漏掉和放錯的，這是規則，不是人工分類。
      </p>
      {rules && (
        <details className="sv-rule">
          <summary>四組關鍵字（原始規則）</summary>
          {VEHICLE_SUBS.map((v: { id: string; label: string; rule: string }) => (
            <div key={v.id}>
              <p className="meta">{v.label}</p>
              <pre>
                <code>{rules[v.rule]?.source}</code>
              </pre>
            </div>
          ))}
        </details>
      )}
    </>
  );
}

function Sources({ page }: { page: SurveyPage }) {
  return (
    <>
      {page.awards.map((a) => (
        <section key={a.id} id={`src-${a.id}`} className="sv-source">
          <h3>
            <span className={`sv-dot sv-a-${a.id}`} aria-hidden="true" />
            {a.fullName}
          </h3>
          <p className="meta">
            {a.region} · {a.years} · {SV.items(page.items.filter((it) => it.award === a.id).length)}
          </p>
          {a.note && <p>{a.note}</p>}
          <ul className="sv-source-links">
            {a.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} {...OUTSIDE}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <details>
            <summary>每一屆的來源</summary>
            <ul className="sv-editions">
              {a.editions.map((e) => (
                <li key={e.year}>
                  <strong>{yearLabel(e.year)}</strong>{" "}
                  {e.url ? (
                    <a href={e.url} {...OUTSIDE}>
                      {e.label}
                    </a>
                  ) : (
                    <span className="meta">這一屆沒有單獨的連結，請看上面的來源</span>
                  )}
                  {e.date && <span className="meta"> · 公布 {e.date}</span>}
                  {e.releaseYear && <span className="meta"> · {e.releaseYear}</span>}
                </li>
              ))}
            </ul>
          </details>
        </section>
      ))}
    </>
  );
}

export function SurveyPageView({ page }: { page: SurveyPage }) {
  const rules = page.rules;
  // every filter and toy link goes to the catalog page; `page.path` is the survey's own address (its first page)
  const { items, awards, categories, view } = page;
  const path = page.catalogPath;
  const lookup = synonymLookup(page.synonyms);
  const years = items.map((it) => it.year).filter((y) => y > 0);
  const winners = items.filter((it) => it.tier === "winner").length;
  const vehicles = items.filter((it) => it.veh.length > 0);
  const awardName = (id: string) => awards.find((a) => a.id === id)?.name ?? id;
  const awardMap = new Map(awards.map((a) => [a.id, a]));
  const pictured = items.filter((it) => it.pic).length;
  const newest = Math.max(...years);
  // The shelves: a row of pictures per way in. Each one links to the catalog filtered the same way (the wall shows pictures first).
  const shelves: { id: string; title: string; of: SurveyItem[]; filter: Filter }[] = [
    { id: "new", title: `最近兩屆的得獎玩具`, of: items.filter((it) => it.tier === "winner" && it.year >= newest - 1), filter: { tier: "winner" } },
    { id: "veh", title: "車輛、火車與軌道", of: vehicles, filter: { veh: "all" } },
    ...categories.filter((c) => c.id !== "vehicle").map((c) => ({ id: c.id, title: c.short, of: items.filter((it) => it.cat === c.id), filter: { cat: c.id } })),
  ];
  // the build's random row is the same every time (the browser draws a fresh one)
  let seed = 20261201;
  const fixedRand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  return (
    <div className="survey" id="survey-top">
      <header className="sv-head">
        <h1>{page.title}</h1>
        {page.intro && <p className="sv-intro">{page.intro}</p>}
        <p className="meta">
          共 {items.length} 件 · {awards.length} 個獎項 · {Math.min(...years)}–{Math.max(...years)} 年 · 得獎 {winners} 件
        </p>
<nav className="sv-jump sv-tabs" aria-label="玩具調查的分頁">
          {SURVEY_PAGES.map((pg: { id: string; slug: string; label: string }) => (
            <a key={pg.id} href={`${page.path}${pg.slug}`} aria-current={pg.id === view ? "page" : undefined}>
              {pg.label}
            </a>
          ))}
        </nav>
      </header>

      {view === "explore" && (
      <section id="explore" className="sv-section" aria-labelledby="sv-h-explore">
        <h2 id="sv-h-explore">逛逛</h2>
        <p className="meta">
          點任何一件看詳細資料和相關的玩具，往左滑看更多。{items.length} 件裡有 {pictured} 件找到圖片，沒有圖的用名稱顯示。要搜尋或篩選請到<a href={path}>目錄</a>。
        </p>
        <div id="sv-lucky" data-title="隨便看看">
          <Shelf title="隨便看看" items={luckyPick(items, 14, fixedRand)} path={path} awards={awardMap} />
        </div>
        {shelves.map((sh) => (
          <Shelf key={sh.id} title={sh.title} items={shelfPick(sh.of)} path={path} awards={awardMap} more={{ href: hrefFor(path, sh.filter), count: sh.of.length }} />
        ))}
        <div id="survey-sheet" data-data={page.dataHref} data-path={path} />
      </section>
      )}

      {view === "catalog" && (
      <section id="catalog" className="sv-section" aria-labelledby="sv-h-catalog">
        <h2 id="sv-h-catalog">{SV.catalog}</h2>
        <div id="survey" data-data={page.dataHref} data-path={path}>
          <SurveyBrowser path={path} awards={awards} categories={categories} items={items as CatalogItem[]} lookup={lookup} state={emptyState()} />
        </div>
        <noscript>
          <p className="notice">搜尋、篩選、詳細資料和換頁需要 JavaScript；沒有的話這裡只有第一頁。統計、圖表和來源那兩頁都可以直接看。</p>
        </noscript>
      </section>
      )}

      {view === "stats" && (
      <>

      <section id="stats" className="sv-section" aria-labelledby="sv-h-stats">
        <h2 id="sv-h-stats">統計</h2>
        <p className="meta">點任何一條或一個數字，就會到目錄看那些玩具。</p>
        <div className="sv-cols">
          <figure className="sv-figure">
            <figcaption>各獎項件數</figcaption>
            <Bars label="各獎項件數" rows={awards.map((a) => ({ key: a.id, label: a.name, full: a.fullName, value: items.filter((it) => it.award === a.id).length, href: hrefFor(path, { award: a.id }), cls: `sv-a-${a.id}` }))} />
          </figure>
          <figure className="sv-figure">
            <figcaption>每年件數</figcaption>
            <YearColumns path={path} items={items} awards={awards} />
            <AwardLegend awards={awards} />
          </figure>
          <figure className="sv-figure">
            <figcaption>品牌前 15 名（品牌名稱合併後）</figcaption>
            <Bars
              label="品牌前 15 名"
              labelW={150}
              rows={countBy(items, (it: SurveyItem) => it.brandNorm)
                .slice(0, 15)
                .map((b: { id: string; count: number }) => ({ key: b.id, label: b.id, value: b.count, href: hrefFor(path, { brand: b.id }) }))}
            />
          </figure>
          <figure className="sv-figure">
            <figcaption>類別</figcaption>
            <Bars label="各類別件數" rows={categories.map((c) => ({ key: c.id, label: c.short, full: c.label, value: items.filter((it) => it.cat === c.id).length, href: hrefFor(path, { cat: c.id }) }))} />
          </figure>
          <figure className="sv-figure">
            <figcaption>等級</figcaption>
            <Bars label="各等級件數" rows={TIERS.map((t: { id: string; label: string }) => ({ key: t.id, label: t.label, value: items.filter((it) => it.tier === t.id).length, href: hrefFor(path, { tier: t.id }), cls: `sv-tier-${t.id}` }))} />
          </figure>
        </div>
        <h3>各獎項每年件數</h3>
        <AwardYearTable path={path} items={items} awards={awards} />
      </section>

      <section id="vehicles" className="sv-section" aria-labelledby="sv-h-vehicles">
        <h2 id="sv-h-vehicles">車輛、火車、車庫與軌道</h2>
        <p>
          共 <a href={hrefFor(path, { veh: "all" })} data-sv="">{vehicles.length} 件</a>，分成四個主題：
        </p>
        <figure className="sv-figure">
          <Bars label="車輛主題件數" rows={VEHICLE_SUBS.map((v: { id: string; label: string }) => ({ key: v.id, label: v.label, value: vehicles.filter((it) => it.veh.includes(v.id)).length, href: hrefFor(path, { veh: v.id }) }))} labelW={150} />
        </figure>
        <figure className="sv-figure">
          <figcaption>車輛在各獎項</figcaption>
          <Bars label="各獎項的車輛件數" rows={awards.map((a) => ({ key: a.id, label: a.name, value: vehicles.filter((it) => it.award === a.id).length, href: hrefFor(path, { veh: "all", award: a.id }), cls: `sv-a-${a.id}` }))} />
        </figure>
        <VehicleRule rules={rules} />
      </section>

      <section id="charts" className="sv-section" aria-labelledby="sv-h-charts">
        <h2 id="sv-h-charts">圖表</h2>
        <figure className="sv-figure sv-figure-wide">
          <figcaption>類別泡泡圖：泡泡越大，件數越多</figcaption>
          <BubbleMap path={path} page={page} />
        </figure>
        <figure className="sv-figure sv-figure-wide">
          <figcaption>流向：獎項 → 類別 → 等級（線越粗，件數越多）</figcaption>
          <Scroll label="流向圖">
            <Sankey path={path} page={page} />
          </Scroll>
          <details>
            <summary>流向圖的數字（獎項 × 類別）</summary>
            <AwardCategoryTable path={path} page={page} />
          </details>
        </figure>
        <figure className="sv-figure sv-figure-wide">
          <figcaption>品牌與獎項：件數最多的 20 個品牌出現在哪些獎項（顏色越深越多）</figcaption>
          <BrandAwardTable path={path} page={page} />
        </figure>
      </section>

      </>
      )}

      {view === "sources" && (
      <section id="sources" className="sv-section" aria-labelledby="sv-h-sources">
        <h2 id="sv-h-sources">獎項與來源</h2>
        {page.note && <p>{page.note}</p>}
        <p className="meta">
          資料來自整理好的清單（{page.source}），一件不少搬過來，沒有改寫。原本工具裡用關鍵字猜出來的「適合年齡」、「AI 介紹」、「搭配推薦」和「相似玩具」都不是事實，所以沒有放進來。{awardName("japan")} 2025 有一件後來被取消大賞資格，說明寫在那一件的詳細資料裡。
        </p>
        <Sources page={page} />
      </section>
      )}
    </div>
  );
}
