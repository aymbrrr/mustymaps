/**
 * Database types — GENERATED. Do not hand-edit.
 *
 * This file was previously maintained by hand and drifted from the schema
 * (it still described profiles before migration 003). Regenerate instead:
 *
 *   npx supabase gen types typescript --linked --schema public \
 *     > packages/frontend/src/types/supabase.ts
 *
 * Run it from the repo root — the CLI looks for the supabase/ folder.
 *
 * Note that view columns all come back nullable: Postgres cannot prove
 * non-nullability through a join, so `spot_cards` is typed loosely here.
 * src/data/mappers.ts declares the precise row shape and does the coercion.
 */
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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      check_ins: {
        Row: {
          busyness: number
          created_at: string
          free_food: boolean
          id: string
          is_flagged: boolean
          location_id: string
          note: string | null
          open_seats: string | null
          user_id: string
          wait_minutes: number | null
        }
        Insert: {
          busyness: number
          created_at?: string
          free_food?: boolean
          id?: string
          is_flagged?: boolean
          location_id: string
          note?: string | null
          open_seats?: string | null
          user_id: string
          wait_minutes?: number | null
        }
        Update: {
          busyness?: number
          created_at?: string
          free_food?: boolean
          id?: string
          is_flagged?: boolean
          location_id?: string
          note?: string | null
          open_seats?: string | null
          user_id?: string
          wait_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_hourly_busy"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "reports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_live_status"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "reports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_rating_summary"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "reports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          location_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_hourly_busy"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "favorites_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_live_status"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "favorites_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_rating_summary"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "favorites_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_cards"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "favorites_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          followee_id: string
          follower_id: string
        }
        Insert: {
          created_at?: string
          followee_id: string
          follower_id: string
        }
        Update: {
          created_at?: string
          followee_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "profile_cards"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profile_cards"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          area: string | null
          building: string | null
          category: string
          created_at: string | null
          hours: Json | null
          hours_label: string | null
          id: string
          lat: number
          lng: number
          name: string
          short_name: string | null
          slug: string
          spot_type: string | null
          updated_at: string | null
        }
        Insert: {
          area?: string | null
          building?: string | null
          category: string
          created_at?: string | null
          hours?: Json | null
          hours_label?: string | null
          id?: string
          lat: number
          lng: number
          name: string
          short_name?: string | null
          slug: string
          spot_type?: string | null
          updated_at?: string | null
        }
        Update: {
          area?: string | null
          building?: string | null
          category?: string
          created_at?: string | null
          hours?: Json | null
          hours_label?: string | null
          id?: string
          lat?: number
          lng?: number
          name?: string
          short_name?: string | null
          slug?: string
          spot_type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          location_id: string | null
          message: string
          profile_id: string
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          location_id?: string | null
          message: string
          profile_id: string
          title: string
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          location_id?: string | null
          message?: string
          profile_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_hourly_busy"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "notifications_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_live_status"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "notifications_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_rating_summary"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "notifications_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_cards"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bio: string | null
          created_at: string | null
          display_name: string
          email: string
          id: string
          major_year: string | null
          user_id: string
          username: string
        }
        Insert: {
          bio?: string | null
          created_at?: string | null
          display_name: string
          email: string
          id?: string
          major_year?: string | null
          user_id: string
          username: string
        }
        Update: {
          bio?: string | null
          created_at?: string | null
          display_name?: string
          email?: string
          id?: string
          major_year?: string | null
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      ratings: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_flagged: boolean
          location_id: string
          profile_id: string
          stars: number
          sub_scores: number[] | null
          tags: string[]
          updated_at: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_flagged?: boolean
          location_id: string
          profile_id: string
          stars: number
          sub_scores?: number[] | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_flagged?: boolean
          location_id?: string
          profile_id?: string
          stars?: number
          sub_scores?: number[] | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ratings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_hourly_busy"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "ratings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_live_status"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "ratings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "location_rating_summary"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "ratings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_cards"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "ratings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      location_hourly_busy: {
        Row: {
          hourly_busy: number[] | null
          hourly_samples: number[] | null
          location_id: string | null
        }
        Relationships: []
      }
      location_live_status: {
        Row: {
          area: string | null
          busyness: number | null
          category: string | null
          check_in_count: number | null
          free_food: boolean | null
          hours: Json | null
          hours_label: string | null
          last_check_in_at: string | null
          lat: number | null
          lng: number | null
          location_id: string | null
          name: string | null
          occupancy: number | null
          open_seats: string | null
          short_name: string | null
          slug: string | null
          spot_type: string | null
          wait_minutes: number | null
        }
        Relationships: []
      }
      location_rating_summary: {
        Row: {
          location_id: string | null
          rating: number | null
          rating_count: number | null
          sub_scores: number[] | null
          tags: string[] | null
        }
        Relationships: []
      }
      profile_cards: {
        Row: {
          avg_given: number | null
          bio: string | null
          display_name: string | null
          followers: number | null
          food_pct: number | null
          major_year: string | null
          profile_id: string | null
          rating_count: number | null
          rating_distribution: number[] | null
          username: string | null
        }
        Relationships: []
      }
      spot_cards: {
        Row: {
          area: string | null
          check_in_count: number | null
          hourly_busy: number[] | null
          hourly_samples: number[] | null
          hours_label: string | null
          id: string | null
          lat: number | null
          lng: number | null
          name: string | null
          occupancy: number | null
          rating: number | null
          rating_count: number | null
          short_name: string | null
          spot_type: string | null
          sub_scores: number[] | null
          tags: string[] | null
        }
        Relationships: []
      }
    }
    Functions: {
      report_cooldown: { Args: never; Returns: string }
      status_window: { Args: never; Returns: string }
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
