"use client";

import { useEffect } from "react";

/** A redirect after saving keeps the old page's scroll position; this puts the result (top of the page) in view. */
export function ScrollTop() {
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, []);
  return null;
}
