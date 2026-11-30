import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../utils/supabase/server";

export const instant = false;
export default async function HomePage() {
  await connection();

  let targetSlug: string | null = process.env.NEXT_PUBLIC_DEFAULT_STORE_SLUG || null;

  if (!targetSlug) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("business_settings")
        .select("slug")
        .limit(1)
        .maybeSingle();
      if (data?.slug) targetSlug = data.slug;
    } catch {
      // ignore if DB not seeded yet
    }
  }

  if (targetSlug) {
    redirect(`/store/${targetSlug}`);
  }

  redirect("/login");
}