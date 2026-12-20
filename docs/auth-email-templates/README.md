# Vroomie authentication emails

The HTML files are Supabase Auth templates, not Brevo campaign templates. Brevo transports the email sent by Supabase.

## Apply after deploying the callback pages

In Supabase Authentication > Emails, replace the Confirm sign up body with confirmation.html and the Reset password body with recovery.html. Subjects: `Confirm your Vroomie account` and `Reset your Vroomie password`. Keep email confirmation enabled. Keep both redirect URLs allowlisted:
- https://vroomie.in/auth-confirm.html
- https://vroomie.in/reset-password.html

These templates use Supabase's `{{ .ConfirmationURL }}` for the main button and the visible fallback link. This is the provider-generated URL, which redirects to the allowlisted Vroomie callback page after verification. The emails also include `{{ .Token }}`; if a mail client blocks links or a preview scanner consumes a single-use link, the user can enter that code with their email on the Vroomie page. Never add analytics or third-party scripts to callback pages. Disable click tracking/link rewriting for authentication emails in the SMTP provider.

Legacy ConfirmationURL emails remain supported. New templates are necessary to get the scanner mitigation for future emails. Expired/consumed old links cannot be restored; request a fresh email.

## Sender authentication

Brevo currently reports no registered sending domains. Add itprecept.com in Brevo > Settings > Senders, Domains, IPs > Domains. Publish the exact Brevo verification and DKIM records in its authoritative DNS provider and run Verify in Brevo. Preserve the existing SPF record and existing DMARC policy; do not add a second SPF/DMARC record or weaken DMARC to hide authentication failures. The connected Brevo tools cannot create/authenticate domains or edit DNS.

Once authenticated, verify a fresh delivered message uses the intended From address and has aligned DKIM/DMARC passing in its headers. Inbox placement also depends on reputation, recipient filtering and engagement; delivery events cannot establish main-inbox placement.

## Acceptance checks

1. Existing confirmed user: request reset, open newest email, press Continue, set a strong new password and sign into Android with it.
2. New account: receive confirmation, open it, press Confirm and sign in. Confirmed accounts should sign in/reset instead of repeating signup.
3. Expired/used link: no password update is allowed; fresh email can be requested without leaving the page.
4. Merely opening a new token-hash email link must not call /verify. Cross-device use works without a stored PKCE verifier.
5. Check Yahoo and Gmail inbox placement separately; do not equate SMTP acceptance with inbox delivery.

The current Supabase management token is read-only; the templates must be installed in the dashboard or by a token allowed to update Auth configuration. No Android rebuild is needed for the code27 callback URLs already in use. Older Android versions without Forgot password UI need an app update.
