export const queryKeys = {
  meals: {
    all: ['user-meals'] as const,
    detail: (id: string) => ['meal', id] as const,
  },
  mealPlans: {
    latest: ['latest-meal-plan'] as const,
    upcoming: ['upcoming-plans'] as const,
    historyRoot: ['meal-plan-history'] as const,
    history: (offset: number, limit: number) =>
      ['meal-plan-history', offset, limit] as const,
    detail: (id: string | number) => ['meal-plan-detail', id] as const,
    shares: (id: string | number) => ['meal-plan-shares', id] as const,
    shared: (token: string) => ['shared-meal-plan', token] as const,
  },
  recommendations: {
    all: ['user-recommendations'] as const,
  },
  subscription: {
    current: ['user-subscription'] as const,
  },
} as const;
