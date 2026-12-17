import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: vi.fn(async () => ({ data: { user: null, session: null }, error: null })),
      resend: vi.fn(async () => ({ error: null }))
    },
    from: vi.fn()
  }
}));

import { supabase } from '../src/lib/supabase';
import { resendSignUpConfirmation, signUp } from '../src/services/authService';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  supabase.auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
  supabase.auth.resend.mockResolvedValue({ error: null });
  vi.clearAllMocks();
});

describe('signup confirmation redirect', () => {
  it('uses the canonical public site in production, not the current browser origin', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });

    await signUp('user@example.com', 'password123');

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password123',
      options: { emailRedirectTo: 'https://vroomie.in/auth-confirm.html' }
    });
  });

  it('keeps local development confirmation links on the local app', async () => {
    vi.stubEnv('MODE', 'development');
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } });

    await signUp('user@example.com', 'password123');

    expect(supabase.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: { emailRedirectTo: 'http://localhost:5173' }
    }));
  });

  it('does not send staging confirmations to production', async () => {
    vi.stubEnv('MODE', 'staging');
    vi.stubGlobal('window', { location: { origin: 'https://staging.example.com' } });

    await signUp('user@example.com', 'password123');

    expect(supabase.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: { emailRedirectTo: 'https://staging.example.com' }
    }));
  });

  it('resends pending confirmation to the public site in production', async () => {
    vi.stubEnv('MODE', 'production');

    await resendSignUpConfirmation('user@example.com');

    expect(supabase.auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'user@example.com',
      options: { emailRedirectTo: 'https://vroomie.in/auth-confirm.html' }
    });
  });

  it('does not write subscriber data before email confirmation', async () => {
    vi.stubEnv('MODE', 'production');
    supabase.auth.signUp.mockResolvedValueOnce({
      data: { user: { id: 'pending-user', email: 'user@example.com' }, session: null },
      error: null
    });

    await signUp('user@example.com', 'password123');

    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('passes email delivery errors through to the UI', async () => {
    vi.stubEnv('MODE', 'production');
    const error = Object.assign(new Error('Email address not authorized'), {
      code: 'email_address_not_authorized'
    });
    supabase.auth.signUp.mockResolvedValueOnce({ data: null, error });

    await expect(signUp('user@example.com', 'password123')).rejects.toMatchObject({
      code: 'email_address_not_authorized'
    });
  });
});

