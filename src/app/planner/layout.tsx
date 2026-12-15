import { Suspense } from 'react';
import { PlannerDndProvider } from '@/components/plan/PlannerDndProvider';

export default function PlannerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PlannerDndProvider>
      <Suspense fallback={null}>{children}</Suspense>
    </PlannerDndProvider>
  );
}
