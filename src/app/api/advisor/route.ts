import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { checkRateLimit, getClientIp, isAllowedOrigin, jsonError } from "@/lib/security";
import { calculateMonthlyEmi, formatINR } from "@/lib/format";
import { CarRow, formatCarDto } from "@/lib/cars";
import { z } from "zod";

const advisorSchema = z.object({
  query: z.string().trim().min(2).max(400),
  maxBudget: z.coerce.number().int().min(0).max(100000000).optional(),
  fuelType: z.string().trim().max(30).optional(),
});

/**
 * Pulls a rupee budget out of free text: "under 8 lakh", "7.5 lac", "10l", "1 crore".
 * The old pattern accepted a bare "l" anywhere, so "1.5 litre diesel under 20 lakh" was read
 * as a budget of 1.5 lakh. Now the unit must end at a word boundary, and a bare "l" only
 * counts as lakh for values of 3 or more (so engine sizes such as "1.2 L" are ignored).
 */
function parseBudgetFromText(text: string): number {
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|l)\b/gi)) {
    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    if (unit === "l" && value < 3) continue;
    const multiplier = unit.startsWith("c") ? 10_000_000 : 100_000;
    return Math.round(value * multiplier);
  }
  return 0;
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`advisor:${ip}`, 20, 10 * 60 * 1000);
  if (!rate.ok) return jsonError("Rate limit exceeded for AI Advisor", 429);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const parsed = advisorSchema.safeParse(raw);
  if (!parsed.success) return jsonError("Please enter a car preference or budget query", 400);

  const db = getDb();
  const flag = db
    .prepare("SELECT enabled FROM feature_flags WHERE key = 'enable_ai_car_advisor'")
    .get() as { enabled: number } | undefined;
  if (flag && flag.enabled === 0) {
    return jsonError("AI Car Advisor is currently disabled by administrator.", 403);
  }

  const rows = db
    .prepare(
      `SELECT c.*, cat.name AS category_name
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       WHERE c.status = 'published'`
    )
    .all() as unknown as CarRow[];

  const qLower = parsed.data.query.toLowerCase();
  const parsedBudget = parsed.data.maxBudget || parseBudgetFromText(qLower);

  const scored = rows
    .map((r) => {
      const effectivePrice = r.discounted_price || r.fixed_price;
      let score = 0;
      const text = `${r.brand} ${r.model} ${r.variant} ${r.fuel_type} ${r.transmission} ${r.body_type} ${r.exterior_color}`.toLowerCase();
      for (const word of qLower.split(/\s+/)) {
        if (word.length >= 2 && text.includes(word)) score += 25;
      }
      if (parsedBudget > 0) {
        if (effectivePrice <= parsedBudget) score += 30;
        else if (effectivePrice <= parsedBudget * 1.15) score += 10;
        else score -= 20;
      }
      if (parsed.data.fuelType && r.fuel_type.toLowerCase() === parsed.data.fuelType.toLowerCase()) {
        score += 20;
      }
      if (r.is_featured) score += 5;
      return { row: r, score, effectivePrice };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const recommended = scored.map((s) => ({
    ...formatCarDto(s.row),
    estimatedEmi: calculateMonthlyEmi(s.effectivePrice),
  }));

  // Optional external Unsloth/vLLM/OpenAI-compatible server inference (keys ONLY on server!)
  const llmUrl = process.env.LLM_API_URL?.trim();
  let summary = "";
  let engine = "Mahaveer Deterministic Inventory Scorer";

  if (llmUrl) {
    try {
      const topContext = recommended
        .map(
          (c) =>
            `${c.manufacturingYear} ${c.brand} ${c.model} ${c.variant} (${c.fuelType}, ${c.transmission}, ${c.kmDriven} km, Offer ${formatINR(c.discountedPrice || c.fixedPrice)})`
        )
        .join("; ");

      const llmRes = await fetch(llmUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.LLM_API_KEY
            ? { Authorization: `Bearer ${process.env.LLM_API_KEY}` }
            : {}),
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL || "unsloth/Qwen2.5-7B-Instruct-bnb-4bit",
          messages: [
            {
              role: "system",
              content:
                "You are the M/S Mahaveer Motors Bhubaneswar car specialist. Recommend cars concisely in 2-3 sentences based only on provided inventory.",
            },
            {
              role: "user",
              content: `Customer request: ${parsed.data.query}. Matching showroom cars: ${topContext}`,
            },
          ],
          max_tokens: 160,
          temperature: 0.3,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (llmRes.ok) {
        const json = (await llmRes.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const aiText = json.choices?.[0]?.message?.content?.trim();
        if (aiText) {
          summary = aiText;
          engine = `Unsloth/OpenAI Compatible (${process.env.LLM_MODEL || "LLM"})`;
        }
      }
    } catch {
      // Fallback gracefully to deterministic advisor summary
    }
  }

  if (!summary) {
    if (recommended.length > 0) {
      const top = recommended[0];
      const topPrice = top.discountedPrice || top.fixedPrice;
      summary = `Based on your search${parsedBudget ? ` around ${formatINR(parsedBudget)}` : ""}, we recommend the ${top.manufacturingYear} ${top.brand} ${top.model} ${top.variant} (${top.fuelType}, ${top.transmission}, ${top.kmDriven.toLocaleString("en-IN")} km) at ${formatINR(topPrice)} with estimated Re-Finance EMI from ${formatINR(top.estimatedEmi)}/mo at our Pandara, Bhubaneswar showroom.`;
    } else {
      summary =
        "No exact match found right now. Contact Proprietor Jilu Prusty on WhatsApp (7751899701) for fresh arrivals at Pandara, Bhubaneswar.";
    }
  }

  return NextResponse.json({ summary, engine, recommendations: recommended });
}
