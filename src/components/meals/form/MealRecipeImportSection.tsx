"use client";

import { useState } from "react";
import Link from "next/link";
import { Crown, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecipeImportModal } from "../RecipeImportModal";
import type { ScrapedRecipe } from "@/lib/scraping/types";

interface MealRecipeImportSectionProps {
  isPremium: boolean;
  subscriptionLoading: boolean;
  onImport: (recipe: ScrapedRecipe) => void;
}

export function MealRecipeImportSection({
  isPremium,
  subscriptionLoading,
  onImport,
}: MealRecipeImportSectionProps) {
  const [importModalOpen, setImportModalOpen] = useState(false);

  return (
    <>
      <div className="relative">
        {!subscriptionLoading &&
          (isPremium ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportModalOpen(true)}
              className="w-full sm:w-auto"
              data-testid="import-from-url-button"
            >
              <LinkIcon className="w-4 h-4 mr-2" />
              Import from URL
            </Button>
          ) : (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled
                className="w-full sm:w-auto opacity-70"
                data-testid="import-from-url-button-disabled"
              >
                <LinkIcon className="w-4 h-4 mr-2" />
                Import from URL
              </Button>
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Crown className="w-4 h-4 text-yellow-600" />
                <span>Premium feature -</span>
                <Link href="/pricing" className="text-primary hover:underline">
                  Upgrade
                </Link>
              </div>
            </div>
          ))}
      </div>

      <RecipeImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={onImport}
      />
    </>
  );
}
