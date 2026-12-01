// The toy survey's catalog: search, filters, the two views (grouped by award and year, or a card wall) and the pager. The build renders it for the
// empty state (the first page, readable without JavaScript); src/survey-client.tsx renders it again on the data file for the state in the address.
// All rules (search with synonyms, filters, counts, paging, the address) are in src/survey-core.mjs; `go` is only given in the browser.
import { useEffect, useRef, type ChangeEvent, type MouseEvent, type ReactNode } from "react";
import type { SurveyAward, SurveyCategory, SurveyItem } from "./types";
import { isPlainClick } from "./cards";
import { TIERS, lookupLinks, relatedTo, VEHICLE_SUBS, CLASSIC_YEAR, emptyState, groupByAwardYear, plainLabel, surveyHref, surveyView, yearLabel, yearsOf, countBy } from "./survey-core.mjs";
import type { Lang } from "./i18n";

export type SurveyState = ReturnType<typeof emptyState>;
/** An item as the catalog uses it: `text` (searchText) is only needed once there is a query, so the build leaves it out. */
export type CatalogItem = SurveyItem & { text?: { blob: string; compact: string; words: string[] } };

/** The texts of the survey page. Chinese only: the page exists only in the languages that site.config.mjs toySurvey names (zh). */
export const SV = {
  catalog: "目錄",
  search: "搜尋",
  searchPlaceholder: "名稱或品牌，中英日都可以，例：風火輪、トミカ、樂高",
  award: "獎項",
  year: "年份",
  cat: "類別",
  brand: "品牌",
  tier: "等級",
  veh: "車輛",
  all: "全部",
  vehAll: "只看車輛（全部主題）",
  found: (n: number, total: number) => (n === total ? `共 ${total} 件` : `找到 ${n} 件（共 ${total} 件）`),
  clear: "清除篩選",
  synonyms: "也找了：",
  views: "顯示方式",
  viewGroup: "清單",
  viewWall: "卡片牆",
  quick: "快速篩選",
  picOnly: "只看有圖",
  winnersOnly: "只看得獎",
  vehOnly: "只看車輛",
  more: "更多篩選",
  open: (name: string) => `看 ${name} 的詳細資料`,
  close: "關閉",
  sameBrand: (b: string) => `${b} 的其他玩具`,
  peers: (cat: string, year: string) => `${year} 年其他的${cat}`,
  seeAll: (n: number) => `看全部 ${n} 件 →`,
  filterBy: "用這個篩選：",
  win: "得獎",
  shuffle: "換一批",
  none: "沒有符合的玩具。試試別的寫法，或清除篩選。",
  source: "官方來源",
  sourceOf: (award: string, year: string) => `${award} ${year} 的官方來源`,
  sourcesOfAward: "這個獎項的來源",
  picSource: "圖片來源",
  lookImages: "找圖",
  lookVideo: "開箱影片",
  lookShop: (shop: string) => `在 ${shop} 找`,
  ownSame: "在我們的玩具庫",
  ownSeries: "我們有這個系列",
  brandFilter: (b: string) => `只看品牌 ${b}`,
  items: (n: number) => `${n} 件`,
  pages: "換頁",
  prev: "← 上一頁",
  next: "下一頁 →",
  page: (n: number, m: number) => `第 ${n} / ${m} 頁`,
} as const;

const tierLabel = (id: string) => TIERS.find((t: { id: string }) => t.id === id)?.label ?? id;
const vehLabel = (id: string) => VEHICLE_SUBS.find((v: { id: string }) => v.id === id)?.label ?? id;

/** The honour as shown: the owner's badge without its emoji; a TOTY winner's bare mark ("W", "PC") is spelled out as 得獎. */
export function honorText(it: SurveyItem): string {
  if (it.award === "toty" && it.tier === "winner") return `得獎（${it.mark}）`;
  return plainLabel(it.honor);
}

