// Reads the folders in games/ and writes games.js, the list the website shows.
// GitHub runs this on every upload. "node tools/build.mjs --preview" shows the site locally.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const SECTIONS = ["added", "changed", "fixed", "removed"];

let warnings = [];
const warn = (where, text) => warnings.push(path.relative(ROOT, where).replaceAll("\\", "/") + ": " + text);

// ---------- files ----------

const natural = (a, b) => a.localeCompare(b, "en", { numeric: true });

function list(dir) {
  if (!fs.existsSync(dir)) return { files: [], dirs: [] };
  const entries = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !/^[._]/.test(e.name));
  const names = (test) => entries.filter(test).map((e) => e.name).sort(natural);
  return { files: names((e) => e.isFile()), dirs: names((e) => e.isDirectory()) };
}

// Capital letters don't matter: Game.txt and game.txt are both fine.
const pick = (names, wanted) => names.find((n) => n.toLowerCase() === wanted);

function readLines(file) {
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
}

// A link that also works when names contain spaces or symbols.
const link = (file) => path.relative(ROOT, file).split(path.sep).map(encodeURIComponent).join("/");

// The web build may be directly in web/ or one or more folders deeper.
function findPage(dir) {
  let level = [dir];
  while (level.length) {
    const next = [];
    for (const folder of level) {
      const { files, dirs } = list(folder);
      const page = pick(files, "index.html") || files.find((f) => /\.html?$/i.test(f));
      if (page) return path.join(folder, page);
      next.push(...dirs.map((d) => path.join(folder, d)));
    }
    level = next;
  }
  return null;
}

function fileSize(file) {
  const mb = fs.statSync(file).size / 1024 / 1024;
  return mb >= 1 ? Math.round(mb) + " MB" : Math.max(1, Math.round(mb * 1024)) + " KB";
}

// ---------- text files ----------

// "Name: Something" at the top, then "Description:" and free text.
function readGameText(file) {
  const info = { description: "" };
  const lines = readLines(file);
  for (let i = 0; i < lines.length; i++) {
    const [, key, value] = /^\s*(name|tagline|colou?r|score|description)\s*:\s*(.*)$/i.exec(lines[i]) || [];
    if (!key) {
      if (lines[i].trim()) warn(file, 'line ' + (i + 1) + ' was ignored. Put the text under "Description:".');
      continue;
    }
    if (/^description$/i.test(key)) {
      info.description = [value, ...lines.slice(i + 1)].join("\n");
      break;
    }
    info[key.toLowerCase().replace("colour", "color")] = value.trim();
  }
  // A blank line starts a new paragraph.
  info.description = info.description.split(/\n\s*\n/).map((p) => p.trim().replace(/\s*\n\s*/g, " ")).filter(Boolean);
  return info;
}

function readChangelog(file) {
  const info = { added: [], changed: [], fixed: [], removed: [] };
  let section = "changed";
  for (const line of readLines(file)) {
    const [, key, value] = /^\s*(title|date|download|added|changed|fixed|removed)\s*:\s*(.*)$/i.exec(line) || [];
    if (key && !SECTIONS.includes(key.toLowerCase())) {
      info[key.toLowerCase()] = value.trim();
      continue;
    }
    if (key) section = key.toLowerCase();
    const item = (key ? value : line).replace(/^\s*[-*•]\s*/, "").trim();
    if (item && item !== "-") info[section].push(item);
  }
  return info;
}

// ---------- games ----------

