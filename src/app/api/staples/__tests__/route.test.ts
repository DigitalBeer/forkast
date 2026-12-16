import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createFakeSupabase } from '../../../../../tests/helpers/fake-supabase';

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }));
vi.mock('@/lib/supabase/require-user', () => ({ requireUser: requireUserMock }));

import { POST } from '../route';

function post(body: unknown) {
  const req = new Request('http://localhost/api/staples', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return POST(req as unknown as import('next/server').NextRequest);
}

describe('POST /api/staples', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dedupes names, fixes unknown categories, and upserts before deleting', async () => {
    const fake = createFakeSupabase({ user_staples: [{ error: null }, { error: null }] });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const response = await post({
      staples: [
        { name: 'Salt', category: 'spices' },
        { name: 'salt ', category: 'bad-category' },
        { name: 'Rice', category: 'not-a-category' },
      ],
    });

    expect(response.status).toBe(200);
    expect(fake.calls('user_staples', 'upsert')[0]).toEqual([
      [
        { user_id: 'u1', ingredient_text: 'salt', category: 'spices' },
        { user_id: 'u1', ingredient_text: 'rice', category: 'other' },
      ],
      { onConflict: 'user_id,ingredient_text' },
    ]);
    // Only staples no longer in the list are removed.
    expect(fake.calls('user_staples', 'not')).toEqual([
      ['ingredient_text', 'in', '("salt","rice")'],
    ]);
  });

  it('keeps existing staples when the upsert fails', async () => {
    const fake = createFakeSupabase({ user_staples: [{ error: { message: 'boom' } }] });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const response = await post({ staples: [{ name: 'Salt', category: 'spices' }] });

    expect(response.status).toBe(500);
    expect(fake.calls('user_staples', 'delete')).toHaveLength(0);
  });

  it('returns 401 when signed out', async () => {
    requireUserMock.mockResolvedValue({ supabase: {}, user: null });
    const response = await post({ staples: [] });
    expect(response.status).toBe(401);
  });

  it('uses replace_user_staples RPC atomically when available', async () => {
    const fake = createFakeSupabase({}, { replace_user_staples: [{ data: 2 }] });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const response = await post({
      staples: [
        { name: 'Salt', category: 'spices' },
        { name: 'salt ', category: 'bad-category' },
        { name: 'Rice', category: 'not-a-category' },
      ],
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({ success: true, count: 2 });
    expect(fake.rpcCalls('replace_user_staples')).toEqual([
      [
        {
          p_staples: [
            { ingredient_text: 'salt', category: 'spices' },
            { ingredient_text: 'rice', category: 'other' },
          ],
        },
      ],
    ]);
    expect(fake.calls('user_staples', 'not')).toHaveLength(0);
  });

  it('falls back to upsert-then-delete when replace_user_staples RPC is missing', async () => {
    const fake = createFakeSupabase(
      { user_staples: [{ error: null }, { error: null }] },
      { replace_user_staples: [{ error: { code: 'PGRST202', message: 'missing' } }] },
    );
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const response = await post({ staples: [{ name: 'Salt', category: 'spices' }] });
    expect(response.status).toBe(200);
    expect(fake.calls('user_staples', 'upsert')).toHaveLength(1);
    expect(fake.calls('user_staples', 'delete')).toHaveLength(1);
  });

  it('returns 500 without falling back when replace_user_staples fails', async () => {
    const fake = createFakeSupabase(
      {},
      { replace_user_staples: [{ error: { code: '42501', message: 'denied' } }] },
    );
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const response = await post({ staples: [{ name: 'Salt', category: 'spices' }] });
    expect(response.status).toBe(500);
    expect(fake.calls('user_staples', 'upsert')).toHaveLength(0);
  });
});