/** The survey's sources page, from the catalog's address (the two are pages of one survey, src/survey-core.mjs SURVEY_PAGES). */
const sourcesPathOf = (catalogPath: string) => catalogPath.replace(/catalog\/$/, "sources/");

/** The official source of an item's award and year, or the award's list of sources on this page when the data names none for that year. */
export function sourceOf(it: SurveyItem, award: SurveyAward | undefined, sourcesPath = ""): { href: string; outside: boolean; label: string } {
  const ed = award?.editions.find((e) => e.year === it.year);
  if (ed?.url) return { href: ed.url, outside: true, label: ed.label };
  return { href: `${sourcesPath}#src-${it.award}`, outside: false, label: SV.sourcesOfAward };
}

/** A picture if the build found one, else a tile with the name and the brand tinted by the award's colour (as a book without a cover). */
function Picture({ it, size }: { it: SurveyItem; size: "card" | "row" }) {
  if (it.pic) return <img src={it.pic.src} alt="" width={it.pic.w} height={it.pic.h} loading="lazy" decoding="async" />;
  return (
    <span className={`book-tile sv-tile sv-a-${it.award}`} aria-hidden="true">
      <span className="book-tile-title">{it.name}</span>
      {size === "card" && <span className="book-tile-author">{it.brand}</span>}
    </span>
  );
}

function OwnMark({ it }: { it: SurveyItem }) {
  if (!it.own) return null;
  return (
    <a className="sv-own" href={it.own.href} title={it.own.title}>
      {it.own.kind === "series" ? SV.ownSeries : SV.ownSame}
    </a>
  );
}

type Ctx = { path: string; awards: Map<string, SurveyAward>; cats: Map<string, SurveyCategory>; state: SurveyState; go?: (s: SurveyState) => void; closeItem?: () => void };

/** A link that, in the browser, changes the state instead of loading the page (not for new-tab clicks). */
function stateLink(ctx: Ctx, next: SurveyState) {
  return {
    href: surveyHref(ctx.path, next, "#catalog"),
    onClick: ctx.go
      ? (e: MouseEvent) => {
          if (isPlainClick(e)) {
            e.preventDefault();
            ctx.go!(next);
          }
        }
      : undefined,
  };
}

/** The facts every view shows: brand (a link that filters by it), award and year, the honour, the category, the note, the links. */
function Facts({ it, ctx, showAward }: { it: SurveyItem; ctx: Ctx; showAward: boolean }) {
  const award = ctx.awards.get(it.award);
  const src = sourceOf(it, award, sourcesPathOf(ctx.path));
  const cat = ctx.cats.get(it.cat);
  const look = lookupLinks(it);
  return (
    <>
      <p className="sv-brand">
        <a {...stateLink(ctx, { ...ctx.state, brand: it.brandNorm, page: 1 })} title={SV.brandFilter(it.brandNorm)}>
          {it.brand}
        </a>
      </p>
      {showAward && (
        <p className="sv-award">
          <span className={`sv-dot sv-a-${it.award}`} aria-hidden="true" />
          {award?.name} · {yearLabel(it.year)}
        </p>
      )}
      <p className="sv-honor">
        <span className={`sv-tier sv-tier-${it.tier}`}>{honorText(it)}</span>
        {cat && <span className="sv-cat">{cat.short}</span>}
      </p>
      <p className="sv-catlabel">{it.catLabel}</p>
      {it.veh.length > 0 && <p className="sv-veh">{it.veh.map(vehLabel).join("、")}</p>}
      {it.note && <p className="sv-note">{it.note}</p>}
      <p className="sv-links">
        <a href={src.href} {...(src.outside ? { rel: "noopener noreferrer nofollow" } : {})} title={src.label}>
          {SV.source}
        </a>
        {it.pic?.source && (
          <a href={it.pic.source} rel="noopener noreferrer nofollow">
            {SV.picSource}
          </a>
        )}
        <a href={look.images} target="_blank" rel="noopener noreferrer nofollow">
          {SV.lookImages}
        </a>
        <a href={look.video} target="_blank" rel="noopener noreferrer nofollow">
          {SV.lookVideo}
        </a>
        <a href={look.shop} target="_blank" rel="noopener noreferrer nofollow" title={SV.lookShop(look.shopName)}>
          Amazon
        </a>
      </p>
    </>
  );
}

