import { ActionForm } from "@/components/ActionForm";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { PasswordInput } from "@/components/PasswordInput";
import { PublicTrustLinks } from "@/components/PublicTrustLinks";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { Notice } from "@/components/Notice";
import { SocialSignInOptions } from "@/components/SocialSignInOptions";
import { demoLoginAction, loginFormAction, requestMagicLinkFormAction } from "@/lib/auth-actions";
import { AUTH_EMAILS_PER_RECIPIENT_PER_DAY } from "@/lib/email-budget";
import { env } from "@/lib/env";
import { verifiedErrorMessage } from "@/lib/form-errors";
import { pilotRegistrationOpen } from "@/lib/pilot-registration";
import { signedInHome } from "@/lib/signed-in-home";
import { appleSignInConfigured, googleSignInConfigured } from "@/lib/social-auth";
import { transactionalEmailConfigured } from "@/lib/transactional-email";

export const metadata: Metadata = { title: "Welcome back" };
export const dynamic = "force-dynamic";

type SearchParams = {
  next?: string;
  reauth?: string;
  error?: string;
  sig?: string;
  firstRun?: string;
  reset?: string;
  verified?: string;
  signedOutEverywhere?: string;
  magicSent?: string;
  devToken?: string;
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, registrationOpen] = await Promise.all([searchParams, pilotRegistrationOpen()]);
  // An explicit re-authentication (?reauth=…, as account deletion uses) always shows the form, so a browser
  // that is signed in can still sign in again or as another account.
  const home = params.reauth ? null : await signedInHome(params.next);
  if (home) redirect(home);
  const error = verifiedErrorMessage(params);
  return (
    <AuthCard>
        <h1>Welcome back</h1>
        <p>{params.reauth === "deletion" ? "Sign in with your usual method to confirm your identity, then return to Data & privacy to complete deletion." : "Sign in and see who needs your attention today."}</p>
        {params.firstRun && registrationOpen && <Notice type="success">Installation complete. Create the private owner account to begin.</Notice>}
        {params.reset && <Notice type="success">Your password was reset. Sign in with the new password.</Notice>}
        {params.verified && <Notice type="success">Your email is verified. You can sign in securely.</Notice>}
        {params.signedOutEverywhere && <Notice type="success">All sessions were signed out.</Notice>}
        {params.magicSent && <Notice type="success">If you have an account, check your inbox for a sign-in link. It expires in 15 minutes. An address gets up to {AUTH_EMAILS_PER_RECIPIENT_PER_DAY.magicLogin} sign-in links a day, unless this browser has signed in to the account before.</Notice>}
        {params.devToken && process.env.NODE_ENV !== "production" && <Notice type="info"><Link href={`/api/auth/magic?token=${encodeURIComponent(params.devToken)}`}>Open the development sign-in link</Link>.</Notice>}
        {error && <Notice type="error">{error}</Notice>}
        {env.demoMode && (
          <>
            <form action={demoLoginAction}>
              <button className="button primary full-width" type="submit">Open the guided demo</button>
            </form>
            <div className="auth-divider"><span>or sign in manually</span></div>
            <div className="demo-credentials">
              <strong>Local demo credentials</strong>
              <code>{env.demoEmail}</code>
              <code>{env.demoPassword}</code>
            </div>
          </>
        )}
        <SocialSignInOptions returnTo={params.next} google={googleSignInConfigured()} apple={appleSignInConfigured()} note={env.pilotMode ? undefined : "Google and Apple sign-in are for existing accounts. To create an account, open the invitation link someone shared with you."} />
        <ActionForm action={loginFormAction} className="form-stack">
          <input type="hidden" name="next" value={params.next ?? ""} />
          <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={env.demoMode ? env.demoEmail : ""} /></div>
          <div className="field"><label htmlFor="password">Password</label><PasswordInput id="password" name="password"  autoComplete="current-password" required defaultValue={env.demoMode ? env.demoPassword : ""} /></div>
          <div className="auth-inline-actions"><Link href="/forgot-password">Forgot password?</Link></div>
          <FormSubmitButton label="Sign in" pendingLabel="Please wait…" />
        </ActionForm>
        {transactionalEmailConfigured() && <>
          <div className="auth-divider"><span>or skip the password</span></div>
          <ActionForm action={requestMagicLinkFormAction} className="form-stack">
            <input type="hidden" name="next" value={params.next ?? ""} />
            <div className="field"><label htmlFor="magicEmail">Email me a secure sign-in link</label><input id="magicEmail" name="email" type="email" autoComplete="email" inputMode="email" required /></div>
            <FormSubmitButton className="button" label="Email sign-in link" pendingLabel="Please wait…" />
          </ActionForm>
        </>}
        <div className="auth-footer">{registrationOpen ? <>New here? <Link href="/waitlist"><strong>Join the waitlist</strong></Link></> : <>Owner setup is complete.</>}</div>
        <PublicTrustLinks />
    </AuthCard>
  );
}
