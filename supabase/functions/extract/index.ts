// Edge Function: extract
// بياخد صورة فاتورة / PDF / نص (من الكلام) / لينك، ويرجّع بيانات منظمة (JSON) عشان التطبيق يملأ الفورم.
// محتاج secret اسمه ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets).
import Anthropic from "npm:@anthropic-ai/sdk@1.17.0";
import { jsonSchemaOutputFormat } from "npm:@anthropic-ai/sdk@1.17.0/helpers/json-schema";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const CATS = ["filament", "parts", "tools", "equipment", "electricity", "shipping", "packaging", "software", "other"];
const PAYS = ["cash", "card", "instapay", "wallet", "bank", "credit", "unknown"];
const MATS = ["PLA", "PLA Matte", "PLA Silk", "PLA+", "PETG", "ABS", "ASA", "TPU", "PLA-CF", "PETG-CF", "other"];
const STATS = ["sold", "in_progress", "personal", "failed"];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "confidence", "summary", "expense", "filament_items", "job"],
  properties: {
    kind: { type: "string", enum: ["expense", "job", "unknown"], description: "expense = a purchase/invoice/bill; job = a print job or a sale of a printed item" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    summary: { type: "string", description: "One short line in the user's language describing what was understood" },
    expense: {
      type: "object",
      additionalProperties: false,
      required: ["date", "vendor", "invoice_no", "total", "currency", "category", "payment", "notes"],
      properties: {
        date: { type: "string", description: "YYYY-MM-DD, empty string if unknown" },
        vendor: { type: "string" },
        invoice_no: { type: "string" },
        total: { type: "number", description: "Final amount paid including tax/shipping; 0 if unknown" },
        currency: { type: "string", description: "ISO code like EGP, USD; empty if unknown" },
        category: { type: "string", enum: CATS },
        payment: { type: "string", enum: PAYS },
        notes: { type: "string", description: "Short list of purchased items, in the document's language" },
      },
    },
    filament_items: {
      type: "array",
      description: "Only filament spools found in the purchase; empty if none",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["brand", "material", "color_name", "color_hex", "weight_g", "qty", "unit_price"],
        properties: {
          brand: { type: "string" },
          material: { type: "string", enum: MATS },
          color_name: { type: "string" },
          color_hex: { type: "string", description: "Best guess #RRGGBB for the filament color" },
          weight_g: { type: "number", description: "Net filament weight per spool in grams, usually 1000" },
          qty: { type: "integer" },
          unit_price: { type: "number", description: "Price per spool; 0 if unknown" },
        },
      },
    },
    job: {
      type: "object",
      additionalProperties: false,
      required: ["name", "client", "grams", "hours", "sale", "status", "material_hint", "color_hint"],
      properties: {
        name: { type: "string" },
        client: { type: "string" },
        grams: { type: "number" },
        hours: { type: "number", description: "Print time in decimal hours" },
        sale: { type: "number", description: "Selling price; 0 if not sold or unknown" },
        status: { type: "string", enum: STATS },
        material_hint: { type: "string" },
        color_hint: { type: "string" },
      },
    },
  },
} as const;

const SYSTEM = `You read documents and notes from a small 3D-printing workshop in Egypt and turn them into structured records.
Inputs can be a photo of a paper receipt, a PDF invoice, an online order page, or a short spoken/typed note in Egyptian Arabic or English (e.g. "اشتريت بكرتين PLA أسود من أمازون بـ 1800" or "طبعت ميدالية 40 جرام في ساعتين وبعتها بـ 150").
Rules:
- Decide kind: a purchase/bill/invoice -> "expense"; printing something or selling a print -> "job"; otherwise "unknown".
- Arabic numerals (٠١٢٣٤٥٦٧٨٩) are digits. "ج" / "جنيه" / "LE" / "EGP" mean Egyptian pounds. "ألف" = 1000.
- Use the invoice total actually paid. If only line items are given, sum them.
- Relative dates ("امبارح", "yesterday") are relative to TODAY given below. Unknown date -> empty string.
- For filament purchases, list each spool type in filament_items with qty and unit_price; category must be "filament".
- Fill every field; use "" or 0 for unknown values. Never invent a vendor or invoice number that is not shown.
- summary and notes: in Arabic if the input is Arabic, otherwise English.`;

const b64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const IMG = ["image/jpeg", "image/png", "image/gif", "image/webp"];

async function fromUrl(url: string) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("only https links are supported");
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname)) throw new Error("blocked host");
  const r = await fetch(u, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (print-ledger invoice reader)" } });
  if (!r.ok) throw new Error(`link returned ${r.status}`);
  const type = (r.headers.get("content-type") || "").split(";")[0].trim();
  const buf = await r.arrayBuffer();
  if (buf.byteLength > 15 * 1024 * 1024) throw new Error("file too large");
  if (type === "application/pdf") return { kind: "pdf", data: b64(buf) };
  if (IMG.includes(type)) return { kind: "image", type, data: b64(buf) };
  const html = new TextDecoder().decode(buf);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 60000);
  return { kind: "text", data: text };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "missing_key" }, 500);
  let body: { text?: string; url?: string; file?: { type: string; data: string }; today?: string; lang?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  const content: Anthropic.ContentBlockParam[] = [];
  try {
    if (body.file?.data) {
      if (body.file.type === "application/pdf") content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: body.file.data } });
      else if (IMG.includes(body.file.type)) content.push({ type: "image", source: { type: "base64", media_type: body.file.type as "image/jpeg", data: body.file.data } });
      else return json({ error: "unsupported_file" }, 400);
    }
    if (body.url) {
      const got = await fromUrl(body.url);
      if (got.kind === "pdf") content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: got.data } });
      else if (got.kind === "image") content.push({ type: "image", source: { type: "base64", media_type: got.type as "image/jpeg", data: got.data } });
      else content.push({ type: "text", text: `Content of ${body.url}:\n${got.data}` });
    }
  } catch (e) {
    return json({ error: "link_failed", message: String((e as Error).message || e) }, 400);
  }
  const note = (body.text || "").slice(0, 4000);
  content.push({ type: "text", text: `TODAY: ${body.today || new Date().toISOString().slice(0, 10)}\nUser language: ${body.lang === "en" ? "English" : "Arabic"}\n${note ? "User note: " + note : "Extract the record from the attached document."}` });
  if (content.length === 1 && !note) return json({ error: "empty" }, 400);

  const client = new Anthropic({ apiKey: key });
  try {
    const res = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    if (!res.parsed_output) return json({ error: "no_output" }, 502);
    return json({ result: res.parsed_output, usage: res.usage });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad_key" }, 500);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: "ai_error", message: e.message }, 502);
    return json({ error: "server_error", message: String(e) }, 500);
  }
});
