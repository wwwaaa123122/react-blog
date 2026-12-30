import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "../lib/router";
import { ArrowRight, BookOpen, ChevronRight, Mail, Rss } from "lucide-react";
import { publishedPosts, getAllTags } from "../lib/posts";
import { preloadPostContent } from "../lib/post-content";
import { usePrefersReducedMotion } from "../lib/motion";
import { siteConfig } from "../config/site";
import { profileConfig } from "../config/profile";
import { assetUrl, resolveAssetUrl } from "../lib/base";
import { responsiveImageSrc } from "../lib/post-image";
import { Icon } from "../components/icons";
import Seo from "../components/Seo";
import { jsonLd, websiteJsonLd } from "../lib/seo";
import { PostMeta, SectionHeading, SectionLabel } from "../components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { TypingAnimation } from "@/components/ui/typing-animation";

// 站点统计是静态数据：构建后不会变，没必要每次渲染重扫全部文章
const stats = (() => {
  const categoryCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  let words = 0;
  for (const p of publishedPosts) {
    words += p.words || 0;
    if (p.category) categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
    for (const t of p.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
  }
  return {
    words,
    categories: Object.keys(categoryCounts),
    categoryCounts,
    tagCounts,
  };
})();

const allTags = getAllTags();
// 侧栏只放热度靠前的标签：24 个标签平铺会把侧栏变成一面"标签墙"，
// 完整的标签集合留给列表页的筛选器
const topTags = [...allTags]
  .sort((a, b) => (stats.tagCounts[b] || 0) - (stats.tagCounts[a] || 0) || a.localeCompare(b))
  .slice(0, 12);

function PostListItem({ post }: { post: typeof publishedPosts[0] }) {
  // 缩略图 112px(基础) / 128px(sm)，用 320px 宽的 -thumb 变体代替 1600px 原图，
  // 首页 8 张封面从 ~800KB 降到 ~64KB。
  // 容器固定 16:9：封面源图以 16:9 为主（少数 2:1 / 1:1），此前的 6:5 会把
  // 横版文字封面裁掉近四成（"tunnelbroker warp" 只剩半截）。
  const cover = responsiveImageSrc(post.image, [112, 128], "(min-width: 640px) 128px, 112px");

  // 不用 cv-auto(content-visibility)：contain-intrinsic-size 的 320px 占位
  // 与实际行高(~97px)差太多，渲染时整列上移造成桌面首页 CLS 0.22；
  // 首页只有 8 行，直接渲染成本可忽略。
  return (
    <div className="group/row transition-colors duration-150 hover:bg-muted/40">
      <Item variant="divided" size="default">
        {cover && (
          <ItemMedia className="self-start">
            {/* 缩略图只是标题链接的视觉补充：从无障碍树与 Tab 顺序中移除，
                避免同一篇文章产生两个同名焦点目标 */}
            <Link
              to={"/posts/" + post.slug}
              onMouseEnter={() => preloadPostContent(post.slug)}
              tabIndex={-1}
              aria-hidden="true"
              className="block shrink-0 overflow-hidden bg-secondary ring-1 ring-inset ring-border transition-colors duration-200 group-hover/row:ring-primary/40"
            >
              <img
                src={cover.src}
                srcSet={cover.srcSet}
                sizes={cover.sizes}
                alt=""
                width={128}
                height={72}
                className="aspect-video w-28 object-cover transition-transform duration-300 group-hover/row:scale-105 sm:w-32 dark:brightness-90"
                loading="lazy"
                decoding="async"
              />
            </Link>
          </ItemMedia>
        )}
        <ItemContent className="min-w-0 flex-1 self-stretch">
          <ItemTitle variant="lg">
            <Link
              to={"/posts/" + post.slug}
              onMouseEnter={() => preloadPostContent(post.slug)}
              onFocus={() => preloadPostContent(post.slug)}
              onTouchStart={() => preloadPostContent(post.slug)}
              className="text-foreground transition-colors duration-150 hover:text-primary"
            >
              {post.title}
            </Link>
          </ItemTitle>
          <ItemDescription className="mb-0.5">{post.description}</ItemDescription>
          <PostMeta post={post} className="mt-auto pt-1" />
        </ItemContent>
        {/* 行尾箭头：桌面端 hover 才出现，给"这一整行可点"一个明确的落点 */}
        <ChevronRight
          aria-hidden="true"
          className="hidden size-4 shrink-0 self-center text-muted-foreground opacity-0 transition-all duration-200 group-hover/row:translate-x-0.5 group-hover/row:opacity-100 sm:block"
        />
      </Item>
    </div>
  );
}

/** 侧栏分组：与文章页目录共用「小标签 + 细分隔线」的堆叠规则。 */
function AsideSection({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const headingId = `aside-${label}`;
  return (
    <section aria-labelledby={headingId} className={`py-5 first:pt-0 last:pb-0 ${className ?? ""}`}>
      <SectionLabel as="h2" id={headingId} className="mb-3">{label}</SectionLabel>
      {children}
    </section>
  );
}

/** 头部统计：填住 hero 右侧的空白，同时给访客一个"这个站有多大"的即时印象。 */
function HeroStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">{value}</dd>
    </div>
  );
}

