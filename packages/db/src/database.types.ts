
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
            "activities": {
                  Row: {
                    "active": boolean,"category_code": string,"created_at": string,"duration_quality": string,"duration_sec": number | null,"event_end_date": string | null,"event_start_date": string | null,"fee_label": string,"fee_text": string | null,"homepage_url": string | null,"id": string,"local_end_time": string | null,"local_start_time": string | null,"organizer": string | null,"place_id": string,"price_max_krw": number | null,"price_min_krw": number | null,"price_scope": string,"reservation_requirement": string,"title": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category_code": string,"created_at"?: string,"duration_quality"?: string,"duration_sec"?: number | null,"event_end_date"?: string | null,"event_start_date"?: string | null,"fee_label"?: string,"fee_text"?: string | null,"homepage_url"?: string | null,"id"?: string,"local_end_time"?: string | null,"local_start_time"?: string | null,"organizer"?: string | null,"place_id": string,"price_max_krw"?: number | null,"price_min_krw"?: number | null,"price_scope"?: string,"reservation_requirement"?: string,"title": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category_code"?: string,"created_at"?: string,"duration_quality"?: string,"duration_sec"?: number | null,"event_end_date"?: string | null,"event_start_date"?: string | null,"fee_label"?: string,"fee_text"?: string | null,"homepage_url"?: string | null,"id"?: string,"local_end_time"?: string | null,"local_start_time"?: string | null,"organizer"?: string | null,"place_id"?: string,"price_max_krw"?: number | null,"price_min_krw"?: number | null,"price_scope"?: string,"reservation_requirement"?: string,"title"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activities_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    }
                  ]
                },"activity_sources": {
                  Row: {
                    "activity_id": string,"external_id": string,"fetched_at": string,"field_provenance": NonNullable<Json>,"id": string,"last_seen_run_id": string,"provider_org_code": string | null,"provider_org_name": string | null,"source_id": string,"source_updated_at": string | null,"source_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_id": string,"external_id": string,"fetched_at": string,"field_provenance"?: NonNullable<Json>,"id"?: string,"last_seen_run_id": string,"provider_org_code"?: string | null,"provider_org_name"?: string | null,"source_id": string,"source_updated_at"?: string | null,"source_url": string
                  }
                  Update: {
                    "activity_id"?: string,"external_id"?: string,"fetched_at"?: string,"field_provenance"?: NonNullable<Json>,"id"?: string,"last_seen_run_id"?: string,"provider_org_code"?: string | null,"provider_org_name"?: string | null,"source_id"?: string,"source_updated_at"?: string | null,"source_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_sources_activity_id_fkey"
      columns: ["activity_id"]
isOneToOne: false
      referencedRelation: "activities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_sources_last_seen_run_id_fkey"
      columns: ["last_seen_run_id"]
isOneToOne: false
      referencedRelation: "data_sync_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_sources_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"data_quarantine": {
                  Row: {
                    "created_at": string,"external_id": string | null,"field": string | null,"id": string,"reason_code": string,"redacted_payload": Json | null,"row_number": number | null,"sync_run_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"external_id"?: string | null,"field"?: string | null,"id"?: string,"reason_code": string,"redacted_payload"?: Json | null,"row_number"?: number | null,"sync_run_id": string
                  }
                  Update: {
                    "created_at"?: string,"external_id"?: string | null,"field"?: string | null,"id"?: string,"reason_code"?: string,"redacted_payload"?: Json | null,"row_number"?: number | null,"sync_run_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_quarantine_sync_run_id_fkey"
      columns: ["sync_run_id"]
isOneToOne: false
      referencedRelation: "data_sync_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"data_sources": {
                  Row: {
                    "allowed_use": string,"attribution": string,"code": string,"entity": string,"id": string,"last_reviewed_at": string,"licence": string,"name": string,"retention_days": number | null,"source_url": string,"sync_policy": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_use": string,"attribution": string,"code": string,"entity"?: string,"id"?: string,"last_reviewed_at": string,"licence": string,"name": string,"retention_days"?: number | null,"source_url": string,"sync_policy": string
                  }
                  Update: {
                    "allowed_use"?: string,"attribution"?: string,"code"?: string,"entity"?: string,"id"?: string,"last_reviewed_at"?: string,"licence"?: string,"name"?: string,"retention_days"?: number | null,"source_url"?: string,"sync_policy"?: string
                  }
                  Relationships: [
                    
                  ]
                },"data_sync_runs": {
                  Row: {
                    "counts": NonNullable<Json>,"error_code": string | null,"finished_at": string | null,"id": string,"input_sha256": string,"mapping_version": string,"reference_date": string,"source_id": string,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "counts"?: NonNullable<Json>,"error_code"?: string | null,"finished_at"?: string | null,"id"?: string,"input_sha256": string,"mapping_version": string,"reference_date": string,"source_id": string,"started_at"?: string,"status"?: string
                  }
                  Update: {
                    "counts"?: NonNullable<Json>,"error_code"?: string | null,"finished_at"?: string | null,"id"?: string,"input_sha256"?: string,"mapping_version"?: string,"reference_date"?: string,"source_id"?: string,"started_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_sync_runs_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"key": string,"request_hash": string,"response": NonNullable<Json>,"scope": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"request_hash": string,"response": NonNullable<Json>,"scope": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"request_hash"?: string,"response"?: NonNullable<Json>,"scope"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"outing_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"event_type": string,"id": string,"payload": NonNullable<Json>,"session_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"event_type": string,"id"?: string,"payload"?: NonNullable<Json>,"session_id": string,"version": number
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"session_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "outing_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outing_events_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "outing_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"outing_sessions": {
                  Row: {
                    "budget_per_person": number | null,"created_at": string,"destination": unknown,"ends_at": string,"expires_at": string,"finish_type": string,"id": string,"max_members": number,"origin": unknown,"owner_id": string,"starts_at": string,"status": string,"transport_mode": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_per_person"?: number | null,"created_at"?: string,"destination"?: unknown,"ends_at": string,"expires_at": string,"finish_type": string,"id"?: string,"max_members": number,"origin": unknown,"owner_id": string,"starts_at": string,"status"?: string,"transport_mode": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "budget_per_person"?: number | null,"created_at"?: string,"destination"?: unknown,"ends_at"?: string,"expires_at"?: string,"finish_type"?: string,"id"?: string,"max_members"?: number,"origin"?: unknown,"owner_id"?: string,"starts_at"?: string,"status"?: string,"transport_mode"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "outing_sessions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"place_cache_cells": {
                  Row: {
                    "api_calls": number,"cell_id": string,"center": unknown,"error_code": string | null,"fetched_at": string | null,"item_count": number,"last_accessed_at": string,"lease_until": string | null,"source_data_as_of": string | null,"source_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api_calls"?: number,"cell_id": string,"center": unknown,"error_code"?: string | null,"fetched_at"?: string | null,"item_count"?: number,"last_accessed_at"?: string,"lease_until"?: string | null,"source_data_as_of"?: string | null,"source_id": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "api_calls"?: number,"cell_id"?: string,"center"?: unknown,"error_code"?: string | null,"fetched_at"?: string | null,"item_count"?: number,"last_accessed_at"?: string,"lease_until"?: string | null,"source_data_as_of"?: string | null,"source_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "place_cache_cells_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"place_cache_user_usage": {
                  Row: {
                    "cells": number,"usage_hour": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cells"?: number,"usage_hour": string,"user_id": string
                  }
                  Update: {
                    "cells"?: number,"usage_hour"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"place_sources": {
                  Row: {
                    "external_id": string,"fetched_at": string,"id": string,"last_seen_run_id": string | null,"metadata": NonNullable<Json>,"place_id": string,"source_id": string,"source_updated_at": string | null,"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "external_id": string,"fetched_at": string,"id"?: string,"last_seen_run_id"?: string | null,"metadata"?: NonNullable<Json>,"place_id": string,"source_id": string,"source_updated_at"?: string | null,"source_url"?: string | null
                  }
                  Update: {
                    "external_id"?: string,"fetched_at"?: string,"id"?: string,"last_seen_run_id"?: string | null,"metadata"?: NonNullable<Json>,"place_id"?: string,"source_id"?: string,"source_updated_at"?: string | null,"source_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "place_sources_last_seen_run_id_fkey"
      columns: ["last_seen_run_id"]
isOneToOne: false
      referencedRelation: "data_sync_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "place_sources_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "place_sources_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"places": {
                  Row: {
                    "active": boolean,"address": string | null,"cache_cell_id": string | null,"category_code": string,"category_detail": string | null,"created_at": string,"floor": string | null,"id": string,"location": unknown,"name": string,"region_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"cache_cell_id"?: string | null,"category_code": string,"category_detail"?: string | null,"created_at"?: string,"floor"?: string | null,"id"?: string,"location": unknown,"name": string,"region_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"cache_cell_id"?: string | null,"category_code"?: string,"category_detail"?: string | null,"created_at"?: string,"floor"?: string | null,"id"?: string,"location"?: unknown,"name"?: string,"region_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "places_cache_cell_id_fkey"
      columns: ["cache_cell_id"]
isOneToOne: false
      referencedRelation: "place_cache_cells"
      referencedColumns: ["cell_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"id": string,"nickname": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"nickname"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nickname"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"provider_api_usage": {
                  Row: {
                    "calls": number,"source_id": string,"usage_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calls"?: number,"source_id": string,"usage_date": string
                  }
                  Update: {
                    "calls"?: number,"source_id"?: string,"usage_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "provider_api_usage_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"session_invites": {
                  Row: {
                    "created_at": string,"created_by": string,"expires_at": string,"id": string,"revoked_at": string | null,"session_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"expires_at": string,"id"?: string,"revoked_at"?: string | null,"session_id": string,"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"revoked_at"?: string | null,"session_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_invites_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "outing_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"session_members": {
                  Row: {
                    "id": string,"joined_at": string,"left_at": string | null,"nickname": string,"role": string,"session_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"joined_at"?: string,"left_at"?: string | null,"nickname": string,"role": string,"session_id": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"joined_at"?: string,"left_at"?: string | null,"nickname"?: string,"role"?: string,"session_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_members_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "outing_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "api_budget_take":
{ Args: { "p_calls": number,"p_daily_cap": number,"p_source_code": string }; Returns: boolean
                           },
"cancel_session":
{ Args: { "p_expected_version": number,"p_session_id": string }; Returns: Json
                           },
"create_invite":
{ Args: { "p_expires_in_seconds"?: number,"p_session_id": string }; Returns: Json
                           },
"create_session":
{ Args: { "p_budget_per_person"?: number,"p_destination_lat"?: number,"p_destination_lng"?: number,"p_ends_at": string,"p_finish_type": string,"p_idempotency_key": string,"p_max_members": number,"p_nickname": string,"p_origin_lat": number,"p_origin_lng": number,"p_starts_at": string,"p_transport_mode": string }; Returns: Json
                           },
"get_session_snapshot":
{ Args: { "p_session_id": string }; Returns: Json
                           },
"ingest_begin":
{ Args: { "p_input_sha256": string,"p_mapping_version": string,"p_reference_date": string,"p_source_code": string }; Returns: string
                           },
"ingest_finish":
{ Args: { "p_complete_snapshot": boolean,"p_counts": Json,"p_run_id": string,"p_status": string }; Returns: Json
                           },
"ingest_place_upsert":
{ Args: { "p_data_as_of": string,"p_places": Json,"p_run_id": string }; Returns: Json
                           },
"ingest_quarantine":
{ Args: { "p_items": Json,"p_run_id": string }; Returns: number
                           },
"ingest_upsert":
{ Args: { "p_activities": Json,"p_run_id": string }; Returns: Json
                           },
"join_session":
{ Args: { "p_nickname": string,"p_token": string }; Returns: Json
                           },
"leave_session":
{ Args: { "p_expected_version": number,"p_session_id": string }; Returns: Json
                           },
"list_my_sessions":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"place_cache_claim":
{ Args: { "p_cell_ids": (string)[],"p_fetch_enabled": boolean,"p_lease_sec": number,"p_ttl_days": number,"p_user_hourly_cap": number,"p_user_id": string }; Returns: Json
                           },
"place_cache_evict":
{ Args: { "p_max_places": number }; Returns: number
                           },
"place_cache_fail":
{ Args: { "p_api_calls": number,"p_cell_id": string,"p_error_code": string }; Returns: undefined
                           },
"place_cache_store":
{ Args: { "p_api_calls": number,"p_cell_id": string,"p_data_as_of": string,"p_places": Json }; Returns: Json
                           },
"preview_invite":
{ Args: { "p_token": string }; Returns: Json
                           },
"search_activities":
{ Args: { "p_categories"?: (string)[],"p_from": string,"p_lat": number,"p_limit"?: number,"p_lng": number,"p_radius_m": number,"p_to": string }; Returns: Json
                           },
"search_places":
{ Args: { "p_categories"?: (string)[],"p_lat": number,"p_limit"?: number,"p_lng": number,"p_radius_m": number }; Returns: Json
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
            
          }
        }
} as const
