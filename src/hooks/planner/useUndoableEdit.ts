'use client';

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { createUndoSnapshot, UNDO_TOAST_DURATION_MS } from '@/lib/meal-plan/undo-stack';

/**
 * One-level undo for planner edits: call `captureUndo(current)` before a
 * change, then `showUndoToast(message)` to offer an Undo button for
 * UNDO_TOAST_DURATION_MS.
 */
export function useUndoableEdit<T>(setState: Dispatch<SetStateAction<T>>) {
  const snapshotRef = useRef<T | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const captureUndo = useCallback(
    (current: T) => {
      snapshotRef.current = createUndoSnapshot(current);
      clearTimer();
      timerRef.current = setTimeout(() => {
        snapshotRef.current = null;
        timerRef.current = null;
      }, UNDO_TOAST_DURATION_MS);
    },
    [clearTimer],
  );

  const restoreUndo = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (snapshot === null) return;
    setState(snapshot);
    snapshotRef.current = null;
    clearTimer();
    toast.success('Undone.');
  }, [clearTimer, setState]);

  const showUndoToast = useCallback(
    (message: string) => {
      toast.success(message, {
        action: { label: 'Undo', onClick: restoreUndo },
        duration: UNDO_TOAST_DURATION_MS,
      });
    },
    [restoreUndo],
  );

  return { captureUndo, showUndoToast };
}
