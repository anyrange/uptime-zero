// Copying text the user asked for, with a toast saying how it went.
import { toast } from "sonner";

import { m } from "#/paraglide/messages.js";

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(m.copied());
  } catch {
    toast.error(m.action_failed());
  }
}
