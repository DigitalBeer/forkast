"use client";

import { useState, useEffect, useCallback, FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth";
import Link from "next/link";
import { Crown, Key, Settings, Mail, Edit2, Check, X } from "lucide-react";

import { DIETARY_OPTIONS, normalizeDietaryPreferences, type UserPreferences } from "@/lib/data/dietary-options";
import { SettingsTabs } from "@/components/settings/SettingsTabs";
import DislikedIngredientsStep from "@/components/onboarding/DislikedIngredientsStep";
import MealTypeStep from "@/components/onboarding/MealTypeStep";

const EMPTY_MEAL_TYPE_PREFS: UserPreferences["mealTypePreferences"] = {
  breakfast: [],
  lunch: [],
  dinner: [],
};


export default function ProfileManagement() {
  const user = useAuthStore((s) => s.user);

  const [fullName, setFullName] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState<"free" | "premium">("free");
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([]);
  const [dislikedIngredients, setDislikedIngredients] = useState<string[]>([]);
  const [mealTypePreferences, setMealTypePreferences] =
    useState<UserPreferences["mealTypePreferences"]>(EMPTY_MEAL_TYPE_PREFS);
  const [measurementSystem, setMeasurementSystem] = useState<"metric" | "imperial">("metric");
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Email update states
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [showRefreshHint, setShowRefreshHint] = useState(false);

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    
    setInitialLoading(true);
    const supabase = createClient();
    
    // Fetch profile - if it doesn't exist, create it
    let { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    // If no profile row exists, create one
    if (error?.code === 'PGRST116') {
      const { data: newProfile, error: insertError } = await supabase
        .from("profiles")
        .insert({
          id: user.id,
          full_name: user.user_metadata?.full_name || "",
          dietary_preferences: [],
        })
        .select()
        .single();
      
      if (insertError) {
        console.error("Error creating profile:", insertError);
      } else {
        data = newProfile;
        error = null;
      }
    } else if (error) {
      console.error("Error fetching profile:", error);
    }
    
    if (data) {
      setFullName(data.full_name || "");
      setSubscriptionStatus(data.subscription_status || "free");
      setDietaryPreferences(normalizeDietaryPreferences(data.dietary_preferences));
      setDislikedIngredients(Array.isArray(data.disliked_ingredients) ? data.disliked_ingredients : []);
      const mtp = (data.meal_type_preferences ?? {}) as Partial<UserPreferences["mealTypePreferences"]>;
      setMealTypePreferences({
        breakfast: Array.isArray(mtp.breakfast) ? mtp.breakfast : [],
        lunch: Array.isArray(mtp.lunch) ? mtp.lunch : [],
        dinner: Array.isArray(mtp.dinner) ? mtp.dinner : [],
      });
      setMeasurementSystem(data.measurement_system === "imperial" ? "imperial" : "metric");
    }
    setInitialLoading(false);
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user, fetchProfile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    setMessage(null);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        dietary_preferences: normalizeDietaryPreferences(dietaryPreferences),
        disliked_ingredients: dislikedIngredients,
        meal_type_preferences: mealTypePreferences,
        measurement_system: measurementSystem,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    if (error) {
      setError("Error updating profile");
      console.error("Error updating profile:", error.message);
    } else {
      setMessage("Profile updated successfully");
    }
    setLoading(false);
  };

  const toggleDietaryPreference = (pref: string) => {
    setDietaryPreferences((prev) =>
      prev.includes(pref)
        ? prev.filter((p) => p !== pref)
        : [...prev, pref]
    );
  };

  const handleEmailUpdate = async () => {
    if (!user || !newEmail) return;

    setEmailLoading(true);
    setEmailMessage(null);
    setEmailError(null);

    const supabase = createClient();
    
    try {
      // First, let's check the current session
      // Initiate email update with Supabase Auth
      const { data, error } = await supabase.auth.updateUser({
        email: newEmail,
      });

      if (error) {
        console.error('Email update error:', error);
        setEmailError(error.message);
      } else {
        // Check if this is a secure email change (requires confirmation from both emails)
        if (data.user?.new_email) {
          setEmailMessage(`Verification link sent to both ${newEmail} and your current email. Both links must be clicked to confirm the change.`);
        } else {
          setEmailMessage(`Email updated successfully! Your email is now ${newEmail}.`);
          // Clear the refresh hint since the change is immediate
          setShowRefreshHint(false);
          
          // Note: If both old and new emails receive verification links,
          // disable "Secure email change" in Supabase Dashboard > Authentication > Settings
        }
        setIsEditingEmail(false);
        setNewEmail("");
      }
    } catch (err) {
      console.error('Email update exception:', err);
      setEmailError("Failed to update email. Please try again.");
    }
    
    setEmailLoading(false);
  };

  const cancelEmailEdit = () => {
    setIsEditingEmail(false);
    setNewEmail("");
    setEmailError(null);
    setEmailMessage(null);
  };

  if (!user) {
    return <div>Please log in to manage your profile</div>;
  }

  if (initialLoading) {
    return (
      <div className="max-w-2xl mx-auto p-4">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <SettingsTabs />
      <div className="max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">Profile Settings</h1>

      {/* Subscription Status Card */}
      <div className="bg-white rounded-lg shadow border p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Crown className={`w-5 h-5 ${subscriptionStatus === "premium" ? "text-yellow-600" : "text-gray-400"}`} />
          <span className="text-sm text-gray-700">
            {subscriptionStatus === "premium" ? "Premium plan" : "Free plan"}
          </span>
        </div>
        <Link
          href="/account"
          className="text-sm text-primary hover:underline font-medium"
          data-testid="manage-subscription-link"
        >
          Plan &amp; billing
        </Link>
      </div>

      {/* Email Update Section */}
      <div className="bg-white rounded-lg shadow border p-4 space-y-4">
        <div className="flex items-center gap-2 mb-4">
          <Mail className="w-5 h-5 text-gray-600" />
          <h2 className="text-lg font-semibold text-gray-900">Email Address</h2>
        </div>

        {/* Email */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium">Email</label>
            {!isEditingEmail && (
              <button
                type="button"
                onClick={() => setIsEditingEmail(true)}
                className="text-sm text-primary hover:underline flex items-center gap-1"
                data-testid="edit-email-button"
              >
                <Edit2 className="w-3 h-3" />
                Change
              </button>
            )}
          </div>
          
          {!isEditingEmail ? (
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={user.email || ""}
                disabled
                className="flex-1 px-3 py-2 border rounded bg-gray-50 text-gray-500"
                data-testid="profile-email"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="flex-1 px-3 py-2 border rounded focus:ring-2 focus:ring-primary focus:border-primary"
                  placeholder="Enter new email address"
                  data-testid="new-email-input"
                  required
                />
                <button
                  type="button"
                  onClick={cancelEmailEdit}
                  className="p-2 text-gray-500 hover:text-gray-700"
                  data-testid="cancel-email-button"
                >
                  <X className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleEmailUpdate}
                  disabled={emailLoading || !newEmail}
                  className="p-2 text-primary hover:underline disabled:opacity-50"
                  data-testid="save-email-button"
                >
                  {emailLoading ? (
                    <div className="w-4 h-4 animate-spin border-2 border-blue-600 border-t-transparent rounded-full" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                </button>
              </div>
              {emailError && <p className="text-red-600 text-xs">{emailError}</p>}
              {emailMessage && <p className="text-primary text-xs">{emailMessage}</p>}
            </div>
          )}
          
          {!isEditingEmail && emailMessage && (
            <p className="text-primary text-xs mt-1">{emailMessage}</p>
          )}
          
          {showRefreshHint && (
            <div className="mt-2 p-2 bg-blue-50 rounded text-xs">
              <p className="text-blue-700 mb-1">After clicking the verification link, if your email hasn&apos;t updated:</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="text-primary underline hover:text-primary/80"
                >
                  Refresh the page
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow border p-4 space-y-6">
        <div className="flex items-center gap-2 mb-4">
          <Settings className="w-5 h-5 text-gray-600" />
          <h2 className="text-lg font-semibold text-gray-900">Account Details</h2>
        </div>
        
        {/* Full Name */}
        <div>
          <label className="block text-sm font-medium mb-1">Display Name</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-primary focus:border-primary"
            placeholder="Enter your name"
            data-testid="profile-fullname"
          />
        </div>

        {/* Preferences Section */}
        <div className="border-t pt-4">
          <h3 className="text-md font-semibold text-gray-900 mb-3">Preferences</h3>
          
          {/* Dietary Preferences */}
          <div className="mb-4">
            <label className="block text-sm font-medium mb-2">Dietary Preferences</label>
            <div className="flex flex-wrap gap-2" data-testid="dietary-preferences">
              {DIETARY_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => toggleDietaryPreference(option.id)}
                  aria-pressed={dietaryPreferences.includes(option.id)}
                  className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                    dietaryPreferences.includes(option.id)
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
                  }`}
                  data-testid={`dietary-${option.id}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Used as the default filter for meal suggestions in the planner.
            </p>
          </div>

          {/* Measurement System */}
          <div className="mb-6">
            <label className="block text-sm font-medium mb-2">Measurement System</label>
            <div className="flex gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="radio"
                  name="measurementSystem"
                  value="metric"
                  checked={measurementSystem === "metric"}
                  onChange={() => setMeasurementSystem("metric")}
                  data-testid="measurement-metric"
                  className="text-primary focus:ring-primary"
                />
                Metric (g, ml, °C)
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="radio"
                  name="measurementSystem"
                  value="imperial"
                  checked={measurementSystem === "imperial"}
                  onChange={() => setMeasurementSystem("imperial")}
                  data-testid="measurement-imperial"
                  className="text-primary focus:ring-primary"
                />
                Imperial (oz, cups, °F)
              </label>
            </div>
          </div>

          {/* Disliked Ingredients */}
          <div className="border-t pt-4 mb-6">
            <DislikedIngredientsStep
              selected={dislikedIngredients}
              onChange={setDislikedIngredients}
            />
          </div>

          {/* Meal Style Preferences */}
          <div className="border-t pt-4">
            <MealTypeStep
              selected={mealTypePreferences}
              onChange={setMealTypePreferences}
            />
          </div>
        </div>
        {error && <p className="text-red-600 text-sm" data-testid="profile-error">{error}</p>}
        {message && <p className="text-primary text-sm" data-testid="profile-success">{message}</p>}
        
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-primary text-primary-foreground py-2 px-4 rounded font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          data-testid="save-profile-button"
        >
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>

      {/* Change Password Link */}
      <div className="bg-white rounded-lg shadow border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gray-100">
              <Key className="w-5 h-5 text-gray-600" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Password</h2>
              <p className="text-sm text-gray-600">Update your password</p>
            </div>
          </div>
          <Link
            href="/reset-password"
            className="text-sm text-primary hover:underline font-medium"
            data-testid="change-password-link"
          >
            Change Password
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
}
