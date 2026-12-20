import { useState, useEffect } from "react";
import { Link, NavLink } from "../lib/router";
import { Archive, BarChart3, BookOpen, Home as HomeIcon, Link2, Menu as MenuIcon, Search, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveAssetUrl } from "@/lib/base";
import { profileConfig } from "@/config/profile";
import ThemeToggle from "./theme-toggle";
import { Icon } from "./icons";
import { Button } from "@/components/ui/button";
import { Menu, menuItemClass } from "@/components/ui/menu";

const links = [
  { to: "/", label: "首页", icon: "home" },
  { to: "/posts", label: "文章", icon: "book" },
  { to: "/archive", label: "归档", icon: "archive" },
  { to: "/friends", label: "友链", icon: "link" },
  { to: "/about", label: "关于", icon: "user" },
];

function linkIcon(icon: string, className: string) {
  switch (icon) {
    case "home": return <HomeIcon className={className} />;
    case "book": return <BookOpen className={className} />;
    case "archive": return <Archive className={className} />;
    case "link": return <Link2 className={className} />;
    case "user": return <User className={className} />;
    default: return null;
  }
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const next = window.scrollY > 20;
        setScrolled((current) => (current === next ? current : next));
      });
    };
    // 刷新后浏览器可能恢复到页面中部：先同步一次，避免导航栏错误地保持透明
    setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-colors duration-200",
        // 两种状态都保持同样透明度的底色：此前未滚动时只有 50% 底色，
        // 首屏高对比内容（封面、大标题）会从导航文字后面透出来
        "bg-background/80 backdrop-blur-lg",
        scrolled ? "border-border" : "border-transparent"
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-230 md:max-w-250 lg:max-w-280 items-center justify-between px-5">
        <Link to="/" className="flex items-center gap-2 text-foreground shrink-0 group">
          <img
            src={resolveAssetUrl(profileConfig.avatar)}
            alt=""
            width={32}
            height={32}
            decoding="async"
            draggable={false}
            className="size-7 sm:size-8 rounded-none object-cover ring-1 ring-border/70 transition-transform duration-200 group-hover:scale-105"
          />
          <span className="font-bold text-base tracking-tight">Starlr</span>
        </Link>

        <nav aria-label="主导航" className="hidden md:flex items-center gap-1">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => cn(
                "px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                isActive
                  ? "text-primary bg-primary-soft"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        {/* 图标按钮统一 ghost + icon-lg（36px）：与主题切换、移动端菜单同款 */}
        <div className="flex items-center gap-1 text-muted-foreground">
          <Button asChild variant="ghost" size="icon-lg" aria-label="搜索">
            <Link to="/posts">
              <Search className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon-lg" aria-label="GitHub">
            <a href="https://github.com/wwwaaa123122" target="_blank" rel="noreferrer noopener">
              <Icon name="github" size={16} />
            </a>
          </Button>
          <div className="hidden sm:inline-flex">
            <Button asChild variant="ghost" size="icon-lg" aria-label="统计">
              <a href="https://umami.xc-lr.cn/share/FNH4YZYF9xPh0Xjt" target="_blank" rel="noreferrer noopener">
                <BarChart3 className="size-4" />
              </a>
            </Button>
          </div>
          <ThemeToggle />
          <div className="md:hidden">
            <Menu
              label="导航菜单"
              trigger={
                <Button variant="ghost" size="icon-lg" aria-label="菜单">
                  <MenuIcon className="size-4" />
                </Button>
              }
            >
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === "/"}
                  role="menuitem"
                  tabIndex={-1}
                  className={({ isActive }) =>
                    cn(menuItemClass, isActive && "font-semibold text-primary")
                  }
                >
                  {linkIcon(link.icon, "size-3.5")}
                  {link.label}
                </NavLink>
              ))}
              <a
                href="https://umami.xc-lr.cn/share/FNH4YZYF9xPh0Xjt"
                target="_blank"
                rel="noreferrer noopener"
                role="menuitem"
                tabIndex={-1}
                className={menuItemClass}
              >
                <BarChart3 className="size-3.5" />
                统计
              </a>
            </Menu>
          </div>
        </div>
      </div>
    </header>
  );
}
