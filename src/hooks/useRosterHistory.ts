import { useState, useCallback, useEffect } from 'react';
import { MonthlyAssignments, MonthlyRoster } from '../types';
import { storageService } from '../services/storageService';

interface UseRosterHistoryOptions {
  roster: MonthlyRoster;
  setRoster: React.Dispatch<React.SetStateAction<MonthlyRoster>>;
  onToast: (msg: string) => void;
}

/**
 * Gestiona la pila de Deshacer/Rehacer (Ctrl+Z / Ctrl+Y) para las asignaciones de turnos mensuales.
 */
export function useRosterHistory({ roster, setRoster, onToast }: UseRosterHistoryOptions) {
  const [undoStack, setUndoStack] = useState<MonthlyAssignments[]>([]);
  const [redoStack, setRedoStack] = useState<MonthlyAssignments[]>([]);

  const pushUndoSnapshot = useCallback((currentAssign: MonthlyAssignments) => {
    const cloned: MonthlyAssignments = JSON.parse(JSON.stringify(currentAssign));
    setUndoStack((prev) => [cloned, ...prev.slice(0, 29)]);
    setRedoStack([]);
  }, []);

  const clearHistory = useCallback(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const [previousAssign, ...restUndo] = undoStack;
    const currentClone: MonthlyAssignments = JSON.parse(JSON.stringify(roster.asignaciones));
    setRedoStack((prev) => [currentClone, ...prev.slice(0, 29)]);
    setUndoStack(restUndo);

    const restoredRoster: MonthlyRoster = {
      ...roster,
      asignaciones: previousAssign,
      updatedAt: new Date().toISOString(),
    };
    setRoster(restoredRoster);
    storageService.saveRoster(restoredRoster);
    onToast('↩️ Cambio deshecho (Ctrl+Z).');
  }, [undoStack, roster, setRoster, onToast]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const [nextAssign, ...restRedo] = redoStack;
    const currentClone: MonthlyAssignments = JSON.parse(JSON.stringify(roster.asignaciones));
    setUndoStack((prev) => [currentClone, ...prev.slice(0, 29)]);
    setRedoStack(restRedo);

    const restoredRoster: MonthlyRoster = {
      ...roster,
      asignaciones: nextAssign,
      updatedAt: new Date().toISOString(),
    };
    setRoster(restoredRoster);
    storageService.saveRoster(restoredRoster);
    onToast('↪️ Cambio rehecho (Ctrl+Y).');
  }, [redoStack, roster, setRoster, onToast]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  return {
    undoStack,
    redoStack,
    pushUndoSnapshot,
    clearHistory,
    handleUndo,
    handleRedo,
  };
}
