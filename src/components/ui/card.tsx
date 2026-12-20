import * as React from "react"

import { cn } from "@/lib/utils"

function Card({
  className,
  size = "default",
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  size?: "default" | "sm" | "cozy" | "flush";
  variant?: "default" | "interactive" | "subtle";
}) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        // 放在基础 gap-4 py-4 之后：twMerge 以后出现的同名工具类为准，
        // 写在前面会被基础内边距覆盖，flush 卡片的封面就无法贴边
        "data-[size=flush]:cv-auto data-[size=flush]:gap-0 data-[size=flush]:py-0",
        "group/card flex flex-col gap-4 overflow-hidden rounded-xl bg-card py-4 text-sm text-card-foreground ring-1 ring-foreground/10 has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:gap-3 data-[size=sm]:py-3 data-[size=sm]:has-data-[slot=card-footer]:pb-0 data-[size=cozy]:gap-3 data-[size=cozy]:px-4 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
        // 悬停只改描边颜色：全站是「直角 + 细描边 + 无阴影」的平面语言，
        // 位移与投影属于另一套视觉体系（且位移会让网格里的卡片互相错位）。
        variant === "subtle" &&
          "transition-colors duration-200 hover:ring-primary/40",
        variant === "interactive" &&
          "transition-colors duration-200 hover:ring-primary/60",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "bordered" }) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-xl px-4 group-data-[size=sm]/card:px-3 has-data-[slot=card-action]:grid-cols-2 [.border-b]:pb-4 group-data-[size=sm]/card:[.border-b]:pb-3",
        variant === "bordered" && "border-b",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "muted" }) {
  return (
    <div
      data-slot="card-title"
      data-variant={variant}
      className={cn(
        "font-heading text-base leading-snug font-semibold group-data-[size=sm]/card:text-sm",
        variant === "muted" && "text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        "px-4 group-data-[size=sm]/card:px-3",
        className
      )}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-xl border-t bg-muted/50 p-4 group-data-[size=sm]/card:p-3",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
