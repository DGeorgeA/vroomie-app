import { c as createClient } from './auth-confirm-vendor.js';

const client = createClient('https://bdldmkhcdtlqxaopxlam.supabase.co', document.querySelector('meta[name="vroomie-public-key"]').content, {
  auth: { detectSessionInUrl: false, persistSession: false, autoRefreshToken: false },
});
const form = document.getElementById('deletion-form');
const button = document.getElementById('deletion-submit');
const status = document.getElementById('deletion-status');
const error = document.getElementById('deletion-error');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const confirmation = document.getElementById('deletion-confirm').value;
  if (confirmation !== 'DELETE') { error.textContent = 'Type DELETE to confirm permanent deletion.'; return; }
  button.disabled = true; error.textContent = ''; status.textContent = 'Verifying your account…';
  const passwordInput = document.getElementById('deletion-password');
  try {
    const { error: loginError } = await client.auth.signInWithPassword({ email: document.getElementById('deletion-email').value.trim(), password: passwordInput.value });
    passwordInput.value = '';
    if (loginError) throw new Error('Sign-in could not be verified. Check your details or recover your account in Vroomie.');
    status.textContent = 'Requesting account and associated-data deletion…';
    const { data, error: deletionError } = await client.functions.invoke('delete-account', { body: { confirmation: 'DELETE' } });
    if (deletionError || data?.deleted !== true) throw new Error('Deletion could not be confirmed. Your account may still exist. Please retry; itprecept must verify the account service if this continues.');
    form.hidden = true;
    status.textContent = 'The account service confirmed deletion of your Vroomie account. You can no longer sign in to that account.';
  } catch (failure) { status.textContent = ''; error.textContent = failure.message || 'Unable to confirm deletion.'; }
  finally { passwordInput.value = ''; await client.auth.signOut({ scope: 'local' }); button.disabled = false; }
});