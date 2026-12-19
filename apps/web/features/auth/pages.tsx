"use client";

import { useEffect, useReducer, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/app/states";
import { useAuth } from "@/lib/auth-context";
import { landingPath } from "@/lib/landing";
import { AddressInput } from "@/components/fixit/address-input";
import { LanguageSwitcher, useT } from "@/lib/i18n/client";

function AuthFrame({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative grid min-h-screen place-items-center bg-muted/40 px-4 py-10">
      <LanguageSwitcher className="absolute right-4 top-4" />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {children}
          {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
        </CardContent>
      </Card>
    </main>
  );
}

function UnavailableAuth() {
  const { t } = useT();
  return (
    <AuthFrame title={t("auth.unavailableTitle")} description={t("auth.unavailableText")}>
      <Button asChild className="w-full"><a href="/">{t("auth.returnHome")}</a></Button>
    </AuthFrame>
  );
}

function LoadingAuth() {
  const { t } = useT();
  return <LoadingState className="min-h-screen rounded-none border-0" title={t("auth.loading")} />;
}

type EmailCodeState = { code: string; pending: "verify" | "resend" | null; message: string | null };
type EmailCodeEvent = { type: "code"; value: string } | { type: "start"; action: "verify" | "resend" } | { type: "error"; message: string; clear?: boolean } | { type: "sent"; message: string };

export function emailCodeReducer(state: EmailCodeState, event: EmailCodeEvent): EmailCodeState {
  switch (event.type) {
    case "code": return { ...state, code: event.value };
    case "start": return { ...state, pending: event.action, message: null };
    case "error": return { ...state, code: event.clear ? "" : state.code, pending: null, message: event.message };
    case "sent": return { code: "", pending: null, message: event.message };
  }
}

export function EmailCodeForm({ email, purpose, onBack, redirectTo = "/", title, intro }: { email: string; purpose: "signup" | "login"; onBack(): void; redirectTo?: string; title?: string; intro?: string }) {
  const auth = useAuth();
  const { t } = useT();
  const [state, dispatch] = useReducer(emailCodeReducer, { code: "", pending: null, message: null });
  const sentRef = useRef(false);
  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (state.pending) return;
    dispatch({ type: "start", action: "verify" });
    const result = await auth.verifyEmailCode(email, state.code);
    // A refused code is cleared, so retyping it fires the check again.
    if (!result.ok) return dispatch({ type: "error", message: result.message ?? t("auth.tryAgain"), clear: true });
    // A pro lands on their dashboard; anyone else on the page that was asked for.
    window.location.replace(await landingPath(redirectTo));
  };
  const resend = async () => {
    if (state.pending) return;
    dispatch({ type: "start", action: "resend" });
    const result = await (purpose === "signup" ? auth.resendEmailConfirmation(email) : auth.requestEmailSignIn(email, redirectTo));
    dispatch(result.ok ? { type: "sent", message: t("auth.sentNotice") } : { type: "error", message: result.message ?? t("auth.tryAgain") });
  };
  // The code is six digits, so the sixth digit is the moment to check it:
  // nobody has to press a button they are already waiting on. A wrong code
  // simply sends them back to the field to retype it. A fresh code is only
  // checked on the next sixth digit, never twice for the same one.
  const complete = state.code.length === 6;
  const verifyRef = useRef(verify);
  verifyRef.current = verify;
  useEffect(() => {
    if (!complete || state.pending) return;
    void verifyRef.current(new Event("submit") as unknown as FormEvent);
    // Only the moment the code becomes complete matters; retyping a new code
    // sets "complete" false again and then true, which fires this once more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);
  return (
    <AuthFrame title={title ?? (purpose === "signup" ? t("auth.confirmEmailTitle") : t("auth.checkEmailTitle"))} description={intro ?? (purpose === "signup"
      ? t("auth.signupCodeIntro", { email })
      : t("auth.loginCodeIntro", { email }))}>
      <form className="space-y-4" onSubmit={(event) => void verify(event)}>
        <div className="space-y-2">
          <Label htmlFor="email-code">{t("auth.emailCode")}</Label>
          <Input
            id="email-code"
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            className="text-center font-mono text-xl tracking-[0.4em]"
            required
            value={state.code}
            disabled={!!state.pending}
            onChange={(event) => dispatch({ type: "code", value: event.target.value.replace(/\D/g, "").slice(0, 6) })}
          />
        </div>
        {state.message ? (
          <p role="status" className="text-sm text-muted-foreground">{state.message}</p>
        ) : purpose === "signup" ? (
          <p className="text-sm text-muted-foreground">{t("auth.advice", { email: email.trim() || t("auth.yourEmail") })}</p>
        ) : null}
        <Button className="w-full" type="submit" disabled={!!state.pending || !complete}>
          {state.pending === "verify" ? t("auth.checking") : t("auth.verify")}
        </Button>
        <Button className="h-11 w-full" variant="outline" type="button" disabled={!!state.pending} onClick={() => void resend()}>
          {state.pending === "resend" ? t("auth.sending") : t("auth.sendNew")}
        </Button>
        <Button className="h-11 w-full" variant="ghost" type="button" disabled={!!state.pending} onClick={onBack}>
          {t("auth.otherEmail")}
        </Button>
      </form>
      {state.pending === "verify" ? <span className="sr-only" role="status">{t("auth.checkingSr")}</span> : null}
    </AuthFrame>
  );
}

export function LoginPage({ allowEmailOtp = false, defaultEmailOtp = false, redirectTo = "/" }: { allowEmailOtp?: boolean; defaultEmailOtp?: boolean; redirectTo?: string } = {}) {
  const auth = useAuth();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [emailOnly, setEmailOnly] = useState(defaultEmailOtp);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  if (auth.status === "loading") return <LoadingAuth />;
  if (auth.status === "unavailable") return <UnavailableAuth />;
  if (verificationEmail) return <EmailCodeForm email={verificationEmail} purpose="login" redirectTo={redirectTo} onBack={() => setVerificationEmail(null)} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const result = await (emailOnly ? auth.requestEmailSignIn(email.trim(), redirectTo) : auth.signIn(email.trim(), password));
    setPending(false);
    if (!result.ok) return toast.error(result.message);
    if (emailOnly) { setVerificationEmail(email.trim()); return; }
    // A pro lands on their dashboard, not the customer home page.
    window.location.replace(await landingPath(redirectTo));
  };

  return (
    <AuthFrame
      title={t("auth.welcome")}
      description={t("auth.continueAccount")}
      footer={<>{t("auth.needAccount")} <a className="text-primary underline-offset-4 hover:underline" href={redirectTo === "/manage" || redirectTo === "/tenant" ? `/register?next=${redirectTo}` : "/register"}>{t("auth.createOne")}</a></>}
    >
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="space-y-2">
          <Label htmlFor="login-email">{t("auth.email")}</Label>
          <Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        {!emailOnly && <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">{t("auth.password")}</Label>
            <a className="text-sm text-primary hover:underline" href="/forgot-password">{t("auth.forgot")}</a>
          </div>
          <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>}
        <Button className="w-full" type="submit" disabled={pending}>{pending ? t("auth.wait") : emailOnly ? t("auth.sendSignInEmail") : t("auth.signIn")}</Button>
        {allowEmailOtp && <Button className="w-full" type="button" variant="ghost" disabled={pending} onClick={() => { setEmailOnly(!emailOnly); setPassword(""); }}>{emailOnly ? t("auth.usePassword") : t("auth.signInCode")}</Button>}
      </form>
    </AuthFrame>
  );
}

export function RegisterPage({ redirectTo = "/" }: { redirectTo?: string } = {}) {
  // A landlord or property manager signing up is brought back to their dashboard.
  const forProperty = redirectTo === "/manage";
  // A tenant arriving from an invitation is brought back to join their home.
  const forTenant = redirectTo === "/tenant";
  const auth = useAuth();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pending, setPending] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  if (auth.status === "loading") return <LoadingAuth />;
  if (auth.status === "unavailable") return <UnavailableAuth />;
  if (verificationEmail) return <EmailCodeForm email={verificationEmail} purpose="signup" redirectTo={redirectTo} onBack={() => setVerificationEmail(null)} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const result = await auth.signUp(email.trim(), password, { fullName, phone, address, city }, forProperty || forTenant ? redirectTo : undefined);
    setPending(false);
    // What they typed stays in the form, so a refused signup can be retried
    // without entering a name, number and address again.
    if (!result.ok) return toast.error(result.message ?? t("auth.signupFailed"));
    if (result.needsEmailConfirmation) {
      setPassword("");
      setVerificationEmail(email.trim());
      return;
    }
    window.location.replace(redirectTo);
  };

  return (
    <AuthFrame
      title={forProperty ? t("auth.createPropertyTitle") : forTenant ? t("auth.createTenantTitle") : t("auth.createTitle")}
      description={forProperty ? t("auth.propertyDesc") : forTenant ? t("auth.tenantDesc") : t("auth.createDesc")}
      footer={<>{t("auth.haveAccount")} <a className="text-primary hover:underline" href={forProperty || forTenant ? `/login?next=${redirectTo}` : "/login"}>{t("auth.signIn")}</a></>}
    >
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="space-y-2"><Label htmlFor="register-name">{t("auth.fullName")}</Label><Input id="register-name" autoComplete="name" required value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="register-email">{t("auth.email")}</Label><Input id="register-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="register-password">{t("auth.password")}</Label><Input id="register-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="register-phone">{t("auth.phone")}</Label><Input id="register-phone" type="tel" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
        <div className="space-y-2">
          <Label htmlFor="register-address">{forProperty || forTenant ? t("auth.yourAddress") : t("auth.serviceAddress")}</Label>
          <AddressInput
            id="register-address"
            value={address}
            onChange={setAddress}
            onPick={(suggestion) => {
              setAddress(suggestion.label);
              // The picked address knows its city, so we do not ask twice.
              if (!city) setCity(suggestion.cityLabel);
            }}
            placeholder={t("auth.addressPlaceholder")}
            className="h-[42px] w-full rounded-md border border-input bg-input px-3 text-sm outline-none ring-ring focus:ring-2"
          />
        </div>
        <div className="space-y-2"><Label htmlFor="register-city">{t("auth.city")}</Label><Input id="register-city" autoComplete="address-level2" placeholder="Akron, OH" required value={city} onChange={(event) => setCity(event.target.value)} /></div>
        <p className="text-xs text-muted-foreground">
          {t("auth.addressShared")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("auth.emailNote")}
        </p>
        <Button className="w-full" type="submit" disabled={pending}>{pending ? t("auth.creating") : t("auth.createAccount")}</Button>
      </form>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const auth = useAuth();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  // Set when a used or expired reset link sent the person back here.
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("expired") === "1");
  }, []);
  if (auth.status === "loading") return <LoadingAuth />;
  if (auth.status === "unavailable") return <UnavailableAuth />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    const result = await auth.requestPasswordReset(email);
    setPending(false);
    if (result.ok) setExpired(false);
    result.ok ? toast.success(t("auth.resetSent")) : toast.error(result.message);
  };

  return (
    <AuthFrame title={t("auth.resetTitle")} description={t("auth.resetDesc")} footer={<a className="text-primary hover:underline" href="/login">{t("auth.backToSignIn")}</a>}>
      {expired ? (
        <p role="alert" className="mb-4 rounded-md bg-[#FFF4E5] px-3 py-2 text-sm text-[#B26A00]" data-testid="reset-link-expired">
          {t("auth.resetExpired")}
        </p>
      ) : null}
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="space-y-2"><Label htmlFor="reset-email">{t("auth.email")}</Label><Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        <Button className="w-full" type="submit" disabled={pending}>{pending ? t("auth.sending") : t("auth.sendReset")}</Button>
      </form>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const auth = useAuth();
  const { t } = useT();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  if (auth.status === "loading") return <LoadingAuth />;
  if (auth.status === "unavailable") return <UnavailableAuth />;
  // A new password can only be saved by someone the reset link signed in. With
  // no sign-in the form could only fail, so say what happened instead.
  if (auth.status === "anonymous") {
    return (
      <AuthFrame
        title={t("auth.invalidLinkTitle")}
        description={t("auth.invalidLinkDesc")}
        footer={<a className="text-primary hover:underline" href="/login">{t("auth.backToSignIn")}</a>}
      >
        <Button asChild className="w-full"><a href="/forgot-password">{t("auth.sendNewLink")}</a></Button>
      </AuthFrame>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    const result = await auth.updatePassword(password);
    setPending(false);
    if (!result.ok) return toast.error(result.message);
    toast.success(t("auth.passwordUpdated"));
    window.location.replace("/login");
  };

  return (
    <AuthFrame title={t("auth.setNewTitle")} description={t("auth.setNewDesc")}>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="space-y-2"><Label htmlFor="new-password">{t("auth.newPassword")}</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
        <Button className="w-full" type="submit" disabled={pending}>{pending ? t("auth.saving") : t("auth.saveNew")}</Button>
      </form>
    </AuthFrame>
  );
}
