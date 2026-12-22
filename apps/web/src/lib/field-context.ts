"use client";

import { createContext, useContext } from "react";

/** What a FormField tells the control inside it, so the error text and the red border belong to the same field. */
export const FieldContext = createContext<{ describedBy?: string; invalid: boolean }>({ invalid: false });

export function useFieldProps() {
  const { describedBy, invalid } = useContext(FieldContext);
  return { "aria-describedby": describedBy, "aria-invalid": invalid || undefined };
}
