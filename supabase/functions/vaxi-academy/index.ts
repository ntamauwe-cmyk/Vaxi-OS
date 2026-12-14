import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const publishableKey = publishableKeys.default;
if (!supabaseUrl || !publishableKey) throw new Error("Supabase public client configuration is unavailable.");

const supabase = createClient(supabaseUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=60, s-maxage=300" },
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "GET") return json({ message: "Method not allowed." }, 405);
  const path = new URL(request.url).pathname.replace(/^.*\/vaxi-academy/, "").replace(/\/+$/, "") || "/";
  try {
    if (path === "/courses") {
      const { data, error } = await supabase.from("courses")
        .select("id,slug,title,summary,level,estimated_minutes,objectives,version")
        .eq("status", "published").is("tenant_id", null).order("title");
      if (error) throw error;
      return json((data ?? []).map((course) => ({
        id: course.id, slug: course.slug, title: course.title, summary: course.summary,
        level: course.level, estimatedMinutes: course.estimated_minutes,
        objectives: course.objectives, version: course.version,
      })));
    }
    if (path === "/learning-paths") {
      const [{ data: paths, error: pathError }, { data: links, error: linkError }, { data: courses, error: courseError }] = await Promise.all([
        supabase.from("learning_paths").select("id,slug,title,summary,level,skill_tags").eq("status", "published").is("tenant_id", null).order("title"),
        supabase.from("learning_path_courses").select("path_id,course_id,position,required").order("position"),
        supabase.from("courses").select("id,slug,title,estimated_minutes").eq("status", "published").is("tenant_id", null),
      ]);
      if (pathError || linkError || courseError) throw pathError ?? linkError ?? courseError;
      const courseById = new Map((courses ?? []).map((course) => [course.id, course]));
      const linksByPath = new Map<string, typeof links>();
      for (const link of links ?? []) linksByPath.set(link.path_id, [...(linksByPath.get(link.path_id) ?? []), link]);
      return json((paths ?? []).map((path) => ({
        id: path.id, slug: path.slug, title: path.title, summary: path.summary,
        level: path.level, skillTags: path.skill_tags,
        courses: (linksByPath.get(path.id) ?? []).flatMap((link) => {
          const course = courseById.get(link.course_id);
          return course ? [{ slug: course.slug, title: course.title, estimatedMinutes: course.estimated_minutes, required: link.required }] : [];
        }),
      })));
    }
    return json({ message: "Academy catalog route not found." }, 404);
  } catch (error) {
    console.error("VAXI Academy catalog query failed", error);
    return json({ message: "The VAXI Academy catalog is temporarily unavailable." }, 503);
  }
});
