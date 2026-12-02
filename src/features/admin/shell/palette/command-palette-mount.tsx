import { getMe } from "@/data/auth";
import type { Workspace } from "@/data/auth/next-param";
import { canManageStaff } from "../nav-items";
import { CommandPalette } from "./command-palette";

/**
 * The header's palette, streamed after `auth/me/` answers (the role decides which pages it lists:
 * the sidebar's own rule, `accessibleNavItems`). The specialist workspace gets the same palette
 * with its own pages and actions only.
 */
export async function CommandPaletteMount({ workspace }: { workspace: Workspace }) {
  const me = await getMe();
  return <CommandPalette workspace={workspace} isManager={me ? canManageStaff(me) : false} />;
}
