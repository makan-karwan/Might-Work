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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      change_log: {
        Row: {
          action: string
          created_at: string
          id: number
          item_id: string | null
          item_title: string
          summary: string
          trip_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: never
          item_id?: string | null
          item_title: string
          summary: string
          trip_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: never
          item_id?: string | null
          item_title?: string
          summary?: string
          trip_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_log_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_log_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      destinations: {
        Row: {
          ascii_name: string | null
          city: string
          country: string
          geonames_id: number | null
          id: number
          image_checked_at: string | null
          image_credit: string | null
          image_source_url: string | null
          image_url: string | null
          population: number | null
          region: string | null
        }
        ComputedFields: never
        Insert: {
          ascii_name?: string | null
          city: string
          country: string
          geonames_id?: number | null
          id?: never
          image_checked_at?: string | null
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          population?: number | null
          region?: string | null
        }
        Update: {
          ascii_name?: string | null
          city?: string
          country?: string
          geonames_id?: number | null
          id?: never
          image_checked_at?: string | null
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          population?: number | null
          region?: string | null
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          description: string
          expense_date: string
          id: string
          paid_by: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string | null
          created_at?: string
          description: string
          expense_date?: string
          id?: string
          paid_by?: string | null
          trip_id: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          description?: string
          expense_date?: string
          id?: string
          paid_by?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          email: string
          id: string
          invited_by: string | null
          sent_at: string
          status: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          email: string
          id?: string
          invited_by?: string | null
          sent_at?: string
          status?: string
          trip_id: string
        }
        Update: {
          accepted_at?: string | null
          email?: string
          id?: string
          invited_by?: string | null
          sent_at?: string
          status?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_items: {
        Row: {
          arrive_at: string | null
          check_out_date: string | null
          created_at: string
          created_by: string | null
          depart_from: string | null
          end_time: string
          id: string
          item_date: string
          kind: string
          location: string | null
          note: string | null
          start_time: string
          title: string
          transport_mode: string | null
          trip_id: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          arrive_at?: string | null
          check_out_date?: string | null
          created_at?: string
          created_by?: string | null
          depart_from?: string | null
          end_time: string
          id?: string
          item_date: string
          kind: string
          location?: string | null
          note?: string | null
          start_time: string
          title: string
          transport_mode?: string | null
          trip_id: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          arrive_at?: string | null
          check_out_date?: string | null
          created_at?: string
          created_by?: string | null
          depart_from?: string | null
          end_time?: string
          id?: string
          item_date?: string
          kind?: string
          location?: string | null
          note?: string | null
          start_time?: string
          title?: string
          transport_mode?: string | null
          trip_id?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
          name: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      trip_members: {
        Row: {
          joined_at: string
          role: string
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          role?: string
          trip_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          role?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_members_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_members_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          created_at: string
          destination_id: number
          end_date: string
          id: string
          organizer_id: string | null
          start_date: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_id: number
          end_date: string
          id?: string
          organizer_id?: string | null
          start_date: string
          title?: string | null
        }
        Update: {
          created_at?: string
          destination_id?: number
          end_date?: string
          id?: string
          organizer_id?: string | null
          start_date?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_destination_id_fkey"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "destinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_destination_id_fkey"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "trip_overview"
            referencedColumns: ["destination_id"]
          },
          {
            foreignKeyName: "trips_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      trip_overview: {
        Row: {
          city: string | null
          country: string | null
          created_at: string | null
          destination_id: number | null
          end_date: string | null
          id: string | null
          image_credit: string | null
          image_source_url: string | null
          image_url: string | null
          item_count: number | null
          member_count: number | null
          organizer_id: string | null
          start_date: string | null
          status: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "trips_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_invitation: { Args: { p_invitation_id: string }; Returns: string }
      create_trip: {
        Args: {
          p_destination_id: number
          p_end_date: string
          p_start_date: string
          p_title?: string
        }
        Returns: string
      }
      delete_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      delete_trip: { Args: { p_trip_id: string }; Returns: undefined }
      health_check: { Args: Record<PropertyKey, never>; Returns: boolean }
      invite_to_trip: {
        Args: { p_email: string; p_trip_id: string }
        Returns: string
      }
      is_trip_member: { Args: { target_trip_id: string }; Returns: boolean }
      is_trip_organizer: { Args: { target_trip_id: string }; Returns: boolean }
      leave_trip: { Args: { p_trip_id: string }; Returns: undefined }
      my_invitations: {
        Args: { p_invitation_id?: string }
        Returns: {
          city: string
          country: string
          end_date: string
          id: string
          invited_by_name: string
          member_count: number
          sent_at: string
          start_date: string
          trip_id: string
        }[]
      }
      search_cities: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          ascii_name: string | null
          city: string
          country: string
          geonames_id: number | null
          id: number
          image_checked_at: string | null
          image_credit: string | null
          image_source_url: string | null
          image_url: string | null
          population: number | null
          region: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "destinations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      shares_trip_with: { Args: { other_user_id: string }; Returns: boolean }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
