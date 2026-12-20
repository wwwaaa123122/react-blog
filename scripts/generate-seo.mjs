// 构建后生成 SEO 文件：sitemap.xml / llms.txt / robots.txt / 404.html
// 用法: node scripts/generate-seo.mjs （在 vite build 之后运行）
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPosts } from "./lib/frontmatter.mjs";
import { existsSync as _exists } from "node:fs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

// ---------- 读取站点配置 ----------
const site = JSON.parse(readFileSync(join(root, "src/data/site.json"), "utf-8"));
const baseUrl = site.site_url.replace(/\/$/, "");

// ---------- 读取文章（无尾斜杠路径） ----------
const posts = loadPosts(join(root, "src/posts"));

// 封面图尺寸：写入 sitemap 的 <image:image> 让搜索引擎抓图索引
const coverSizesPath = join(root, "src/data/cover-sizes.json");
const coverSizes = _exists(coverSizesPath)
  ? JSON.parse(readFileSync(coverSizesPath, "utf-8"))
  : {};
// 文章 image 字段形如 "/images/xxx.webp" 或 "/homeground.webp"，cover-sizes 的 key 与此一致
const imageFor = (image, title) => {
  if (!image || !image.startsWith("/")) return null;
  const size = coverSizes[image];
  return {
    loc: baseUrl + image,
    title: title || "",
    width: size ? size.w : undefined,
    height: size ? size.h : undefined,
  };
};

// ---------- URL 形态统一 ----------
// GitHub Pages 静态托管下，文章页实际地址为 /posts/<slug>/（目录 index.html 形式），
// 为避免 /posts/x 与 /posts/x/ 分裂，canonical/sitemap 统一使用带尾斜杠的形态。
const postPath = (slug) => `/posts/${slug}/`;
const postUrl = (slug) => baseUrl + postPath(slug);
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- sitemap.xml ----------
// lastmod 只在能追溯到真实内容变更时才写。此前固定写构建当天，会让搜索引擎
// 每次部署（哪怕内容一字未改）都收到「全部页面已更新」的失真信号，久而久之 lastmod 会被忽略。
// 首页 / 列表 / 归档的内容就是文章集合，所以取最新一次文章变更；
// 友链 / 关于 / 组件页的变更时间无法从构建期数据得知，宁可省略（lastmod 是可选项）。
const latestPostChange = posts
  .map((p) => p.updated || p.published)
  .filter(Boolean)
  .sort()
  .at(-1);

const staticPages = [
  { path: "/", lastmod: latestPostChange, priority: "1.0", changefreq: "daily" },
  { path: "/posts/", lastmod: latestPostChange, priority: "0.8", changefreq: "daily" },
  { path: "/archive/", lastmod: latestPostChange, priority: "0.5", changefreq: "weekly" },
  { path: "/friends/", priority: "0.5", changefreq: "weekly" },
  { path: "/about/", priority: "0.5", changefreq: "monthly" },
  { path: "/components/", priority: "0.4", changefreq: "monthly" },
];

const urls = [
  ...staticPages.map((p) => ({
    loc: baseUrl + p.path,
    lastmod: p.lastmod,
    changefreq: p.changefreq,
    priority: p.priority,
  })),
  ...posts.map((p) => ({
    loc: postUrl(p.slug),
    lastmod: p.updated || p.published,
    changefreq: "monthly",
    priority: "0.7",
    title: p.title,
    image: imageFor(p.image, p.title),
  })),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.sitemaps.org/schemas/sitemap-image/1.1">
${urls
  .map(
    (u) =>
      `  <url>
    <loc>${esc(u.loc)}</loc>
${u.lastmod ? `    <lastmod>${u.lastmod.slice(0, 10)}</lastmod>\n` : ""}    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
${u.image ? `    <image:image>
    <image:loc>${esc(u.image.loc)}</image:loc>
${u.image.title ? `    <image:title>${esc(u.image.title)}</image:title>` : ""}
${u.image.width ? `    <image:width>${u.image.width}</image:width>\n    <image:height>${u.image.height}</image:height>` : ""}
  </image:image>` : ""}
  </url>`
  )
  .join("\n")}
</urlset>
`;

// ---------- llms.txt（https://llmstxt.org/） ----------
const llms = `# ${site.title}

> ${site.description}
>
> - 作者: ${site.author}
> - 主页: ${baseUrl}

## 页面

- [首页](${baseUrl}/): 个人资料与最新文章
- [文章列表](${baseUrl}/posts/): 全部技术文章
- [归档](${baseUrl}/archive/): 按年份归档
- [友链](${baseUrl}/friends/): 友情链接与申请方式
- [关于](${baseUrl}/about/): 关于作者

## 文章

${posts
  .map((p) => {
    const desc = p.description ? `: ${p.description.replace(/\n+/g, " ")}` : "";
    return `- [${p.title}](${postUrl(p.slug)})${desc}`;
  })
  .join("\n")}
`;

// ---------- robots.txt ----------
const robots = `# robots.txt for ${baseUrl}
User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;

// ---------- 写入 ----------
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, "sitemap.xml"), sitemap, "utf-8");
writeFileSync(join(dist, "llms.txt"), llms, "utf-8");
writeFileSync(join(dist, "robots.txt"), robots, "utf-8");

// 404.html：GitHub Pages 无 SPA fallback，用 404.html 承载应用（兜底深链）
const indexPath = join(dist, "index.html");
if (existsSync(indexPath)) {
  copyFileSync(indexPath, join(dist, "404.html"));
  console.log(`[seo] 404.html (SPA fallback)`);
}

console.log(`[seo] sitemap.xml (${urls.length} URLs)`);
console.log(`[seo] llms.txt (${posts.length} posts)`);
console.log(`[seo] robots.txt`);
