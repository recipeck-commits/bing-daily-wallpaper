"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function Submit({
  children,
  variant = "primary",
  className = "",
  confirm,
  name,
  value,
  title,
}: {
  children: ReactNode;
  variant?: "primary" | "default" | "danger" | "ghost";
  className?: string;
  confirm?: string;
  name?: string;
  value?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  const cls =
    variant === "primary"
      ? "abtn abtn--primary"
      : variant === "danger"
        ? "abtn abtn--danger"
        : variant === "ghost"
          ? "abtn abtn--ghost"
          : "abtn";
  return (
    <button
      type="submit"
      className={`${cls} ${className}`}
      disabled={pending}
      name={name}
      value={value}
      title={title}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "处理中…" : children}
    </button>
  );
}

export function SubmitSm(props: Parameters<typeof Submit>[0]) {
  return <Submit {...props} className={`abtn--sm ${props.className ?? ""}`} />;
}
