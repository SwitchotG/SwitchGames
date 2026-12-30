(function () {
  "use strict";

  const app = document.getElementById("app");
  const SHOWN_AT_FIRST = 5;
  const BEST_GAMES = 3;
  const CHANGE_GROUPS = [
    ["added", "Added"],
    ["changed", "Changed"],
    ["fixed", "Fixed"],
    ["removed", "Removed"],
  ];

  // ---------- helpers ----------

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "onclick") el.addEventListener("click", value);
      else if (key === "class") el.className = value;
      else el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return el;
  }

  // Newest first: 1.10.0 comes after 1.9.0, and 1.0.0-beta comes before 1.0.0.
  function compareVersions(a, b) {
    const split = (v) => {
      const [numbers, pre] = String(v).replace(/^v/i, "").split(/-(.*)/);
      return { numbers: numbers.split(".").map((n) => parseInt(n, 10) || 0), pre: pre || "" };
    };
    const x = split(a);
    const y = split(b);
    for (let i = 0; i < Math.max(x.numbers.length, y.numbers.length); i++) {
      const diff = (y.numbers[i] || 0) - (x.numbers[i] || 0);
      if (diff) return diff;
    }
    if (!x.pre || !y.pre) return (x.pre ? 1 : 0) - (y.pre ? 1 : 0);
    return y.pre.localeCompare(x.pre, "en", { numeric: true });
  }

  function formatDate(text) {
    const date = new Date(text + "T00:00");
    if (isNaN(date)) return text || "";
    return date.toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" });
  }

  // Black or white text, whichever reads better on the game's colour.
  function inkFor(hex) {
    const match = /^#([0-9a-f]{6})$/i.exec(hex || "");
    if (!match) return null;
    const [r, g, b] = [0, 2, 4]
      .map((i) => parseInt(match[1].slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#14161c" : "#ffffff";
  }

  function paint(el, game) {
    const ink = inkFor(game.color);
    el.style.setProperty("--game", ink ? game.color : "#ffc933");
    el.style.setProperty("--game-ink", ink || "#14161c");
    return el;
  }

  function picture(image, props) {
    const img = h("img", { src: image.src, alt: image.alt || "", ...props });
    img.addEventListener("error", () => {
      img.replaceWith(h("div", { class: "missing" }, "Picture not found: " + image.src));
    });
    return img;
  }

  function showMessage(title, text, link) {
    document.title = title;
    app.replaceChildren(h("main", { class: "message" }, h("h1", {}, title), h("p", {}, text), link));
  }

  // ---------- data ----------

  if (!window.SITE || !Array.isArray(window.SITE.games)) {
    showMessage("The games could not load", "The game list has not been made yet. Open Preview.bat, or upload the site to GitHub.");
    return;
  }

  const site = window.SITE;
  const games = site.games.map((game) => ({
    ...game,
    images: game.images || [],
    description: [].concat(game.description || []),
    versions: [...(game.versions || [])].sort((a, b) => compareVersions(a.version, b.version)),
  }));

  const gameLink = (game) => "#/" + encodeURIComponent(game.id);
  const playLink = (game, v) => gameLink(game) + "/play/" + encodeURIComponent(v.version);

  function downloadLink(v, className, label) {
    return h("a", { class: className, href: v.exe, download: true }, label);
  }

  const downloadLabel = (v) => (/\.zip$/i.test(v.exe) ? "Download .zip" : "Download .exe");

  // Remembers the last version this visitor saw, to mark newer ones as new.
  const seenThisVisit = {};
  function lastSeen(game, latest) {
    if (!(game.id in seenThisVisit)) {
      const key = "seen:" + location.pathname + ":" + game.id;
      try {
        seenThisVisit[game.id] = localStorage.getItem(key);
        if (latest) localStorage.setItem(key, latest.version);
      } catch {
        seenThisVisit[game.id] = null;
      }
    }
    return seenThisVisit[game.id];
  }

  // ---------- pages ----------

  function topBar(onGamePage) {
    return h("nav", { class: "bar wrap", "aria-label": "Site" },
      h("div", {},
        h("a", { class: "site-name", href: "#/" }, site.title),
        onGamePage && site.subtitle && h("p", {}, site.subtitle)),
      onGamePage && h("a", { href: "#/" }, "All games"));
  }

  // Ignores capitals and accents, so "pokemon" finds "Pokémon".
  const plain = (text) => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  let query = ""; // kept while visiting a game, so going back shows the same results

  function libraryPage() {
    document.title = site.title;
    const cards = games.map((game) => {
      const latest = game.versions[0];
      const cover = game.cover || game.images[0];
      return paint(h("a", { class: "card", href: gameLink(game) },
        h("div", { class: "card-cover" },
          cover ? picture(cover, { loading: "lazy" }) : h("div", { class: "missing" }, "No picture yet")),
        h("div", { class: "card-text" },
          h("h3", {}, game.name),
          game.tagline && h("p", {}, game.tagline),
          latest && h("p", { class: "card-version" }, "Version " + latest.version))), game);
    });
    const searchText = games.map((game) => plain([game.name, game.tagline, ...game.description].join(" ")));

    const input = h("input", { type: "search", id: "search", placeholder: "Search games", autocomplete: "off" });
    const status = h("p", { class: "search-status", role: "status" });

    // games.js is sorted by score, so the best games are the first ones with a score.
    const best = games.length > 1 ? games.filter((game) => game.score > 0).slice(0, BEST_GAMES).length : 0;
    const bestGrid = h("div", { class: "cards" });
    const restGrid = h("div", { class: "cards" });
    const bestSection = h("section", {}, h("h2", {}, "Best games"), bestGrid);
    const restTitle = h("h2", {}, "More games");
    const restSection = h("section", {}, restTitle, restGrid);

    const search = () => {
      query = input.value;
      const words = plain(query).split(/\s+/).filter(Boolean);
      let found = 0;
      cards.forEach((card, i) => {
        card.hidden = !words.every((word) => searchText[i].includes(word));
        if (!card.hidden) found++;
      });
      // While searching, show one plain list of results.
      const split = words.length ? 0 : best;
      bestGrid.replaceChildren(...cards.slice(0, split));
      restGrid.replaceChildren(...cards.slice(split));
      bestSection.hidden = !split;
      restTitle.hidden = !split;
      restSection.hidden = split === cards.length;

      if (!words.length) status.textContent = games.length + (games.length === 1 ? " game" : " games");
      else if (!found) status.textContent = 'No games match "' + query.trim() + '".';
      else status.textContent = found + " of " + games.length + (games.length === 1 ? " game" : " games");
    };
    input.value = query;
    input.addEventListener("input", search);
    search();

    app.replaceChildren(
      h("header", {}, topBar()),
      h("main", { class: "wrap library" },
        h("h1", {}, site.title),
        site.subtitle && h("p", { class: "subtitle" }, site.subtitle),
        cards.length ? [
          h("label", { class: "sr-only", for: "search" }, "Search games"),
          input,
          status,
          bestSection,
          restSection,
        ] : h("p", {}, "No games yet. Add a folder in games.")));
  }

  function gallery(game) {
    if (!game.images.length) {
      return [h("div", { class: "stage" }, h("div", { class: "missing" }, "No pictures yet"))];
    }
    const stage = h("div", { class: "stage" }, picture(game.images[0]));
    if (game.images.length === 1) return [stage];

    const thumbs = game.images.map((image, i) =>
      h("button", {
        type: "button",
        class: "thumb",
        "aria-label": "Show picture " + (i + 1),
        "aria-pressed": String(i === 0),
        onclick: () => {
          stage.replaceChildren(picture(image));
          thumbs.forEach((t, j) => t.setAttribute("aria-pressed", String(i === j)));
        },
      }, picture({ src: image.src, alt: "" })));
    return [stage, h("div", { class: "thumbs" }, thumbs)];
  }

  function player(game, v) {
    const frame = h("iframe", {
      src: v.web,
      title: game.name + " " + v.version,
      allow: "fullscreen; autoplay; gamepad; pointer-lock; cross-origin-isolated",
      allowfullscreen: true,
    });
    frame.addEventListener("load", () => frame.focus({ preventScroll: true }));
    return [
      h("div", { class: "stage playing" }, frame),
      h("div", { class: "player-bar" },
        h("span", {}, "Playing version " + v.version),
        frame.requestFullscreen && h("button", {
          type: "button",
          class: "text-button",
          onclick: () => frame.requestFullscreen().then(() => frame.focus(), () => {}),
        }, "Full screen"),
        h("a", { class: "text-button", href: gameLink(game) }, "Stop playing")),
    ];
  }

  function changelogEntry(game, v, isLatest, isNew) {
    const groups = CHANGE_GROUPS
      .filter(([key]) => v[key] && v[key].length)
      .map(([key, label]) => h("div", { class: "group" },
        h("h4", {}, label),
        h("ul", {}, [].concat(v[key]).map((text) => h("li", {}, text)))));

    return h("li", { class: "release" },
      h("div", { class: "release-side" },
        h("h3", {}, v.version),
        v.date && h("p", {}, formatDate(v.date)),
        (isLatest || isNew) && h("p", { class: "flag" }, isNew ? "New since your last visit" : "Current version"),
        h("p", { class: "release-links" },
          v.web && h("a", { href: playLink(game, v), "aria-label": "Play version " + v.version }, "Play"),
          v.exe && downloadLink(v, "", downloadLabel(v)))),
      h("div", { class: "release-body" },
        v.title && h("p", { class: "release-title" }, v.title),
        groups.length ? groups : h("p", {}, "No details for this version.")));
  }

  function changelog(game, seen) {
    if (!game.versions.length) return h("p", {}, "No versions released yet.");
    const entries = game.versions.map((v, i) =>
      changelogEntry(game, v, i === 0, Boolean(seen) && compareVersions(v.version, seen) < 0));
    const list = h("ol", { class: "releases" }, entries.slice(0, SHOWN_AT_FIRST));
    const older = entries.slice(SHOWN_AT_FIRST);
    if (!older.length) return list;
    const more = h("button", {
      type: "button",
      class: "text-button",
      onclick: () => { list.append(...older); more.remove(); },
    }, "Show " + older.length + " older");
    return h("div", {}, list, more);
  }

  function gamePage(game, playing) {
    const latest = game.versions[0];
    // The newest version may be web only or .exe only, so find each one separately.
    const web = game.versions.find((v) => v.web);
    const exe = game.versions.find((v) => v.exe);
    document.title = (playing ? "Playing " : "") + game.name + " | " + site.title;

    const exeDetails = exe && [exe !== latest && "version " + exe.version, exe.exeSize].filter(Boolean).join(", ");

    const page = h("div", { class: "game" },
      h("header", { class: "hero" },
        topBar(true),
        h("div", { class: "wrap hero-row" },
          h("div", {},
            h("h1", { class: String(game.name).length > 16 ? "long" : null }, game.name),
            game.tagline && h("p", { class: "tagline" }, game.tagline)),
          h("div", { class: "actions" },
            h("div", { class: "buttons" },
              web
                ? h("a", { class: "button solid", href: playLink(game, web) }, "Play in browser")
                : h("span", { class: "button off" }, "No web version yet"),
              exe
                ? downloadLink(exe, "button", downloadLabel(exe) + (exeDetails ? " (" + exeDetails + ")" : ""))
                : h("span", { class: "button off" }, "No .exe yet")),
            latest && h("p", {}, "Version " + latest.version + (latest.date ? ", " + formatDate(latest.date) : ""))))),
      h("main", {},
        h("section", { class: "wrap media", "aria-label": playing ? "Game" : "Pictures" },
          playing ? player(game, playing) : gallery(game)),
        h("section", { class: "wrap about" },
          h("h2", {}, "About"),
          h("div", { class: "prose" }, game.description.map((text) => h("p", {}, text)))),
        h("section", { class: "wrap about" },
          h("h2", {}, "Changelog"),
          changelog(game, lastSeen(game, latest)))));
    app.replaceChildren(paint(page, game));
  }

  // ---------- links: #/game-id and #/game-id/play/version ----------

  let currentGame = null;

  function route() {
    let parts;
    try {
      parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    } catch {
      parts = [""];
    }
    const [id, action, version] = parts;

    const game = games.find((g) => g.id === id);

    if (id && !game) {
      currentGame = null;
      showMessage("Game not found", "This link does not match any game here.", h("a", { href: "#/" }, "See the games"));
      return;
    }
    if (!game) {
      currentGame = null;
      libraryPage();
      window.scrollTo(0, 0);
      return;
    }

    const playing = action === "play" ? game.versions.find((v) => v.version === version && v.web) : null;
    gamePage(game, playing);
    if (playing) app.querySelector(".stage").scrollIntoView({ block: "center" });
    else if (currentGame !== game) window.scrollTo(0, 0);
    currentGame = game;
  }

  window.addEventListener("hashchange", route);
  route();
})();
