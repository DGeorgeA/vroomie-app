// Configured with a public anon key during packaging. No SMTP/admin secrets belong here.
const PROJECT = 'https://bdldmkhcdtlqxaopxlam.supabase.co';
const PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbGRta2hjZHRscXhhb3B4bGFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4NDMwNDYsImV4cCI6MjA3OTQxOTA0Nn0.v3lbUrwF6ZDPn-z8NYE01h7Fs1cTa1TAxQlTAsY3xbU';
// Keep credentials only in memory, never in analytics, storage or subsequent URLs.
const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);
history.replaceState(null, '', location.pathname);
const status = document.getElementById('status');
const error = document.getElementById('error');
const form = document.getElementById('password-form');
const continueButton = document.getElementById('continue-verification');
const requestForm = document.getElementById('request-form');
const requestButton = document.getElementById('request-link');
const codeForm = document.getElementById('code-form');
const pageFlow = location.pathname === '/reset-password.html' ? 'recovery' : 'signup';
let accessToken;
let recovery = pageFlow === 'recovery';
let pendingType;
let tokenHash;
let nextRequestAt = 0;
let requesting = false;

async function api(path, method, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(PROJECT + '/auth/v1/' + path, {
      method, headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json', ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) throw new Error('Too many requests. Please wait before trying again.');
      if (response.status >= 500) throw new Error('Vroomie could not complete the request. Please try again shortly.');
      if (path === 'user' && method === 'PUT' && ['weak_password', 'same_password'].includes(result.code)) throw new Error('Choose a stronger password that is different from your current password.');
      if (path === 'user' && method === 'PUT' && response.status === 422) throw new Error('Please choose a stronger password that you have not used before.');
      if (path.startsWith('recover') || path.startsWith('resend')) throw new Error('We could not request this email. Check the address and try again.');
      throw new Error('This link is invalid or expired. Request a fresh link below and use the newest email.');
    }
    return result;
  } catch (err) {
    if (err.name === 'AbortError' || err instanceof TypeError) throw new Error('Connection interrupted. Check your internet connection and try again.');
    throw err;
  } finally { clearTimeout(timeout); }
}

