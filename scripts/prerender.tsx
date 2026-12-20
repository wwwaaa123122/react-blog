// 构建后静态预渲染：让纯前端 SPA 在爬虫（微信/Telegram/Discord/百度/谷歌）面前表现如传统多页网站
//
// 原理（借鉴 2x.nz 的"边缘预渲染"思路，用构建时静态文件替代 Worker）：
//   1. 用与客户端完全相同的组件树（<App/> + MemoryRouter）渲染每个路由 → HTML
//   2. 注入正确的 title/description/canonical/OG/Twitter meta（Seo 组件是 useEffect 注入，
//      静态 HTML 需要脚本注入）
//   3. 把渲染结果写入 dist/<path>/index.html —— GitHub Pages 直接以 200 服务，
//      爬虫无需执行 JS 即可看到完整正文；浏览器访问时 React 挂载并接管（CSR 全量替换，无 hydration 冲突）
//   4. 生成 rss.xml（含全文 content:encoded 与封面图）
//
// 用法: VITE_BASE=/react-blog/ npx tsx scripts/prerender.tsx （在 vite build 之后）
import React from "react";
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { MemoryRouter } from "../src/lib/router";
import App, { type AppPages } from "../src/App";
import { routerBase, assetUrl } from "../src/lib/base";
import { publishedPosts, rewriteImagePaths } from "../src/lib/posts";
import { getPostContentOrSuspend, preloadAllContent } from "../src/lib/post-content";
import {
  articleJsonLd,
  breadcrumbJsonLd,
  jsonLd,
  personJsonLd,
  websiteJsonLd,
} from "../src/lib/seo";
import siteData from "../src/data/site.json";
import profileData from "../src/data/profile.json";
import coverSizes from "../src/data/cover-sizes.json";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// 已知的第三方噪音：input-otp 在未受控时会同时把 value 与 defaultValue 传给内部 <input>，
// 预渲染 /components 页时 React 会打印受控/非受控警告。这里过滤掉该条，保持构建日志干净。
const originalWarn = console.warn.bind(console);
console.warn = (...args: unknown[]): void => {
  const first = typeof args[0] === "string" ? args[0] : "";
  if (first.includes("both value and defaultValue props")) return;
  originalWarn(...args);
};
const dist = join(root, "dist");

// 注入构建环境（与 vite.config 的 base 保持一致）
const baseEnv = process.env.VITE_BASE || "/";
(globalThis as unknown as { __BASE_URL__?: string }).__BASE_URL__ = baseEnv;
(globalThis as unknown as { __POSTS_DIR__?: string }).__POSTS_DIR__ = join(
  root,
  "src/posts"
);

const site = siteData as unknown as {
  title: string;
  subtitle: string;
  author: string;
  site_url: string;
  description: string;
};
const siteUrl = site.site_url.replace(/\/$/, "");

const esc = (s: string): string =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const template = readFileSync(join(dist, "index.html"), "utf-8");

