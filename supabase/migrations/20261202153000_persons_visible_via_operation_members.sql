-- persons: membro enxerga a própria pessoa vinculada ao profile e colegas
-- internal na mesma operação (operation_members), além das regras já existentes
-- (allocations, tarefas de área). Corrige filtro de responsável vazio em /tasks.

DROP POLICY IF EXISTS persons_scoped_select ON public.persons;
CREATE POLICY persons_scoped_select ON public.persons FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (
      kind = 'internal'
      AND EXISTS (
        SELECT 1 FROM public.allocations a
        JOIN public.frentes f ON f.id = a.frente_id
        WHERE a.person_id = persons.id
          AND public.can_see_operation(f.operation_id)
      )
    )
    OR (
      kind = 'external'
      AND client_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.operations o
        WHERE o.client_id = persons.client_id
          AND public.can_see_operation(o.id)
      )
    )
    OR (
      kind = 'internal'
      AND EXISTS (
        SELECT 1 FROM public.task_assignees ta
        JOIN public.tasks t ON t.id = ta.task_id
        WHERE ta.person_id = persons.id
          AND t.area_id IS NOT NULL
          AND public.can_see_operation(t.operation_id)
          AND public.user_in_area(t.area_id)
          AND public.area_can_reach_operation(t.area_id, t.operation_id)
      )
    )
    OR (
      kind = 'internal'
      AND id = (
        SELECT p.person_id
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.person_id IS NOT NULL
      )
    )
    OR (
      kind = 'internal'
      AND EXISTS (
        SELECT 1
        FROM public.profiles p_self
        JOIN public.operation_members om_self ON om_self.profile_id = p_self.id
        JOIN public.operation_members om_other ON om_other.operation_id = om_self.operation_id
        JOIN public.profiles p_other ON p_other.id = om_other.profile_id
        WHERE p_self.id = auth.uid()
          AND p_other.person_id = persons.id
          AND p_other.person_id IS NOT NULL
      )
    )
  );