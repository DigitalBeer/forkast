"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAuthStore } from "@/store/auth";
import {
  DEFAULT_STAPLES,
  isStapleIngredient,
  type Staple,
} from "@/lib/data/default-staples";
import {
  categorizeIngredient,
  normalizeUnit,
  type CustomShoppingItem,
  type ShoppingListItem,
} from "@/lib/shopping/aggregate";

const STAPLES_LOCAL_STORAGE_KEY = "user_staples";
const HAVE_IT_LOCAL_STORAGE_KEY = "shopping_have_it";
const CHECKED_LOCAL_STORAGE_KEY = "shopping_checked";
const CUSTOM_ITEMS_LOCAL_STORAGE_KEY = "shopping_custom_items";

export interface ShoppingListItemExtended extends ShoppingListItem {
  key: string;
  isChecked: boolean;
  haveIt: boolean;
  isStaple: boolean;
}

export interface AddCustomItemInput {
  name: string;
  quantity?: number;
  unit?: string;
  category?: string;
}

interface UseHaveItStateOptions {
  mealPlanId: string | number;
  items: ShoppingListItem[];
}

interface UseHaveItStateReturn {
  /** Extended items with haveIt and isStaple flags */
  extendedItems: ShoppingListItemExtended[];
  /** Items to buy (haveIt = false) */
  needToBuyItems: ShoppingListItemExtended[];
  /** Items user already has (haveIt = true) */
  alreadyHaveItems: ShoppingListItemExtended[];
  /** Custom shopping list items */
  customItems: CustomShoppingItem[];
  /** User's staples list */
  staples: Staple[];
  /** Toggle the "Have it" state for an item */
  toggleHaveIt: (key: string) => void;
  /** Toggle the purchased/checked state for an item */
  toggleChecked: (key: string) => void;
  /** Add a custom item to Need to Buy */
  addCustomItem: (input: AddCustomItemInput) => Promise<void>;
  /** Toggle checked state for a custom item */
  toggleCustomItem: (id: number) => Promise<void>;
  /** Delete a custom item */
  deleteCustomItem: (id: number) => Promise<void>;
  /** Update staples list */
  setStaples: (staples: Staple[]) => void;
  /** Reset all "Have it" state */
  resetHaveIt: () => void;
  /** Loading state */
  loading: boolean;
  /** True if DB tables are not yet available and localStorage fallback is active */
  storageUnavailable: boolean;
  /** Count of items to buy (including custom items) */
  needToBuyCount: number;
  /** Count of items user has */
  alreadyHaveCount: number;
}

function loadLocalHaveIt(mealPlanId: string | number): Record<string, boolean> {
  const stored = localStorage.getItem(`${HAVE_IT_LOCAL_STORAGE_KEY}_${mealPlanId}`);
  if (!stored) return {};
  const parsed: unknown = JSON.parse(stored);
  if (Array.isArray(parsed)) {
    const migrated: Record<string, boolean> = {};
    for (const key of parsed) {
      if (typeof key === "string") migrated[key] = true;
    }
    return migrated;
  }
  if (parsed && typeof parsed === "object") {
    const normalized: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "boolean") normalized[k] = v;
    }
    return normalized;
  }
  return {};
}

function loadLocalChecked(mealPlanId: string | number): Set<string> {
  const stored = localStorage.getItem(`${CHECKED_LOCAL_STORAGE_KEY}_${mealPlanId}`);
  if (!stored) return new Set();
  const parsed = JSON.parse(stored);
  if (Array.isArray(parsed)) {
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  }
  if (parsed && Array.isArray(parsed.checkedItems)) {
    return new Set(
      parsed.checkedItems.filter((v: unknown): v is string => typeof v === "string"),
    );
  }
  return new Set();
}

function loadLocalCustomItems(mealPlanId: string | number): CustomShoppingItem[] {
  const stored = localStorage.getItem(`${CUSTOM_ITEMS_LOCAL_STORAGE_KEY}_${mealPlanId}`);
  if (!stored) return [];
  const parsed = JSON.parse(stored);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is CustomShoppingItem =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof item.id === "number" &&
      typeof item.name === "string",
  );
}

/**
 * Hook for managing "Have it", checked, and custom item state in shopping lists.
 * Syncs with `/api/shopping-list/state` when authenticated, with optimistic UI
 * and LocalStorage fallback when signed out or when DB storage is unavailable.
 */
