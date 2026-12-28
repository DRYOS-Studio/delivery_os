"use client";

import { createContext, useContext, useMemo, useState } from "react";

type Ctx = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

const TasksListInlineCreateContext = createContext<Ctx | null>(null);

export function TasksListInlineCreateProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return (
    <TasksListInlineCreateContext.Provider value={value}>
      {children}
    </TasksListInlineCreateContext.Provider>
  );
}

export function useTasksListInlineCreate(): Ctx {
  const ctx = useContext(TasksListInlineCreateContext);
  if (!ctx) {
    throw new Error("useTasksListInlineCreate fora do provider");
  }
  return ctx;
}