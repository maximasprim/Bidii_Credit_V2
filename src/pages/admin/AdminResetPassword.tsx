import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import AuthShell from "../../components/admin/AuthShell";
import { usePageMeta } from "../../lib/usePageMeta";
import { adminResetPassword } from "../../lib/adminApi";

export default function AdminResetPassword() {
  usePageMeta("Reset password");
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setIsSubmitting(true);
    try {
      await adminResetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const backToSignIn = (
    <div className="mt-5 flex items-center justify-center">
      <Link to="/admin/login" className="text-sm font-medium text-orange-500 hover:text-orange-400 hover:underline">
        Go to sign in
      </Link>
    </div>
  );

  if (!token) {
    return (
      <AuthShell subtitle="Reset your password.">
        <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          This reset link is incomplete. Please use the link from your email, or request a new one.
        </div>
        <div className="mt-5 flex items-center justify-center">
          <Link to="/admin/forgot-password" className="text-sm font-medium text-orange-500 hover:text-orange-400 hover:underline">
            Request a new link
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell subtitle="Reset your password.">
        <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-green-700">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          Your password has been reset. You can now sign in with it.
        </div>
        {backToSignIn}
      </AuthShell>
    );
  }

  const inputCls = "w-full rounded-xl border border-mist-200 px-4 py-2.5 pr-10 text-sm focus:outline-none";
  return (
    <AuthShell subtitle="Choose a new password for your admin account.">
      {error && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>
            {error}{" "}
            {/invalid or has expired/i.test(error) && (
              <Link to="/admin/forgot-password" className="font-semibold underline">
                Request a new link
              </Link>
            )}
          </span>
        </div>
      )}
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm text-ink-500">New password</label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
              autoFocus
              className={inputCls}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              tabIndex={-1}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-500 hover:text-ink-700"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-400">At least 8 characters.</p>
        </div>
        <div>
          <label className="mb-1.5 block text-sm text-ink-500">Confirm new password</label>
          <input
            type={showPassword ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
            className={inputCls}
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.01] disabled:opacity-60"
          style={{ backgroundColor: "var(--color-ember-500)" }}
        >
          {isSubmitting ? "Saving…" : "Reset password"}
        </button>
      </form>
      {backToSignIn}
    </AuthShell>
  );
}
