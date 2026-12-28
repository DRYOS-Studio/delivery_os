"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useTasksListInlineCreate } from "@/components/domain/TasksListInlineCreateContext";
import { Button } from "@/components/ui/Button";

export function TasksListHeaderActions(): React.JSX.Element {
  const { setOpen } = useTasksListInlineCreate();
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="sage" onClick={() => setOpen(true)}>
        <Plus className="w-4 h-4" strokeWidth={1.75} />
        Nova tarefa
      </Button>
      <Link href="/tasks/new" className="font-mono text-[10px] text-mute hover:text-ink uppercase">
        Mais opções
      </Link>
    </div>
  );
}