// ---------- 字体预加载 ----------
// @font-face 声明在 CSS 包里，浏览器要解析完 CSS 才知道字体 URL；
// 提前用 <link rel="preload"> 告知，字体请求可与 CSS 下载并行开始。
// 只预加载 latin 子集（正文英文/数字实际会命中的那一个）：
//   - 中文走系统字体栈兜底，不依赖 Geist 的中文子集
//   - cyrillic / vietnamese 子集对中文站点是死重，预加载反而浪费带宽
// 字体文件名带内容哈希，必须从构建产物里读，不能写死。
function latinFontUrl(): string | undefined {
  const cssDir = join(dist, "assets");
  let files: string[] = [];
  try {
    files = readdirSync(cssDir).filter((f) => f.endsWith(".css"));
  } catch {
    return undefined;
  }
  for (const f of files) {
    const css = readFileSync(join(cssDir, f), "utf-8");
    // 按文件名识别 latin 子集（unicode-range 在 CSS 压缩后会被改写，不可靠）
    const urls = [...css.matchAll(/url\(([^)]*-latin-wght-normal-[^)]*\.woff2)\)/g)].map((m) => m[1]);
    for (const u of urls) {
      return assetUrl(u.replace(/^["']|["']$/g, "").replace(/^\//, "/"));
    }
  }
  return undefined;
}

const fontPreload = latinFontUrl();

// 懒加载页面组件：在 writePage 之前 await loadLazyPages() 注入
let lazyPages: AppPages = {};
const loadLazyPages = async (): Promise<void> => {
  const [posts, postDetail, friends, about, archive, components, notFound] = await Promise.all([
    import("../src/pages/Posts"),
    import("../src/pages/PostDetail"),
    import("../src/pages/Friends"),
    import("../src/pages/About"),
    import("../src/pages/Archive"),
    import("../src/pages/Components"),
    import("../src/pages/NotFound"),
  ]);
  lazyPages = {
    posts: posts.default,
    postDetail: postDetail.default,
    friends: friends.default,
    about: about.default,
    archive: archive.default,
    components: components.default,
    notFound: notFound.default,
  };
};

// 渲染单个路由的完整应用 HTML（同一组件树）
function renderApp(path: string): string {
  // MemoryRouter 的 initialEntries 需包含 basename 前缀
  const fullPath = routerBase === "" ? path : routerBase + path;
  return renderToString(
    <MemoryRouter basename={routerBase} initialEntries={[fullPath]}>
      <App pages={lazyPages} />
    </MemoryRouter>
  );
}

interface PageMeta {
  title?: string;
  description?: string;
  ogImage?: string;
  // 文章扩展 meta（写入静态 HTML 供爬虫读取，与客户端 Seo 组件同源）
  articlePublished?: string;
  articleModified?: string;
  articleSection?: string;
  articleTags?: string[];
}

// 按路径推导 JSON-LD（与客户端 seo.ts 同源）：WebSite / BlogPosting / BreadcrumbList
function jsonLdFor(path: string): string[] {
  const blocks: string[] = [];
  if (path === "/") {
    blocks.push(jsonLd(websiteJsonLd()));
  } else if (path === "/about") {
    blocks.push(jsonLd(personJsonLd()));
  } else if (path.startsWith("/posts/") && path !== "/posts/") {
    const post = publishedPosts.find(
      (p) => `/posts/${p.slug}/` === path
    );
    if (post) {
      blocks.push(jsonLd(articleJsonLd(post)));
      // 与客户端 Breadcrumb 组件一致：首页 → 文章 → 当前文章
      blocks.push(
        jsonLd(
          breadcrumbJsonLd([
            { label: "首页", to: "/" },
            { label: "文章", to: "/posts/" },
            { label: post.title },
          ])
        )
      );
    }
  } else {
    const labelMap: Record<string, string> = {
      "/posts/": "文章",
      "/archive/": "归档",
      "/friends/": "友链",
      "/about/": "关于我",
      "/components/": "组件预览",
    };
    const label = labelMap[path];
    if (label) {
      // 与客户端 Breadcrumb 组件一致：首页 → 当前页
      blocks.push(
        jsonLd(
          breadcrumbJsonLd([
            { label: "首页", to: "/" },
            { label, to: path },
          ])
        )
      );
    }
  }
  return blocks;
}

// 注入 head：title / description / canonical / OG / Twitter / JSON-LD
function withHead(
  html: string,
  path: string,
  meta: PageMeta,
  options: { noindex?: boolean } = {}
): string {
  const fullTitle = meta.title
    ? meta.title.includes(site.title)
      ? meta.title
      : `${meta.title} · ${site.title}`
    : site.title;
  const desc = meta.description || site.description;
  const url = siteUrl + path;
  const ogImageUrl = meta.ogImage
    ? meta.ogImage.startsWith("http")
      ? meta.ogImage
      : siteUrl + assetUrl(rewriteImagePaths(meta.ogImage))
    : undefined;
  // 用源路径（不含部署 base）查尺寸表：子路径部署时 URL 会变成
  // /react-blog/images/x.webp，而 cover-sizes.json 的键是 /images/x.webp。
  const ogSizeKey = meta.ogImage && !/^https?:\/\//i.test(meta.ogImage)
    ? "/" + rewriteImagePaths(meta.ogImage).replace(/^\.\/|^(\.\.\/)+/, "").replace(/^\//, "")
    : undefined;
  const ogSize = ogSizeKey ? coverSizes[ogSizeKey] : undefined;

  const jsonLdBlocks = jsonLdFor(path);

  const headExtra = [
    `<title>${esc(fullTitle)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    ...(options.noindex
      ? [`<meta name="robots" content="noindex, nofollow">`]
      : []),
    // 字体预加载：让字体请求与 CSS 下载并行（放在 head 最前，最早被解析）
    ...(fontPreload
      ? [`<link rel="preload" href="${esc(fontPreload)}" as="font" type="font/woff2" crossorigin>`]
      : []),
    `<link rel="canonical" href="${esc(url)}">`,
    `<link rel="alternate" hreflang="zh-Hans" href="${esc(url)}">`,
    `<link rel="alternate" hreflang="x-default" href="${esc(url)}">`,
    `<meta property="og:site_name" content="${esc(site.title)}">`,
    `<meta property="og:title" content="${esc(fullTitle)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:type" content="${path.startsWith("/posts/") && path !== "/posts/" ? "article" : "website"}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:locale" content="zh_CN">`,
    ogImageUrl ? `<meta property="og:image" content="${esc(ogImageUrl)}">` : "",
    ogImageUrl && ogSize ? `<meta property="og:image:width" content="${ogSize.w}">` : "",
    ogImageUrl && ogSize ? `<meta property="og:image:height" content="${ogSize.h}">` : "",
    ogImageUrl ? `<meta property="og:image:alt" content="${esc(desc)}">` : "",
    ...(meta.articlePublished
      ? [
          `<meta property="article:published_time" content="${esc(meta.articlePublished)}">`,
          `<meta property="article:modified_time" content="${esc(meta.articleModified || meta.articlePublished)}">`,
        ]
      : []),
    ...(meta.articleSection
      ? [`<meta property="article:section" content="${esc(meta.articleSection)}">`]
      : []),
    ...(meta.articleTags
      ? meta.articleTags.map((t) => `<meta property="article:tag" content="${esc(t)}">`)
      : []),
    `<meta name="twitter:card" content="${ogImageUrl && path.startsWith("/posts/") ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${esc(fullTitle)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    ogImageUrl ? `<meta name="twitter:image" content="${esc(ogImageUrl)}">` : "",
    ...jsonLdBlocks.map(
      (b) => `<script type="application/ld+json">${b}</script>`
    ),
  ]
    .filter(Boolean)
    .join("\n");

  return html
    .replace(/<title>.*?<\/title>/is, "")
    .replace(/<meta name="description"[^>]*>/i, "")
    .replace("</head>", headExtra + "\n</head>");
}

// 写入页面：dist/<path>/index.html
// 流程：renderApp 得到应用 HTML → 注入模板 #root → withHead 注入 head meta
function writePage(path: string, meta: PageMeta): void {
  try {
    const appHtml = renderApp(path);
    const doc = template.replace(
      '<div id="root"></div>',
      `<div id="root">${appHtml}</div>`
    );
    const html = withHead(doc, path, meta);
    const filePath =
      path === "/" ? join(dist, "index.html") : join(dist, path, "index.html");
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, html, "utf-8");
    console.log(`[prerender] ${path} (${Buffer.byteLength(html)} bytes)`);
  } catch (e) {
    // 优雅降级：渲染失败则保留原 SPA 壳（不阻塞构建）
    console.warn(`[prerender] SKIP ${path}: ${(e as Error).message}`);
  }
}

// ---------- 预渲染主要页面 ----------
// 先把构建期编译好的正文读进缓存，后续 renderApp 才能同步拿到文章 HTML
await preloadAllContent();
await loadLazyPages();
// 首页标题与客户端 Seo 组件保持一致（"Starlr Blog - 爱你所爱"），避免水合后标题翻转
writePage("/", {
  title: `${site.title} - ${site.subtitle}`,
  description: site.description,
  ogImage: profileData.avatar,
});
writePage("/posts/", {
  title: "文章",
  description: `共 ${publishedPosts.length} 篇文章 · 分享技术、生活与热爱`,
  ogImage: profileData.avatar,
});
writePage("/archive/", {
  title: "归档",
  description: "全部文章按年份归档",
  ogImage: profileData.avatar,
});
writePage("/friends/", {
  title: "友链",
  description: "友情链接与友链申请方式，与优秀的朋友们一起成长",
  ogImage: profileData.avatar,
});
writePage("/about/", {
  title: "关于我",
  description: "认识一下这个博客的主人",
  ogImage: profileData.avatar,
});
// 组件预览页在 sitemap 中：必须同样预渲染出目录 index.html，
// 否则 sitemap 宣称的地址在静态托管下直接访问会落到 404。
writePage("/components/", {
  title: "全组件预览",
  description:
    "以 shadcn/ui 组件库搭建的界面组件预览：按钮、表单、数据展示、浮层与反馈等全部组件一次看全。",
});
// 每篇文章：/posts/<slug>/ （GitHub Pages 静态目录形态，sitemap/canonical 与之对应）
for (const post of publishedPosts) {
  writePage(`/posts/${post.slug}/`, {
    title: post.title,
    description: post.description || site.description,
    ogImage: post.image,
    articlePublished: post.published,
    articleModified: post.updated,
    articleSection: post.category,
    articleTags: post.tags,
  });
}

// 404 页面：GitHub Pages 等静态托管以 404.html 承载（HTTP 404 状态）。
// 用真实 NotFound 组件渲染并标记 noindex，避免爬虫把软 404 当正常页面收录。
// 注意 generate-seo.mjs 先于本脚本执行（复制的还是 SPA 壳），这里覆盖为完整页面。
function write404(): void {
  try {
    const appHtml = renderApp("/__not-found__");
    const doc = template.replace(
      '<div id="root"></div>',
      `<div id="root">${appHtml}</div>`
    );
    const html = withHead(
      doc,
      "/__not-found__",
      { title: "404", description: "页面不存在或已被移除" },
      { noindex: true }
    );
    writeFileSync(join(dist, "404.html"), html, "utf-8");
    console.log(`[prerender] 404.html (noindex, ${Buffer.byteLength(html)} bytes)`);
  } catch (e) {
    console.warn(`[prerender] SKIP 404.html: ${(e as Error).message}`);
  }
}
write404();

// ---------- RSS ----------
function buildRss(): string {
  const fmtRFC822 = (d: string): string => {
    const date = new Date(d);
    return Number.isNaN(date.getTime())
      ? new Date().toUTCString()
      : date.toUTCString();
  };

  const items = publishedPosts
    .map((p) => {
      const postUrl = `${siteUrl}/posts/${p.slug}/`;
      // 正文 HTML 已在构建期编译好，直接复用（不再在这里重跑一遍 Markdown 管线）
      let bodyHtml = "";
      try {
        bodyHtml = getPostContentOrSuspend(p.slug)?.html ?? "";
      } catch {
        bodyHtml = esc(p.description || "");
      }
      // 正文中的相对根路径资源/链接 → 绝对 URL（RSS 阅读器需要）
      const absBody = bodyHtml
        .replace(/src="\/(?!\/)/g, `src="${siteUrl}/`)
        .replace(/href="\/(?!\/)/g, `href="${siteUrl}/`);
      const cover = p.image
        ? p.image.startsWith("http")
          ? p.image
          : siteUrl + assetUrl(rewriteImagePaths(p.image))
        : undefined;

      return `  <item>
    <title>${esc(p.title)}</title>
    <link>${esc(postUrl)}</link>
    <guid isPermaLink="true">${esc(postUrl)}</guid>
    ${p.category ? `<category>${esc(p.category)}</category>` : ""}
    <pubDate>${fmtRFC822(p.published)}</pubDate>
    <description>${esc(p.description || "")}</description>
    <content:encoded><![CDATA[${absBody}]]></content:encoded>
    ${cover
      ? (() => {
          const ogPath = cover.startsWith(siteUrl) ? cover.slice(siteUrl.length) : undefined;
          const sz = ogPath ? coverSizes[ogPath] : undefined;
          return `<media:content url="${esc(cover)}" medium="image"${sz ? ` width="${sz.w}" height="${sz.h}"` : ""}/>`;
        })()
      : ""}
  </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${esc(site.title)}</title>
    <link>${siteUrl}/</link>
    <description>${esc(site.description)}</description>
    <language>zh-CN</language>
    <atom:link href="${siteUrl}/rss.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

writeFileSync(join(dist, "rss.xml"), buildRss(), "utf-8");
console.log(`[prerender] rss.xml (${publishedPosts.length} items)`);
console.log(`[prerender] done, base=${baseEnv}`);