export default function Home() {
  const posts = publishedPosts.slice(0, 8);
  const reducedMotion = usePrefersReducedMotion();
  // 打字机动画每会话只播一次：老访客直接看到完整文字，不必等待逐字打完
  const [typingPlayed, setTypingPlayed] = useState(true);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("hero-typed")) {
        setTypingPlayed(false);
      } else {
        sessionStorage.setItem("hero-typed", "1");
      }
    } catch {
      /* 隐私模式等场景：保持播放 */
    }
  }, []);

  // 文章列表"从下向上弹出"：隐藏类只在客户端渲染时加上（预渲染 HTML 不包含，
  // 爬虫/无 JS 场景保持可见），元素滚入视口后依次弹入
  const isClient = typeof window !== "undefined";
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = listRef.current;
    if (!root) return;
    const items = Array.from(root.children) as HTMLElement[];
    // 减弱动效用户：直接显示，不做滚动触发动画
    if (reducedMotion) {
      items.forEach((el) => el.classList.add("rise-in"));
      return;
    }
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("rise-in")); // 兜底：直接显示
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("rise-in");
            io.unobserve(entry.target);
          }
        }
      },
      // 底部提前 25% 视口高度触发：快划时动画在元素进入视野前就开播，不会"没跟上"
      { threshold: 0, rootMargin: "0px 0px 25% 0px" }
    );
    items.forEach((el) => io.observe(el));

    // 兜底：若极端快划导致漏触发，把已进入/划过视口的残留元素强制显示
    const fallback = window.setTimeout(() => {
      const vh = window.innerHeight;
      items.forEach((el) => {
        if (el.classList.contains("rise-in")) return;
        if (el.getBoundingClientRect().top < vh) el.classList.add("rise-in");
      });
    }, 1200);

    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
  }, [reducedMotion]);

  return (
    <>
      <Seo title={siteConfig.title + " - " + siteConfig.subtitle} description={siteConfig.description} path="/" keywords={siteConfig.keywords} ogImage={profileConfig.avatar} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(websiteJsonLd()) }} />

      {/* Hero：头像 + 名字/一句话简介，右侧用站点统计压住版心，底部一条导线收口 */}
      <section className="mb-8 border-b border-border pb-6 md:mb-10 md:pb-8">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-6">
          <div className="flex min-w-0 items-start gap-4 md:gap-5">
            <Avatar size="lg" className="size-14 shrink-0 md:size-16">
              <AvatarImage
                src={resolveAssetUrl(profileConfig.avatar)}
                alt={profileConfig.name}
                loading="eager"
                decoding="async"
              />
              <AvatarFallback>{profileConfig.name.slice(0, 1)}</AvatarFallback>
              <AvatarBadge variant="success" aria-hidden="true" />
            </Avatar>
            <div className="min-w-0">
              <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                {profileConfig.name}
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground md:text-base">
                {profileConfig.bio}
              </p>
            </div>
          </div>

          {/* 统计从 md 起才显示：sm 区间（640–768px，窄平板 / 横屏）放不下三项，
              强行塞进同一行会让头像简介与统计反复换行 */}
          <dl className="hidden shrink-0 items-start gap-8 pt-1 md:flex">
            <HeroStat label="文章" value={publishedPosts.length} />
            <HeroStat label="总字数" value={stats.words.toLocaleString("zh-CN")} />
            <HeroStat label="标签" value={allTags.length} />
          </dl>
        </div>

        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {reducedMotion || !typingPlayed ? (
            siteConfig.description
          ) : (
            <TypingAnimation as="span" duration={22} delay={250}>
              {siteConfig.description}
            </TypingAnimation>
          )}
        </p>

        {/* 按钮区：自然宽度换行，顺序 阅读文章→Telegram→X→GitHub→Bilibili，
            让短小的 X 挤进第 1 排，GitHub+Bilibili 成对落到第 2 排。
            按钮统一 size="lg" 等宽高，避免相邻按钮高度不一而"歪" */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {/* 深色按钮 + 白字：浅色模式靠自身对比即可，
              深色模式由 ShimmerButton 用 dark:border-foreground/25 描边与背景分开 */}
          <ShimmerButton
            asChild
            size="lg"
            shimmerColor="hsl(0 0% 100% / 28%)"
            shimmerDuration="2.5s"
          >
            <Link to="/posts">
              <BookOpen data-icon="inline-start" />
              阅读文章
            </Link>
          </ShimmerButton>
          {profileConfig.links.map((link) => (
            <Button asChild key={link.name} variant="outline" size="lg">
              <a href={link.url} target="_blank" rel="noreferrer noopener">
                {link.icon === "mail" ? (
                  <Mail data-icon="inline-start" />
                ) : (
                  <Icon name={link.icon} size={16} data-icon="inline-start" />
                )}
                {link.name}
              </a>
            </Button>
          ))}
        </div>
      </section>

      {/* 移动端分类/标签入口：侧栏在窄屏排在文章之后发现性低，
          这里在 Hero 下给一排可横滑 chips 直达筛选页（md 以上由侧栏承担） */}
      <nav aria-label="分类与标签" className="scrollbar-none scroll-fade-x -mt-2 mb-8 flex gap-1.5 overflow-x-auto pr-10 md:hidden">
        {stats.categories.map((cat) => (
          <Link key={cat} to={"/posts?cat=" + encodeURIComponent(cat)} className="shrink-0">
            <Badge variant="secondary" size="xs">{cat} · {stats.categoryCounts[cat] || 0}</Badge>
          </Link>
        ))}
        {topTags.map((t) => (
          <Link key={t} to={"/posts?tag=" + encodeURIComponent(t)} className="shrink-0">
            <Badge variant="outline" size="xs">{t}</Badge>
          </Link>
        ))}
      </nav>

      {/* 双栏布局 */}
      <div className="flex flex-col md:flex-row md:gap-10">
        {/* 左侧：文章列表 */}
        <div className="min-w-0 flex-1">
          <SectionHeading
            meta={`${publishedPosts.length} 篇`}
            className="border-b border-border pb-3"
          >
            最新文章
          </SectionHeading>
          {/* 直接子项是动画 wrapper，而不是 Item 本身：
              Item 自带的 last:border-b-0 会让每一行都命中（各自都是 wrapper 的最后一个子元素），
              所以分隔线改由这里的 divide-y 统一绘制 */}
          <ItemGroup ref={listRef} size="flush" divided>
            {posts.map((post, i) => (
              <div
                key={post.slug}
                role="listitem"
                className={isClient ? "rise-item" : undefined}
                style={
                  isClient
                    ? { transitionDelay: `${Math.min(i * 40, 160)}ms` }
                    : undefined
                }
              >
                <PostListItem post={post} />
              </div>
            ))}
          </ItemGroup>
          {publishedPosts.length > 8 && (
            <div className="mt-8 flex justify-center">
              <Button asChild variant="outline">
                <Link to="/posts">
                  查看全部文章
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
          )}
        </div>

        {/* 右侧：侧边栏（与文章页目录同一套「小标签 + 细分隔线」规则，不用卡片） */}
        <aside className="mt-10 shrink-0 md:mt-0 md:w-56">
          <div className="divide-y divide-border md:sticky md:top-20">
            <AsideSection label="关于">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {siteConfig.subtitle} · 分享技术、生活与热爱
              </p>
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                {publishedPosts.length} 篇文章 · 总计 {stats.words.toLocaleString("zh-CN")} 字
              </p>
              <Button asChild variant="outline" size="xs" className="mt-3">
                <a href={assetUrl("/rss.xml")} target="_blank" rel="noreferrer noopener">
                  <Rss data-icon="inline-start" />
                  RSS 订阅
                </a>
              </Button>
            </AsideSection>

            {stats.categories.length > 0 && (
              <AsideSection label="分类" className="hidden md:block">
                <div className="flex flex-wrap gap-1.5">
                  {stats.categories.map((cat) => (
                    <Link key={cat} to={"/posts?cat=" + encodeURIComponent(cat)}>
                      <Badge variant="secondary" size="xs">
                        {cat} · {stats.categoryCounts[cat] || 0}
                      </Badge>
                    </Link>
                  ))}
                </div>
              </AsideSection>
            )}

            {topTags.length > 0 && (
              <AsideSection label="标签" className="hidden md:block">
                <div className="flex flex-wrap items-center gap-1.5">
                  {topTags.map((t) => (
                    <Link key={t} to={"/posts?tag=" + encodeURIComponent(t)}>
                      <Badge variant="secondary" size="xs">
                        {t} · {stats.tagCounts[t] || 0}
                      </Badge>
                    </Link>
                  ))}
                </div>
                <Link
                  to="/posts"
                  className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
                >
                  全部 {allTags.length} 个标签
                  <ArrowRight className="size-3" aria-hidden="true" />
                </Link>
              </AsideSection>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
