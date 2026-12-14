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
      crm_ajustes: {
        Row: {
          datos: Json
          id: number
          updated_at: string
        }
        Insert: {
          datos?: Json
          id?: number
          updated_at?: string
        }
        Update: {
          datos?: Json
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      crm_busquedas: {
        Row: {
          agregados: number
          busqueda: string
          call_id: string | null
          costo_usd: number
          created_at: string
          encontrados: number
          id: string
          repetidos: number
          servido_por: string | null
        }
        Insert: {
          agregados?: number
          busqueda: string
          call_id?: string | null
          costo_usd?: number
          created_at?: string
          encontrados?: number
          id?: string
          repetidos?: number
          servido_por?: string | null
        }
        Update: {
          agregados?: number
          busqueda?: string
          call_id?: string | null
          costo_usd?: number
          created_at?: string
          encontrados?: number
          id?: string
          repetidos?: number
          servido_por?: string | null
        }
        Relationships: []
      }
      crm_leads: {
        Row: {
          busqueda: string | null
          categoria: string | null
          cerrado_at: string | null
          ciudad: string | null
          contactado_at: string | null
          created_at: string
          direccion: string | null
          email: string | null
          etapa: string
          id: string
          maps: string | null
          nombre: string
          notas: string
          pais: string | null
          place_id: string | null
          prioridad: number
          rating: number | null
          resenas: number | null
          seguimiento_at: string | null
          telefono: string | null
          tipo_tel: string | null
          updated_at: string
          venta: number | null
          wa: string | null
          web: string | null
        }
        Insert: {
          busqueda?: string | null
          categoria?: string | null
          cerrado_at?: string | null
          ciudad?: string | null
          contactado_at?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          etapa?: string
          id?: string
          maps?: string | null
          nombre: string
          notas?: string
          pais?: string | null
          place_id?: string | null
          prioridad?: number
          rating?: number | null
          resenas?: number | null
          seguimiento_at?: string | null
          telefono?: string | null
          tipo_tel?: string | null
          updated_at?: string
          venta?: number | null
          wa?: string | null
          web?: string | null
        }
        Update: {
          busqueda?: string | null
          categoria?: string | null
          cerrado_at?: string | null
          ciudad?: string | null
          contactado_at?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          etapa?: string
          id?: string
          maps?: string | null
          nombre?: string
          notas?: string
          pais?: string | null
          place_id?: string | null
          prioridad?: number
          rating?: number | null
          resenas?: number | null
          seguimiento_at?: string | null
          telefono?: string | null
          tipo_tel?: string | null
          updated_at?: string
          venta?: number | null
          wa?: string | null
          web?: string | null
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_endpoint: string | null
          last_used_at: string | null
          name: string
          rate_limit_per_minute: number
          rejected_count: number
          request_count: number
          revoked_at: string | null
          window_count: number
          window_start: string | null
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_endpoint?: string | null
          last_used_at?: string | null
          name: string
          rate_limit_per_minute?: number
          rejected_count?: number
          request_count?: number
          revoked_at?: string | null
          window_count?: number
          window_start?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_endpoint?: string | null
          last_used_at?: string | null
          name?: string
          rate_limit_per_minute?: number
          rejected_count?: number
          request_count?: number
          revoked_at?: string | null
          window_count?: number
          window_start?: string | null
        }
        Relationships: []
      }
      api_request_logs: {
        Row: {
          api_key_id: string | null
          created_at: string
          duration_ms: number | null
          endpoint: string
          id: number
          ip: string | null
          method: string
          query: string | null
          status: number
          user_agent: string | null
        }
        Insert: {
          api_key_id?: string | null
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          id?: never
          ip?: string | null
          method?: string
          query?: string | null
          status: number
          user_agent?: string | null
        }
        Update: {
          api_key_id?: string | null
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          id?: never
          ip?: string | null
          method?: string
          query?: string | null
          status?: number
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_request_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      cargas_clientes_mora: {
        Row: {
          archivo: string
          created_at: string
          filas_insertadas: number
          filas_recibidas: number
          id: number
          total_clientes: number
          total_saldo: number
          usuario_id: string | null
        }
        Insert: {
          archivo: string
          created_at?: string
          filas_insertadas?: number
          filas_recibidas?: number
          id?: number
          total_clientes?: number
          total_saldo?: number
          usuario_id?: string | null
        }
        Update: {
          archivo?: string
          created_at?: string
          filas_insertadas?: number
          filas_recibidas?: number
          id?: number
          total_clientes?: number
          total_saldo?: number
          usuario_id?: string | null
        }
        Relationships: []
      }
      clientes_mora: {
        Row: {
          carga_id: number | null
          created_at: string
          cuota: string
          dias_mora: number
          documento: string
          fecha: string | null
          id: number
          nombre: string
          referencia: string | null
          saldo: number
          t: string
          tercero: string
          tr: string
          updated_at: string
          valor: number
          vence: string | null
          vendedor: string
        }
        Insert: {
          carga_id?: number | null
          created_at?: string
          cuota?: string
          dias_mora?: number
          documento?: string
          fecha?: string | null
          id?: number
          nombre?: string
          referencia?: string | null
          saldo?: number
          t?: string
          tercero?: string
          tr?: string
          updated_at?: string
          valor?: number
          vence?: string | null
          vendedor?: string
        }
        Update: {
          carga_id?: number | null
          created_at?: string
          cuota?: string
          dias_mora?: number
          documento?: string
          fecha?: string | null
          id?: number
          nombre?: string
          referencia?: string | null
          saldo?: number
          t?: string
          tercero?: string
          tr?: string
          updated_at?: string
          valor?: number
          vence?: string | null
          vendedor?: string
        }
        Relationships: []
      }
      inventory: {
        Row: {
          bodega: string
          cod_color: string
          color: string
          created_at: string
          descripcion: string
          id: string
          image_url: string
          precio_usd: number | null
          pvm: number
          pvp: number
          pvp_usd: number | null
          referencia: string
          saldo: number
          sku: string
          talla: string
          talla_lote: string
        }
        Insert: {
          bodega?: string
          cod_color?: string
          color?: string
          created_at?: string
          descripcion?: string
          id?: string
          image_url?: string
          precio_usd?: number | null
          pvm?: number
          pvp?: number
          pvp_usd?: number | null
          referencia: string
          saldo?: number
          sku?: string
          talla?: string
          talla_lote?: string
        }
        Update: {
          bodega?: string
          cod_color?: string
          color?: string
          created_at?: string
          descripcion?: string
          id?: string
          image_url?: string
          precio_usd?: number | null
          pvm?: number
          pvp?: number
          pvp_usd?: number | null
          referencia?: string
          saldo?: number
          sku?: string
          talla?: string
          talla_lote?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          cantidad: number
          cod_color: string
          color: string
          created_at: string
          descripcion: string
          id: string
          order_id: string
          pvm: number
          referencia: string
          sku: string
          talla: string
        }
        Insert: {
          cantidad?: number
          cod_color?: string
          color?: string
          created_at?: string
          descripcion?: string
          id?: string
          order_id: string
          pvm?: number
          referencia: string
          sku: string
          talla?: string
        }
        Update: {
          cantidad?: number
          cod_color?: string
          color?: string
          created_at?: string
          descripcion?: string
          id?: string
          order_id?: string
          pvm?: number
          referencia?: string
          sku?: string
          talla?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_name: string
          id: string
          total_amount: number
        }
        Insert: {
          created_at?: string
          customer_name: string
          id?: string
          total_amount?: number
        }
        Update: {
          created_at?: string
          customer_name?: string
          id?: string
          total_amount?: number
        }
        Relationships: []
      }
      production_buffers: {
        Row: {
          buffer_size: number
          referencia: string
          updated_at: string
        }
        Insert: {
          buffer_size?: number
          referencia: string
          updated_at?: string
        }
        Update: {
          buffer_size?: number
          referencia?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      cargas_cartera_mora: {
        Row: {
          archivo: string | null
          created_at: string | null
          filas_insertadas: number | null
          filas_recibidas: number | null
          id: number | null
          total_clientes: number | null
          total_saldo: number | null
          usuario_id: string | null
        }
        Insert: {
          archivo?: string | null
          created_at?: string | null
          filas_insertadas?: number | null
          filas_recibidas?: number | null
          id?: number | null
          total_clientes?: number | null
          total_saldo?: number | null
          usuario_id?: string | null
        }
        Update: {
          archivo?: string | null
          created_at?: string | null
          filas_insertadas?: number | null
          filas_recibidas?: number | null
          id?: number | null
          total_clientes?: number | null
          total_saldo?: number | null
          usuario_id?: string | null
        }
        Relationships: []
      }
      cartera_clientes_mora: {
        Row: {
          carga_id: number | null
          created_at: string | null
          cuota: string | null
          dias_mora: number | null
          documento: string | null
          fecha: string | null
          id: number | null
          nombre: string | null
          referencia: string | null
          saldo: number | null
          t: string | null
          tercero: string | null
          tr: string | null
          updated_at: string | null
          valor: number | null
          vence: string | null
          vendedor: string | null
        }
        Insert: {
          carga_id?: number | null
          created_at?: string | null
          cuota?: string | null
          dias_mora?: number | null
          documento?: string | null
          fecha?: string | null
          id?: number | null
          nombre?: string | null
          referencia?: string | null
          saldo?: number | null
          t?: string | null
          tercero?: string | null
          tr?: string | null
          updated_at?: string | null
          valor?: number | null
          vence?: string | null
          vendedor?: string | null
        }
        Update: {
          carga_id?: number | null
          created_at?: string | null
          cuota?: string | null
          dias_mora?: number | null
          documento?: string | null
          fecha?: string | null
          id?: number | null
          nombre?: string | null
          referencia?: string | null
          saldo?: number | null
          t?: string | null
          tercero?: string | null
          tr?: string | null
          updated_at?: string | null
          valor?: number | null
          vence?: string | null
          vendedor?: string | null
        }
        Relationships: []
      }
      cartera_mora: {
        Row: {
          carga_id: number | null
          created_at: string | null
          cuota: string | null
          dias_mora: number | null
          documento: string | null
          fecha: string | null
          id: number | null
          nombre: string | null
          referencia: string | null
          saldo: number | null
          t: string | null
          tercero: string | null
          tr: string | null
          updated_at: string | null
          valor: number | null
          vence: string | null
          vendedor: string | null
        }
        Insert: {
          carga_id?: number | null
          created_at?: string | null
          cuota?: string | null
          dias_mora?: number | null
          documento?: string | null
          fecha?: string | null
          id?: number | null
          nombre?: string | null
          referencia?: string | null
          saldo?: number | null
          t?: string | null
          tercero?: string | null
          tr?: string | null
          updated_at?: string | null
          valor?: number | null
          vence?: string | null
          vendedor?: string | null
        }
        Update: {
          carga_id?: number | null
          created_at?: string | null
          cuota?: string | null
          dias_mora?: number | null
          documento?: string | null
          fecha?: string | null
          id?: number | null
          nombre?: string | null
          referencia?: string | null
          saldo?: number | null
          t?: string | null
          tercero?: string | null
          tr?: string | null
          updated_at?: string | null
          valor?: number | null
          vence?: string | null
          vendedor?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      api_consume_key: {
        Args: { p_endpoint: string; p_key_hash: string }
        Returns: {
          allowed: boolean
          key_id: string
          key_name: string
          rate_limit: number
          reason: string
          remaining: number
          retry_after: number
        }[]
      }
      api_inventory_stats: { Args: never; Returns: Json }
      api_list_references: {
        Args: {
          p_bodega?: string
          p_code?: string
          p_color?: string
          p_con_stock?: boolean
          p_desde?: string
          p_limit?: number
          p_offset?: number
          p_talla?: string
          p_words?: string[]
        }
        Returns: Json
      }
      api_norm: { Args: { t: string }; Returns: string }
      ingest_clientes_mora: {
        Args: { payload: Json }
        Returns: {
          insertadas: number
          recibidas: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
