"use client";

import { useState } from "react";
import { Icon } from "./Icons";

export default function CopyLink({
  url,
  label = "复制链接",
}: {
  url?: string;
  label?: string;
}) {
  const [done, setDone] = useState(false);
  async function copy() {
    const target = url || window.location.href;
    try {
      await navigator.clipboard.writeText(target);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = target;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  }
  return (
    <button type="button" className="btn" onClick={copy} aria-live="polite">
      <Icon name={done ? "check" : "link"} size={15} />
      {done ? "已复制" : label}
    </button>
  );
}
