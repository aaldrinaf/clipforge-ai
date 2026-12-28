
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "clips": {
                  Row: {
                    "created_at": string,"description": string,"end_ms": number,"hashtags": (string)[],"hook": string,"id": string,"idx": number,"project_id": string,"rationale": string,"start_ms": number,"suggested_by": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"end_ms": number,"hashtags"?: (string)[],"hook"?: string,"id"?: string,"idx": number,"project_id": string,"rationale"?: string,"start_ms": number,"suggested_by": string,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"end_ms"?: number,"hashtags"?: (string)[],"hook"?: string,"id"?: string,"idx"?: number,"project_id"?: string,"rationale"?: string,"start_ms"?: number,"suggested_by"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clips_project_id_user_id_fkey"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"credit_balances": {
                  Row: {
                    "balance": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "balance"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_balances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_transactions": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"idempotency_key": string,"job_id": string | null,"kind": Database["public"]['Enums']["credit_kind"],"reason": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"idempotency_key": string,"job_id"?: string | null,"kind": Database["public"]['Enums']["credit_kind"],"reason": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"job_id"?: string | null,"kind"?: Database["public"]['Enums']["credit_kind"],"reason"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exports": {
                  Row: {
                    "clip_id": string,"completed_at": string | null,"created_at": string,"duration_ms": number | null,"height": number | null,"id": string,"job_id": string,"settings": NonNullable<Json>,"size_bytes": number | null,"status": Database["public"]['Enums']["export_status"],"storage_path": string | null,"subtitle_path": string | null,"user_id": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clip_id": string,"completed_at"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"job_id": string,"settings": NonNullable<Json>,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["export_status"],"storage_path"?: string | null,"subtitle_path"?: string | null,"user_id": string,"width"?: number | null
                  }
                  Update: {
                    "clip_id"?: string,"completed_at"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"job_id"?: string,"settings"?: NonNullable<Json>,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["export_status"],"storage_path"?: string | null,"subtitle_path"?: string | null,"user_id"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exports_clip_id_user_id_fkey"
      columns: ["clip_id","user_id"]
isOneToOne: false
      referencedRelation: "clips"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "exports_job_id_fkey"
      columns: ["job_id"]
isOneToOne: true
      referencedRelation: "processing_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"processing_jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"error_code": string | null,"error_message": string | null,"finished_at": string | null,"id": string,"idempotency_key": string,"lease_expires_at": string | null,"locked_by": string | null,"max_attempts": number,"progress": number | null,"project_id": string,"run_after": string,"stage": string | null,"started_at": string | null,"status": Database["public"]['Enums']["job_status"],"type": Database["public"]['Enums']["job_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"error_code"?: string | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"idempotency_key": string,"lease_expires_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"progress"?: number | null,"project_id": string,"run_after"?: string,"stage"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["job_status"],"type": Database["public"]['Enums']["job_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"error_code"?: string | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"idempotency_key"?: string,"lease_expires_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"progress"?: number | null,"project_id"?: string,"run_after"?: string,"stage"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["job_status"],"type"?: Database["public"]['Enums']["job_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "processing_jobs_project_id_user_id_fkey"
      columns: ["project_id","user_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id": string,"role"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"projects": {
                  Row: {
                    "created_at": string,"id": string,"status": Database["public"]['Enums']["project_status"],"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"status"?: Database["public"]['Enums']["project_status"],"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"status"?: Database["public"]['Enums']["project_status"],"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"source_videos": {
                  Row: {
                    "audio_codec": string | null,"created_at": string,"duration_ms": number | null,"fps": number | null,"height": number | null,"id": string,"mime_type": string,"original_filename": string,"project_id": string,"size_bytes": number,"storage_path": string,"updated_at": string,"uploaded_at": string | null,"user_id": string,"video_codec": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audio_codec"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"fps"?: number | null,"height"?: number | null,"id"?: string,"mime_type": string,"original_filename": string,"project_id": string,"size_bytes": number,"storage_path": string,"updated_at"?: string,"uploaded_at"?: string | null,"user_id": string,"video_codec"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "audio_codec"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"fps"?: number | null,"height"?: number | null,"id"?: string,"mime_type"?: string,"original_filename"?: string,"project_id"?: string,"size_bytes"?: number,"storage_path"?: string,"updated_at"?: string,"uploaded_at"?: string | null,"user_id"?: string,"video_codec"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_videos_project_id_user_id_fkey"
      columns: ["project_id","user_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "created_at": string,"current_period_end": string | null,"id": string,"plan": string,"provider": string | null,"provider_customer_id": string | null,"provider_subscription_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_period_end"?: string | null,"id"?: string,"plan"?: string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"current_period_end"?: string | null,"id"?: string,"plan"?: string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subtitles": {
                  Row: {
                    "clip_id": string,"cues": NonNullable<Json>,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clip_id": string,"cues": NonNullable<Json>,"id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "clip_id"?: string,"cues"?: NonNullable<Json>,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subtitles_clip_id_user_id_fkey"
      columns: ["clip_id","user_id"]
isOneToOne: true
      referencedRelation: "clips"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"transcript_segments": {
                  Row: {
                    "end_ms": number,"id": string,"idx": number,"start_ms": number,"text": string,"transcript_id": string,"user_id": string,"words": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "end_ms": number,"id"?: string,"idx": number,"start_ms": number,"text": string,"transcript_id": string,"user_id": string,"words"?: NonNullable<Json>
                  }
                  Update: {
                    "end_ms"?: number,"id"?: string,"idx"?: number,"start_ms"?: number,"text"?: string,"transcript_id"?: string,"user_id"?: string,"words"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "transcript_segments_transcript_id_user_id_fkey"
      columns: ["transcript_id","user_id"]
isOneToOne: false
      referencedRelation: "transcripts"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"transcripts": {
                  Row: {
                    "created_at": string,"full_text": string,"id": string,"language": string | null,"model": string,"project_id": string,"provider": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_text": string,"id"?: string,"language"?: string | null,"model": string,"project_id": string,"provider": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"full_text"?: string,"id"?: string,"language"?: string | null,"model"?: string,"project_id"?: string,"provider"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transcripts_project_id_user_id_fkey"
      columns: ["project_id","user_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "apply_credits":
{ Args: { "p_amount": number,"p_job": string,"p_key": string,"p_kind": Database["public"]['Enums']["credit_kind"],"p_reason": string,"p_user": string }; Returns: boolean
                           },
"claim_job":
{ Args: { "p_lease_seconds": number,"p_types": (Database["public"]['Enums']["job_type"])[],"p_worker": string }; Returns: {
              "attempts": number,
"created_at": string,
"error_code": string | null,
"error_message": string | null,
"finished_at": string | null,
"id": string,
"idempotency_key": string,
"lease_expires_at": string | null,
"locked_by": string | null,
"max_attempts": number,
"progress": number | null,
"project_id": string,
"run_after": string,
"stage": string | null,
"started_at": string | null,
"status": Database["public"]['Enums']["job_status"],
"type": Database["public"]['Enums']["job_type"],
"updated_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "processing_jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"complete_probe":
{ Args: { "p_audio_codec": string,"p_duration_ms": number,"p_fps": number,"p_height": number,"p_job": string,"p_video_codec": string,"p_width": number,"p_worker": string }; Returns: undefined
                           },
"complete_render":
{ Args: { "p_duration_ms": number,"p_height": number,"p_job": string,"p_path": string,"p_size_bytes": number,"p_subtitle_path": string,"p_width": number,"p_worker": string }; Returns: undefined
                           },
"complete_suggest":
{ Args: { "p_clips": Json,"p_job": string,"p_suggested_by": string,"p_worker": string }; Returns: undefined
                           },
"complete_transcribe":
{ Args: { "p_job": string,"p_language": string,"p_model": string,"p_provider": string,"p_segments": Json,"p_worker": string }; Returns: undefined
                           },
"create_project":
{ Args: { "p_filename": string,"p_mime": string,"p_size": number,"p_title": string }; Returns: {
              "project_id": string,"storage_path": string
            }[]
                           },
"delete_project":
{ Args: { "p_project": string }; Returns: undefined
                           },
"enqueue_job":
{ Args: { "p_key": string,"p_project": string,"p_type": Database["public"]['Enums']["job_type"],"p_user": string }; Returns: string
                           },
"fail_job":
{ Args: { "p_code": string,"p_job": string,"p_message": string,"p_retryable": boolean,"p_worker": string }; Returns: Database["public"]['Enums']["job_status"]
                           },
"finalize_upload":
{ Args: { "p_project": string }; Returns: undefined
                           },
"finish_job":
{ Args: { "p_job": string,"p_type": Database["public"]['Enums']["job_type"],"p_worker": string }; Returns: {
              "attempts": number,
"created_at": string,
"error_code": string | null,
"error_message": string | null,
"finished_at": string | null,
"id": string,
"idempotency_key": string,
"lease_expires_at": string | null,
"locked_by": string | null,
"max_attempts": number,
"progress": number | null,
"project_id": string,
"run_after": string,
"stage": string | null,
"started_at": string | null,
"status": Database["public"]['Enums']["job_status"],
"type": Database["public"]['Enums']["job_type"],
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "processing_jobs"
        isOneToOne: true
        isSetofReturn: false
      } },
"heartbeat_job":
{ Args: { "p_job": string,"p_lease_seconds": number,"p_progress": number,"p_stage": string,"p_worker": string }; Returns: boolean
                           },
"refund_job":
{ Args: { "p_job": string,"p_user": string }; Returns: undefined
                           },
"request_export":
{ Args: { "p_caption_style": string,"p_clip": string,"p_crop_x": number,"p_layout": string,"p_request_id": string }; Returns: string
                           },
"retry_project":
{ Args: { "p_project": string }; Returns: undefined
                           },
"settle_failed_job":
{ Args: { "p_code": string,"p_job": string,"p_message": string }; Returns: undefined
                           },
"update_clip":
{ Args: { "p_clip": string,"p_cues": Json,"p_description": string,"p_end_ms": number,"p_hashtags": (string)[],"p_hook": string,"p_start_ms": number,"p_title": string }; Returns: undefined
                           }
          }
          Enums: {
            "credit_kind": "grant"|"charge"|"refund","export_status": "queued"|"rendering"|"completed"|"failed","job_status": "queued"|"running"|"succeeded"|"failed","job_type": "probe"|"transcribe"|"suggest"|"render","project_status": "awaiting_upload"|"processing"|"ready"|"failed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "credit_kind": ["grant", "charge", "refund"],"export_status": ["queued", "rendering", "completed", "failed"],"job_status": ["queued", "running", "succeeded", "failed"],"job_type": ["probe", "transcribe", "suggest", "render"],"project_status": ["awaiting_upload", "processing", "ready", "failed"]
          }
        }
} as const
