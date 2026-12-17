// Configured with a public anon key during packaging. No SMTP/admin secrets belong here.
const PROJECT = 'https://bdldmkhcdtlqxaopxlam.supabase.co';
const PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbGRta2hjZHRscXhhb3B4bGFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4NDMwNDYsImV4cCI6MjA3OTQxOTA0Nn0.v3lbUrwF6ZDPn-z8NYE01h7Fs1cTa1TAxQlTAsY3xbU';
const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);
history.replaceState(null, '', location.pathname);
const status = document.getElementById('status');
const error = document.getElementById('error');
const form = document.getElementById('password-form');
let accessToken;
let recovery = false;
async function api(path, method, body) {
  const response = await fetch(PROJECT + '/auth/v1/' + path, {
    method, headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json', ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (path === 'user' && method === 'PUT' && response.status === 422) throw new Error('Please choose a stronger password that you have not used before.');
    throw new Error(response.status === 429 ? 'Too many requests. Please try again later.' : 'This link is invalid or expired. Request a fresh link in Vroomie.');
  }
  return result;
}
async function start() {
  if (hash.has('error') || query.has('error')) throw new Error('This link is invalid or expired. Request a fresh link in Vroomie.');
  const type = query.get('type') || hash.get('type');
  if (!['recovery', 'signup', 'email'].includes(type)) throw new Error('Open the confirmation or password-reset link from your Vroomie email.');
  recovery = type === 'recovery';
  const tokenHash = query.get('token_hash') || hash.get('token_hash');
  if (tokenHash) {
    const session = await api('verify', 'POST', { token_hash: tokenHash, type });
    accessToken = session.access_token;
  } else accessToken = hash.get('access_token');
  if (!accessToken) throw new Error('This link is incomplete. Request a fresh link in Vroomie.');
  const user = await api('user', 'GET');
  if (!user.id || !user.email_confirmed_at) throw new Error('We could not verify this account. Please request a fresh link.');
  if (recovery) {
    history.replaceState(null, '', '/reset-password.html');
    document.getElementById('title').textContent = 'Choose a new password';
    status.textContent = 'Your reset link is verified. Enter your new password below.';
    form.hidden = false;
  } else {
    document.getElementById('title').textContent = 'Welcome to Vroomie';
    status.textContent = 'Your email is confirmed. Return to Vroomie and sign in.';
    await api('logout?scope=local', 'POST').catch(() => {});
    accessToken = undefined;
  }
}
document.getElementById('show-password').addEventListener('change', event => {
  const type = event.target.checked ? 'text' : 'password';
  document.getElementById('password').type = type;
  document.getElementById('confirm-password').type = type;
});
form.addEventListener('submit', async event => {
  event.preventDefault(); error.textContent = '';
  if (!recovery || !accessToken) return;
  const password = document.getElementById('password').value;
  if (password !== document.getElementById('confirm-password').value) { error.textContent = 'The passwords do not match.'; return; }
  if (password.length < 8) { error.textContent = 'Use at least eight characters.'; return; }
  const button = document.getElementById('save-password'); button.disabled = true;
  try {
    await api('user', 'PUT', { password });
    form.reset(); form.hidden = true;
    document.getElementById('title').textContent = 'Password changed';
    status.textContent = 'Your password has been changed. Return to Vroomie and sign in with your new password.';
    await api('logout?scope=local', 'POST').catch(() => {}); accessToken = undefined;
  } catch (err) { error.textContent = err.message || 'Could not update the password. Please try again.'; }
  finally { button.disabled = false; }
});
start().catch(err => { accessToken = undefined; status.textContent = 'Unable to complete this request.'; error.textContent = err.message || 'Please check your connection and request a fresh link.'; });
