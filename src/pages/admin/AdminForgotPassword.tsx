import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, MailCheck } from "lucide-react";
import AuthShell from "../../components/admin/AuthShell";
import { usePageMeta } from "../../lib/usePageMeta";
import { adminForgotPassword } from "../../lib/adminApi";

export default function AdminForgotPassword() {
  usePageMeta("Forgot password");
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await adminForgotPassword(identifier.trim());
      setSentMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="Enter your username or email and we'll send you a link to reset your password.">
      {sentMessage ? (
        <div className="mt-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-green-700">
            <MailCheck size={16} className="mt-0.5 shrink-0" />
            {sentMessage}
          </div>
          <p className="text-xs text-ink-500">
            Nothing arrived after a few minutes? Check your spam folder, or ask an administrator to set a new password for you.
          </p>
        </div>
      ) : (
        <>
          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-600">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm text-ink-500">Username or email</label>
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                autoFocus
                required
                className="w-full rounded-xl border border-mist-200 px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !identifier.trim()}
              className="w-full rounded-full py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.01] disabled:opacity-60"
              style={{ backgroundColor: "var(--color-ember-500)" }}
            >
              {isSubmitting ? "Sending…" : "Send reset link"}
            </button>
          </form>
        </>
      )}
      <div className="mt-5 flex items-center justify-center">
        <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-orange-500 hover:text-orange-400 hover:underline">
          <ArrowLeft size={14} />
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
