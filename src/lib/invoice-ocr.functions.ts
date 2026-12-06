import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  file_data_url: z.string().min(32), // data:<mime>;base64,....
  mime: z.string().min(3),
});

export type OCRItem = {
  name: string;
  qty: number;
  cost: number;
  hsn?: string;
  tax_pct?: number;
  mrp?: number;
  barcode?: string;
};

export type InvoiceOCRResult = {
  supplier?: string;
  supplier_phone?: string;
  supplier_address?: string;
  supplier_gstin?: string;
  invoice_no?: string;
  invoice_date?: string;
  total?: number;
  items: OCRItem[];
  raw?: string;
};

const SYSTEM = `You extract line items from Indian supplier invoices / purchase bills.
The file may be a photo, scan, PDF, or digital invoice in any Indian layout.
Respond ONLY with compact JSON matching this exact schema:
{
  "supplier": string|null,
  "supplier_phone": string|null,
  "supplier_address": string|null,
  "supplier_gstin": string|null,
  "invoice_no": string|null,
  "invoice_date": "YYYY-MM-DD"|null,
  "total": number|null,
  "items": [
    { "name": string, "qty": number, "cost": number, "hsn": string|null, "tax_pct": number|null, "mrp": number|null, "barcode": string|null }
  ]
}
Rules:
- Read supplier name, phone, full address, and GSTIN only when clearly visible. Never infer or invent missing details; use null when unclear.
- "supplier" is the supplier/business name printed on the bill, not the shop receiving the goods.
- "supplier_gstin" is the supplier GSTIN, not the customer's GSTIN.
- "cost" is the PER-PIECE purchase rate excluding scheme discounts. If the invoice shows only a line total, compute cost = line_total / qty (round to 2 decimals). If free/scheme quantity is shown, add it to qty before dividing.
- If qty is written as cases/boxes with a pack size (e.g. "2 CTN x 12"), set qty to the total pieces (24) and divide accordingly.
- "hsn" is the HSN/SAC code column, digits only.
- "tax_pct" is the total GST rate for that line: if CGST% and SGST% appear separately, add them together (e.g. 2.5 + 2.5 = 5). If only IGST% appears, use it. If no tax column, use 0.
- "mrp" is the printed MRP / retail price column, per piece — never the purchase rate.
- "barcode" only when an EAN/UPC style 8–13 digit product code is printed on the row.
- Ignore discount, taxable value, CGST/SGST/IGST subtotal rows and freight/round-off rows — only real product rows go in items.
- Prefer the product/description column for "name". Strip HSN codes, pack codes and tax words from name.
- If a field is missing, use null.
- Never wrap output in markdown, never explain.`;

const INVOICE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    supplier: { type: ["string", "null"] },
    supplier_phone: { type: ["string", "null"] },
    supplier_address: { type: ["string", "null"] },
    supplier_gstin: { type: ["string", "null"] },
    invoice_no: { type: ["string", "null"] },
    invoice_date: { type: ["string", "null"] },
    total: { type: ["number", "null"] },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          qty: { type: "number" },
          cost: { type: "number" },
          hsn: { type: ["string", "null"] },
          tax_pct: { type: ["number", "null"] },
          mrp: { type: ["number", "null"] },
          barcode: { type: ["string", "null"] },
        },
        required: ["name", "qty", "cost", "hsn", "tax_pct", "mrp", "barcode"],
      },
    },
  },
  required: ["supplier", "supplier_phone", "supplier_address", "supplier_gstin", "invoice_no", "invoice_date", "total", "items"],
} as const;


export const extractInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }): Promise<InvoiceOCRResult> => {
    const isPdf = data.mime === "application/pdf";
    const userContent = [
      { type: "text", text: "Extract the invoice as JSON per the schema." },
    ];
    if (isPdf) {
      userContent.push({
        type: "file",
        file: { filename: "invoice.pdf", file_data: data.file_data_url },
      });
    } else {
      userContent.push({
        type: "image_url",
        image_url: { url: data.file_data_url },
      });
    }

    let raw = "";
    try {
      const stream = await streamChatCompletion({
        model: "openai/gpt-6-astra",
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userContent },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "supplier_invoice", strict: true, schema: INVOICE_SCHEMA },
        },
      });
      for await (const event of stream) {
        if (!("choices" in event)) continue;
        for (const choice of event.choices) {
          if (typeof choice.delta.content === "string") raw += choice.delta.content;
        }
      }
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Invoice OCR gateway error", { code: error.code, httpStatus: error.httpStatus, outcome: error.outcome });
        throw new Error("Invoice reading failed. Please review the bill details and try again.");
      }
      throw error;
    }

    if (!raw.trim()) throw new Error("No invoice details were read. Please review the bill manually.");
    let parsed: Record<string, unknown> = {};
    try { parsed = JSON.parse(raw); } catch { parsed = {}; }

    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const cleanItems: OCRItem[] = items
      .map((it: Record<string, unknown>) => ({
        name: String(it.name ?? "").trim(),
        qty: Number(it.qty ?? 0),
        cost: Number(it.cost ?? 0),
        hsn: it.hsn ? String(it.hsn) : undefined,
        tax_pct: it.tax_pct != null ? Number(it.tax_pct) : undefined,
        mrp: it.mrp != null ? Number(it.mrp) : undefined,
        barcode: it.barcode ? String(it.barcode) : undefined,
      }))
      .filter((it: OCRItem) => it.name && it.qty > 0);

    return {
      supplier: parsed.supplier ? String(parsed.supplier) : undefined,
      supplier_phone: parsed.supplier_phone ? String(parsed.supplier_phone) : undefined,
      supplier_address: parsed.supplier_address ? String(parsed.supplier_address) : undefined,
      supplier_gstin: parsed.supplier_gstin ? String(parsed.supplier_gstin) : undefined,
      invoice_no: parsed.invoice_no ? String(parsed.invoice_no) : undefined,
      invoice_date: parsed.invoice_date ? String(parsed.invoice_date) : undefined,
      total: parsed.total != null ? Number(parsed.total) : undefined,
      items: cleanItems,
    };
  });
