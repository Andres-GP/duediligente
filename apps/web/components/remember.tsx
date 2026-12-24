"use client";

import { useEffect } from "react";
import { pushRecent, type Recent } from "@/lib/recent";

/** Adds the company being viewed to the command palette's recents. */
export function Remember(props: Recent) {
  const { nit, name, city } = props;
  useEffect(() => {
    pushRecent({ nit, name, city });
  }, [nit, name, city]);
  return null;
}