function showRequest() {
  requestForm.hidden = false;
  codeForm.hidden = false;
}
function fail(err) {
  status.textContent = 'Unable to complete this request.';
  error.textContent = err.message || 'Please check your connection and request a fresh link.';
  showRequest();
}
async function verify() {
  if (!accessToken && tokenHash) {
    const session = await api('verify', 'POST', { token_hash: tokenHash, type: pendingType });
    accessToken = session.access_token;
    tokenHash = undefined;
  }
  if (!accessToken) throw new Error('This link is incomplete. Request a fresh link below.');
  const user = await api('user', 'GET');
  if (!user.id || !user.email_confirmed_at) throw new Error('We could not verify this account. Please request a fresh link.');
  continueButton.hidden = true;
  requestForm.hidden = true;
  error.textContent = '';
  if (recovery) {
    history.replaceState(null, '', '/reset-password.html');
    document.getElementById('title').textContent = 'Choose a new password';
    status.textContent = 'Your reset link is verified. Enter your new password below.';
    form.hidden = false;
    document.getElementById('password').focus();
  } else {
    document.getElementById('title').textContent = 'Welcome to Vroomie';
    status.textContent = 'Your email is confirmed. Return to Vroomie and sign in.';
    await api('logout?scope=local', 'POST').catch(() => {});
    accessToken = undefined;
  }
}
async function start() {
  pendingType = query.get('type') || hash.get('type');
  if (pendingType && (pendingType === 'recovery' ? 'recovery' : 'signup') !== pageFlow) {
    throw new Error('This link opened the wrong Vroomie page. Request a fresh link below.');
  }
  if (hash.has('error') || query.has('error') || hash.has('error_code') || query.has('error_code')) throw new Error('This link is invalid or expired. Request a fresh link below and use the newest email.');
  if (!['recovery', 'signup', 'email'].includes(pendingType)) {
    status.textContent = pageFlow === 'recovery' ? 'Enter the code from your reset email, or request a fresh one.' : 'Enter the code from your confirmation email, or request a fresh one.';
    showRequest(); return;
  }
  tokenHash = query.get('token_hash') || hash.get('token_hash');
  if (tokenHash) {
    // Merely loading the page must not consume the single-use email token.
    status.textContent = recovery ? 'Continue to securely choose a new password.' : 'Confirm that you want to activate your Vroomie account.';
    continueButton.textContent = recovery ? 'Continue to reset password' : 'Confirm my account';
    continueButton.hidden = false;
    return;
  }
  // Compatibility with emails from older Android releases / ConfirmationURL templates.
  accessToken = hash.get('access_token');
  await verify();
}
continueButton.addEventListener('click', async () => {
  continueButton.disabled = true; error.textContent = '';
  try { await verify(); } catch (err) { fail(err); }
  finally { continueButton.disabled = false; }
});
codeForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = document.getElementById('verify-code');
  if (button.disabled) return;
  const email = document.getElementById('code-email').value.trim();
  const token = document.getElementById('code-value').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{8}$/.test(token)) {
    error.textContent = 'Enter your account email and the eight-digit code from the newest Vroomie email.'; return;
  }
  button.disabled = true; error.textContent = '';
  try {
    const session = await api('verify', 'POST', { email, token, type: pageFlow === 'recovery' ? 'recovery' : 'email' });
    accessToken = session.access_token;
    pendingType = pageFlow;
    await verify();
    codeForm.hidden = true;
  } catch (err) { fail(err); }
  finally { button.disabled = false; }
});
document.getElementById('show-password').addEventListener('change', event => {
  const type = event.target.checked ? 'text' : 'password';
  document.getElementById('password').type = type;
  document.getElementById('confirm-password').type = type;
});
form.addEventListener('submit', async event => {
  event.preventDefault(); error.textContent = '';
  const button = document.getElementById('save-password');
  if (!recovery || !accessToken || button.disabled) return;
  const password = document.getElementById('password').value;
  if (password !== document.getElementById('confirm-password').value) { error.textContent = 'The passwords do not match.'; return; }
  if (password.length < 10 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) { error.textContent = 'Use at least 10 characters with uppercase, lowercase, a number and a symbol.'; return; }
  button.disabled = true;
  try {
    await api('user', 'PUT', { password });
    form.reset(); form.hidden = true; requestForm.hidden = true;
    document.getElementById('title').textContent = 'Password changed';
    status.textContent = 'Your password has been changed. Return to Vroomie and sign in with your new password.';
    await api('logout?scope=local', 'POST').catch(() => {}); accessToken = undefined;
  } catch (err) { error.textContent = err.message; showRequest(); }
  finally { button.disabled = false; }
});
requestForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (requesting || Date.now() < nextRequestAt) return;
  const email = document.getElementById('request-email').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { error.textContent = 'Enter a valid email address.'; return; }
  requesting = true; requestButton.disabled = true; error.textContent = '';
  try {
    if (pageFlow === 'recovery') await api('recover?redirect_to=' + encodeURIComponent('https://vroomie.in/reset-password.html'), 'POST', { email });
    else await api('resend?redirect_to=' + encodeURIComponent('https://vroomie.in/auth-confirm.html'), 'POST', { type: 'signup', email });
    status.textContent = pageFlow === 'recovery' ? 'If this address has a Vroomie account, a reset email has been requested. Use the newest email. Check Spam and mark Vroomie as Not spam if needed.' : 'If this account needs confirmation, an email has been requested. Already confirmed? Sign in or request a password reset.';
    nextRequestAt = Date.now() + 60000;
  } catch (err) { error.textContent = err.message; }
  finally { requesting = false; updateCooldown(); }
});
function updateCooldown() {
  const seconds = Math.max(0, Math.ceil((nextRequestAt - Date.now()) / 1000));
  requestButton.disabled = requesting || seconds > 0;
  requestButton.textContent = seconds ? 'Request again in ' + seconds + 's' : 'Send new email';
}
setInterval(updateCooldown, 1000);
start().catch(fail);
