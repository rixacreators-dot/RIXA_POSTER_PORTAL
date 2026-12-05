import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/utils/cn";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-gradient-to-r from-royal-600 to-violet-600 text-white shadow-[0_8px_24px_-10px_rgba(59,108,246,0.7)] hover:shadow-[0_10px_30px_-8px_rgba(124,58,237,0.65)] hover:brightness-110",
        secondary: "bg-surface text-foreground border border-border shadow-sm hover:border-royal-400/60 hover:bg-royal-100/40",
        ghost: "text-muted hover:bg-royal-100/60 hover:text-foreground",
        danger: "bg-danger text-white hover:brightness-110",
        dark: "bg-navy-900 text-white hover:bg-navy-800",
        outline: "border border-white/20 text-white hover:bg-white/10",
      },
      size: { sm: "h-8 px-3 text-xs", md: "h-10 px-4", lg: "h-12 px-6 text-base", icon: "h-9 w-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { loading?: boolean };

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
    {loading && <Loader2 className="animate-spin" aria-hidden />}
    {children}
  </button>
));
Button.displayName = "Button";
