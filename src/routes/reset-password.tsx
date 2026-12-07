import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MpsMark } from "@/components/vault/mps-logo";
import { supabase } from "@/integrations/supabase/client";
import { emailSchema, passwordSchema } from "@/lib/vault-schema";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    email: typeof search["email"] === "string" ? search["email"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Reset Password — MPS" },
      { name: "description", content: "Securely reset access to your MPS private vault." },
      { property: "og:title", content: "Reset Password — MPS" },
      { property: "og:description", content: "Securely reset access to your MPS private vault." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { email: initialEmail } = Route.useSearch();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verified, setVerified] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const recoveryLink = hash.get("type") === "recovery";
    const clearRecoveryHash = () => {
      window.history.replaceState(
        window.history.state,
        document.title,
        `${window.location.pathname}${window.location.search}`,
      );
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session && active) {
        setVerified(true);
        clearRecoveryHash();
      }
    });

    if (recoveryLink) {
      void supabase.auth.getSession().then(({ data: sessionData }) => {
        if (active && sessionData.session) {
          setVerified(true);
          clearRecoveryHash();
        }
      });
    }

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsedEmail = emailSchema.safeParse(email.trim());
    if (!parsedEmail.success) {
      setError("Please enter the email address linked to your vault.");
      return;
    }
    if (!/^\d{6,8}$/.test(code.trim())) {
      setError("Enter the 6–8 digit code from your email.");
      return;
    }

    setBusy(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: parsedEmail.data,
        token: code.trim(),
        type: "recovery",
      });
      if (verifyError) {
        setError("That code is invalid or expired. Request a new one and try again.");
        return;
      }
      setVerified(true);
      setCode("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setError(null);
    setNotice(null);
    const parsedEmail = emailSchema.safeParse(email.trim());
    if (!parsedEmail.success) {
      setError("Please enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      const { error: resendError } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, {
        redirectTo: `${window.location.origin}/reset-password?email=${encodeURIComponent(parsedEmail.data)}`,
      });
      if (resendError) {
        setError("Couldn't resend the code. Please try again shortly.");
        return;
      }
      setNotice("If an account exists for this email, a new code has been sent.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedPassword.success || password.length < 6) {
      setError("Your new password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("Couldn't update the password. Request a new recovery code and try again.");
        return;
      }
      await supabase.auth.signOut().catch(() => undefined);
      toast.success("Password updated. You can now unlock your vault.");
      navigate({ to: "/", replace: true });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center overflow-hidden bg-background px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mps-stage flex flex-col items-center text-center">
          <MpsMark className="mps-logo-in h-14 w-14" />
          <h1 className="mps-stage mt-5 text-2xl font-semibold tracking-[0.3em] text-foreground">
            MPS
          </h1>
          <p className="mps-stage mt-2 text-[11px] tracking-[0.14em] text-muted-foreground">
            Moslim Private Store
          </p>
          <p className="mps-stage mt-3 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-muted-foreground/80">
            {verified ? (
              <KeyRound className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Mail className="h-3 w-3" aria-hidden="true" />
            )}
            {verified ? "Choose a new password" : "Verify your email"}
          </p>
        </div>

        <form
          onSubmit={verified ? saveNewPassword : verifyCode}
          className={cn(
            "mps-stage mt-8 space-y-4 rounded-xl border border-border bg-card/70 p-5 shadow-[0_18px_40px_-32px_oklch(0_0_0/0.95)]",
            error && "mps-shake",
          )}
          noValidate
        >
          {verified ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={passwordVisible ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute inset-y-0 right-0 h-auto w-10 text-muted-foreground hover:text-foreground"
                    aria-label={passwordVisible ? "Hide new password" : "Show new password"}
                    onClick={() => setPasswordVisible((visible) => !visible)}
                  >
                    {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <div className="relative">
                  <Input
                    id="confirm-password"
                    type={confirmVisible ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute inset-y-0 right-0 h-auto w-10 text-muted-foreground hover:text-foreground"
                    aria-label={confirmVisible ? "Hide confirmation password" : "Show confirmation password"}
                    onClick={() => setConfirmVisible((visible) => !visible)}
                  >
                    {confirmVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="recovery-email">Account email</Label>
                <Input
                  id="recovery-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recovery-code">Email verification code</Label>
                <Input
                  id="recovery-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder="Enter 6–8 digit code"
                  className="text-center tracking-[0.3em]"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                If an account exists for this email, a recovery code has been sent. Check your inbox
                and spam folder.
              </p>
            </>
          )}

          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-xs text-muted-foreground">
              {notice}
            </p>
          ) : null}

          <Button type="submit" className="mps-press h-11 w-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Please wait
              </>
            ) : verified ? (
              "Save new password"
            ) : (
              "Verify code"
            )}
          </Button>

          {!verified ? (
            <Button
              type="button"
              variant="ghost"
              className="w-full text-xs"
              disabled={busy}
              onClick={() => void resendCode()}
            >
              Resend code
            </Button>
          ) : null}

          <div className="flex items-center justify-center border-t border-border/70 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={() => navigate({ to: "/", replace: true })}
            >
              <ArrowLeft aria-hidden="true" />
              Back to unlock
            </Button>
          </div>
        </form>

        <p className="mps-stage mt-8 flex items-center justify-center gap-1.5 text-center text-[10px] uppercase tracking-[0.24em] text-muted-foreground/70">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Private • Secure • Personal
        </p>
      </div>
    </main>
  );
}