/** The link that opens a toy's sheet. The browser side catches every a[data-item] (src/survey-client.tsx); without JavaScript it loads the page. */
const itemLink = (path: string, state: SurveyState, it: SurveyItem) => ({ href: surveyHref(path, { ...state, item: it.id }), "data-item": it.id, "aria-label": SV.open(it.name) });

/** A small picture card (shelves, the sheet's related toys): the picture, the name, the award and year. The whole card opens the sheet. */
export function PicCard({ it, path, awards, state }: { it: SurveyItem; path: string; awards: Map<string, SurveyAward>; state?: SurveyState }) {
  return (
    <li className="sv-pcard">
      <a {...itemLink(path, state ?? emptyState(), it)}>
        <span className="sv-pcard-pic">
          <Picture it={it} size="row" />
          {it.tier === "winner" && <span className="sv-pcard-win">{SV.win}</span>}
        </span>
        <span className="sv-pcard-name">{it.name}</span>
        <span className="sv-pcard-meta">
          <span className={`sv-dot sv-a-${it.award}`} aria-hidden="true" />
          {awards.get(it.award)?.name} {yearLabel(it.year)}
        </span>
      </a>
    </li>
  );
}

/** A row of picture cards that scrolls sideways, with a link to everything it stands for (or a button, for the random row). */
export function Shelf({ title, items, path, awards, state, more, onShuffle }: { title: string; items: SurveyItem[]; path: string; awards: Map<string, SurveyAward>; state?: SurveyState; more?: { href: string; count: number }; onShuffle?: () => void }) {
  if (items.length === 0) return null;
  return (
    <section className="sv-shelf">
      <h3>
        {title}
        {more && (
          <a className="sv-shelf-more" href={more.href} data-sv="">
            {SV.seeAll(more.count)}
          </a>
        )}
        {onShuffle && (
          <button type="button" className="sv-shelf-more sv-shuffle" onClick={onShuffle}>
            {SV.shuffle}
          </button>
        )}
      </h3>
      <ul className="sv-shelf-row">
        {items.map((it) => (
          <PicCard key={it.id} it={it} path={path} awards={awards} state={state} />
        ))}
      </ul>
    </section>
  );
}

