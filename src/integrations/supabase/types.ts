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
  public: {
    Tables: {
      classroom_sessions: {
        Row: {
          code: string
          created_at: string
          ended_at: string | null
          feedback: number[]
          id: string
          joined: number
          mode: string
          participated: number
          source: string
          status: string
          teacher_id: string
          title: string
          total_responses: number
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          ended_at?: string | null
          feedback?: number[]
          id?: string
          joined?: number
          mode?: string
          participated?: number
          source?: string
          status?: string
          teacher_id: string
          title: string
          total_responses?: number
        }
        Update: {
          code?: string
          created_at?: string
          ended_at?: string | null
          feedback?: number[]
          id?: string
          joined?: number
          mode?: string
          participated?: number
          source?: string
          status?: string
          teacher_id?: string
          title?: string
          total_responses?: number
        }
        Relationships: []
      }
      hardware_devices: {
        Row: {
          created_at: string
          credential_hash: string
          device_identifier: string
          enabled: boolean
          id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_hash: string
          device_identifier: string
          enabled?: boolean
          id?: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          credential_hash?: string
          device_identifier?: string
          enabled?: boolean
          id?: string
          teacher_id?: string
        }
        Relationships: []
      }
      hardware_events: {
        Row: {
          choice: number
          created_at: string
          device_id: string
          id: string
          question_id: string | null
          round_id: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          choice: number
          created_at?: string
          device_id: string
          id: string
          question_id?: string | null
          round_id?: string | null
          session_id: string
        }
        Update: {
          choice?: number
          created_at?: string
          device_id?: string
          id?: string
          question_id?: string | null
          round_id?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hardware_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "hardware_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hardware_events_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hardware_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      period_reports: {
        Row: {
          created_at: string
          id: string
          report: NonNullable<Json>
          session_id: string
          teacher_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          report: NonNullable<Json>
          session_id: string
          teacher_id: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          report?: NonNullable<Json>
          session_id?: string
          teacher_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          correct: number
          distribution: number[]
          id: string
          options: string[]
          position: number
          question: string
          revealed_at: string | null
          session_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          correct: number
          distribution?: number[]
          id?: string
          options: string[]
          position: number
          question: string
          revealed_at?: string | null
          session_id: string
          state?: string
        }
        Update: {
          correct?: number
          distribution?: number[]
          id?: string
          options?: string[]
          position?: number
          question?: string
          revealed_at?: string | null
          session_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_responses: {
        Row: {
          choice: number
          id: string
          participant_id: string
          question_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          choice: number
          id?: string
          participant_id: string
          question_id: string
          session_id: string
        }
        Update: {
          choice?: number
          id?: string
          participant_id?: string
          question_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_responses_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "student_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_responses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      student_participants: {
        Row: {
          id: string
          participated: boolean
          session_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          participated?: boolean
          session_id: string
          token_hash: string
        }
        Update: {
          id?: string
          participated?: boolean
          session_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_participants_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      understanding_responses: {
        Row: {
          choice: number
          created_at: string | null
          id: string
          participant_id: string
          round_id: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          choice: number
          created_at?: string | null
          id?: string
          participant_id: string
          round_id?: string | null
          session_id: string
        }
        Update: {
          choice?: number
          created_at?: string | null
          id?: string
          participant_id?: string
          round_id?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "understanding_responses_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "student_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "understanding_responses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "understanding_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "understanding_responses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      understanding_rounds: {
        Row: {
          closes_at: string
          feedback: number[]
          id: string
          participated: number
          position: number
          session_id: string
          started_at: string
          total_responses: number
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          feedback?: number[]
          id?: string
          participated?: number
          position: number
          session_id: string
          started_at?: string
          total_responses?: number
        }
        Update: {
          closes_at?: string
          feedback?: number[]
          id?: string
          participated?: number
          position?: number
          session_id?: string
          started_at?: string
          total_responses?: number
        }
        Relationships: [
          {
            foreignKeyName: "understanding_rounds_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "classroom_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cp_control: {
        Args: { p_action: string; p_payload?: Json; p_session: string }
        Returns: undefined
      }
      cp_device_state: {
        Args: { p_hash: string; p_identifier: string }
        Returns: Json
      }
      cp_hardware_press: {
        Args: {
          p_choice: number
          p_event: string
          p_hash: string
          p_identifier: string
          p_question: string
          p_round: string
          p_session: string
        }
        Returns: Json
      }
      cp_register_hardware: {
        Args: { p_hash: string; p_identifier: string }
        Returns: undefined
      }
      cp_start_hardware: { Args: { p_title: string }; Returns: string }
      cp_student: {
        Args: {
          p_action: string
          p_choice?: number
          p_code: string
          p_hash: string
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
