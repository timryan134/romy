import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type UndoEntry = { label: string; execute: () => Promise<void> };

type UndoContextType = {
  pushUndo: (entry: UndoEntry) => void;
  undo: () => Promise<void>;
  canUndo: boolean;
  undoing: boolean;
  lastLabel: string | undefined;
};

const UndoContext = createContext<UndoContextType | null>(null);

export function UndoProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<UndoEntry[]>([]);
  const [undoing, setUndoing] = useState(false);

  const pushUndo = useCallback((entry: UndoEntry) => {
    setStack(s => [...s, entry]);
  }, []);

  const undo = useCallback(async () => {
    setStack(s => {
      const last = s[s.length - 1];
      if (!last) return s;
      setUndoing(true);
      last.execute().finally(() => setUndoing(false));
      return s.slice(0, -1);
    });
  }, []);

  return (
    <UndoContext.Provider value={{
      pushUndo,
      undo,
      canUndo: stack.length > 0,
      undoing,
      lastLabel: stack[stack.length - 1]?.label,
    }}>
      {children}
    </UndoContext.Provider>
  );
}

export function useUndo() {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error("useUndo must be used within UndoProvider");
  return ctx;
}
