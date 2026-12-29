export type TaskListQueryOptions = {
  /** Exclui tarefas de área (`area_id IS NOT NULL`). */
  deliveryOnly?: boolean;
};

export function applyTaskListDeliveryOnly<
  Q extends { is: (column: string, value: null) => Q },
>(query: Q, options?: TaskListQueryOptions): Q {
  if (options?.deliveryOnly) return query.is("area_id", null);
  return query;
}