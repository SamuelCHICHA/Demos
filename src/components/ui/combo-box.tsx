"use client";

import type { FocusEvent, ReactNode } from "react";
import {
  ComboBox as AriaComboBox,
  type ComboBoxProps as AriaComboBoxProps,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  Popover,
  Text,
} from "react-aria-components";

type ComboBoxProps<T extends object> = Omit<
  AriaComboBoxProps<T>,
  "children"
> & {
  label: string;
  /** Shown above the field, so the list of suggestions never hides it. */
  description?: string;
  errorMessage?: string;
  /** Shown in the list when nothing matches. */
  emptyMessage?: string;
  children: ReactNode | ((item: T) => ReactNode);
};

/**
 * A text field that suggests values as people type, built on React Aria:
 * arrow keys move through the suggestions, Enter picks one, and screen
 * readers announce how many there are.
 */
export function ComboBox<T extends object>({
  label,
  description,
  errorMessage,
  emptyMessage,
  children,
  ...props
}: ComboBoxProps<T>) {
  return (
    <AriaComboBox {...props} className="flex flex-col gap-2">
      <Label className="font-medium">{label}</Label>
      {description && (
        <Text slot="description" className="text-muted text-sm">
          {description}
        </Text>
      )}
      <Input
        className="data-invalid:border-danger min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3 text-lg data-focus-visible:outline-3 data-focus-visible:outline-offset-3 data-focus-visible:outline-(--focus)"
        onFocus={makeRoomBelow}
      />
      <FieldError className="text-danger font-medium">
        {errorMessage}
      </FieldError>
      <Popover className="bg-background text-foreground z-50 w-(--trigger-width) overflow-auto rounded-md border border-current/30 shadow-lg">
        <ListBox
          className="max-h-80 p-1 outline-none"
          renderEmptyState={() =>
            emptyMessage ? (
              <p className="text-muted px-3 py-2">{emptyMessage}</p>
            ) : null
          }
        >
          {children}
        </ListBox>
      </Popover>
    </AriaComboBox>
  );
}

/**
 * On small screens the field can sit at the bottom, leaving no room for the
 * suggestions (and the on-screen keyboard takes more). Scroll it up first.
 */
function makeRoomBelow(event: FocusEvent<HTMLInputElement>) {
  const { top, bottom } = event.currentTarget.getBoundingClientRect();
  const roomNeeded = 320;
  if (window.innerHeight - bottom < roomNeeded) {
    // Instant: React Aria closes the list if the page is still scrolling.
    window.scrollBy({ top: top - 96, behavior: "instant" });
  }
}

/** One suggestion in a ComboBox. */
export function ComboBoxItem(props: ListBoxItemProps) {
  return (
    <ListBoxItem
      {...props}
      className="data-focused:bg-foreground data-focused:text-background flex min-h-11 cursor-default flex-col justify-center rounded px-3 py-1 outline-none data-selected:font-semibold"
    />
  );
}
