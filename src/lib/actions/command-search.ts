"use server";

import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { getProfile, type Role } from "@/lib/auth/server";
import {
  filterNavCommands,
  navCommandsForRole,
  type NavCommandItem,
} from "@/lib/command/nav-commands";
import {
  searchCommandPaletteEntities,
  type CommandSearchGroups,
  COMMAND_SEARCH_GROUP_LIMIT,
} from "@/lib/db/queries/command-search";

export type CommandSearchResult = {
  nav: NavCommandItem[];
} & CommandSearchGroups;

function denyPalette(role: Role | null | undefined): ActionResult<never> | null {
  if (!role) return err("Sessão expirada.", "unauthenticated");
  if (role === "partner") return err("Sem acesso.", "forbidden");
  return null;
}

export async function commandSearchAction(
  query: string,
): Promise<ActionResult<CommandSearchResult>> {
  const profile = await getProfile();
  const denied = denyPalette(profile?.role);
  if (denied) return denied;

  const role = profile!.role;
  const navAll = navCommandsForRole(role);
  const term = query.trim();

  if (term.length < 2) {
    return ok({
      nav: filterNavCommands(navAll, "", COMMAND_SEARCH_GROUP_LIMIT),
      clients: [],
      operations: [],
      tasks: [],
    });
  }

  const nav = filterNavCommands(navAll, term, COMMAND_SEARCH_GROUP_LIMIT);
  const groups = await searchCommandPaletteEntities(term);

  return ok({ nav, ...groups });
}