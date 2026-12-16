import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getActiveHouseholdContext,
  isHouseholdPremium,
} from '../household';
import { createFakeSupabase } from '../../../../tests/helpers/fake-supabase';

describe('getActiveHouseholdContext', () => {
  it('resolves household via resolve_active_household_id RPC and loads membership details', async () => {
    const fake = createFakeSupabase(
      {
        household_members: [{ data: { role: 'owner' } }],
        households: [{ data: { is_personal: false } }],
      },
      {
        resolve_active_household_id: [{ data: 'hh-123' }],
      },
    );

    const ctx = await getActiveHouseholdContext(
      fake.client as unknown as SupabaseClient,
      'user-1',
    );

    expect(ctx).toEqual({
      householdId: 'hh-123',
      role: 'owner',
      isPersonal: false,
      schemaAvailable: true,
    });
    expect(fake.rpcCalls('resolve_active_household_id')).toEqual([[{}]]);
  });

  it('passes requestedHouseholdId to RPC and rethrows forbidden (42501) errors', async () => {
    const fake = createFakeSupabase(
      {},
      {
        resolve_active_household_id: [
          { error: { code: '42501', message: 'Forbidden household access' } },
        ],
      },
    );

    await expect(
      getActiveHouseholdContext(
        fake.client as unknown as SupabaseClient,
        'user-1',
        'hh-foreign',
      ),
    ).rejects.toEqual({ code: '42501', message: 'Forbidden household access' });

    expect(fake.rpcCalls('resolve_active_household_id')).toEqual([
      [{ p_requested_household_id: 'hh-foreign' }],
    ]);
  });

  it('falls back to profiles + household_members when RPC is missing (PGRST202)', async () => {
    const fake = createFakeSupabase(
      {
        profiles: [{ data: { active_household_id: 'hh-shared' } }],
        household_members: [
          {
            data: [
              { household_id: 'hh-personal', role: 'owner' },
              { household_id: 'hh-shared', role: 'member' },
            ],
          },
          { data: { role: 'member' } },
        ],
        households: [{ data: { is_personal: false } }],
      },
      {
        resolve_active_household_id: [{ error: { code: 'PGRST202', message: 'not found' } }],
      },
    );

    const ctx = await getActiveHouseholdContext(
      fake.client as unknown as SupabaseClient,
      'user-1',
    );

    expect(ctx).toEqual({
      householdId: 'hh-shared',
      role: 'member',
      isPersonal: false,
      schemaAvailable: true,
    });
  });

  it('gracefully returns schemaAvailable=false when migration is not applied yet', async () => {
    const fake = createFakeSupabase(
      {
        profiles: [{ error: { code: '42703', message: 'column active_household_id does not exist' } }],
      },
      {
        resolve_active_household_id: [{ error: { code: 'PGRST202', message: 'not found' } }],
      },
    );

    const ctx = await getActiveHouseholdContext(
      fake.client as unknown as SupabaseClient,
      'user-1',
    );

    expect(ctx).toEqual({
      householdId: null,
      role: null,
      isPersonal: true,
      schemaAvailable: false,
    });
  });
});

describe('isHouseholdPremium', () => {
  it('returns true/false from is_household_premium RPC', async () => {
    const fake = createFakeSupabase(
      {},
      { is_household_premium: [{ data: true }, { data: false }] },
    );

    expect(
      await isHouseholdPremium(fake.client as unknown as SupabaseClient, 'hh-1'),
    ).toBe(true);
    expect(
      await isHouseholdPremium(fake.client as unknown as SupabaseClient, 'hh-2'),
    ).toBe(false);
  });

  it('falls back to owner profiles check when RPC is missing', async () => {
    const fake = createFakeSupabase(
      {
        household_members: [{ data: [{ user_id: 'owner-1' }] }],
        profiles: [{ data: [{ id: 'owner-1' }] }],
      },
      {
        is_household_premium: [{ error: { code: '42883', message: 'missing function' } }],
      },
    );

    const premium = await isHouseholdPremium(
      fake.client as unknown as SupabaseClient,
      'hh-1',
    );
    expect(premium).toBe(true);
    expect(fake.calls('household_members', 'eq')).toEqual([
      ['household_id', 'hh-1'],
      ['role', 'owner'],
    ]);
    expect(fake.calls('profiles', 'in')).toEqual([['id', ['owner-1']]]);
  });

  it('returns false gracefully if household_members table does not exist yet', async () => {
    const fake = createFakeSupabase(
      {
        household_members: [{ error: { code: '42P01', message: 'relation does not exist' } }],
      },
      {
        is_household_premium: [{ error: { code: 'PGRST202', message: 'missing' } }],
      },
    );

    expect(
      await isHouseholdPremium(fake.client as unknown as SupabaseClient, 'hh-1'),
    ).toBe(false);
  });
});
