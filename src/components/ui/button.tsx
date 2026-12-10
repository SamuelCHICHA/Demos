"use client";

import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  composeRenderProps,
} from "react-aria-components";

type ButtonProps = AriaButtonProps & {
  variant?: "primary" | "secondary";
};

const variants = {
  primary: "bg-foreground text-background",
  secondary: "border border-current/30 bg-transparent",
} as const;

/**
 * The app's button, built on React Aria so it works the same with a mouse,
 * a keyboard, a touch screen and a screen reader.
 *
 * In forms that change step or page when they succeed, use isDisabled while
 * waiting rather than isPending: React Aria's pending announcement points to
 * the button, which is gone by then (axe reports it). The form's own status
 * or error message is announced instead.
 */
export function Button({ variant = "primary", ...props }: ButtonProps) {
  return (
    <AriaButton
      {...props}
      className={composeRenderProps(props.className, (className) =>
        [
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-medium",
          "cursor-default data-disabled:opacity-50 data-hovered:opacity-90 data-pressed:opacity-80",
          "data-focus-visible:outline-3 data-focus-visible:outline-offset-3 data-focus-visible:outline-(--focus)",
          variants[variant],
          className,
        ]
          .filter(Boolean)
          .join(" "),
      )}
    />
  );
}
