export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          area: string
          created_at: string
          details: Json | null
          entity_id: string | null
          id: string
          store_id: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          area: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          id?: string
          store_id?: string | null
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          area?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          id?: string
          store_id?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      app_roles: {
        Row: {
          base_role: string
          created_at: string
          is_system: boolean
          key: string
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_role?: string
          created_at?: string
          is_system?: boolean
          key: string
          label: string
          updated_at?: string
        }
        Update: {
          base_role?: string
          created_at?: string
          is_system?: boolean
          key?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      cash_closings: {
        Row: {
          business_date: string
          cash_collections: number
          cash_expenses: number
          cash_payouts: number
          cash_sales: number
          counted_cash: number
          created_at: string
          created_by: string
          expected_cash: number
          id: string
          notes: string | null
          opening_float: number
          store_id: string
          variance: number
        }
        ComputedFields: never
        Insert: {
          business_date: string
          cash_collections: number
          cash_expenses: number
          cash_payouts?: number
          cash_sales: number
          counted_cash: number
          created_at?: string
          created_by: string
          expected_cash: number
          id?: string
          notes?: string | null
          opening_float: number
          store_id: string
          variance: number
        }
        Update: {
          business_date?: string
          cash_collections?: number
          cash_expenses?: number
          cash_payouts?: number
          cash_sales?: number
          counted_cash?: number
          created_at?: string
          created_by?: string
          expected_cash?: number
          id?: string
          notes?: string | null
          opening_float?: number
          store_id?: string
          variance?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_closings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_drops: {
        Row: {
          amount: number
          business_date: string
          created_at: string
          created_by: string
          destination: string
          id: string
          notes: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          business_date?: string
          created_at?: string
          created_by: string
          destination?: string
          id?: string
          notes?: string | null
          store_id: string
        }
        Update: {
          amount?: number
          business_date?: string
          created_at?: string
          created_by?: string
          destination?: string
          id?: string
          notes?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_drops_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      credit_collections: {
        Row: {
          amount: number
          collected_at: string
          collected_by: string | null
          created_at: string
          customer_key: string
          customer_name: string | null
          customer_phone: string | null
          id: string
          notes: string | null
          payment_mode: string
          sale_id: string | null
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          collected_at?: string
          collected_by?: string | null
          created_at?: string
          customer_key: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          notes?: string | null
          payment_mode?: string
          sale_id?: string | null
          store_id?: string | null
        }
        Update: {
          amount?: number
          collected_at?: string
          collected_by?: string | null
          created_at?: string
          customer_key?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          notes?: string | null
          payment_mode?: string
          sale_id?: string | null
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_collections_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_collections_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          credit_days: number
          credit_limit: number | null
          email: string | null
          id: string
          loyalty_enabled: boolean
          loyalty_points: number
          name: string
          notes: string | null
          phone: string | null
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_days?: number
          credit_limit?: number | null
          email?: string | null
          id?: string
          loyalty_enabled?: boolean
          loyalty_points?: number
          name: string
          notes?: string | null
          phone?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          credit_days?: number
          credit_limit?: number | null
          email?: string | null
          id?: string
          loyalty_enabled?: boolean
          loyalty_points?: number
          name?: string
          notes?: string | null
          phone?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      damaged_products: {
        Row: {
          created_at: string
          created_by: string
          id: string
          loss_value: number
          product_id: string
          qty: number
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          loss_value?: number
          product_id: string
          qty: number
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          loss_value?: number
          product_id?: string
          qty?: number
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "damaged_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          bluetooth_id: string | null
          connection: string
          created_at: string
          created_by: string | null
          id: string
          ip_address: string | null
          is_active: boolean
          is_default: boolean
          kind: string
          name: string
          notes: string | null
          paper_width: number
          port: number | null
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bluetooth_id?: string | null
          connection?: string
          created_at?: string
          created_by?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean
          is_default?: boolean
          kind?: string
          name: string
          notes?: string | null
          paper_width?: number
          port?: number | null
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          bluetooth_id?: string | null
          connection?: string
          created_at?: string
          created_by?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean
          is_default?: boolean
          kind?: string
          name?: string
          notes?: string | null
          paper_width?: number
          port?: number | null
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      email_report_recipients: {
        Row: {
          created_at: string
          daily: boolean
          email: string
          id: string
          is_active: boolean
          monthly: boolean
          updated_at: string
          weekly: boolean
          yearly: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily?: boolean
          email: string
          id?: string
          is_active?: boolean
          monthly?: boolean
          updated_at?: string
          weekly?: boolean
          yearly?: boolean
        }
        Update: {
          created_at?: string
          daily?: boolean
          email?: string
          id?: string
          is_active?: boolean
          monthly?: boolean
          updated_at?: string
          weekly?: boolean
          yearly?: boolean
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payee: string | null
          payment_mode: string
          spent_on: string
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payee?: string | null
          payment_mode?: string
          spent_on?: string
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payee?: string | null
          payment_mode?: string
          spent_on?: string
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      held_bills: {
        Row: {
          bill_discount: number
          cart: NonNullable<Json>
          cashier_id: string
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          id: string
          label: string | null
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          bill_discount?: number
          cart: NonNullable<Json>
          cashier_id: string
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          label?: string | null
          store_id?: string | null
        }
        Update: {
          bill_discount?: number
          cart?: NonNullable<Json>
          cashier_id?: string
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          label?: string | null
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "held_bills_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          kind: string
          note: string | null
          points: number
          sale_id: string | null
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          kind: string
          note?: string | null
          points: number
          sale_id?: string | null
          store_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          kind?: string
          note?: string | null
          points?: number
          sale_id?: string | null
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_returns: {
        Row: {
          created_at: string
          created_by: string
          id: string
          product_id: string
          qty: number
          reason: string | null
          refund_amount: number
          restock: boolean
          sale_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          product_id: string
          qty: number
          reason?: string | null
          refund_amount?: number
          restock?: boolean
          sale_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          product_id?: string
          qty?: number
          reason?: string | null
          refund_amount?: number
          restock?: boolean
          sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_returns_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          avg_cost: number | null
          barcode: string | null
          brand: string | null
          category_id: string | null
          created_at: string
          expiry_date: string | null
          id: string
          image_url: string | null
          is_active: boolean
          last_sold_at: string | null
          margin_pct: number
          max_qty: number
          mfg_date: string | null
          min_qty: number
          mrp: number
          name: string
          net_weight_g: number | null
          price_per_kg: number
          purchase_price: number
          selling_price: number
          sold_by: string
          stock_qty: number
          store_id: string | null
          tax_pct: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_cost?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          created_at?: string
          expiry_date?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          last_sold_at?: string | null
          margin_pct?: number
          max_qty?: number
          mfg_date?: string | null
          min_qty?: number
          mrp?: number
          name: string
          net_weight_g?: number | null
          price_per_kg?: number
          purchase_price?: number
          selling_price?: number
          sold_by?: string
          stock_qty?: number
          store_id?: string | null
          tax_pct?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          avg_cost?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          created_at?: string
          expiry_date?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          last_sold_at?: string | null
          margin_pct?: number
          max_qty?: number
          mfg_date?: string | null
          min_qty?: number
          mrp?: number
          name?: string
          net_weight_g?: number | null
          price_per_kg?: number
          purchase_price?: number
          selling_price?: number
          sold_by?: string
          stock_qty?: number
          store_id?: string | null
          tax_pct?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchase_entries: {
        Row: {
          created_at: string
          created_by: string
          due_date: string | null
          id: string
          invoice_no: string | null
          notes: string | null
          payment_status: string
          purchased_on: string | null
          store_id: string | null
          supplier: string | null
          supplier_discount_amount: number
          supplier_discount_input: number
          supplier_discount_mode: string
          supplier_id: string | null
          tax_total: number
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          due_date?: string | null
          id?: string
          invoice_no?: string | null
          notes?: string | null
          payment_status?: string
          purchased_on?: string | null
          store_id?: string | null
          supplier?: string | null
          supplier_discount_amount?: number
          supplier_discount_input?: number
          supplier_discount_mode?: string
          supplier_id?: string | null
          tax_total?: number
          total?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          due_date?: string | null
          id?: string
          invoice_no?: string | null
          notes?: string | null
          payment_status?: string
          purchased_on?: string | null
          store_id?: string | null
          supplier?: string | null
          supplier_discount_amount?: number
          supplier_discount_input?: number
          supplier_discount_mode?: string
          supplier_id?: string | null
          tax_total?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_entries_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_entries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_items: {
        Row: {
          batch_no: string | null
          billing_name: string | null
          cost: number
          created_at: string
          entry_id: string
          expiry_date: string | null
          hsn: string | null
          id: string
          invoice_discount_allocated: number
          line_total: number
          mrp: number | null
          name: string
          product_id: string | null
          purchase_rate: number | null
          qty: number
          supplier_discount: number
          tax_amount: number
          tax_pct: number
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          billing_name?: string | null
          cost?: number
          created_at?: string
          entry_id: string
          expiry_date?: string | null
          hsn?: string | null
          id?: string
          invoice_discount_allocated?: number
          line_total?: number
          mrp?: number | null
          name: string
          product_id?: string | null
          purchase_rate?: number | null
          qty: number
          supplier_discount?: number
          tax_amount?: number
          tax_pct?: number
        }
        Update: {
          batch_no?: string | null
          billing_name?: string | null
          cost?: number
          created_at?: string
          entry_id?: string
          expiry_date?: string | null
          hsn?: string | null
          id?: string
          invoice_discount_allocated?: number
          line_total?: number
          mrp?: number | null
          name?: string
          product_id?: string | null
          purchase_rate?: number | null
          qty?: number
          supplier_discount?: number
          tax_amount?: number
          tax_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_items_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "purchase_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string
          id: string
          mrp: number
          notes: string | null
          po_id: string
          product_id: string | null
          product_name: string
          qty: number
          unit: string | null
          unit_cost: number
          weight_g: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mrp?: number
          notes?: string | null
          po_id: string
          product_id?: string | null
          product_name: string
          qty?: number
          unit?: string | null
          unit_cost?: number
          weight_g?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          mrp?: number
          notes?: string | null
          po_id?: string
          product_id?: string | null
          product_name?: string
          qty?: number
          unit?: string | null
          unit_cost?: number
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          destination: string | null
          expected_at: string | null
          id: string
          notes: string | null
          order_no: string | null
          printed_at: string | null
          status: string
          store_id: string | null
          supplier_id: string | null
          supplier_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          order_no?: string | null
          printed_at?: string | null
          status?: string
          store_id?: string | null
          supplier_id?: string | null
          supplier_name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          order_no?: string | null
          printed_at?: string | null
          status?: string
          store_id?: string | null
          supplier_id?: string | null
          supplier_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          allowed: boolean
          created_at: string
          id: string
          page: string
          role_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          created_at?: string
          id?: string
          page: string
          role_key: string
          updated_at?: string
        }
        Update: {
          allowed?: boolean
          created_at?: string
          id?: string
          page?: string
          role_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_key_fkey"
            columns: ["role_key"]
            isOneToOne: false
            referencedRelation: "app_roles"
            referencedColumns: ["key"]
          },
        ]
      }
      sale_items: {
        Row: {
          cost_at_sale: number
          created_at: string
          id: string
          line_discount: number
          line_total: number
          name: string
          product_id: string | null
          qty: number
          sale_id: string
          tax_pct: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cost_at_sale?: number
          created_at?: string
          id?: string
          line_discount?: number
          line_total: number
          name: string
          product_id?: string | null
          qty: number
          sale_id: string
          tax_pct?: number
          unit_price: number
        }
        Update: {
          cost_at_sale?: number
          created_at?: string
          id?: string
          line_discount?: number
          line_total?: number
          name?: string
          product_id?: string | null
          qty?: number
          sale_id?: string
          tax_pct?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          amount_card: number
          amount_cash: number
          amount_other: number
          amount_upi: number
          bill_discount: number
          bill_no: string
          cashier_id: string
          change_amount: number
          client_uid: string | null
          created_at: string
          credit_amount: number
          customer_name: string | null
          customer_phone: string | null
          grand_total: number
          id: string
          line_discount: number
          loyalty_discount: number
          notes: string | null
          paid_amount: number
          payment_mode: string
          points_earned: number
          points_redeemed: number
          status: string
          store_id: string | null
          subtotal: number
          tax_total: number
        }
        ComputedFields: never
        Insert: {
          amount_card?: number
          amount_cash?: number
          amount_other?: number
          amount_upi?: number
          bill_discount?: number
          bill_no: string
          cashier_id: string
          change_amount?: number
          client_uid?: string | null
          created_at?: string
          credit_amount?: number
          customer_name?: string | null
          customer_phone?: string | null
          grand_total?: number
          id?: string
          line_discount?: number
          loyalty_discount?: number
          notes?: string | null
          paid_amount?: number
          payment_mode?: string
          points_earned?: number
          points_redeemed?: number
          status?: string
          store_id?: string | null
          subtotal?: number
          tax_total?: number
        }
        Update: {
          amount_card?: number
          amount_cash?: number
          amount_other?: number
          amount_upi?: number
          bill_discount?: number
          bill_no?: string
          cashier_id?: string
          change_amount?: number
          client_uid?: string | null
          created_at?: string
          credit_amount?: number
          customer_name?: string | null
          customer_phone?: string | null
          grand_total?: number
          id?: string
          line_discount?: number
          loyalty_discount?: number
          notes?: string | null
          paid_amount?: number
          payment_mode?: string
          points_earned?: number
          points_redeemed?: number
          status?: string
          store_id?: string | null
          subtotal?: number
          tax_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_documents: {
        Row: {
          created_at: string
          doc_number: string | null
          doc_type: string
          expires_on: string | null
          file_name: string
          file_path: string
          id: string
          issued_on: string | null
          mime_type: string | null
          notes: string | null
          size_bytes: number | null
          store_id: string | null
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_number?: string | null
          doc_type?: string
          expires_on?: string | null
          file_name: string
          file_path: string
          id?: string
          issued_on?: string | null
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          store_id?: string | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          doc_number?: string | null
          doc_type?: string
          expires_on?: string | null
          file_name?: string
          file_path?: string
          id?: string
          issued_on?: string | null
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          store_id?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_documents_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_settings: {
        Row: {
          address: string | null
          created_at: string
          gst_number: string | null
          id: number
          loyalty_earn_per: number
          loyalty_enabled: boolean
          loyalty_point_value: number
          phone: string | null
          receipt_footer: string | null
          shop_name: string
          updated_at: string
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          gst_number?: string | null
          id?: number
          loyalty_earn_per?: number
          loyalty_enabled?: boolean
          loyalty_point_value?: number
          phone?: string | null
          receipt_footer?: string | null
          shop_name?: string
          updated_at?: string
          upi_id?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          gst_number?: string | null
          id?: number
          loyalty_earn_per?: number
          loyalty_enabled?: boolean
          loyalty_point_value?: number
          phone?: string | null
          receipt_footer?: string | null
          shop_name?: string
          updated_at?: string
          upi_id?: string | null
        }
        Relationships: []
      }
      staff_store_scope: {
        Row: {
          all_stores: boolean
          store_ids: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          all_stores?: boolean
          store_ids?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          all_stores?: boolean
          store_ids?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      stock_adjustments: {
        Row: {
          created_at: string
          created_by: string
          delta: number
          id: string
          notes: string | null
          product_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          delta: number
          id?: string
          notes?: string | null
          product_id: string
          reason: string
        }
        Update: {
          created_at?: string
          created_by?: string
          delta?: number
          id?: string
          notes?: string | null
          product_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_adjustments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string | null
          billing_favourite_ids: string[]
          created_at: string
          gst_number: string | null
          id: string
          is_active: boolean
          kind: string
          name: string
          phone: string | null
          updated_at: string
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          billing_favourite_ids?: string[]
          created_at?: string
          gst_number?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          name: string
          phone?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Update: {
          address?: string | null
          billing_favourite_ids?: string[]
          created_at?: string
          gst_number?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          phone?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          gst_number: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          gst_number?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          gst_number?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          role_key: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          role_key?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          role_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_store: {
        Args: { _store: string; _uid: string }
        Returns: boolean
      }
      cleanup_old_sales: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      next_bill_no: { Args: Record<PropertyKey, never>; Returns: string }
      next_po_no: { Args: Record<PropertyKey, never>; Returns: string }
      submit_cash_closing: {
        Args: {
          _counted: number
          _day: string
          _notes?: string
          _opening: number
          _payouts: number
          _store: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "manager"
        | "cashier"
        | "sales_executive"
        | "store_keeper"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "manager",
        "cashier",
        "sales_executive",
        "store_keeper",
      ],
    },
  },
} as const
