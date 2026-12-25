"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "../actions";

const initial: LoginState = {};

export default function LoginForm() {
  const [state, action, pending] = useActionState(signIn, initial);

  return (
    <form action={action} className="astack" style={{ gap: 0 }}>
      <div className="afield">
        <label htmlFor="email">邮箱</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue=""
          placeholder="admin@local"
          required
          autoFocus
        />
      </div>
      <div className="afield">
        <label htmlFor="password">密码</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          required
        />
      </div>

      {state?.error ? (
        <div className="aflash aflash--err" style={{ marginBottom: 14 }}>
          <b>{state.error}</b>
        </div>
      ) : null}

      <button type="submit" className="abtn abtn--primary abtn--wide" disabled={pending} style={{ height: 40 }}>
        {pending ? "正在登录…" : "登录后台"}
      </button>

      <p className="faint" style={{ fontSize: 12, marginTop: 18, lineHeight: 1.7 }}>
        初始账号见 data/initial-credentials.txt。登录后请在「账号」里改掉它。
      </p>
    </form>
  );
}
