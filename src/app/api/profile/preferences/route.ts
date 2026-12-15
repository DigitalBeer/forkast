import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/require-user";
import { logError } from "@/lib/logger";
import { normalizeDietaryPreferences } from "@/lib/data/dietary-options";

export const dynamic = 'force-dynamic';

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(v => typeof v === "string");
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("dietary_preferences, disliked_ingredients, meal_type_preferences, onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      logError("GET /api/profile/preferences", profileError);
      return NextResponse.json(
        { error: "Failed to fetch preferences" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        dietaryPreferences: normalizeDietaryPreferences(profile?.dietary_preferences),
        dislikedIngredients: profile?.disliked_ingredients || [],
        mealTypePreferences: profile?.meal_type_preferences || {},
        onboardingCompleted: profile?.onboarding_completed || false,
      },
      { status: 200 }
    );
  } catch (error) {
    logError("GET /api/profile/preferences", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

/**
 * Update only the preference fields present in the body. Omitted fields are
 * left alone (previously they were reset to defaults, which could flip
 * onboarding_completed back to false).
 */
export async function PUT(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};

    if (body.dietaryPreferences !== undefined) {
      if (!isStringArray(body.dietaryPreferences)) {
        return NextResponse.json({ error: "dietaryPreferences must be an array of strings" }, { status: 400 });
      }
      updates.dietary_preferences = normalizeDietaryPreferences(body.dietaryPreferences);
    }
    if (body.dislikedIngredients !== undefined) {
      if (!isStringArray(body.dislikedIngredients)) {
        return NextResponse.json({ error: "dislikedIngredients must be an array of strings" }, { status: 400 });
      }
      updates.disliked_ingredients = body.dislikedIngredients;
    }
    if (body.mealTypePreferences !== undefined) {
      const value = body.mealTypePreferences;
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return NextResponse.json({ error: "mealTypePreferences must be an object" }, { status: 400 });
      }
      updates.meal_type_preferences = value;
    }
    if (body.onboardingCompleted !== undefined) {
      if (typeof body.onboardingCompleted !== "boolean") {
        return NextResponse.json({ error: "onboardingCompleted must be a boolean" }, { status: 400 });
      }
      updates.onboarding_completed = body.onboardingCompleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: true }, { status: 200 });
    }

    // Upsert so a missing profile row is created; only the provided columns
    // are written either way.
    const { error: upsertError } = await supabase
      .from("profiles")
      .upsert({ id: user.id, ...updates });

    if (upsertError) {
      logError("PUT /api/profile/preferences", upsertError);
      return NextResponse.json(
        { error: "Failed to update preferences" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    logError("PUT /api/profile/preferences", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
