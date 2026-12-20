// Edge Function: feed  (verify_jwt = false)
// لينك سري بيطلع بياناتك CSV عشان Google Sheets (=IMPORTDATA) أو Excel (Data → From Web) يسحبوها ويتحدثوا لوحدهم.
// GET /functions/v1/feed?t=<token>&kind=expenses|spools|jobs&lang=ar|en
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const COLS: Record<string, [string, string, string][]> = {
  expenses: [["date", "التاريخ", "Date"], ["vendor", "المورّد", "Vendor"], ["category", "التصنيف", "Category"], ["invNo", "رقم الفاتورة", "Invoice no."], ["pay", "الدفع", "Payment"], ["amount", "المبلغ", "Amount"], ["notes", "التفاصيل", "Details"]],
  spools: [["brand", "الماركة", "Brand"], ["material", "الخامة", "Material"], ["color", "اللون", "Color"], ["totalG", "الوزن جم", "Weight g"], ["remainingG", "المتبقي جم", "Remaining g"], ["price", "السعر", "Price"], ["vendor", "المورّد", "Vendor"], ["date", "تاريخ الشراء", "Purchased"], ["slot", "المكان", "Location"]],
  jobs: [["date", "التاريخ", "Date"], ["name", "الشغلانة", "Job"], ["client", "العميل", "Client"], ["spoolLabel", "الخامة", "Filament"], ["grams", "جم", "Grams"], ["hours", "ساعات", "Hours"], ["cost", "التكلفة", "Cost"], ["sale", "البيع", "Sale"], ["status", "الحالة", "Status"]],
};
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const token = u.searchParams.get("t") || "";
  const kind = u.searchParams.get("kind") || "expenses";
  const en = u.searchParams.get("lang") === "en";
  if (!/^[a-f0-9]{32,64}$/.test(token) || !COLS[kind]) return new Response("bad request", { status: 400 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: tok } = await sb.from("feed_tokens").select("user_id").eq("token", token).maybeSingle();
  if (!tok) return new Response("not found", { status: 404 });
  const { data, error } = await sb.from("items").select("data").eq("user_id", tok.user_id).eq("kind", kind).eq("deleted", false).limit(10000);
  if (error) return new Response("error", { status: 500 });
  const rows = (data || []).map((r) => r.data as Record<string, unknown>).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const cols = COLS[kind];
  const csv = [cols.map((c) => (en ? c[2] : c[1])).join(","), ...rows.map((r) => cols.map((c) => cell(r[c[0]])).join(","))].join("\n");
  return new Response("\ufeff" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
});