/** A toy's sheet (browser only): the picture large, every fact and link, chips that filter the catalog by it, and related toys to keep browsing. */
function ItemSheet({ it, ctx, items }: { it: SurveyItem; ctx: Ctx; items: CatalogItem[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [it.id]);
  const close = () => (ctx.closeItem ? ctx.closeItem() : ctx.go?.({ ...ctx.state, item: "" }));
  const award = ctx.awards.get(it.award);
  const cat = ctx.cats.get(it.cat);
  const rel = relatedTo(it, items) as { brand: SurveyItem[]; peers: SurveyItem[] };
  const only = (f: Partial<SurveyState>) => stateLink(ctx, { ...emptyState(), view: ctx.state.view, ...f });
  return (
    <dialog
      ref={ref}
      className="sv-sheet"
      aria-labelledby="sv-sheet-name"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sv-sheet-in">
        <button type="button" className="sv-sheet-close" onClick={close} aria-label={SV.close}>
          ×
        </button>
        <div className="sv-sheet-top">
          <div className="sv-sheet-pic">
            <Picture it={it} size="card" />
          </div>
          <div className="sv-body">
            <h3 className="sv-name" id="sv-sheet-name">
              {it.name} <OwnMark it={it} />
            </h3>
            <Facts it={it} ctx={ctx} showAward />
            <p className="sv-chips sv-sheet-chips">
              <span className="meta">{SV.filterBy}</span>
              <a {...only({ brand: it.brandNorm })}>{it.brandNorm}</a>
              {cat && <a {...only({ cat: it.cat })}>{cat.short}</a>}
              <a {...only({ award: it.award, year: it.year === 0 ? CLASSIC_YEAR : String(it.year) })}>
                {award?.name} {yearLabel(it.year)}
              </a>
            </p>
          </div>
        </div>
        <Shelf title={SV.sameBrand(it.brandNorm)} items={rel.brand} path={ctx.path} awards={ctx.awards} state={ctx.state} />
        <Shelf title={SV.peers(cat?.short ?? "", yearLabel(it.year))} items={rel.peers} path={ctx.path} awards={ctx.awards} state={ctx.state} />
      </div>
    </dialog>
  );
}

/** A wall card: the picture and the name open the sheet; under them only what tells toys apart at a glance, and the three lookup links. */
function Card({ it, ctx }: { it: SurveyItem; ctx: Ctx }) {
  const look = lookupLinks(it);
  const out = { target: "_blank", rel: "noopener noreferrer nofollow" };
  return (
    <li className="sv-card">
      <a className="sv-card-open" {...itemLink(ctx.path, ctx.state, it)}>
        <span className="sv-pic">
          <Picture it={it} size="card" />
        </span>
        <span className="sv-name">{it.name}</span>
      </a>
      <OwnMark it={it} />
      <div className="sv-body">
        <p className="sv-brand">{it.brand}</p>
        <p className="sv-award">
          <span className={`sv-dot sv-a-${it.award}`} aria-hidden="true" />
          {ctx.awards.get(it.award)?.name} · {yearLabel(it.year)}
        </p>
        <p className="sv-honor">
          <span className={`sv-tier sv-tier-${it.tier}`}>{honorText(it)}</span>
        </p>
        {it.note && <p className="sv-note">{it.note}</p>}
        <p className="sv-links">
          <a href={look.images} {...out}>
            {SV.lookImages}
          </a>
          <a href={look.video} {...out}>
            {SV.lookVideo}
          </a>
          <a href={look.shop} {...out} title={SV.lookShop(look.shopName)}>
            Amazon
          </a>
        </p>
      </div>
    </li>
  );
}

function Row({ it, ctx }: { it: SurveyItem; ctx: Ctx }) {
  return (
    <li className="sv-row">
      <a className="sv-pic" {...itemLink(ctx.path, ctx.state, it)}>
        <Picture it={it} size="row" />
      </a>
      <div className="sv-body">
        <h4 className="sv-name">
          <a {...itemLink(ctx.path, ctx.state, it)} aria-label={undefined}>
            {it.name}
          </a>{" "}
          <OwnMark it={it} />
        </h4>
        <Facts it={it} ctx={ctx} showAward={false} />
      </div>
    </li>
  );
}

/** One filter as a select: the 全部 choice first, each option with the count it would give. Changing it applies at once (JavaScript). */
function Filter({ name, label, value, options, counts, ctx, wide }: { name: keyof SurveyState; label: string; value: string; options: { id: string; label: string }[]; counts: Record<string, number>; ctx: Ctx; wide?: boolean }) {
  const change = (e: ChangeEvent<HTMLSelectElement>) => ctx.go?.({ ...ctx.state, [name]: e.target.value, page: 1 });
  return (
    <label className={wide ? "sv-filter sv-filter-wide" : "sv-filter"}>
      <span>{label}</span>
      <select name={name} value={value} onChange={change} disabled={!ctx.go}>
        <option value="">
          {SV.all} ({counts[""] ?? 0})
        </option>
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={!counts[o.id] && o.id !== value}>
            {o.label} ({counts[o.id] ?? 0})
          </option>
        ))}
      </select>
    </label>
  );
}

