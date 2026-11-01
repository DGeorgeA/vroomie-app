import { c as createClient } from './auth-confirm-vendor.js';

const title = document.getElementById('confirmation-title');
const status = document.getElementById('confirmation-status');
const action = document.getElementById('confirmation-action');
const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);
// Remove credentials before any navigation, history reuse or third-party request.
history.replaceState(null, '', location.pathname);
const client = createClient('https://bdldmkhcdtlqxaopxlam.supabase.co', document.querySelector('meta[name="vroomie-public-key"]').content, {
  auth: { detectSessionInUrl: false, persistSession: false, autoRefreshToken: false },
});

async function confirm() {
  if (hash.has('error') || query.has('error')) throw new Error('This confirmation link has expired or is no longer valid.');
  const type = query.get('type') || hash.get('type');
  if (type !== 'signup' && type !== 'email') throw new Error('Open the confirmation link in your Vroomie registration email.');
  let result;
  if (query.get('token_hash')) {
    result = await client.auth.verifyOtp({ token_hash: query.get('token_hash'), type });
  } else if (hash.get('access_token') && hash.get('refresh_token')) {
    result = await client.auth.setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') });
  } else {
    throw new Error('This link does not contain a valid registration confirmation. Request a fresh link in the Vroomie app.');
  }
  if (result.error) throw new Error('This confirmation link has expired or is no longer valid.');
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.email_confirmed_at) throw new Error('We could not verify your registration. Please request a fresh link in Vroomie.');
  await client.auth.signOut({ scope: 'local' });
  title.textContent = 'Welcome to Vroomie';
  status.textContent = 'Your email is confirmed and your registration is complete. Return to the Vroomie app and sign in. Taking you to vroomie.in in a few seconds…';
  action.hidden = false;
  action.textContent = 'Continue to vroomie.in';
  setTimeout(() => location.replace('https://vroomie.in/'), 8000);
}

confirm().catch((error) => {
  title.textContent = 'Let’s finish your registration';
  status.textContent = error.message || 'Unable to confirm your registration. Please try a fresh Vroomie confirmation link.';
  action.hidden = false;
  action.textContent = 'Visit Vroomie';
});