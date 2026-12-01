// The toy survey page (only): fetch its data file once, then render the catalog (src/SurveyCatalog.tsx) for the state in the address and keep the
// address in step (?q=&award=&year=&cat=&brand=&tier=&veh=&view=&page=). The links of the statistics and charts (data-sv) filter in place.
// The server-rendered first page stays on screen until the data is here (and stays if the fetch fails; every link then loads the page).
import { createRoot } from "react-dom/client";
import { Shelf, SV, SurveyBrowser, SurveySheet, type CatalogItem, type SurveyState } from "./SurveyCatalog";
import { isPlainClick } from "./cards";
import { luckyPick, parseSurveyState, searchText, surveyHref, synonymLookup, yearsOf, CLASSIC_YEAR } from "./survey-core.mjs";
import type { SurveyData } from "./types";

// #survey is the catalog (its own page); #survey-sheet is on the survey's other pages, where only a toy's sheet opens (over the page) and
// every filter leads to the catalog page.
const browse = document.getElementById("survey");
const host = browse ?? document.getElementById("survey-sheet");
if (host) {
  const path = host.dataset.path ?? location.pathname;
  const catalog = document.getElementById("catalog");
  void fetch(host.dataset.data!)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SurveyData>;
    })
    .then((data) => {
      const awards = new Map(data.awards.map((a) => [a.id, a]));
      const cats = new Map(data.categories.map((c) => [c.id, c]));
      const items: CatalogItem[] = data.items.map((it) => ({ ...it, text: searchText(it, awards.get(it.award), cats.get(it.cat)) }));
      const lookup = synonymLookup(data.synonyms);
      const known = {
        awards: data.awards.map((a) => a.id),
        years: yearsOf(items).map((y: number) => (y === 0 ? CLASSIC_YEAR : String(y))),
        cats: data.categories.map((c) => c.id),
        brands: new Set(items.map((it) => it.brandNorm)),
        ids: new Set(items.map((it) => it.id)),
      };
      const root = createRoot(host);
      const read = (): SurveyState => parseSurveyState(location.search, known);
      // the sheet of a toy is one history entry: going from toy to toy replaces it, and closing goes back when this page opened it
      let sheetPushed = false;
      const closeItem = () => {
        if (sheetPushed) history.back();
        else go({ ...read(), item: "" }, true);
      };
      // the address of a state: on the catalog page everything is in it; elsewhere only the open toy, on this page's own address
      const addr = (state: SurveyState) => (browse ? surveyHref(path, state) : `${location.pathname}${state.item ? `?item=${encodeURIComponent(state.item)}` : ""}`);
      const draw = (state: SurveyState) =>
        root.render(
          browse ? (
            <SurveyBrowser path={path} awards={data.awards} categories={data.categories} items={items} lookup={lookup} state={state} go={go} closeItem={closeItem} />
          ) : (
            <SurveySheet path={path} awards={data.awards} categories={data.categories} items={items} state={state} go={go} closeItem={closeItem} />
          ),
        );
      // typing replaces the address (one history entry per search, not per letter); every other change adds one
      const go = (state: SurveyState, replace = false) => {
        const before = read();
        // a filter chosen in a sheet on a page without the catalog: go to the catalog page
        if (!browse && !state.item && surveyHref(path, state) !== path) {
          location.assign(surveyHref(path, state));
          return;
        }
        const href = addr(state);
        const nextToy = Boolean(before.item && state.item);
        if (replace || nextToy) history.replaceState(null, "", href);
        else history.pushState(null, "", href);
        if (state.item && !before.item) sheetPushed = true;
        if (!state.item) sheetPushed = false;
        draw(state);
        // a new page, another view, or a filter chosen inside a sheet: show the catalog from its top
        if (!replace && !state.item && (state.page !== before.page || state.view !== before.view || before.item)) catalog?.scrollIntoView();
      };
      window.addEventListener("popstate", () => {
        sheetPushed = false;
        draw(read());
      });
      document.addEventListener("click", (e) => {
        if (!isPlainClick(e)) return;
        const target = e.target as Element | null;
        // a toy anywhere on the page (shelves, wall, list, another toy's sheet): open its sheet over what is on screen
        const toy = target?.closest?.("a[data-item]");
        if (toy instanceof HTMLAnchorElement && known.ids.has(toy.dataset.item ?? "")) {
          e.preventDefault();
          go({ ...read(), item: toy.dataset.item! });
          return;
        }
        // a shelf, statistics or chart link: filter in place and bring the catalog into view
        const a = target?.closest?.("a[data-sv]");
        if (!(a instanceof HTMLAnchorElement || a instanceof SVGAElement)) return;
        const url = new URL(a instanceof HTMLAnchorElement ? a.href : a.href.baseVal, location.href);
        if (!browse || url.pathname !== path) return;
        e.preventDefault();
        const state = parseSurveyState(url.search, known);
        history.pushState(null, "", surveyHref(path, state));
        draw(state);
        catalog?.scrollIntoView();
      });
      const first = read();
      draw(first);
      if (browse && surveyHref(path, { ...first, item: "" }) !== path) catalog?.scrollIntoView();
      // the random shelf: the build shows a fixed pick, the browser a fresh one each time
      const lucky = document.getElementById("sv-lucky");
      if (lucky) {
        const luckyRoot = createRoot(lucky);
        const shuffle = () => luckyRoot.render(<Shelf title={lucky.dataset.title ?? SV.shuffle} items={luckyPick(items)} path={path} awards={awards} onShuffle={shuffle} />);
        shuffle();
      }
    })
    .catch(() => {
      /* keep the server-rendered page */
    });
}
