#!/usr/bin/env node
/**
 * 扫描本站目录，重新生成 tools.json 清单。
 * 用法: node gen-manifest.js
 *
 * 规则:
 *   - 每个含 index.html 的子目录 = 一个工具，名称优先取 js/config.js 里的 toolName
 *   - 根目录下散落的 *.html = 单文件工具，描述取 <title>
 *   - 只有「根目录单文件」按内容去重。文件夹工具的 index.html 是同一个模板外壳
 *     （工具名在 js/config.js、正文在 main.html），绝不能按 index.html 去重
 *   - 已存在的条目会保留你手改过的 desc / tags / icon / name
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const OUT = path.join(ROOT, "tools.json");
const SKIP_DIR = new Set(["node_modules", "dist", "build", ".git", ".github", "assets", "img", "images", "css", "js", "icon"]);

const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };
const md5 = (f) => crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex");
const readTitle = (f) => {
  try {
    const s = fs.readFileSync(f, "utf8");
    const m = s.match(/<title>([^<]*)<\/title>/i);
    return m ? m[1].trim() : "";
  } catch { return ""; }
};
const toolNameFromConfig = (dir) => {
  const f = path.join(dir, "js", "config.js");
  if (!fs.existsSync(f)) return "";
  const m = fs.readFileSync(f, "utf8").match(/toolName\s*:\s*["'`]([^"'`]+)["'`]/);
  return m ? m[1].trim() : "";
};

const old = readJson(OUT) || { title: "我的工具箱", description: "", tools: [] };
const oldByUrl = new Map((old.tools || []).map((t) => [t.url, t]));

const found = [];
const hashes = new Map(); // 单文件 md5 -> url，仅用于根目录单文件去重
const dups = [];

// 1) 文件夹工具（不去重：index.html 是共用模板）
const dirs = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !SKIP_DIR.has(d.name));

for (const d of dirs) {
  const dirPath = path.join(ROOT, d.name);
  const main = path.join(dirPath, "index.html");
  if (!fs.existsSync(main)) continue;

  const cfgName = toolNameFromConfig(dirPath);
  // config.js 里的名字过于笼统时（如「计数器」而目录是「五位计数器」），优先用目录名
  let name = cfgName;
  if (!name || (d.name.length > name.length && d.name.includes(name))) name = d.name;

  const url = `${d.name}/index.html`;
  const prev = oldByUrl.get(url);
  found.push({
    name: (prev && prev.name) || name,
    desc: (prev && prev.desc) || "",
    fallbackDesc: readTitle(main),
    url, tags: (prev && prev.tags) || ["未分类"], icon: (prev && prev.icon) || "🧰", kind: "app",
  });
}

// 2) 根目录单文件工具（按内容去重）
const files = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((f) => f.isFile() && /\.html?$/i.test(f.name) && !["index.html", "admin.html"].includes(f.name.toLowerCase()));

for (const f of files) {
  const full = path.join(ROOT, f.name);
  const url = f.name;
  const h = md5(full);
  if (hashes.has(h)) { dups.push({ keep: hashes.get(h), drop: url }); continue; }
  hashes.set(h, url);

  const prev = oldByUrl.get(url);
  const base = f.name.replace(/\.html?$/i, "");
  const title = readTitle(full);
  found.push({
    name: (prev && prev.name) || base,
    desc: (prev && prev.desc) || "",
    fallbackDesc: title && title !== base ? title : "",
    url, tags: (prev && prev.tags) || ["未分类"], icon: (prev && prev.icon) || "🧰", kind: "single",
  });
}

// 3) 排序：合集在前、单文件在后，各自按名称
found.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "zh") : a.kind === "app" ? -1 : 1));

const tools = found.map((t) => ({
  name: t.name,
  desc: t.desc || t.fallbackDesc || "",
  url: t.url,
  tags: t.tags,
  icon: t.icon,
  kind: t.kind,
}));

const out = {
  title: old.title || "我的工具箱",
  description: old.description || "",
  linkBase: old.linkBase || "relative",
  tools,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n", "utf8");

const apps = tools.filter((t) => t.kind === "app").length;
console.log(`✔ tools.json 已更新：${tools.length} 个工具（合集 ${apps} / 单文件 ${tools.length - apps}）`);
if (dups.length) {
  console.log("⚠ 内容重复已跳过（可删除多余的那份）：");
  dups.forEach((d) => console.log(`   ${d.drop}  ==  ${d.keep}`));
}
const noDesc = tools.filter((t) => !t.desc);
if (noDesc.length) {
  console.log(`ℹ ${noDesc.length} 个工具缺描述（在 tools.json 里补 desc 即可，下次生成会保留）：${noDesc.map((t) => t.name).join("、")}`);
}
