import type { ReactNode } from "react";

/**
 * 极简正文渲染（关于页那种后台可编辑的说明文字用）：
 *   ## 小标题 / ### 小标题
 *   - 列表项
 *   空行分段
 *   **加粗**
 * 不支持 HTML，避免后台被注入。
 */

function inline(text: string, keyBase: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((p) => p !== "");
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
      return <strong key={`${keyBase}-b${i}`}>{p.slice(2, -2)}</strong>;
    }
    return p;
  });
}

export default function Prose({ text }: { text: string }) {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let k = 0;

  const flushPara = () => {
    if (!para.length) return;
    out.push(<p key={`p${k++}`}>{inline(para.join(" "), `p${k}`)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list.length) return;
    out.push(
      <ul key={`u${k++}`}>
        {list.map((li, i) => (
          <li key={i}>{inline(li, `u${k}-${i}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (line.startsWith("### ")) {
      flushPara();
      flushList();
      out.push(<h3 key={`h${k++}`}>{inline(line.slice(4), `h${k}`)}</h3>);
      continue;
    }
    if (line.startsWith("## ")) {
      flushPara();
      flushList();
      out.push(<h2 key={`h${k++}`}>{inline(line.slice(3), `h${k}`)}</h2>);
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      flushPara();
      list.push(line.slice(2));
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();

  return <>{out}</>;
}
