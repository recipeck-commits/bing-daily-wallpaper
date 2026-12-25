"use client";

import { useEffect } from "react";

export default function ViewBeacon({ id }: { id: string }) {
  useEffect(() => {
    const key = `viewed:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    fetch(`/api/view/${encodeURIComponent(id)}`, { method: "POST", keepalive: true }).catch(
      () => {},
    );
  }, [id]);
  return null;
}
