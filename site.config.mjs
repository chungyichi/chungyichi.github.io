// Everything that is "the site" rather than "a post". Plain JS so build scripts and React share it.
export const site = {
  title: { zh: "Chungyi Chi", en: "Chungyi Chi" },
  tagline: { zh: "認識我是你一生最大的榮幸", en: "Systems, verification and open source" },
  // The island game (a day in the life): a static game under /island/. The home card shows these texts and opens the "my games" page below (not the game itself);
  // it appears only in the languages that have a `title` here (zh for now). The "my games" page reuses them for the island's card.
  island: {
    title: { zh: "重禕的一天" },
    kicker: { zh: "小遊戲" },
    blurb: { zh: "5:30 起床，送兒子上托嬰，趕在 10:00 前到麥當勞鏟薯條。一座台灣形狀的小島，和身邊的人過一天。" },
    cta: { zh: "開始玩" },
    picture: "/media/games/island/card.webp",
  },
  // The old games page (遊樂區, /play/) was merged into 我的遊戲 on 2026-11-13: no menu item; public/play/index.html only redirects.
  // The games I make myself (not the 遊戲庫 shelf, which is the Steam / NS / PS collection): one page, /<lang>/<slug>/, with a card per game (see README "My games").
  // The page, its menu item and the home card's link exist only in the languages that have a `title` here (zh for now). `title` is the page name AND the menu label.
  //   games[]  id (the card's anchor), `use: "island"` takes title, kicker, blurb and picture from `island` above; otherwise give them here.
  //            platform, status, cta { zh }; updated "YYYY-MM-DD"; news { zh } (the line in 最新更新); href (the game's address; "" = not public: a disabled button)
  myGames: {
    slug: "my-games",
    title: { zh: "作品" },   // the menu label and the page name; the address stays /my-games/
    intro: { zh: "我自己做的小遊戲，都在瀏覽器裡玩，不用安裝。" },
    games: [
      { id: "island", use: "island", platform: { zh: "瀏覽器（電腦、手機都可以）" }, status: { zh: "已公開 · v1.0.0" }, updated: "2026-11-04", news: { zh: "重禕的一天 上線" }, cta: { zh: "開始玩" }, href: "/island/" },
      { id: "toast-brawl", title: { zh: "獵命師之全麥吐司大起司" }, kicker: { zh: "3D 對戰小遊戲 · 開發中" }, picture: "/media/games/toast-brawl/card.webp",
        blurb: { zh: "動作對戰小遊戲，手機瀏覽器就能玩。25 個吐司角色和幾隻動物，可以裝命格，瞄準後把人打飛。致敬百變恰吉，還沒有完成。" },
        platform: { zh: "瀏覽器（手機可玩，電腦也可以）" }, status: { zh: "已公開 · v0.1.0" }, updated: "2026-11-12", news: { zh: "獵命師之全麥吐司大起司 第一版上線" }, cta: { zh: "開始玩" }, href: "/toast-brawl/" },
      { id: "grandma-photo", title: { zh: "阿嬤都比你會拍" }, kicker: { zh: "3D 構圖練習小遊戲" }, picture: "/media/games/grandma-photo/card.webp",
        blurb: { zh: "在小場景裡走動找位置、選焦段、按快門，練拍照構圖。拍完阿嬤會打分數，拍不好她會唸你。手機瀏覽器就能玩。" },
        platform: { zh: "瀏覽器（手機可玩，電腦也可以）" }, status: { zh: "已公開 · v0.1.0" }, updated: "2026-12-15", news: { zh: "阿嬤都比你會拍 上線" }, cta: { zh: "開始玩" }, href: "/grandma-photo/" },
      // HELD BACK (2026-11-12): the street-sketch card is not published yet. Its cover is a local-only preview that shows a real school's sign, and it is not in the media
      // release, so the deploy check failed on it. Put the entry back when the cover is cleared and pushed with scripts/media.sh.
      // // LOCAL PREVIEW ASSET: the cover was copied by hand from ~/sites/daniao-legend/sdf3d/assets/cover_wide.webp into content/games/media/street-sketch/ (git-ignored, not in the
      // // media release yet), so a deploy would not have it. It shows a real school's sign (復興國民小學). Not public: no href.
      // { id: "street-sketch", title: { zh: "街區草圖" }, kicker: { zh: "3D 小遊戲 · 名稱暫定" }, picture: "/media/games/street-sketch/cover.webp",
      // blurb: { zh: "手繪墨線草圖畫風的 3D 小遊戲。照我記憶中的樣子，重建台南復興國小附近的街區，帶一隻小狗在街上走走看看。" },
      // platform: { zh: "瀏覽器（手機可玩）" }, status: { zh: "內測中，尚未公開" }, updated: "2026-11-07", news: { zh: "街區草圖 內測中" }, cta: { zh: "即將推出" }, href: "" },
    ],
  },
  // The toy survey (玩具調查): six toy awards 2015-2027 from the owner's own compilation (data/toy-survey/, see README "Toy survey"). One page, /<lang>/<slug>/,
  // its own menu item (after 作品), only in the languages that have a `title` here (zh: the data's labels are Chinese and nothing is machine-translated).
  toySurvey: {
    slug: "toy-survey",
    title: { zh: "玩具調查" },
    intro: { zh: "美國 TOTY、英國 DreamToys、日本おもちゃ大賞、德國 ToyAward、Oppenheim、瑞典 Årets Leksak，2015 到 2027 年的得獎與入圍玩具，一份清單看完。" },
    note: { zh: "名單是我整理的，每一屆都附上官方來源，以官方公布為準。品牌名稱已經合併成同一種寫法，類別是我分的，原本的獎項類別也一起列出。" },
  },
  author: "Chungyi Chi",
  baseUrl: "https://chungyichi.github.io",
  github: "https://github.com/chungyichi",
  langs: ["zh", "en"],
  defaultLang: "zh",
  // false hides the language switcher (the English pages still build and work at /en/, i18n stays); "/" then always opens defaultLang.
  languageSwitcher: false,
  // Posts live in content/<section>/ ; content/_private/<section>/ is git-ignored and only shown by `npm run dev`.
  // A section with `grid` is a picture grid instead of a text list (the toy library, the books; see README "Toys" and "Books"):
  //   perPage  cards per page (a grid shows more than a text list)
  //   owners   who a post belongs to / is for: `owner: me` in the front matter. Each one is a filter button on the section's one page, /zh/<section>/?owner=<id> (filtered in the browser).
  //            Pages show the owner as an icon (person | block | star | tag, drawn in src/icons.tsx) in a colour (--owner-<id> in src/styles/tokens.css), never as text.
  //            `short` (optional {zh, en}): a shorter name for the small owner chips on the search page (the title is used when absent)
  //   facets   more filters that combine with the owner, in the address too (?own=no&type=comic): own | type (books), platform (games)
  //   platforms (games) the platform ids a game may list (`platform: steam, ps`), each with its shown name
  //   ownerLabel, empty, scope  the filter's name, the text of an empty grid, the search page's scope button
  // One menu item for several grid sections (2026-11-14): `title` is the menu label; `sections` are shown as tabs on each of their pages.
  // The menu item opens the first one. Their addresses do not change.
  collection: { title: { zh: "收藏", en: "Collection" }, sections: ["toys", "books", "games"] },
  sections: [
    { id: "tech", title: { zh: "技術", en: "Tech" } },
    { id: "life", title: { zh: "生活", en: "Life" } },
    { id: "toys", title: { zh: "玩具庫", en: "Toys" },   // one post per toy
      grid: { perPage: 24, ownerLabel: { zh: "擁有者", en: "Owner" }, empty: { zh: "還沒有玩具。", en: "No toys yet." }, scope: { zh: "玩具", en: "Toys" },
        owners: [
          { id: "me", title: { zh: "我", en: "Me" }, icon: "person" },
          { id: "son", title: { zh: "兒子(紀大哥)", en: "Son" }, short: { zh: "兒子", en: "Son" }, icon: "block" },
          { id: "brother", title: { zh: "弟弟", en: "Brother" }, icon: "star" },
        ] } },
    { id: "books", title: { zh: "書庫", en: "Books" },   // one post per book; `owner` is who reads it
      // authors: the one spelling of each author. A book's `author` (several: comma separated) must be a name or an alias here; an alias is
      // rewritten to the name at build and `npm run check` fails for any other author. A new author is a new entry: { name, aliases: [...] }.
      // facets: more filters next to the owners that combine with them (see FACETS in src/toys.mjs): own = ?own=no (`own: no` = only read), type = 小說 | 漫畫
      grid: { perPage: 48, facets: ["type", "own"], authors: [{ name: "R．A．薩爾瓦多", aliases: ["R.A. Salvatore", "R. A. Salvatore", "薩爾瓦多"] },
      { name: "葛雷克．凱斯", aliases: ["Greg Keyes", "Gregory Keyes", "J. Gregory Keyes", "葛雷克·凱斯", "凱斯"] },
      { name: "荒川弘", aliases: ["Hiromu Arakawa", "荒川 弘", "荒川宏"] },
      { name: "柴田啓子", aliases: ["柴田ケイコ", "Keiko Shibata", "柴田 啓子"] },
      { name: "田中光", aliases: ["田中 光"] },
      { name: "艾瑞．卡爾", aliases: ["Eric Carle", "艾瑞·卡爾", "艾瑞‧卡爾"] },
      { name: "比爾．馬丁", aliases: ["Bill Martin Jr.", "Bill Martin", "比爾·馬丁", "比爾‧馬丁"] },
      { name: "傑茲．阿波羅", aliases: ["Jez Alborough", "傑茲·阿波羅", "傑茲‧阿波羅"] },
      { name: "風車編輯部", aliases: [] },
      { name: "入山智", aliases: ["Satoshi Iriyama"] },
      { name: "全民熙", aliases: ["전민희", "Jeon Min-hee", "Jeon Minhee"] },
      { name: "史蒂芬．金", aliases: ["Stephen King", "史蒂芬·金", "史蒂芬‧金", "史蒂芬金"] },
      { name: "羅伯特．喬丹", aliases: ["Robert Jordan", "羅伯特·喬丹", "羅伯特‧喬丹", "喬丹"] },
      { name: "泰瑞．古德坎", aliases: ["Terry Goodkind", "泰瑞·古德坎", "泰瑞‧古德坎", "古德金德"] },
      { name: "米雪兒．佩弗", aliases: ["Michelle Paver", "米雪兒·佩弗", "米歇爾·佩弗", "米歇爾．佩弗"] },
      { name: "蘇珊娜．克拉克", aliases: ["Susanna Clarke", "蘇珊娜·克拉克", "蘇珊娜‧克拉克"] },
      { name: "李榮道", aliases: ["이영도", "Lee Yeongdo", "Lee Young-do", "李榮度"] },
      { name: "瑪格麗特．魏絲", aliases: ["Margaret Weis", "瑪格麗特·魏絲", "瑪格麗特‧魏絲"] },
      { name: "崔西．西克曼", aliases: ["Tracy Hickman", "崔西·西克曼", "崔西‧西克曼"] },
      { name: "星子", aliases: [] },
      { name: "第年秒", aliases: [] },
      { name: "莫仁", aliases: ["Moren"] },
      { name: "신노아", aliases: ["Shin Noah", "申諾亞"] },
      { name: "烽火戲諸侯", aliases: ["烽火戏诸侯"] },
      { name: "最白的烏鴉", aliases: ["最白的乌鸦"] },
      { name: "聖騎士的傳說", aliases: ["圣骑士的传说"] },
      { name: "臥牛真人", aliases: ["卧牛真人"] },
      { name: "歡顏笑語", aliases: ["欢颜笑语"] },
      { name: "隱語者", aliases: ["隐语者"] },
      { name: "三天兩覺", aliases: ["三天两觉"] },
      { name: "丹．布朗", aliases: ["Dan Brown", "丹·布朗", "丹‧布朗"] },
      { name: "布蘭登．山德森", aliases: ["Brandon Sanderson", "布蘭登·山德森", "布蘭登‧山德森", "山德森"] },
      { name: "吳明益", aliases: [] },
      { name: "杉井光", aliases: ["Hikaru Sugii"] },
      { name: "寺尾哲也", aliases: ["Tetsuya Terao"] },
      { name: "陳郁如", aliases: [] },
      { name: "史蒂夫．斯托克曼", aliases: ["Steve Stockman", "史蒂夫·斯托克曼", "史蒂夫‧斯托克曼"] },
      { name: "瓊妮．賽門", aliases: ["Joanie Simon", "瓊妮·賽門", "瓊妮‧賽門"] },
      { name: "青山裕企", aliases: ["Yuki Aoyama"] },
      { name: "麥可．弗里曼", aliases: ["Michael Freeman", "麥可·弗里曼", "麥可‧弗里曼"] },
      { name: "賈德．戴蒙", aliases: ["Jared Diamond", "賈德·戴蒙", "賈德‧戴蒙"] },
      { name: "李維菁", aliases: [] },
      { name: "娥蘇拉．勒瑰恩", aliases: ["Ursula K. Le Guin", "娥蘇拉·勒瑰恩", "娥蘇拉‧勒瑰恩"] },
      { name: "尼爾．弗格森", aliases: ["Niall Ferguson", "尼尔·弗格森", "尼爾·弗格森"] }],
        ownerLabel: { zh: "誰在看", en: "Reader" }, empty: { zh: "還沒有書。", en: "No books yet." }, scope: { zh: "書", en: "Books" },
        owners: [
          { id: "me", title: { zh: "我", en: "Me" }, icon: "person" },
          { id: "son", title: { zh: "兒子", en: "Son" }, icon: "block" },
        ] } },
    { id: "games", title: { zh: "遊戲庫", en: "Games" },   // one post per game; `owner` is who plays it
      grid: { perPage: 24, facets: ["platform"], ownerLabel: { zh: "擁有者", en: "Owner" },
        owners: [{ id: "me", title: { zh: "我", en: "Me" }, icon: "person" }, { id: "brother", title: { zh: "弟弟", en: "Brother" }, icon: "star" }],
        platforms: [{ id: "steam", title: "Steam" }, { id: "ns", title: "NS" }, { id: "ns2", title: "NS2" }, { id: "ps", title: "PS" }, { id: "other", title: "其他" }],
        empty: { zh: "還沒有遊戲。", en: "No games yet." }, scope: { zh: "遊戲", en: "Games" } } },   // `owner` is whose copy it is (only people who have games are listed)
  ],
  // Picture for sharing pages that have none of their own (a 1200x630 JPEG in public/); absent file = no default picture.
  ogImage: "/og-default.jpg",
  // Share previews of the pages people send around (see README "Share previews"). Key: home | toys | books | games | search | tags | mygames.
  //   description  { zh, en }; {n} = published posts of that section in that language (filled at build time). A page without an entry keeps its old description.
  //   image        optional "<section>/<slug>" of a published post with an og.jpg; missing post or file = the default picture (one warning in the build output)
  meta: {
    home: { description: { zh: "認識我是你一生最大的榮幸。收藏、書庫、遊戲庫，還有我們三個人的裝備欄。", en: "Chungyi Chi's site: toys, books, games and our equipment sheets." } },
    toys: { description: { zh: "我們家的玩具收藏，共 {n} 件：戰鬥陀螺、公仔、迪士尼爆米花桶。", en: "Our toy collection: {n} items, mostly Beyblade X tops, figures and Disney popcorn buckets." }, image: "toys/mayday-max" },
    books: { description: { zh: "共 {n} 本書，奇幻小說和網路小說，也有原名與作者資料。", en: "{n} books: fantasy and web novels, with original titles and authors." } },
    games: { description: { zh: "Steam、NS、NS2、PS 上的遊戲，共 {n} 款，記下已經買過的，不要重複買。", en: "Games on Steam, NS, NS2 and PS: {n} so far, so we do not buy the same one twice." } },
    search: { description: { zh: "搜尋標題、摘要與標籤，也能依誰的、類型、平台篩選。", en: "Search titles, summaries and tags. Filter by owner, type or platform." } },
    tags: { description: { zh: "所有標籤，點一個看用到它的文章與收藏。", en: "All tags. Pick one to see the posts and items that use it." } },
    mygames: { description: { zh: "我自己做的小遊戲：重禕的一天，還有內測中的街區草圖。" } },
    toysurvey: { description: { zh: "六個玩具大獎 2015 到 2027 年，共 {n} 件得獎與入圍玩具：可以搜尋、篩選，也有統計圖。" } },
  },
  postsPerPage: 10,
  // Posts on the home page, as "<section>/<slug>" (a post missing in a language is skipped); newest first. An empty list shows the latest few.
  featured: ["tech/site-design", "tech/technique-behind-git", "life/part-1", "life/2023-nikko-day-1-jr", "life/2019-day-1"],
  // Toys in the home page's picture carousel (between the motto and the featured posts), "toys/<slug>" in this order; unpublished ones are skipped, none hides the carousel.
  featuredToys: ["toys/traxxas-trx4m-defender", "toys/mayday-max", "toys/mivi-king-of-destruction-3", "toys/soc-franky-general", "toys/mcdonalds-eva-robots", "toys/hot-wheels-city-ultimate-t-rex-transporter"],
  // Equipment slots (裝備欄): the home page's character-sheet carousel (see README "Equipment slots").
  // <person>: { <slot>: { item: "<section>/<slug>" of a published toy or game (a book cannot be equipped), rarity: poor | common | uncommon | rare | epic | legendary (default rare) } }
  // slots: head neck shoulder back chest shirt wrist hands | waist legs feet ring1 ring2 trinket1 trinket2 emblem | mainhand offhand. An item once per person.
  // A DRAFT first pick (by loose theme), edit freely. `npm run check` fails for an unknown slot or rarity, an item that is not a published toy or game (a book is refused), or an item twice for one person.
  //
  // profile (optional, per person): level, title and mood shown under the name on the home sheet.
  //   Refreshed 2026-11-25 from the real collection: level = unlocked achievements + 1 (a plain number, so raise it by hand when more unlock), title = the achievement that fits now.
  //   level  a whole number >= 1;  title  "text" | { zh, en } | "ach:<achievement id>" (the title that achievement grants, shown once it is unlocked);
  //   mood   { zh, en, icon } with one simple emoji (or none)
  gear: {
    // What orbits the stick figure of the home overview (the word cloud): "items" (the equipped things, coloured by rarity; default) or "title" (title, level, mood and unlocked achievements). Not a person.
    overview: "items",
    // Re-picked 2026-11-25 from the real collection: all 18 slots where there are enough things. Slot fit and rarity are a loose theme pick (the data has no ratings or hours), edit freely.
    me: {
      head: { item: "toys/mayday-max", rarity: "legendary" },            // 25th anniversary 究極合體, NT$15,525: the most expensive thing
      neck: { item: "games/zelda-breath-of-the-wild", rarity: "legendary" },
      shoulder: { item: "games/witcher-3", rarity: "legendary" },
      back: { item: "games/death-stranding", rarity: "epic" },           // carrying the cargo on the back
      chest: { item: "toys/mivi-king-of-destruction-3", rarity: "epic" },   // 1/6 figure
      shirt: { item: "games/tunic", rarity: "rare" },                   // TUNIC, the tunic
      wrist: { item: "games/celeste", rarity: "rare" },
      hands: { item: "games/portal-2", rarity: "epic" },               // the portal gun
      waist: { item: "games/black-myth-wukong", rarity: "legendary" },   // the staff at the belt
      legs: { item: "games/the-elder-scrolls-v-skyrim-special-edition", rarity: "legendary" },
      feet: { item: "toys/traxxas-trx4m-defender", rarity: "epic" },    // the new favourite: a 1/18 crawler on four wheels
      ring1: { item: "games/dave-the-diver", rarity: "rare" },
      ring2: { item: "games/clair-obscur-expedition-33", rarity: "epic" },
      trinket1: { item: "games/microsoft-flight-simulator-2020", rarity: "rare" },
      trinket2: { item: "games/slay-the-spire", rarity: "rare" },
      emblem: { item: "toys/east-star-lpg-truck", rarity: "uncommon" },   // the RC gas truck
      mainhand: { item: "games/elden-ring", rarity: "legendary" },      // the sword-and-shield game
      offhand: { item: "toys/yoyo-dragon-claw", rarity: "rare" },       // a yo-yo is a weapon too
      profile: { level: 11, title: "ach:rc-driver", mood: { zh: "在玩遙控車", en: "Driving RC cars", icon: "\u{1F699}" } },
    },
    son: {
      head: { item: "toys/playmate-air", rarity: "epic" },             // the priciest one (about NT$7,000-8,000)
      neck: { item: "toys/basilic-play-table-2", rarity: "uncommon" },
      shoulder: { item: "toys/dvargmas", rarity: "uncommon" },         // a play tunnel
      back: { item: "toys/kidus-clown-sofa", rarity: "rare" },         // his own armchair
      chest: { item: "toys/weplay-big-blocks-45", rarity: "rare" },    // the big 45-piece set
      wrist: { item: "toys/ikea-majbagge-explorer-set", rarity: "common" },   // the compass has a wrist strap
      hands: { item: "toys/fisher-price-animal-piano", rarity: "uncommon" },   // a piano played by kicking
      waist: { item: "toys/grejsimojs", rarity: "uncommon" },          // the balance board
      legs: { item: "toys/bebehaha-rocking-car", rarity: "uncommon" },
      feet: { item: "toys/buzz-lightyear-ride-on", rarity: "rare" },   // a vehicle you ride
      ring1: { item: "toys/anpanman-pullback-car", rarity: "common" },
      ring2: { item: "toys/anpanman-pullback-train", rarity: "common" },
      trinket1: { item: "toys/my-first-book-4", rarity: "rare" },      // cloth book, NT$1,856
      trinket2: { item: "toys/anpanman-pullback-rainbow-train", rarity: "common" },
      mainhand: { item: "toys/uppsta", rarity: "common" },             // a hitting toy: NT$299
      offhand: { item: "toys/anpanman-steering-wheel", rarity: "rare" },   // round, like a shield
      profile: { level: 3, title: "ach:picture-books", mood: { zh: "坐在小沙發上", en: "In his armchair", icon: "\u{1F6CB}\uFE0F" } },
    },
    brother: {
      head: { item: "toys/soc-franky-general", rarity: "legendary" },  // die-cast robot (超合金)
      neck: { item: "toys/beyx-cx-16", rarity: "epic" },               // the alternate-colour edition
      shoulder: { item: "toys/beyx-ux-20", rarity: "rare" },
      back: { item: "toys/beyx-ux-17", rarity: "rare" },
      chest: { item: "toys/mcdonalds-eva-robots", rarity: "uncommon" },   // the transforming robots from a meal
      shirt: { item: "toys/beyx-bx-49", rarity: "uncommon" },
      wrist: { item: "toys/beyx-cx-12", rarity: "rare" },
      hands: { item: "toys/beyx-bxg-57", rarity: "epic" },             // the EVA collaboration
      waist: { item: "toys/beyx-ux-11", rarity: "rare" },
      legs: { item: "toys/beyx-cx-13", rarity: "rare" },
      feet: { item: "toys/beyx-ux-15-01", rarity: "rare" },
      ring1: { item: "toys/hkdl-cookieann-train-popcorn", rarity: "uncommon" },
      ring2: { item: "toys/beyx-cx-02", rarity: "uncommon" },
      trinket1: { item: "toys/usj-eva-unit01-popcorn", rarity: "epic" },   // popcorn buckets are trinkets
      trinket2: { item: "toys/tdr-monsters-inc-popcorn", rarity: "rare" },
      emblem: { item: "toys/beyx-ux-01", rarity: "rare" },
      mainhand: { item: "toys/beyx-bx-01", rarity: "epic" },           // the first blade of the line, "God Sword"
      offhand: { item: "toys/usj-minion-bottle", rarity: "rare" },     // a bottle
      profile: { level: 5, title: "ach:bey-ux", mood: { zh: "轉陀螺中", en: "Spinning tops", icon: "\u{1F300}" } },
    },
  },
  // Achievements (成就), shown on the 閱歷 tab of the home gear block; each is judged for every person from the published posts (src/achievements.mjs).
  // { id, name, desc, title (the title it unlocks, usable as a profile title "ach:<id>"), rule }. A rule is data:
  //   kind  count (posts of a section) | volumes (volumes of books) | tag (things that carry a tag) | things (all things) | item (volumes / quantity of one post)
  //   section toys | books, tag, own "yes" | "no" (books we have / only read), owner (the person it is for; the others stay locked), item "books/slug", min (the goal)
  achievements: [
    { id: "fantasy-5", name: { zh: "奇幻讀者", en: "Fantasy Reader" }, desc: { zh: "閱讀 5 本奇幻", en: "Read 5 fantasy books" }, title: { zh: "奇幻旅人", en: "Fantasy Wanderer" }, rule: { kind: "count", section: "books", tag: "奇幻", owner: "me", min: 5 } },
    { id: "wheel-of-time", name: { zh: "讀完時光之輪", en: "Wheel of Time, Done" }, desc: { zh: "讀完《時光之輪》全部 21 卷", en: "Finish all 21 volumes of The Wheel of Time" }, title: { zh: "時光編織者", en: "Weaver of Time" }, rule: { kind: "item", item: "books/wheel-of-time", owner: "me", min: 21 } },
    { id: "web-reader", name: { zh: "網文讀者", en: "Web Novel Reader" }, desc: { zh: "讀 5 本網路小說", en: "Read 5 web novels" }, title: { zh: "網文老司機", en: "Web Novel Veteran" }, rule: { kind: "count", section: "books", own: "no", owner: "me", min: 5 } },
    { id: "hundred-volumes", name: { zh: "讀滿百卷", en: "A Hundred Volumes" }, desc: { zh: "共讀 100 卷", en: "Read 100 volumes in all" }, title: { zh: "百卷書蟲", en: "Bookworm" }, rule: { kind: "volumes", owner: "me", min: 100 } },
    { id: "collector", name: { zh: "收藏家", en: "Collector" }, desc: { zh: "擁有 50 件東西", en: "Own 50 things" }, title: { zh: "收藏大師", en: "Master Collector" }, rule: { kind: "things", owner: "me", min: 50 } },
    { id: "toy-trove", name: { zh: "玩具滿箱", en: "Toy Trove" }, desc: { zh: "擁有 20 款玩具", en: "Own 20 different toys" }, title: { zh: "玩具大亨", en: "Toy Tycoon" }, rule: { kind: "count", section: "toys", owner: "brother", min: 20 } },
    { id: "bey-starter", name: { zh: "陀螺入門", en: "Top Starter" }, desc: { zh: "弟弟有 10 個戰鬥陀螺", en: "Brother has 10 battle tops" }, title: { zh: "陀螺新手", en: "Top Rookie" }, rule: { kind: "tag", tag: "戰鬥陀螺", owner: "brother", min: 10 } },
    { id: "bey-master", name: { zh: "陀螺大師", en: "Top Master" }, desc: { zh: "弟弟有 50 個戰鬥陀螺", en: "Brother has 50 battle tops" }, title: { zh: "陀螺大師", en: "Top Master" }, rule: { kind: "tag", tag: "戰鬥陀螺", owner: "brother", min: 50 } },
    { id: "anpanman-fan", name: { zh: "麵包超人迷", en: "Anpanman Fan" }, desc: { zh: "有 5 件麵包超人", en: "Have 5 Anpanman things" }, title: { zh: "麵包超人小英雄", en: "Little Anpanman Hero" }, rule: { kind: "tag", tag: "麵包超人", owner: "son", min: 5 } },
    { id: "baby-toys", name: { zh: "嬰幼兒玩具", en: "Baby Toys" }, desc: { zh: "有 8 件嬰幼兒玩具", en: "Have 8 baby toys" }, title: { zh: "遊戲小達人", en: "Play Expert" }, rule: { kind: "tag", tag: "嬰幼兒", owner: "son", min: 8 } },
    { id: "dark-tower", name: { zh: "讀完黑塔", en: "The Dark Tower, Done" }, desc: { zh: "讀完《黑塔》全部 10 本", en: "Finish all 10 books of The Dark Tower" }, title: { zh: "槍客", en: "Gunslinger" }, rule: { kind: "item", item: "books/dark-tower", owner: "me", min: 10 } },
    { id: "game-shelf", name: { zh: "遊戲滿架", en: "Full Game Shelf" }, desc: { zh: "遊戲庫有 50 款遊戲", en: "Have 50 games on the shelf" }, title: { zh: "遊戲收藏家", en: "Game Collector" }, rule: { kind: "count", section: "games", owner: "me", min: 50 } },
    { id: "game-hundred", name: { zh: "百款遊戲", en: "A Hundred Games" }, desc: { zh: "遊戲庫有 100 款遊戲", en: "Have 100 games on the shelf" }, title: { zh: "遊戲館長", en: "Game Curator" }, rule: { kind: "count", section: "games", owner: "me", min: 100 } },
    { id: "picture-books", name: { zh: "繪本小書迷", en: "Picture Book Fan" }, desc: { zh: "兒子有 10 本繪本", en: "Son has 10 picture books" }, title: { zh: "繪本小書迷", en: "Little Bookworm" }, rule: { kind: "count", section: "books", tag: "繪本", owner: "son", min: 10 } },
    { id: "son-toys", name: { zh: "小玩具王", en: "Little Toy King" }, desc: { zh: "兒子有 20 件玩具", en: "Son has 20 toys" }, title: { zh: "小玩具王", en: "Little Toy King" }, rule: { kind: "count", section: "toys", owner: "son", min: 20 } },
    { id: "game-150", name: { zh: "一百五十款", en: "A Hundred and Fifty" }, desc: { zh: "遊戲庫有 150 款遊戲", en: "Have 150 games on the shelf" }, title: { zh: "遊戲大館長", en: "Grand Game Curator" }, rule: { kind: "count", section: "games", owner: "me", min: 150 } },
    { id: "volumes-200", name: { zh: "讀滿兩百卷", en: "Two Hundred Volumes" }, desc: { zh: "共讀 200 卷", en: "Read 200 volumes in all" }, title: { zh: "兩百卷書蟲", en: "Grand Bookworm" }, rule: { kind: "volumes", owner: "me", min: 200 } },
    { id: "fantasy-30", name: { zh: "奇幻老饕", en: "Fantasy Glutton" }, desc: { zh: "閱讀 30 本奇幻", en: "Read 30 fantasy books" }, title: { zh: "奇幻領主", en: "Fantasy Lord" }, rule: { kind: "count", section: "books", tag: "奇幻", owner: "me", min: 30 } },
    { id: "taiwan-lit", name: { zh: "台灣文學讀者", en: "Taiwan Literature Reader" }, desc: { zh: "讀 5 本台灣文學", en: "Read 5 Taiwanese literature books" }, title: { zh: "台灣文學讀者", en: "Taiwan Literature Reader" }, rule: { kind: "count", section: "books", tag: "台灣文學", owner: "me", min: 5 } },
    { id: "rc-driver", name: { zh: "遙控車手", en: "RC Driver" }, desc: { zh: "有 1 台遙控車", en: "Have an RC car" }, title: { zh: "遙控車手", en: "RC Driver" }, rule: { kind: "tag", tag: "遙控車", owner: "me", min: 1 } },
    { id: "rc-garage", name: { zh: "遙控車庫", en: "RC Garage" }, desc: { zh: "有 5 台遙控車", en: "Have 5 RC cars" }, title: { zh: "車庫主人", en: "Garage Owner" }, rule: { kind: "tag", tag: "遙控車", owner: "me", min: 5 } },
    { id: "ikea-kid", name: { zh: "IKEA 小探險家", en: "IKEA Little Explorer" }, desc: { zh: "兒子有 5 件 IKEA 玩具", en: "Son has 5 IKEA toys" }, title: { zh: "IKEA 小探險家", en: "IKEA Little Explorer" }, rule: { kind: "tag", tag: "IKEA", owner: "son", min: 5 } },
    { id: "picture-20", name: { zh: "二十本繪本", en: "Twenty Picture Books" }, desc: { zh: "兒子有 20 本繪本", en: "Son has 20 picture books" }, title: { zh: "繪本大書迷", en: "Big Bookworm" }, rule: { kind: "count", section: "books", tag: "繪本", owner: "son", min: 20 } },
    { id: "bey-ux", name: { zh: "UX 玩家", en: "UX Player" }, desc: { zh: "弟弟有 10 個 UX 系列陀螺", en: "Brother has 10 UX tops" }, title: { zh: "UX 玩家", en: "UX Player" }, rule: { kind: "tag", tag: "UX", owner: "brother", min: 10 } },
    { id: "bey-cx", name: { zh: "CX 玩家", en: "CX Player" }, desc: { zh: "弟弟有 10 個 CX 系列陀螺", en: "Brother has 10 CX tops" }, title: { zh: "CX 玩家", en: "CX Player" }, rule: { kind: "tag", tag: "CX", owner: "brother", min: 10 } },
    { id: "popcorn-5", name: { zh: "爆米花桶收藏", en: "Popcorn Bucket Shelf" }, desc: { zh: "弟弟有 5 個爆米花桶", en: "Brother has 5 popcorn buckets" }, title: { zh: "爆米花桶大王", en: "Popcorn Bucket King" }, rule: { kind: "tag", tag: "爆米花桶", owner: "brother", min: 5 } },
  ],
  // Seasonal decoration (see README "Seasons"). The first season whose window holds today (Asia/Taipei) wins, so the order is the priority.
  //   window  { from: "MM-DD", to: "MM-DD" } every year (from > to wraps over New Year) | { around: "cny", daysBefore, daysAfter } around a date of
  //           data/calendar.mjs LUNAR_TABLE (2026-2030; a year outside the table has no window)
  //   art     which decoration layer (src/SeasonArt.tsx): halloween | leaves | snow | lanterns | petals
  //   interaction (optional) what a touch does (src/season-client.ts): leaf-push | lights | lantern-burst
  seasons: [
    { id: "halloween", icon: "\u{1F383}", label: { zh: "萬聖節", en: "Halloween" }, window: { from: "10-15", to: "11-02" }, art: "halloween" },
    { id: "autumn", icon: "\u{1F341}", label: { zh: "落葉", en: "Autumn leaves" }, window: { from: "11-03", to: "11-30" }, art: "leaves", interaction: "leaf-push" },
    { id: "winter", icon: "\u2744\uFE0F", label: { zh: "冬季", en: "Winter" }, window: { from: "12-01", to: "12-31" }, art: "snow", interaction: "lights" },
    { id: "lunar", icon: "\u{1F3EE}", label: { zh: "春節", en: "Lunar New Year" }, window: { around: "cny", daysBefore: 14, daysAfter: 14 }, art: "lanterns", interaction: "lantern-burst" },
    { id: "spring", icon: "\u{1F338}", label: { zh: "春櫻", en: "Spring blossoms" }, window: { from: "03-10", to: "04-15" }, art: "petals" },
  ],
  homePosts: 5,
  // Google Analytics 4 Measurement ID ("G-XXXXXXXXXX", not a secret). Empty = no analytics script at all. See template.mjs.
  analytics: { gaId: "G-YP5V272CSS" },
  timezone: "Asia/Taipei", // a post dated "today" in this zone is published
};
