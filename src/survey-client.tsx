// The toy survey page (only): fetch its data file once, then render the catalog (src/SurveyCatalog.tsx) for the state in the address and keep the
// address in step (?q=&award=&year=&cat=&brand=&tier=&veh=&view=&page=). The links of the statistics and charts (data-sv) filter in place.
// The server-rendered first page stays on screen until the data is here (and stays if the fetch fails; every link then loads the page).
import { createRoot } from "react-dom/client";
import { SurveyBrowser, type CatalogItem, type SurveyState } from "./SurveyCatalog";
import { isPlainClick } from "./cards";
import { parseSurveyState, searchText, surveyHref, synonymLookup, yearsOf, CLASSIC_YEAR } from "./survey-core.mjs";
import type { SurveyData } from "./types";

const host = document.getElementById("survey");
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
      };
      const root = createRoot(host);
      const read = (): SurveyState => parseSurveyState(location.search, known);
      const draw = (state: SurveyState) => root.render(<SurveyBrowser path={path} awards={data.awards} categories={data.categories} items={items} lookup={lookup} state={state} go={go} />);
      // typing replaces the address (one history entry per search, not per letter); every other change adds one
      const go = (state: SurveyState, replace = false) => {
        const before = read();
        const href = surveyHref(path, state);
        if (replace) history.replaceState(null, "", href);
        else history.pushState(null, "", href);
        draw(state);
        if (!replace && (state.page !== before.page || state.view !== before.view)) catalog?.scrollIntoView();
      };
      window.addEventListener("popstate", () => draw(read()));
      // a statistics or chart link: filter in place and bring the catalog into view
      document.addEventListener("click", (e) => {
        const a = (e.target as Element | null)?.closest?.("a[data-sv]");
        if (!(a instanceof HTMLAnchorElement || a instanceof SVGAElement) || !isPlainClick(e)) return;
        const url = new URL(a instanceof HTMLAnchorElement ? a.href : a.href.baseVal, location.href);
        if (url.pathname !== path) return;
        e.preventDefault();
        const state = parseSurveyState(url.search, known);
        history.pushState(null, "", surveyHref(path, state));
        draw(state);
        catalog?.scrollIntoView();
      });
      draw(read());
      if (location.search) catalog?.scrollIntoView();
    })
    .catch(() => {
      /* keep the server-rendered page */
    });
}