/** Only a toy's sheet, for the survey's pages that have no catalog (the browser side mounts it where a toy was tapped). */
export function SurveySheet({ path, awards, categories, items, state, go, closeItem }: { path: string; awards: SurveyAward[]; categories: SurveyCategory[]; items: CatalogItem[]; state: SurveyState; go: (s: SurveyState, replace?: boolean) => void; closeItem: () => void }) {
  const open = state.item ? items.find((it) => it.id === state.item) : undefined;
  if (!open) return null;
  const ctx: Ctx = { path, awards: new Map(awards.map((a) => [a.id, a])), cats: new Map(categories.map((c) => [c.id, c])), state, go, closeItem };
  return <ItemSheet it={open} ctx={ctx} items={items} />;
}

/**
 * The whole catalog for a state. `items` are in catalog order (scripts/survey.mjs); `lookup` is synonymLookup of the owner's synonym groups.
 * Without `go` (the build) the controls are shown disabled: they need JavaScript, and the page says so.
 */
export function SurveyBrowser({ path, awards, categories, items, lookup, state, go, closeItem }: { lang?: Lang; path: string; awards: SurveyAward[]; categories: SurveyCategory[]; items: CatalogItem[]; lookup: Map<string, Set<string>>; state: SurveyState; go?: (s: SurveyState, replace?: boolean) => void; closeItem?: () => void }) {
  const ctx: Ctx = { path, awards: new Map(awards.map((a) => [a.id, a])), cats: new Map(categories.map((c) => [c.id, c])), state, go, closeItem };
  const open = state.item ? items.find((it) => it.id === state.item) : undefined;
  // a quick chip switches one filter on and off
  const chip = (label: string, on: boolean, next: Partial<SurveyState>) => (
    <a {...stateLink(ctx, { ...state, ...next, page: 1 })} aria-pressed={on} className={on ? "on" : undefined}>
      {label}
    </a>
  );
  const v = surveyView(items, state, lookup);
  const counts = v.counts as Record<string, Record<string, number>>;
  const years: number[] = yearsOf(items);
  // The brand list: every brand with 3 items or more (most first), plus the chosen one.
  const brands = countBy(items, (it: SurveyItem) => it.brandNorm).filter((b: { id: string; count: number }) => b.count >= 3 || b.id === state.brand);
  const filtered = state.q || state.award || state.year || state.cat || state.brand || state.tier || state.veh || state.pic;
  const body: ReactNode =
    v.items.length === 0 ? (
      <p className="sv-none">{SV.none}</p>
    ) : state.view === "wall" ? (
      <ul className="sv-wall">
        {v.items.map((it: CatalogItem) => (
          <Card key={it.id} it={it} ctx={ctx} />
        ))}
      </ul>
    ) : (
      groupByAwardYear(v.items).map((g: { award: string; year: number; items: CatalogItem[] }) => {
        const award = ctx.awards.get(g.award);
        const src = sourceOf(g.items[0]!, award, sourcesPathOf(ctx.path));
        return (
          <section key={`${g.award}-${g.year}`} className="sv-group">
            <h3>
              <span className={`sv-dot sv-a-${g.award}`} aria-hidden="true" />
              {award?.name} · {yearLabel(g.year)}
              <a className="sv-group-src" href={src.href} {...(src.outside ? { rel: "noopener noreferrer nofollow" } : {})} title={src.outside ? SV.sourceOf(award?.name ?? "", yearLabel(g.year)) : src.label}>
                {SV.source}
              </a>
            </h3>
            <ul className="sv-rows">
              {g.items.map((it) => (
                <Row key={it.id} it={it} ctx={ctx} />
              ))}
            </ul>
          </section>
        );
      })
    );
  return (
    <>
      <form className="sv-controls" role="search" action={path} method="get" onSubmit={(e) => e.preventDefault()}>
        <label className="sv-search">
          <span>{SV.search}</span>
          <input type="search" name="q" value={state.q} placeholder={SV.searchPlaceholder} autoComplete="off" disabled={!go} onChange={(e) => go?.({ ...state, q: e.target.value, page: 1 }, true)} />
        </label>
        <p className="sv-chips" aria-label={SV.quick}>
          {chip(`${SV.picOnly} (${counts.pic?.["1"] ?? 0})`, state.pic === "1", { pic: state.pic === "1" ? "" : "1" })}
          {chip(`${SV.winnersOnly} (${counts.tier?.winner ?? 0})`, state.tier === "winner", { tier: state.tier === "winner" ? "" : "winner" })}
          {chip(`${SV.vehOnly} (${counts.veh?.all ?? 0})`, state.veh !== "", { veh: state.veh ? "" : "all" })}
        </p>
        <details className="sv-more" open={Boolean(state.award || state.year || state.cat || state.brand || state.tier || state.veh) || undefined}>
          <summary>{SV.more}</summary>
          <div className="sv-filters">
          <Filter name="award" label={SV.award} value={state.award} ctx={ctx} counts={counts.award ?? {}} options={awards.map((a) => ({ id: a.id, label: a.name }))} />
          <Filter name="year" label={SV.year} value={state.year} ctx={ctx} counts={counts.year ?? {}} options={years.map((y) => ({ id: y === 0 ? CLASSIC_YEAR : String(y), label: yearLabel(y) }))} />
          <Filter name="cat" label={SV.cat} value={state.cat} ctx={ctx} counts={counts.cat ?? {}} options={categories.map((c) => ({ id: c.id, label: c.short }))} />
          <Filter name="tier" label={SV.tier} value={state.tier} ctx={ctx} counts={counts.tier ?? {}} options={TIERS.map((t: { id: string; label: string }) => ({ id: t.id, label: t.label }))} />
          <Filter name="veh" label={SV.veh} value={state.veh} ctx={ctx} counts={counts.veh ?? {}} options={[{ id: "all", label: SV.vehAll }, ...VEHICLE_SUBS.map((x: { id: string; label: string }) => ({ id: x.id, label: x.label }))]} />
          <Filter name="brand" label={SV.brand} value={state.brand} ctx={ctx} counts={counts.brand ?? {}} wide options={brands.map((b: { id: string }) => ({ id: b.id, label: b.id }))} />
        </div>
        </details>
      </form>
      <div className="sv-status-row">
        <p className="sv-status" role="status">
          {SV.found(v.matched, v.total)}
          {filtered && (
            <>
              {" · "}
              <a {...stateLink(ctx, { ...emptyState(), view: state.view })}>{SV.clear}</a>
            </>
          )}
        </p>
        <nav className="own-toggle sv-views" aria-label={SV.views}>
          {(["wall", "group"] as const).map((view) => (
            <a key={view} {...stateLink(ctx, { ...state, view, page: 1 })} aria-current={state.view === view ? "page" : undefined}>
              {view === "group" ? SV.viewGroup : SV.viewWall}
            </a>
          ))}
        </nav>
      </div>
      {v.notes.length > 0 && (
        <p className="meta sv-synonyms">
          {SV.synonyms}
          {v.notes.map((n: { word: string; alts: string[] }) => `${n.word} → ${n.alts.join("、")}`).join("；")}
        </p>
      )}
      {body}
      {open && go && <ItemSheet it={open} ctx={ctx} items={items} />}
      {v.pages > 1 && (
        <nav className="pager" aria-label={SV.pages}>
          {v.page > 1 ? <a rel="prev" {...stateLink(ctx, { ...state, page: v.page - 1 })}>{SV.prev}</a> : <span />}
          <span>{SV.page(v.page, v.pages)}</span>
          {v.page < v.pages ? <a rel="next" {...stateLink(ctx, { ...state, page: v.page + 1 })}>{SV.next}</a> : <span />}
        </nav>
      )}
    </>
  );
}
