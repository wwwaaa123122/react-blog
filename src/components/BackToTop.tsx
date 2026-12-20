import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { prefersReducedMotion } from "@/lib/motion";

// 回到顶部：shadcn Button（直角 + 主色），仅桌面端显示。
// 移动端已有悬浮按钮承担该入口，重复的固定按钮会遮挡正文，故用 max-sm:hidden 隐藏。
// 刻意不套 Tooltip：触屏没有 hover，长按还会弹出系统菜单，反而碍事。
export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const next = window.scrollY > 400;
      setVisible((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        update();
      });
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <Button
      variant="default"
      size="icon"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        })
      }
      aria-label="回到顶部"
      title="回到顶部"
      // 隐藏时移出 Tab 顺序与无障碍树：不可见的按钮不应获得焦点
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      className={
        // safe-area-inset：viewport-fit=cover 后内容会延伸到刘海/横条区域，
        // 用环境变量把按钮抬离底部安全区，避免挡住全面屏手势条
        // max-sm:hidden：移动端已有悬浮按钮，不再显示这个回到顶部
        "max-sm:hidden fixed bottom-4 right-4 z-40 size-10 rounded-none ring-1 ring-foreground/10 transition-all duration-200 sm:bottom-6 sm:right-6 sm:size-11 " +
        "[bottom:calc(1rem+env(safe-area-inset-bottom))] sm:[bottom:calc(1.5rem+env(safe-area-inset-bottom))] " +
        "[right:calc(1rem+env(safe-area-inset-right))] sm:[right:calc(1.5rem+env(safe-area-inset-right))] " +
        (visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-3 opacity-0")
      }
    >
      <ArrowUp className="size-4 sm:size-5" />
    </Button>
  );
}
