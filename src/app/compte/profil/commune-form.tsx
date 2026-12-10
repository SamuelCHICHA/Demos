"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ComboBox, ComboBoxItem } from "@/components/ui/combo-box";
import type { CommuneMatch } from "@/db/home-areas";

import { type CommuneState, saveCommuneAction } from "./actions";

type Props = {
  current: CommuneMatch | null;
  /** When the commune can change again, if that is in the future. */
  lockedUntil: string | null;
};

const label = (c: CommuneMatch) => `${c.name} (${c.departmentCode})`;

export function CommuneForm({ current, lockedUntil }: Props) {
  const t = useTranslations("ProfilePage.commune");
  const format = useFormatter();
  const [state, formAction, isPending] = useActionState<CommuneState, FormData>(
    saveCommuneAction,
    {},
  );

  const [inputValue, setInputValue] = useState(current ? label(current) : "");
  const [selected, setSelected] = useState<CommuneMatch | null>(current);
  const [items, setItems] = useState<CommuneMatch[]>(current ? [current] : []);
  const [isLoading, setIsLoading] = useState(false);

  // Loads suggestions for what is typed; a newer search cancels the last.
  useEffect(() => {
    // The field shows "Name (75)" once a commune is picked: search by name.
    const query = inputValue.replace(/\s*\(\w+\)$/, "").trim();
    if (query.length < 2) return;
    const controller = new AbortController();
    // Wait for a short pause in typing before asking the server.
    const timer = setTimeout(() => {
      setIsLoading(true);
      fetch(`/api/communes?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((response) => response.json() as Promise<CommuneMatch[]>)
        .then((communes) => {
          setItems(communes);
          setIsLoading(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputValue]);

  const date = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long" });
  const until = state.nextChangeAt ?? lockedUntil;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <ComboBox<CommuneMatch>
        label={t("label")}
        description={
          until && !state.saved
            ? t("lockedUntil", { date: date(until) })
            : t("hint")
        }
        isRequired
        items={items}
        inputValue={inputValue}
        onInputChange={(text) => {
          setInputValue(text);
          // Editing the text after picking a commune unpicks it.
          if (selected && text !== label(selected)) setSelected(null);
        }}
        selectedKey={selected?.code ?? null}
        onSelectionChange={(key) => {
          const commune = items.find((item) => item.code === key) ?? null;
          setSelected(commune);
          if (commune) setInputValue(label(commune));
        }}
        // Keeps the text while suggestions change or the list closes; only
        // a commune picked from the list is sent (see the hidden field).
        allowsCustomValue
        menuTrigger="input"
        // The server already filtered the list, ignoring accents.
        defaultFilter={() => true}
        allowsEmptyCollection
        emptyMessage={isLoading ? t("loading") : t("noResults")}
      >
        {(commune) => (
          <ComboBoxItem id={commune.code} textValue={label(commune)}>
            <span>{commune.name}</span>
            <span className="text-sm opacity-80">
              {t("department", {
                code: commune.departmentCode,
                name: commune.departmentName,
              })}
            </span>
          </ComboBoxItem>
        )}
      </ComboBox>
      <input type="hidden" name="commune" value={selected?.code ?? ""} />
      {state.error && (
        <p role="alert" className="text-danger font-medium">
          {state.error === "tooSoon" && state.nextChangeAt
            ? t("errors.tooSoon", { date: date(state.nextChangeAt) })
            : t(`errors.${state.error}`)}
        </p>
      )}
      {state.saved && <p role="status">{t("saved")}</p>}
      <Button type="submit" isPending={isPending}>
        {t("save")}
      </Button>
    </form>
  );
}
