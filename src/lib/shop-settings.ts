import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ShopSettings = {
  id: number;
  shop_name: string;
  phone: string | null;
  address: string | null;
  gst_number: string | null;
  upi_id: string | null;
  receipt_footer: string | null;
  loyalty_enabled?: boolean;
  loyalty_earn_per?: number;
  loyalty_point_value?: number;
};

export function useShopSettings() {
  return useQuery({
    queryKey: ["shop-settings"],
    queryFn: async (): Promise<ShopSettings | null> => {
      const { data, error } = await supabase.from("shop_settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return (data ?? null) as ShopSettings | null;
    },
    staleTime: 60_000,
  });
}

/** Parse a 13-digit scale label: 20/99 + 5-digit PLU + 5-digit value + check digit. */
export function parseScaleBarcode(code: string): { prefix: string; value: number } | null {
  if (!/^\d{13}$/.test(code) || !(code.startsWith("20") || code.startsWith("99"))) return null;
  const prefix = code.slice(0, 7); // "2" + 6 digits — store full
  const value = Number.parseInt(code.slice(7, 12), 10);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { prefix, value };
}
