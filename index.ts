import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const categories = ["menu_tidak_layak", "sanitasi_sppg", "dugaan_keracunan", "distribusi", "pemenuhan_gizi", "lainnya"] as const;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { narrative } = await req.json();
    if (typeof narrative !== "string" || narrative.trim().length < 20 || narrative.length > 5000) {
      return json({ error: "Kronologi harus berisi 20–5000 karakter." }, 400);
    }
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) return json({ error: "OPENAI_API_KEY belum diatur pada Supabase Functions Secrets." }, 503);
    const model = Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini";
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model, temperature: 0,
        messages: [
          { role: "system", content: `Tugasmu hanya mengusulkan kategori administratif untuk laporan masyarakat tentang Program Makan Bergizi Gratis. Jangan menilai kebenaran laporan, jangan menyimpulkan adanya pelanggaran, dan jangan membuat diagnosis medis. Pilih kategori paling sesuai; jika tidak jelas pilih lainnya. Kategori sah: ${categories.join(", ")}. Berikan alasan singkat dalam bahasa Indonesia dan confidence 0 sampai 1.` },
          { role: "user", content: narrative.trim() }
        ],
        response_format: { type: "json_schema", json_schema: {
          name: "mbg_report_category", strict: true,
          schema: { type: "object", properties: {
            category: { type: "string", enum: categories },
            confidence: { type: "number", minimum: 0, maximum: 1 },
            reason: { type: "string" }
          }, required: ["category", "confidence", "reason"], additionalProperties: false }
        } }
      })
    });
    if (!response.ok) { console.error("OpenAI API error:", response.status, await response.text()); return json({ error: "Layanan kategorisasi AI sedang tidak tersedia." }, 502); }
    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content;
    if (!content) return json({ error: "AI tidak memberikan hasil kategorisasi." }, 502);
    const parsed = JSON.parse(content);
    if (!categories.includes(parsed.category)) return json({ error: "Kategori AI tidak dikenali." }, 502);
    return json({ category: parsed.category, confidence: parsed.confidence, reason: parsed.reason });
  } catch (error) {
    console.error(error);
    return json({ error: "Terjadi kesalahan saat mengategorikan laporan." }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