export function useHaveItState({
  mealPlanId,
  items,
}: UseHaveItStateOptions): UseHaveItStateReturn {
  const { user } = useAuthStore();
  const [staples, setStaplesState] = useState<Staple[]>([]);
  const [haveItOverrides, setHaveItOverrides] = useState<Record<string, boolean>>({});
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set());
  const [customItems, setCustomItems] = useState<CustomShoppingItem[]>([]);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [loadedPlanId, setLoadedPlanId] = useState<string | number | null>(null);
  const [loading, setLoading] = useState(true);

  const haveItOverridesRef = useRef(haveItOverrides);
  haveItOverridesRef.current = haveItOverrides;

  const checkedItemsRef = useRef(checkedItems);
  checkedItemsRef.current = checkedItems;

  const customItemsRef = useRef(customItems);
  customItemsRef.current = customItems;

  const getItemKey = useCallback((item: ShoppingListItem) => {
    return `${item.name.toLowerCase()}|${normalizeUnit(item.unit || "")}`;
  }, []);

  // Load staples on mount / auth change
  useEffect(() => {
    const loadStaples = async () => {
      try {
        if (user) {
          const response = await fetch("/api/staples");
          if (response.ok) {
            const data = await response.json();
            if (data.staples && data.staples.length > 0) {
              setStaplesState(data.staples);
            } else {
              setStaplesState([...DEFAULT_STAPLES]);
            }
          } else {
            setStaplesState([...DEFAULT_STAPLES]);
          }
        } else {
          const stored = localStorage.getItem(STAPLES_LOCAL_STORAGE_KEY);
          if (stored) {
            setStaplesState(JSON.parse(stored));
          } else {
            setStaplesState([...DEFAULT_STAPLES]);
          }
        }
      } catch (error) {
        console.error("Error loading staples:", error);
        setStaplesState([...DEFAULT_STAPLES]);
      } finally {
        setLoading(false);
      }
    };

    loadStaples();
  }, [user]);

  // Load persisted state from API (authenticated) or LocalStorage (signed out / fallback)
  useEffect(() => {
    if (!mealPlanId || typeof window === "undefined") return;

    let cancelled = false;

    const loadFromLocalStorage = () => {
      try {
        const localHaveIt = loadLocalHaveIt(mealPlanId);
        const localChecked = loadLocalChecked(mealPlanId);
        const localCustom = loadLocalCustomItems(mealPlanId);
        if (!cancelled) {
          haveItOverridesRef.current = localHaveIt;
          checkedItemsRef.current = localChecked;
          customItemsRef.current = localCustom;
          setHaveItOverrides(localHaveIt);
          setCheckedItems(localChecked);
          setCustomItems(localCustom);
        }
      } catch (error) {
        console.error("Error loading persisted state:", error);
      }
    };

    const loadState = async () => {
      const numericPlanId = Number(mealPlanId);
      const canUseApi = Boolean(user) && Number.isInteger(numericPlanId) && numericPlanId > 0;

      if (canUseApi) {
        try {
          const res = await fetch(`/api/shopping-list/state?mealPlanId=${numericPlanId}`);
          if (res.ok) {
            const data = await res.json();
            if (cancelled) return;

            if (data.storageUnavailable) {
              setStorageUnavailable(true);
              loadFromLocalStorage();
            } else {
              setStorageUnavailable(false);
              const overrides: Record<string, boolean> = {};
              const checked = new Set<string>();
              const states = (data.states ?? {}) as Record<
                string,
                { isChecked?: boolean; haveItOverride?: boolean | null }
              >;

              for (const [key, entry] of Object.entries(states)) {
                if (entry?.isChecked) {
                  checked.add(key);
                }
                if (typeof entry?.haveItOverride === "boolean") {
                  overrides[key] = entry.haveItOverride;
                }
              }

              const serverCustom = Array.isArray(data.customItems)
                ? (data.customItems as CustomShoppingItem[])
                : [];

              haveItOverridesRef.current = overrides;
              checkedItemsRef.current = checked;
              customItemsRef.current = serverCustom;
              setHaveItOverrides(overrides);
              setCheckedItems(checked);
              setCustomItems(serverCustom);
            }
            if (!cancelled) setLoadedPlanId(mealPlanId);
            return;
          }
        } catch (error) {
          console.error("Error loading shopping list state from server:", error);
        }

        if (!cancelled) {
          setStorageUnavailable(true);
          loadFromLocalStorage();
          setLoadedPlanId(mealPlanId);
        }
        return;
      }

      setStorageUnavailable(false);
      loadFromLocalStorage();
      if (!cancelled) {
        setLoadedPlanId(mealPlanId);
      }
    };

    void loadState();

    return () => {
      cancelled = true;
    };
  }, [mealPlanId, user]);

  // Persist to LocalStorage when signed out or storageUnavailable
  useEffect(() => {
    if (
      !mealPlanId ||
      loadedPlanId !== mealPlanId ||
      typeof window === "undefined" ||
      (user && !storageUnavailable)
    ) {
      return;
    }

    try {
      localStorage.setItem(
        `${HAVE_IT_LOCAL_STORAGE_KEY}_${mealPlanId}`,
        JSON.stringify(haveItOverrides),
      );
    } catch (error) {
      console.error("Error persisting haveIt state:", error);
    }
  }, [haveItOverrides, mealPlanId, loadedPlanId, user, storageUnavailable]);

  useEffect(() => {
    if (
      !mealPlanId ||
      loadedPlanId !== mealPlanId ||
      typeof window === "undefined" ||
      (user && !storageUnavailable)
    ) {
      return;
    }

    try {
      localStorage.setItem(
        `${CHECKED_LOCAL_STORAGE_KEY}_${mealPlanId}`,
        JSON.stringify(Array.from(checkedItems)),
      );
    } catch (error) {
      console.error("Error persisting checked state:", error);
    }
  }, [checkedItems, mealPlanId, loadedPlanId, user, storageUnavailable]);

  useEffect(() => {
    if (
      !mealPlanId ||
      loadedPlanId !== mealPlanId ||
      typeof window === "undefined" ||
      (user && !storageUnavailable)
    ) {
      return;
    }

    try {
      localStorage.setItem(
        `${CUSTOM_ITEMS_LOCAL_STORAGE_KEY}_${mealPlanId}`,
        JSON.stringify(customItems),
      );
    } catch (error) {
      console.error("Error persisting custom items:", error);
    }
  }, [customItems, mealPlanId, loadedPlanId, user, storageUnavailable]);

  const syncItemState = useCallback(
    async (
      itemKey: string,
      patch: { isChecked?: boolean; haveItOverride?: boolean | null },
    ) => {
      const numericPlanId = Number(mealPlanId);
      if (!user || storageUnavailable || !Number.isInteger(numericPlanId) || numericPlanId <= 0) {
        return;
      }

      try {
        const res = await fetch("/api/shopping-list/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mealPlanId: numericPlanId,
            itemKey,
            ...patch,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          if (body?.storageUnavailable) {
            setStorageUnavailable(true);
          }
        }
      } catch (error) {
        console.error("Error syncing shopping list item state:", error);
      }
    },
    [mealPlanId, user, storageUnavailable],
  );

  // Create extended items with computed properties
  const extendedItems = useMemo((): ShoppingListItemExtended[] => {
    return items.map((item) => {
      const key = getItemKey(item);
      const isStaple = isStapleIngredient(item.name, staples);
      const haveIt = Object.prototype.hasOwnProperty.call(haveItOverrides, key)
        ? haveItOverrides[key]
        : isStaple;
      const isChecked = checkedItems.has(key);

      return {
        ...item,
        key,
        isChecked,
        haveIt,
        isStaple,
      };
    });
  }, [items, staples, haveItOverrides, checkedItems, getItemKey]);

  const { needToBuyItems, alreadyHaveItems } = useMemo(() => {
    const needToBuy: ShoppingListItemExtended[] = [];
    const alreadyHave: ShoppingListItemExtended[] = [];

    for (const item of extendedItems) {
      if (item.haveIt) {
        alreadyHave.push(item);
      } else {
        needToBuy.push(item);
      }
    }

    return { needToBuyItems: needToBuy, alreadyHaveItems: alreadyHave };
  }, [extendedItems]);

  const toggleHaveIt = useCallback(
    (key: string) => {
      const matchingItem = items.find((item) => getItemKey(item) === key);
      const isStaple = matchingItem ? isStapleIngredient(matchingItem.name, staples) : false;

      const prev = haveItOverridesRef.current;
      const currentHaveIt = Object.prototype.hasOwnProperty.call(prev, key)
        ? prev[key]
        : isStaple;
      const nextHaveIt = !currentHaveIt;
      const nextOverrides = { ...prev, [key]: nextHaveIt };

      haveItOverridesRef.current = nextOverrides;
      setHaveItOverrides(nextOverrides);
      void syncItemState(key, { haveItOverride: nextHaveIt });
    },
    [items, staples, getItemKey, syncItemState],
  );

  const toggleChecked = useCallback(
    (key: string) => {
      const prev = checkedItemsRef.current;
      const next = new Set(prev);
      const nextChecked = !next.has(key);
      if (nextChecked) {
        next.add(key);
      } else {
        next.delete(key);
      }

      checkedItemsRef.current = next;
      setCheckedItems(next);
      void syncItemState(key, { isChecked: nextChecked });
    },
    [syncItemState],
  );

  const addCustomItem = useCallback(
    async (input: AddCustomItemInput) => {
      const name = input.name.trim();
      if (!name) return;

      const quantity =
        typeof input.quantity === "number" &&
        Number.isFinite(input.quantity) &&
        input.quantity > 0
          ? input.quantity
          : 1;
      const unit = (input.unit ?? "").trim();
      const category = input.category?.trim() || categorizeIngredient(name);
      const numericPlanId = Number(mealPlanId);
      const tempId = -Date.now() - Math.floor(Math.random() * 1000);

      const optimisticItem: CustomShoppingItem = {
        id: tempId,
        mealPlanId: Number.isInteger(numericPlanId) ? numericPlanId : 0,
        name,
        quantity,
        unit,
        category,
        isChecked: false,
      };

      const nextList = [...customItemsRef.current, optimisticItem];
      customItemsRef.current = nextList;
      setCustomItems(nextList);

      if (user && !storageUnavailable && Number.isInteger(numericPlanId) && numericPlanId > 0) {
        try {
          const res = await fetch("/api/shopping-list/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mealPlanId: numericPlanId,
              name,
              quantity,
              unit,
              category,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.item) {
              const reconciled = customItemsRef.current.map((item) =>
                item.id === tempId ? (data.item as CustomShoppingItem) : item,
              );
              customItemsRef.current = reconciled;
              setCustomItems(reconciled);
            }
            return;
          }
          const errBody = await res.json().catch(() => null);
          if (errBody?.storageUnavailable) {
            setStorageUnavailable(true);
            return;
          }
          // Revert optimistic add on non-storage errors
          const reverted = customItemsRef.current.filter((item) => item.id !== tempId);
          customItemsRef.current = reverted;
          setCustomItems(reverted);
        } catch (error) {
          console.error("Error adding custom shopping item:", error);
          setStorageUnavailable(true);
        }
      }
    },
    [mealPlanId, user, storageUnavailable],
  );

  const toggleCustomItem = useCallback(
    async (id: number) => {
      const target = customItemsRef.current.find((item) => item.id === id);
      if (!target) return;

      const nextChecked = !target.isChecked;
      const nextList = customItemsRef.current.map((item) =>
        item.id === id ? { ...item, isChecked: nextChecked } : item,
      );
      customItemsRef.current = nextList;
      setCustomItems(nextList);

      const numericPlanId = Number(mealPlanId);
      if (
        user &&
        !storageUnavailable &&
        id > 0 &&
        Number.isInteger(numericPlanId) &&
        numericPlanId > 0
      ) {
        try {
          const res = await fetch("/api/shopping-list/state", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id,
              mealPlanId: numericPlanId,
              isChecked: nextChecked,
            }),
          });
          if (!res.ok) {
            const errBody = await res.json().catch(() => null);
            if (errBody?.storageUnavailable) {
              setStorageUnavailable(true);
            }
          }
        } catch (error) {
          console.error("Error toggling custom shopping item:", error);
        }
      }
    },
    [mealPlanId, user, storageUnavailable],
  );

  const deleteCustomItem = useCallback(
    async (id: number) => {
      const previous = customItemsRef.current;
      const nextList = previous.filter((item) => item.id !== id);
      customItemsRef.current = nextList;
      setCustomItems(nextList);

      const numericPlanId = Number(mealPlanId);
      if (
        user &&
        !storageUnavailable &&
        id > 0 &&
        Number.isInteger(numericPlanId) &&
        numericPlanId > 0
      ) {
        try {
          const res = await fetch(
            `/api/shopping-list/state?id=${id}&mealPlanId=${numericPlanId}`,
            { method: "DELETE" },
          );
          if (!res.ok) {
            const errBody = await res.json().catch(() => null);
            if (errBody?.storageUnavailable) {
              setStorageUnavailable(true);
              return;
            }
            customItemsRef.current = previous;
            setCustomItems(previous);
          }
        } catch (error) {
          console.error("Error deleting custom shopping item:", error);
        }
      }
    },
    [mealPlanId, user, storageUnavailable],
  );

  const setStaples = useCallback((newStaples: Staple[]) => {
    setStaplesState(newStaples);
  }, []);

  const resetHaveIt = useCallback(() => {
    const keysToReset = Object.keys(haveItOverridesRef.current);
    haveItOverridesRef.current = {};
    setHaveItOverrides({});
    if (typeof window !== "undefined" && mealPlanId) {
      localStorage.removeItem(`${HAVE_IT_LOCAL_STORAGE_KEY}_${mealPlanId}`);
    }
    for (const key of keysToReset) {
      void syncItemState(key, { haveItOverride: null });
    }
  }, [mealPlanId, syncItemState]);

  return {
    extendedItems,
    needToBuyItems,
    alreadyHaveItems,
    customItems,
    staples,
    toggleHaveIt,
    toggleChecked,
    addCustomItem,
    toggleCustomItem,
    deleteCustomItem,
    setStaples,
    resetHaveIt,
    loading,
    storageUnavailable,
    needToBuyCount: needToBuyItems.length + customItems.length,
    alreadyHaveCount: alreadyHaveItems.length,
  };
}

export default useHaveItState;
