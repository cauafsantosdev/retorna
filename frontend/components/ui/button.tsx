import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "outline" }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60",
        variant === "primary"
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-input bg-card text-foreground hover:bg-muted",
        className,
      )}
      {...props}
    />
  );
}
