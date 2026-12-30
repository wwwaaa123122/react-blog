import { Link } from "../lib/router";
import { ArrowUp, FileText, Map, Rss } from "lucide-react";
import { siteConfig } from "../config/site";
import { assetUrl } from "../lib/base";
import { prefersReducedMotion } from "../lib/motion";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const navLinks = [
  { to: "/", label: "首页" },
  { to: "/posts", label: "文章" },
  { to: "/archive", label: "归档" },
  { to: "/friends", label: "友链" },
  { to: "/about", label: "关于" },
];

const iconLinks = [
  { href: "/sitemap.xml", label: "站点地图", external: true, icon: "sitemap" as const },
  { href: "/rss.xml", label: "RSS", external: true, icon: "rss" as const },
  { href: "/llms.txt", label: "llms.txt", external: true, icon: "llms" as const },
];

// 页脚：移动端两行（版权 + 链接），桌面端一行左右分布。
// 之间用 Separator 分隔，间距统一走 gap，避免小屏挤成一团。
export default function Footer() {
  const scrollTop = () =>
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

  return (
    <footer className="border-t border-border">
      <div className="mx-auto w-full max-w-230 md:max-w-250 lg:max-w-280 px-5 py-6 sm:py-8">
        {/* 移动端左对齐：换行后各排按钮共享左边缘，避免 justify-center 逐排居中导致错位 */}
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex flex-col items-start gap-1">
            <p className="text-xs text-muted-foreground sm:text-sm">
              &copy; {new Date().getFullYear()} {siteConfig.author}
              <span className="mx-1.5 hidden sm:inline">·</span>
              <span className="hidden sm:inline">{siteConfig.title}</span>
            </p>

            {/* 萌 ICP 备案：https://icp.gov.moe/ */}
            <a
              href="https://icp.gov.moe/"
              target="_blank"
              rel="noreferrer noopener"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              萌ICP备20252123号
            </a>
          </div>

          <nav
            aria-label="页脚导航"
            className="flex flex-wrap items-center justify-start gap-0.5 sm:gap-1"
          >
            {navLinks.map((l) => (
              <Button key={l.to} asChild variant="muted" size="sm">
                <Link to={l.to}>{l.label}</Link>
              </Button>
            ))}

            <Separator orientation="vertical" className="mx-1 h-3.5 sm:mx-2 sm:h-4" />

            {/* 图标链接（RSS/站点地图/llms）与「回到顶部」同组：
                作为一个整体换行，保证移动端也始终在同一行 */}
            <div className="flex items-center gap-0.5 sm:gap-1">
              {iconLinks.map((l) => (
                <Button
                  key={l.label}
                  asChild
                  variant="ghost"
                  size="sm"
                  aria-label={l.label}
                  title={l.label}
                >
                  <a href={assetUrl(l.href)} target="_blank" rel="noreferrer noopener">
                    {l.icon === "sitemap" ? (
                      <Map data-icon="inline-start" />
                    ) : l.icon === "rss" ? (
                      <Rss data-icon="inline-start" />
                    ) : (
                      <FileText data-icon="inline-start" />
                    )}
                    <span className="text-xs">{l.label}</span>
                  </a>
                </Button>
              ))}

              <Button
                variant="ghost"
                size="sm"
                onClick={scrollTop}
                aria-label="回到顶部"
                title="回到顶部"
              >
                <ArrowUp data-icon="inline-start" className="text-muted-foreground" />
                <span className="text-xs">回到顶部</span>
              </Button>
            </div>
          </nav>
        </div>
      </div>
    </footer>
  );
}
