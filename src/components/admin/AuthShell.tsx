import type { ReactNode } from "react";
import loginBg from "../../../public/Bidii_Credit_Logo.png";

/** Same look as the admin login screen, shared by the forgot / reset password pages. */
export default function AuthShell({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5">
      <img src={loginBg} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-xs" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 90% 60% at 20% 0%, var(--color-navy-700) 0%, var(--color-navy-900) 45%, var(--color-navy-950) 100%)",
          opacity: 0.85,
        }}
      />
      <div className="relative w-full max-w-sm rounded-3xl bg-surface p-8 shadow-2xl">
        <h1 className="font-display text-xl font-extrabold" style={{ color: "var(--color-ink-900)" }}>
          Bidii<span style={{ color: "var(--color-ember-500)" }}>Credit</span>
        </h1>
        <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
