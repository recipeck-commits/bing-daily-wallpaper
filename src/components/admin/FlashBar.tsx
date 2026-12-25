import type { Flash } from "@/app/admin/actions";

export default function FlashBar({ flash }: { flash: Flash | null }) {
  if (!flash) return null;
  return (
    <div className={`aflash aflash--${flash.kind}`} role="status">
      <div>
        <b>{flash.title}</b>
        {flash.body ? (
          <div style={{ marginTop: 6 }}>
            <code className="akey">{flash.body}</code>
          </div>
        ) : null}
      </div>
    </div>
  );
}
