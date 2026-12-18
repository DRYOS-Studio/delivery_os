"use client";

import { createContext, useContext } from "react";
import {
  defaultTaskStatusCatalog,
  type TaskStatusCatalogEntry,
} from "@/lib/tasks/task-status-catalog";

const TaskStatusCatalogContext = createContext<TaskStatusCatalogEntry[]>(
  defaultTaskStatusCatalog(),
);

export function TaskStatusCatalogProvider({
  catalog,
  children,
}: {
  catalog: TaskStatusCatalogEntry[];
  children: React.ReactNode;
}): React.JSX.Element {
  const value = catalog.length > 0 ? catalog : defaultTaskStatusCatalog();
  return (
    <TaskStatusCatalogContext.Provider value={value}>
      {children}
    </TaskStatusCatalogContext.Provider>
  );
}

export function useTaskStatusCatalog(): TaskStatusCatalogEntry[] {
  return useContext(TaskStatusCatalogContext);
}