import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/require-user";
import { isMissingRpcError } from "@/lib/supabase/rpc-errors";
import { logError } from "@/lib/logger";
import { type Staple } from "@/lib/data/default-staples";
import { parseJsonBody, staplesPostSchema } from "@/lib/validation/api";

export const dynamic = 'force-dynamic';

// Must match the CHECK constraint on user_staples.category.
const STAPLE_CATEGORIES = ["spices", "oils", "grains", "dairy", "condiments", "other"];

/** PostgREST `in` list literal: ("a","b") with embedded quotes escaped. */
function toInList(values: string[]): string {
  return `(${values.map(v => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")})`;
}

/**
 * GET /api/staples - Fetch user's pantry staples
 */
export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: staples, error: staplesError } = await supabase
      .from("user_staples")
      .select("id, ingredient_text, category, created_at")
      .eq("user_id", user.id)
      .order("ingredient_text", { ascending: true });

    if (staplesError) {
      logError("GET /api/staples", staplesError);
      return NextResponse.json({ error: "Failed to fetch staples" }, { status: 500 });
    }

    // No staples yet: return empty (the frontend falls back to defaults).
    const formattedStaples: Staple[] = (staples ?? []).map((s) => ({
      id: `db-${s.id}`,
      name: s.ingredient_text,
      category: s.category || "other",
    }));

    return NextResponse.json(
      { staples: formattedStaples, count: formattedStaples.length },
      { status: 200 }
    );
  } catch (error) {
    logError("GET /api/staples", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

/**
 * POST /api/staples - Replace the user's staples with the given list.
 *
 * Upserts the new list first and only then removes staples that are no
 * longer in it, so a failed write never leaves the user with nothing.
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, staplesPostSchema);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: "Invalid request: staples must be an array" },
        { status: 400 }
      );
    }
    const { staples } = parsed.data;

    // Normalise and dedupe by name (ingredient_text is unique per user).
    const byName = new Map<string, string>();
    for (const s of staples as Array<Partial<Staple>>) {
      if (!s || typeof s.name !== "string") continue;
      const name = s.name.toLowerCase().trim();
      if (!name || byName.has(name)) continue;
      const category =
        typeof s.category === "string" && STAPLE_CATEGORIES.includes(s.category)
          ? s.category
          : "other";
      byName.set(name, category);
    }

    const rows = [...byName].map(([ingredient_text, category]) => ({
      user_id: user.id,
      ingredient_text,
      category,
    }));

    if (typeof supabase.rpc === "function") {
      const { data: rpcCount, error: rpcError } = await supabase.rpc(
        "replace_user_staples",
        {
          p_staples: rows.map(({ ingredient_text, category }) => ({
            ingredient_text,
            category,
          })),
        },
      );

      if (!rpcError) {
        return NextResponse.json(
          {
            success: true,
            count: typeof rpcCount === "number" ? rpcCount : rows.length,
          },
          { status: 200 },
        );
      }

      if (!isMissingRpcError(rpcError)) {
        logError("POST /api/staples (rpc)", rpcError);
        return NextResponse.json(
          { error: "Failed to save staples" },
          { status: 500 },
        );
      }
    }

    if (rows.length > 0) {
      const { error: upsertError } = await supabase
        .from("user_staples")
        .upsert(rows, { onConflict: "user_id,ingredient_text" });

      if (upsertError) {
        logError("POST /api/staples (upsert)", upsertError);
        return NextResponse.json({ error: "Failed to save staples" }, { status: 500 });
      }
    }

    let removeQuery = supabase.from("user_staples").delete().eq("user_id", user.id);
    if (rows.length > 0) {
      removeQuery = removeQuery.not("ingredient_text", "in", toInList([...byName.keys()]));
    }
    const { error: deleteError } = await removeQuery;

    if (deleteError) {
      logError("POST /api/staples (delete)", deleteError);
      return NextResponse.json({ error: "Failed to update staples" }, { status: 500 });
    }

    return NextResponse.json({ success: true, count: rows.length }, { status: 200 });
  } catch (error) {
    logError("POST /api/staples", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

/**
 * DELETE /api/staples - Delete a specific staple by ingredient text
 */
export async function DELETE(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ingredient = new URL(req.url).searchParams.get("ingredient");
    if (!ingredient) {
      return NextResponse.json({ error: "Missing ingredient parameter" }, { status: 400 });
    }

    const { error: deleteError, count } = await supabase
      .from("user_staples")
      .delete({ count: "exact" })
      .eq("user_id", user.id)
      .eq("ingredient_text", ingredient.toLowerCase().trim());

    if (deleteError) {
      logError("DELETE /api/staples", deleteError);
      return NextResponse.json({ error: "Failed to delete staple" }, { status: 500 });
    }

    return NextResponse.json({ success: true, deleted: count || 0 }, { status: 200 });
  } catch (error) {
    logError("DELETE /api/staples", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
