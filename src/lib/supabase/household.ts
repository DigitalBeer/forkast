import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingRpcError } from '@/lib/supabase/rpc-errors';

export const MAX_HOUSEHOLD_MEMBERS = 6;
export const MAX_HOUSEHOLD_JOINS_30D = 3;

export type HouseholdRole = 'owner' | 'member';

export interface ActiveHouseholdContext {
  householdId: string | null;
  role: HouseholdRole | null;
  isPersonal: boolean;
  schemaAvailable: boolean;
}

const MISSING_SCHEMA_CODES = new Set(['42P01', '42703', 'PGRST205', 'PGRST202', '42883']);

function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && MISSING_SCHEMA_CODES.has(code);
}

function normalizeRole(role: unknown): HouseholdRole | null {
  return role === 'owner' || role === 'member' ? role : null;
}

async function loadMembershipDetails(
  supabase: SupabaseClient,
  householdId: string,
  userId: string,
): Promise<ActiveHouseholdContext> {
  const [memberRes, householdRes] = await Promise.all([
    supabase
      .from('household_members')
      .select('role')
      .eq('household_id', householdId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('households')
      .select('is_personal')
      .eq('id', householdId)
      .maybeSingle(),
  ]);

  if (isMissingSchemaError(memberRes.error) || isMissingSchemaError(householdRes.error)) {
    return { householdId: null, role: null, isPersonal: true, schemaAvailable: false };
  }
  if (memberRes.error) throw memberRes.error;
  if (householdRes.error) throw householdRes.error;

  return {
    householdId,
    role: normalizeRole(memberRes.data?.role),
    isPersonal: Boolean(householdRes.data?.is_personal),
    schemaAvailable: true,
  };
}

/**
 * Resolve the caller's active household context (`householdId`, `role`, `isPersonal`).
 * Gracefully reports `{ schemaAvailable: false }` if the households migration has
 * not been applied to the database yet so solo flows remain functional.
 */
export async function getActiveHouseholdContext(
  supabase: SupabaseClient,
  userId: string,
  requestedHouseholdId?: string | null,
): Promise<ActiveHouseholdContext> {
  if (typeof supabase.rpc === 'function') {
    const args = requestedHouseholdId
      ? { p_requested_household_id: requestedHouseholdId }
      : {};
    const { data, error } = await supabase.rpc('resolve_active_household_id', args);

    if (!error) {
      const resolvedId = typeof data === 'string' && data ? data : null;
      if (!resolvedId) {
        return { householdId: null, role: null, isPersonal: true, schemaAvailable: true };
      }
      return loadMembershipDetails(supabase, resolvedId, userId);
    }

    if (!isMissingRpcError(error)) {
      if (isMissingSchemaError(error)) {
        return { householdId: null, role: null, isPersonal: true, schemaAvailable: false };
      }
      throw error;
    }
  }

  // Fallback path when RPC is unavailable (e.g. partial deploy or unit test mocks)
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('active_household_id')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    if (isMissingSchemaError(profileError)) {
      return { householdId: null, role: null, isPersonal: true, schemaAvailable: false };
    }
    throw profileError;
  }

  const { data: memberships, error: membersError } = await supabase
    .from('household_members')
    .select('household_id, role')
    .eq('user_id', userId);

  if (membersError) {
    if (isMissingSchemaError(membersError)) {
      return { householdId: null, role: null, isPersonal: true, schemaAvailable: false };
    }
    throw membersError;
  }

  const rows = (memberships ?? []) as Array<{ household_id: string; role: string }>;

  if (requestedHouseholdId) {
    const match = rows.find(r => r.household_id === requestedHouseholdId);
    if (!match) {
      const forbidden = new Error('Forbidden household access') as Error & { code: string };
      forbidden.code = '42501';
      throw forbidden;
    }
    return loadMembershipDetails(supabase, match.household_id, userId);
  }

  const activeId =
    typeof profile?.active_household_id === 'string' ? profile.active_household_id : null;
  const preferred =
    (activeId ? rows.find(r => r.household_id === activeId) : undefined) ?? rows[0];

  if (!preferred) {
    return { householdId: null, role: null, isPersonal: true, schemaAvailable: true };
  }

  return loadMembershipDetails(supabase, preferred.household_id, userId);
}

/**
 * True when at least one `owner` of `householdId` has `subscription_status = 'premium'`.
 */
export async function isHouseholdPremium(
  supabase: SupabaseClient,
  householdId: string,
): Promise<boolean> {
  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('is_household_premium', {
      p_household_id: householdId,
    });

    if (!error) {
      return Boolean(data);
    }

    if (!isMissingRpcError(error)) {
      if (isMissingSchemaError(error)) {
        return false;
      }
      throw error;
    }
  }

  const { data: owners, error: ownersError } = await supabase
    .from('household_members')
    .select('user_id')
    .eq('household_id', householdId)
    .eq('role', 'owner');

  if (ownersError) {
    if (isMissingSchemaError(ownersError)) return false;
    throw ownersError;
  }

  const ownerIds = (owners ?? []).map(o => String((o as { user_id: string }).user_id));
  if (ownerIds.length === 0) return false;

  const { data: premiumProfiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id')
    .in('id', ownerIds)
    .eq('subscription_status', 'premium')
    .limit(1);

  if (profilesError) {
    if (isMissingSchemaError(profilesError)) return false;
    throw profilesError;
  }

  return (premiumProfiles ?? []).length > 0;
}
