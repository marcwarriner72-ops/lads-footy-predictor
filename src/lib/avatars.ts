import { supabase } from "@/integrations/supabase/client";

/** Avatars live in a private bucket, so we sign the paths for display. */
export async function signAvatarUrls(paths: (string | null | undefined)[]) {
  const unique = Array.from(new Set(paths.filter((p): p is string => !!p)));
  const map = new Map<string, string>();
  if (!unique.length) return map;
  const { data } = await supabase.storage.from("avatars").createSignedUrls(unique, 60 * 60 * 24 * 7);
  data?.forEach((item) => {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  });
  return map;
}

export function initials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
