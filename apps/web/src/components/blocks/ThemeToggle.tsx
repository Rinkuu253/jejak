"use client";

import { useState } from "react";
import { setThemeAction } from "@/actions/preferences";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";

export function ThemeToggle({ initial, className }: { initial: "light" | "dark"; className?: string }) {
  const [theme, setTheme] = useState(initial);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <Button
      variant="secondary"
      icon
      className={className}
      aria-label={theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        setTheme(next);
        void setThemeAction(next);
      }}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </Button>
  );
}