function readVersion(dir, name) {
  const { files, dirs } = list(dir);
  const changelog = pick(files, "changelog.txt");
  if (!changelog) warn(dir, "there is no changelog.txt, so this version shows no details.");
  const info = changelog ? readChangelog(path.join(dir, changelog)) : {};

  if (info.date && (!/^\d{4}-\d{2}-\d{2}$/.test(info.date) || isNaN(new Date(info.date)))) {
    warn(dir, 'write the date as year-month-day, like 2027-01-31 (found "' + info.date + '").');
  }

  const web = pick(dirs, "web");
  const page = web && findPage(path.join(dir, web));

  let exe = "";
  let exeSize = "";
  const downloads = [...files.filter((f) => /\.zip$/i.test(f)), ...files.filter((f) => /\.exe$/i.test(f))];
  if (info.download) {
    if (/^https:\/\//i.test(info.download)) exe = info.download;
    else warn(dir, "the Download link must start with https://");
  } else if (downloads.length) {
    exe = link(path.join(dir, downloads[0]));
    exeSize = fileSize(path.join(dir, downloads[0]));
    if (downloads.length > 1) warn(dir, "there are several .exe or .zip files. Using " + downloads[0] + ".");
    if (/\.exe$/i.test(downloads[0]) && (files.some((f) => /\.(dll|pck)$/i.test(f)) || dirs.some((d) => /_data$/i.test(d)))) {
      warn(dir, "the .exe needs the files next to it, but players only get the .exe. Put them all in one .zip.");
    }
  }
  if (!page && !exe) warn(dir, "there is no web game and no .exe, so only the changelog shows.");

  const { title = "", date = "", added, changed, fixed, removed } = info;
  return { version: name.replace(/^v/i, ""), date, title, web: page ? link(page) : "", exe, exeSize, added, changed, fixed, removed };
}

function readGame(id) {
  const dir = path.join(ROOT, "games", id);
  const { files, dirs } = list(dir);
  const text = pick(files, "game.txt");
  if (!text) warn(dir, "there is no game.txt, so the folder name is used as the name.");
  const info = text ? readGameText(path.join(dir, text)) : { description: [] };
  const name = info.name || id;

  let color = info.color || "";
  if (color && !color.startsWith("#")) color = "#" + color;
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) {
    warn(dir, 'the colour must look like #ff8800 (found "' + info.color + '").');
    color = "";
  }

  let score = 0;
  if (info.score) {
    if (/^-?\d+$/.test(info.score)) score = Number(info.score);
    else warn(dir, 'the score must be a whole number, like 80 (found "' + info.score + '").');
  }

  const imageDir = path.join(dir, pick(dirs, "images") || "images");
  const images = list(imageDir).files.filter((f) => IMAGE.test(f))
    .map((f, i) => ({ src: link(path.join(imageDir, f)), alt: name + ", picture " + (i + 1) }));
  if (!images.length) warn(dir, "there are no pictures in images/.");

  // The small picture in the game list. Without a cover it is the first picture.
  const coverFile = list(dir).files.find((f) => IMAGE.test(f) && /^cover\./i.test(f));
  const cover = coverFile ? { src: link(path.join(dir, coverFile)), alt: name + ", cover" } : undefined;

  const versionDir = path.join(dir, pick(dirs, "versions") || "versions");
  const versions = [];
  for (const v of list(versionDir).dirs) {
    if (/^v?\d/i.test(v)) versions.push(readVersion(path.join(versionDir, v), v));
    else warn(path.join(versionDir, v), "this folder was skipped. Name it with a number, like 1.2.0.");
  }
  if (!versions.length) warn(dir, "there are no versions yet.");

  return { id, name, tagline: info.tagline || "", color, score, description: info.description, cover, images, versions };
}

function build() {
  warnings = [];
  const siteFile = path.join(ROOT, "site.txt");
  const site = {};
  for (const line of fs.existsSync(siteFile) ? readLines(siteFile) : []) {
    const [, key, value] = /^\s*(title|subtitle)\s*:\s*(.*)$/i.exec(line) || [];
    if (key) site[key.toLowerCase()] = value.trim();
  }
  const { title = "Our Games", subtitle = "" } = site;
  const games = list(path.join(ROOT, "games")).dirs.map(readGame)
    .sort((a, b) => b.score - a.score || natural(a.name, b.name));

  fs.writeFileSync(path.join(ROOT, "games.js"),
    "// Made automatically from the games folder. Changes here are overwritten.\n" +
    "window.SITE = " + JSON.stringify({ title, subtitle, games }, null, 2) + ";\n");
  return games.length;
}

function report(count) {
  console.log("\nFound " + count + (count === 1 ? " game." : " games."));
  for (const w of warnings) console.log((process.env.GITHUB_ACTIONS ? "::warning::" : "  Check: ") + w);
}

// ---------- local preview ----------

const TYPES = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm",
};

function preview() {
  let shown = warnings.join();
  const server = http.createServer((req, res) => {
    let file;
    try {
      file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    } catch {
      res.writeHead(400).end();
      return;
    }
    // Read the folders again on every page load, so a refresh shows new files.
    if (file === path.join(ROOT, "games.js")) {
      const count = build();
      if (warnings.join() !== shown) report(count);
      shown = warnings.join();
    }
    if (file.endsWith(path.sep)) file = path.join(file, "index.html");
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(file).pipe(res);
  });
  server.on("error", (e) => {
    if (e.code !== "EADDRINUSE") throw e;
    server.listen(0, "127.0.0.1"); // the usual port is taken, use any free one
  });
  server.on("listening", () => {
    const url = "http://localhost:" + server.address().port + "/";
    console.log("\nPreview: " + url + "\nRefresh the page after changing files. Close this window to stop.");
    if (process.argv.includes("--open")) exec('start "" "' + url + '"');
  });
  server.listen(8123, "127.0.0.1");
}

report(build());
if (process.argv.includes("--preview")) preview();
