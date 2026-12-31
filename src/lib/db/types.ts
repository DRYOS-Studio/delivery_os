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
      allocations: {
        Row: {
          capacity_weekly_pct: number
          created_at: string
          end_date: string | null
          frente_id: string
          id: string
          person_id: string
          role: Database["public"]["Enums"]["allocation_role"]
          start_date: string
          updated_at: string
        }
        Insert: {
          capacity_weekly_pct?: number
          created_at?: string
          end_date?: string | null
          frente_id: string
          id?: string
          person_id: string
          role: Database["public"]["Enums"]["allocation_role"]
          start_date?: string
          updated_at?: string
        }
        Update: {
          capacity_weekly_pct?: number
          created_at?: string
          end_date?: string | null
          frente_id?: string
          id?: string
          person_id?: string
          role?: Database["public"]["Enums"]["allocation_role"]
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_allocations_frente_id"
            columns: ["frente_id"]
            isOneToOne: false
            referencedRelation: "frentes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_allocations_person_id"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      area_clients: {
        Row: {
          area_id: string
          client_id: string
          created_at: string
          created_by: string | null
        }
        Insert: {
          area_id: string
          client_id: string
          created_at?: string
          created_by?: string | null
        }
        Update: {
          area_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_area_clients_area_id"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_area_clients_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_area_clients_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      area_operations: {
        Row: {
          area_id: string
          created_at: string
          created_by: string | null
          operation_id: string
        }
        Insert: {
          area_id: string
          created_at?: string
          created_by?: string | null
          operation_id: string
        }
        Update: {
          area_id?: string
          created_at?: string
          created_by?: string | null
          operation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_area_operations_area_id"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_area_operations_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_area_operations_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      areas: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_areas_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_events: {
        Row: {
          action: string
          actor_name: string | null
          actor_profile_id: string | null
          client_id: string | null
          created_at: string
          field_key: string | null
          id: string
          metadata: Json
          new_value: Json | null
          old_value: Json | null
          operation_id: string | null
          subject_id: string
          subject_type: Database["public"]["Enums"]["activity_subject_type"]
        }
        Insert: {
          action: string
          actor_name?: string | null
          actor_profile_id?: string | null
          client_id?: string | null
          created_at?: string
          field_key?: string | null
          id?: string
          metadata?: Json
          new_value?: Json | null
          old_value?: Json | null
          operation_id?: string | null
          subject_id: string
          subject_type: Database["public"]["Enums"]["activity_subject_type"]
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_profile_id?: string | null
          client_id?: string | null
          created_at?: string
          field_key?: string | null
          id?: string
          metadata?: Json
          new_value?: Json | null
          old_value?: Json | null
          operation_id?: string | null
          subject_id?: string
          subject_type?: Database["public"]["Enums"]["activity_subject_type"]
        }
        Relationships: [
          {
            foreignKeyName: "fk_activity_events_actor"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_activity_events_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_activity_events_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          description: string | null
          filename: string
          id: string
          meeting_id: string | null
          mime_type: string
          operation_id: string
          size_bytes: number
          storage_path: string
          updated_at: string
          uploaded_by: string | null
          visibility: Database["public"]["Enums"]["attachment_visibility"]
        }
        Insert: {
          created_at?: string
          description?: string | null
          filename: string
          id?: string
          meeting_id?: string | null
          mime_type: string
          operation_id: string
          size_bytes: number
          storage_path: string
          updated_at?: string
          uploaded_by?: string | null
          visibility?: Database["public"]["Enums"]["attachment_visibility"]
        }
        Update: {
          created_at?: string
          description?: string | null
          filename?: string
          id?: string
          meeting_id?: string | null
          mime_type?: string
          operation_id?: string
          size_bytes?: number
          storage_path?: string
          updated_at?: string
          uploaded_by?: string | null
          visibility?: Database["public"]["Enums"]["attachment_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "fk_attachments_meeting_id"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_attachments_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      briefing_versions: {
        Row: {
          author_id: string | null
          briefing_id: string
          contexto: string | null
          created_at: string
          escopo_excluido: string | null
          escopo_incluido: string | null
          id: string
          objetivos: string | null
          observacoes: string | null
          premissas: string | null
          riscos: string | null
          stakeholders: string | null
        }
        Insert: {
          author_id?: string | null
          briefing_id: string
          contexto?: string | null
          created_at?: string
          escopo_excluido?: string | null
          escopo_incluido?: string | null
          id?: string
          objetivos?: string | null
          observacoes?: string | null
          premissas?: string | null
          riscos?: string | null
          stakeholders?: string | null
        }
        Update: {
          author_id?: string | null
          briefing_id?: string
          contexto?: string | null
          created_at?: string
          escopo_excluido?: string | null
          escopo_incluido?: string | null
          id?: string
          objetivos?: string | null
          observacoes?: string | null
          premissas?: string | null
          riscos?: string | null
          stakeholders?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_briefing_versions_briefing_id"
            columns: ["briefing_id"]
            isOneToOne: false
            referencedRelation: "briefings"
            referencedColumns: ["id"]
          },
        ]
      }
      briefings: {
        Row: {
          created_at: string
          current_version_id: string | null
          id: string
          operation_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_version_id?: string | null
          id?: string
          operation_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_version_id?: string | null
          id?: string
          operation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_briefings_current_version_id"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "briefing_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_briefings_operation_id"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          intake_held_at: string | null
          intake_hold_reason: string | null
          journey_status: Database["public"]["Enums"]["client_journey_status"]
          legal_name: string | null
          onboarding_d0: string | null
          medical_specialty: string | null
          legal_representative_marital_status: string | null
          legal_representative_name: string | null
          legal_representative_role: string | null
          marital_status: string | null
          name: string
          notes: string | null
          person_type: string | null
          profession: string | null
          slug: string
          trade_name: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          intake_held_at?: string | null
          intake_hold_reason?: string | null
          journey_status?: Database["public"]["Enums"]["client_journey_status"]
          legal_name?: string | null
          medical_specialty?: string | null
          legal_representative_marital_status?: string | null
          legal_representative_name?: string | null
          legal_representative_role?: string | null
          marital_status?: string | null
          name: string
          notes?: string | null
          onboarding_d0?: string | null
          person_type?: string | null
          profession?: string | null
          slug: string
          trade_name?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          intake_held_at?: string | null
          intake_hold_reason?: string | null
          journey_status?: Database["public"]["Enums"]["client_journey_status"]
          legal_name?: string | null
          medical_specialty?: string | null
          legal_representative_marital_status?: string | null
          legal_representative_name?: string | null
          legal_representative_role?: string | null
          marital_status?: string | null
          name?: string
          notes?: string | null
          onboarding_d0?: string | null
          person_type?: string | null
          profession?: string | null
          slug?: string
          trade_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      client_sensitive_contacts: {
        Row: {
          address_city: string | null
          address_complement: string | null
          address_district: string | null
          address_number: string | null
          address_state: string | null
          address_street: string | null
          address_zip: string | null
          client_id: string
          cnpj: string | null
          cpf: string | null
          created_at: string
          financial_contact_email: string | null
          financial_contact_name: string | null
          financial_contact_phone: string | null
          focal_point_email: string | null
          focal_point_name: string | null
          focal_point_phone: string | null
          formal_email: string | null
          inscricao_estadual: string | null
          legal_representative_cpf: string | null
          legal_representative_email: string | null
          primary_contact_email: string | null
          primary_contact_name: string | null
          primary_contact_phone: string | null
          updated_at: string
        }
        Insert: {
          address_city?: string | null
          address_complement?: string | null
          address_district?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          client_id: string
          cnpj?: string | null
          cpf?: string | null
          created_at?: string
          financial_contact_email?: string | null
          financial_contact_name?: string | null
          financial_contact_phone?: string | null
          focal_point_email?: string | null
          focal_point_name?: string | null
          focal_point_phone?: string | null
          formal_email?: string | null
          inscricao_estadual?: string | null
          legal_representative_cpf?: string | null
          legal_representative_email?: string | null
          primary_contact_email?: string | null
          primary_contact_name?: string | null
          primary_contact_phone?: string | null
          updated_at?: string
        }
        Update: {
          address_city?: string | null
          address_complement?: string | null
          address_district?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          client_id?: string
          cnpj?: string | null
          cpf?: string | null
          created_at?: string
          financial_contact_email?: string | null
          financial_contact_name?: string | null
          financial_contact_phone?: string | null
          focal_point_email?: string | null
          focal_point_name?: string | null
          focal_point_phone?: string | null
          formal_email?: string | null
          inscricao_estadual?: string | null
          legal_representative_cpf?: string | null
          legal_representative_email?: string | null
          primary_contact_email?: string | null
          primary_contact_name?: string | null
          primary_contact_phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_sensitive_contacts_client"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_web_profiles: {
        Row: {
          archived_at: string | null
          client_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["client_web_profile_kind"]
          label: string | null
          sort_order: number
          updated_at: string
          url: string
        }
        Insert: {
          archived_at?: string | null
          client_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["client_web_profile_kind"]
          label?: string | null
          sort_order?: number
          updated_at?: string
          url: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["client_web_profile_kind"]
          label?: string | null
          sort_order?: number
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_web_profiles_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      person_external_contacts: {
        Row: {
          created_at: string
          email: string | null
          person_id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          person_id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          person_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_person_external_contacts_person"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      client_custom_field_definitions: {
        Row: {
          archived_at: string | null
          created_at: string
          field_key: string
          field_type: Database["public"]["Enums"]["client_custom_field_type"]
          id: string
          is_required: boolean
          label: string
          options: Json | null
          show_in_registration: boolean
          sort_order: number
          updated_at: string
          visible_to_members: boolean
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          field_key: string
          field_type: Database["public"]["Enums"]["client_custom_field_type"]
          id?: string
          is_required?: boolean
          label: string
          options?: Json | null
          show_in_registration?: boolean
          sort_order?: number
          updated_at?: string
          visible_to_members?: boolean
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          field_key?: string
          field_type?: Database["public"]["Enums"]["client_custom_field_type"]
          id?: string
          is_required?: boolean
          label?: string
          options?: Json | null
          show_in_registration?: boolean
          sort_order?: number
          updated_at?: string
          visible_to_members?: boolean
        }
        Relationships: []
      }
      client_custom_field_values: {
        Row: {
          client_id: string
          created_at: string
          field_definition_id: string
          updated_at: string
          value: Json
        }
        Insert: {
          client_id: string
          created_at?: string
          field_definition_id: string
          updated_at?: string
          value: Json
        }
        Update: {
          client_id?: string
          created_at?: string
          field_definition_id?: string
          updated_at?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_custom_field_values_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_custom_field_values_definition"
            columns: ["field_definition_id"]
            isOneToOne: false
            referencedRelation: "client_custom_field_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_registration_invitations: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_client_id: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invite_note: string | null
          lgpd_consented_at: string | null
          prefill_contact_name: string
          prefill_contact_phone: string
          status: Database["public"]["Enums"]["client_registration_invitation_status"]
          submitted_at: string | null
          submitted_payload: Json | null
          token_encrypted: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_client_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          invite_note?: string | null
          lgpd_consented_at?: string | null
          prefill_contact_name: string
          prefill_contact_phone: string
          status?: Database["public"]["Enums"]["client_registration_invitation_status"]
          submitted_at?: string | null
          submitted_payload?: Json | null
          token_encrypted: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_client_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invite_note?: string | null
          lgpd_consented_at?: string | null
          prefill_contact_name?: string
          prefill_contact_phone?: string
          status?: Database["public"]["Enums"]["client_registration_invitation_status"]
          submitted_at?: string | null
          submitted_payload?: Json | null
          token_encrypted?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_reg_inv_approved_by"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_reg_inv_approved_client"
            columns: ["approved_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_reg_inv_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contract_gates: {
        Row: {
          client_id: string
          created_at: string
          override_at: string | null
          override_by: string | null
          override_reason: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          override_at?: string | null
          override_by?: string | null
          override_reason?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          override_at?: string | null
          override_by?: string | null
          override_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_contract_gates_client"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contracts: {
        Row: {
          client_id: string
          created_at: string
          currency: string
          end_date: string | null
          filename: string | null
          first_billing_date: string | null
          id: string
          implementation_fee: number | null
          implementation_fee_date: string | null
          implementation_fee_paid: boolean
          label: string
          mime_type: string | null
          monthly_value: number | null
          notes: string | null
          operation_id: string | null
          payment_day_of_month: number | null
          reajuste_notes: string | null
          size_bytes: number
          start_date: string | null
          status: Database["public"]["Enums"]["client_contract_status"]
          status_changed_at: string | null
          storage_path: string | null
          updated_at: string
          uploaded_by: string | null
          zapsign_doc_token: string | null
          zapsign_env: string | null
          signature_status: string | null
          signature_sent_at: string | null
          signature_completed_at: string | null
          signature_last_checked_at: string | null
          signature_error: string | null
          signed_file_sha256: string | null
          original_storage_path: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          currency?: string
          end_date?: string | null
          filename?: string | null
          first_billing_date?: string | null
          id?: string
          implementation_fee?: number | null
          implementation_fee_date?: string | null
          implementation_fee_paid?: boolean
          label: string
          mime_type?: string | null
          monthly_value?: number | null
          notes?: string | null
          operation_id?: string | null
          payment_day_of_month?: number | null
          reajuste_notes?: string | null
          size_bytes?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["client_contract_status"]
          status_changed_at?: string | null
          storage_path?: string | null
          updated_at?: string
          uploaded_by?: string | null
          zapsign_doc_token?: string | null
          zapsign_env?: string | null
          signature_status?: string | null
          signature_sent_at?: string | null
          signature_completed_at?: string | null
          signature_last_checked_at?: string | null
          signature_error?: string | null
          signed_file_sha256?: string | null
          original_storage_path?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          currency?: string
          end_date?: string | null
          filename?: string | null
          first_billing_date?: string | null
          id?: string
          implementation_fee?: number | null
          implementation_fee_date?: string | null
          implementation_fee_paid?: boolean
          label?: string
          mime_type?: string
          monthly_value?: number | null
          notes?: string | null
          operation_id?: string | null
          payment_day_of_month?: number | null
          reajuste_notes?: string | null
          size_bytes?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["client_contract_status"]
          status_changed_at?: string | null
          storage_path?: string
          updated_at?: string
          uploaded_by?: string | null
          zapsign_doc_token?: string | null
          zapsign_env?: string | null
          signature_status?: string | null
          signature_sent_at?: string | null
          signature_completed_at?: string | null
          signature_last_checked_at?: string | null
          signature_error?: string | null
          signed_file_sha256?: string | null
          original_storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_contracts_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_contracts_uploaded_by"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_contracts_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contract_signers: {
        Row: {
          contract_id: string
          created_at: string
          email: string | null
          id: string
          name: string
          order_group: number | null
          role: string
          sign_url: string
          signed_at: string | null
          status: string
          zapsign_signer_token: string
        }
        Insert: {
          contract_id: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          order_group?: number | null
          role: string
          sign_url: string
          signed_at?: string | null
          status?: string
          zapsign_signer_token: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          order_group?: number | null
          role?: string
          sign_url?: string
          signed_at?: string | null
          status?: string
          zapsign_signer_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_contract_signers_contract"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_charges: {
        Row: {
          amount: number
          charge_type: Database["public"]["Enums"]["client_charge_type"]
          client_contract_id: string | null
          client_id: string
          competence: string
          created_at: string
          discount_amount: number
          discount_input: number | null
          discount_kind: Database["public"]["Enums"]["client_charge_discount_kind"]
          due_date: string
          external_id: string | null
          external_provider: string | null
          asaas_payment_id: string | null
          gateway_fee: number | null
          id: string
          net_received: number | null
          notes: string | null
          operation_id: string | null
          paid_amount: number | null
          paid_at: string | null
          payment_method: string | null
          settled_at: string | null
          status: Database["public"]["Enums"]["client_charge_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          charge_type: Database["public"]["Enums"]["client_charge_type"]
          client_contract_id?: string | null
          client_id: string
          competence: string
          created_at?: string
          discount_amount?: number
          discount_input?: number | null
          discount_kind?: Database["public"]["Enums"]["client_charge_discount_kind"]
          due_date: string
          external_id?: string | null
          external_provider?: string | null
          asaas_payment_id?: string | null
          gateway_fee?: number | null
          id?: string
          net_received?: number | null
          notes?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payment_method?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["client_charge_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          charge_type?: Database["public"]["Enums"]["client_charge_type"]
          client_contract_id?: string | null
          client_id?: string
          competence?: string
          created_at?: string
          discount_amount?: number
          discount_input?: number | null
          discount_kind?: Database["public"]["Enums"]["client_charge_discount_kind"]
          due_date?: string
          external_id?: string | null
          external_provider?: string | null
          asaas_payment_id?: string | null
          gateway_fee?: number | null
          id?: string
          net_received?: number | null
          notes?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payment_method?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["client_charge_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_charges_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_charges_contract"
            columns: ["client_contract_id"]
            isOneToOne: false
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_charges_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_charge_disbursements: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["client_charge_disbursement_category"]
          charge_competence_month: string | null
          client_charge_id: string
          client_id: string
          commission_disbursement_kind:
            | Database["public"]["Enums"]["commission_disbursement_kind"]
            | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          operation_cost_id: string | null
          paid_at: string | null
          referral_partner_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["client_charge_disbursement_category"]
          charge_competence_month?: string | null
          client_charge_id: string
          client_id: string
          commission_disbursement_kind?:
            | Database["public"]["Enums"]["commission_disbursement_kind"]
            | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          operation_cost_id?: string | null
          paid_at?: string | null
          referral_partner_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["client_charge_disbursement_category"]
          charge_competence_month?: string | null
          client_charge_id?: string
          client_id?: string
          commission_disbursement_kind?:
            | Database["public"]["Enums"]["commission_disbursement_kind"]
            | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          operation_cost_id?: string | null
          paid_at?: string | null
          referral_partner_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_ccd_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ccd_client_charge"
            columns: ["client_charge_id"]
            isOneToOne: false
            referencedRelation: "client_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ccd_referral_partner"
            columns: ["referral_partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_settings: {
        Row: {
          created_at: string
          id: string
          initial_cash_balance: number | null
          initial_cash_date: string | null
          monthly_profit_goal: number
          notes: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          initial_cash_balance?: number | null
          initial_cash_date?: string | null
          monthly_profit_goal?: number
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          initial_cash_balance?: number | null
          initial_cash_date?: string | null
          monthly_profit_goal?: number
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      financial_liabilities: {
        Row: {
          created_at: string
          creditor: string
          due_day: number | null
          id: string
          installment_amount: number | null
          kind: Database["public"]["Enums"]["financial_liability_kind"]
          monthly_interest_rate: number | null
          name: string
          notes: string | null
          original_amount: number
          remaining_balance: number
          remaining_installments: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["financial_liability_status"]
          total_installments: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          creditor: string
          due_day?: number | null
          id?: string
          installment_amount?: number | null
          kind: Database["public"]["Enums"]["financial_liability_kind"]
          monthly_interest_rate?: number | null
          name: string
          notes?: string | null
          original_amount: number
          remaining_balance: number
          remaining_installments?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["financial_liability_status"]
          total_installments?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          creditor?: string
          due_day?: number | null
          id?: string
          installment_amount?: number | null
          kind?: Database["public"]["Enums"]["financial_liability_kind"]
          monthly_interest_rate?: number | null
          name?: string
          notes?: string | null
          original_amount?: number
          remaining_balance?: number
          remaining_installments?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["financial_liability_status"]
          total_installments?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      contract_price_steps: {
        Row: {
          contract_id: string
          created_at: string
          effective_from: string
          id: string
          monthly_amount: number
          notes: string | null
          updated_at: string
        }
        Insert: {
          contract_id: string
          created_at?: string
          effective_from: string
          id?: string
          monthly_amount: number
          notes?: string | null
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          effective_from?: string
          id?: string
          monthly_amount?: number
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_contract_price_steps_contract"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_webhook_events: {
        Row: {
          asaas_payment_id: string | null
          client_charge_id: string | null
          created_at: string
          error_message: string | null
          event_id: string
          event_type: string
          id: string
          payload: Json
          processed_at: string | null
          status: string
        }
        Insert: {
          asaas_payment_id?: string | null
          client_charge_id?: string | null
          created_at?: string
          error_message?: string | null
          event_id: string
          event_type: string
          id?: string
          payload: Json
          processed_at?: string | null
          status: string
        }
        Update: {
          asaas_payment_id?: string | null
          client_charge_id?: string | null
          created_at?: string
          error_message?: string | null
          event_id?: string
          event_type?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_asaas_webhook_events_client_charge"
            columns: ["client_charge_id"]
            isOneToOne: false
            referencedRelation: "client_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      company_payables: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["company_payable_category"]
          client_id: string | null
          created_at: string
          description: string
          due_date: string
          id: string
          notes: string | null
          operation_id: string | null
          paid_amount: number | null
          paid_at: string | null
          payment_method: string | null
          recurrence_monthly: boolean
          updated_at: string
          voided_at: string | null
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["company_payable_category"]
          client_id?: string | null
          created_at?: string
          description: string
          due_date: string
          id?: string
          notes?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payment_method?: string | null
          recurrence_monthly?: boolean
          updated_at?: string
          voided_at?: string | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["company_payable_category"]
          client_id?: string | null
          created_at?: string
          description?: string
          due_date?: string
          id?: string
          notes?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payment_method?: string | null
          recurrence_monthly?: boolean
          updated_at?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_company_payables_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_company_payables_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts_payable: {
        Row: {
          amount: number
          auto_generated: boolean
          category: Database["public"]["Enums"]["account_payable_category"]
          competence_month: string
          created_at: string
          description: string
          due_date: string
          id: string
          kind: Database["public"]["Enums"]["account_payable_kind"]
          legacy_company_payable_id: string | null
          liability_id: string | null
          notes: string | null
          operation_cost_id: string | null
          operation_id: string | null
          paid_amount: number | null
          paid_at: string | null
          status: Database["public"]["Enums"]["account_payable_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          auto_generated?: boolean
          category: Database["public"]["Enums"]["account_payable_category"]
          competence_month: string
          created_at?: string
          description: string
          due_date: string
          id?: string
          kind: Database["public"]["Enums"]["account_payable_kind"]
          legacy_company_payable_id?: string | null
          liability_id?: string | null
          notes?: string | null
          operation_cost_id?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          status?: Database["public"]["Enums"]["account_payable_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          auto_generated?: boolean
          category?: Database["public"]["Enums"]["account_payable_category"]
          competence_month?: string
          created_at?: string
          description?: string
          due_date?: string
          id?: string
          kind?: Database["public"]["Enums"]["account_payable_kind"]
          legacy_company_payable_id?: string | null
          liability_id?: string | null
          notes?: string | null
          operation_cost_id?: string | null
          operation_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          status?: Database["public"]["Enums"]["account_payable_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_accounts_payable_liability"
            columns: ["liability_id"]
            isOneToOne: false
            referencedRelation: "financial_liabilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_accounts_payable_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_accounts_payable_operation_cost"
            columns: ["operation_cost_id"]
            isOneToOne: false
            referencedRelation: "operation_costs"
            referencedColumns: ["id"]
          },
        ]
      }
      client_acquisition_costs: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["client_acquisition_cost_category"]
          client_id: string
          created_at: string
          description: string
          id: string
          referral_partner_id: string | null
          spent_on: string
          updated_at: string
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["client_acquisition_cost_category"]
          client_id: string
          created_at?: string
          description: string
          id?: string
          referral_partner_id?: string | null
          spent_on: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["client_acquisition_cost_category"]
          client_id?: string
          created_at?: string
          referral_partner_id?: string | null
          description?: string
          id?: string
          spent_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_acquisition_costs_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_credential_audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["client_credential_audit_action"]
          actor_mcp: boolean
          actor_mcp_token_id: string | null
          actor_user_id: string | null
          client_id: string
          created_at: string
          credential_id: string | null
          id: string
          reason: string | null
        }
        Insert: {
          action: Database["public"]["Enums"]["client_credential_audit_action"]
          actor_mcp?: boolean
          actor_mcp_token_id?: string | null
          actor_user_id?: string | null
          client_id: string
          created_at?: string
          credential_id?: string | null
          id?: string
          reason?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["client_credential_audit_action"]
          actor_mcp?: boolean
          actor_mcp_token_id?: string | null
          actor_user_id?: string | null
          client_id?: string
          created_at?: string
          credential_id?: string | null
          id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_credential_audit_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_credentials: {
        Row: {
          archived_at: string | null
          client_id: string
          created_at: string
          created_by: string
          id: string
          key_version: number
          login_username: string | null
          notes_ciphertext: string | null
          operation_id: string | null
          password_ciphertext: string
          service_name: string
          two_factor_ciphertext: string | null
          updated_at: string
          updated_by: string
          url: string | null
        }
        Insert: {
          archived_at?: string | null
          client_id: string
          created_at?: string
          created_by: string
          id?: string
          key_version?: number
          login_username?: string | null
          notes_ciphertext?: string | null
          operation_id?: string | null
          password_ciphertext: string
          service_name: string
          two_factor_ciphertext?: string | null
          updated_at?: string
          updated_by: string
          url?: string | null
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          created_at?: string
          created_by?: string
          id?: string
          key_version?: number
          login_username?: string | null
          notes_ciphertext?: string | null
          operation_id?: string | null
          password_ciphertext?: string
          service_name?: string
          two_factor_ciphertext?: string | null
          updated_at?: string
          updated_by?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_credentials_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_client_credentials_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_software_items: {
        Row: {
          client_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          purpose: string | null
          sort_order: number
          updated_at: string
          url: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          purpose?: string | null
          sort_order?: number
          updated_at?: string
          url?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          purpose?: string | null
          sort_order?: number
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_software_items_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_tech_items: {
        Row: {
          category: string | null
          client_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          operation_id: string | null
          sort_order: number
          updated_at: string
          url: string | null
        }
        Insert: {
          category?: string | null
          client_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          operation_id?: string | null
          sort_order?: number
          updated_at?: string
          url?: string | null
        }
        Update: {
          category?: string | null
          client_id?: string
          operation_id?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_client_tech_items_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      repository_links: {
        Row: {
          client_id: string
          created_at: string
          frente_id: string | null
          id: string
          label: string
          notes: string | null
          operation_id: string | null
          sort_order: number
          updated_at: string
          url: string
        }
        Insert: {
          client_id: string
          created_at?: string
          frente_id?: string | null
          id?: string
          label: string
          notes?: string | null
          operation_id?: string | null
          sort_order?: number
          updated_at?: string
          url: string
        }
        Update: {
          client_id?: string
          created_at?: string
          frente_id?: string | null
          id?: string
          label?: string
          notes?: string | null
          operation_id?: string | null
          sort_order?: number
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_repository_links_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_repository_links_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_repository_links_frente"
            columns: ["frente_id"]
            isOneToOne: false
            referencedRelation: "frentes"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          agenda_item_id: string | null
          context: string | null
          created_at: string
          decided_at: string
          decision: string
          id: string
          meeting_id: string | null
          operation_id: string
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["decision_visibility"]
        }
        Insert: {
          agenda_item_id?: string | null
          context?: string | null
          created_at?: string
          decided_at?: string
          decision: string
          id?: string
          meeting_id?: string | null
          operation_id: string
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["decision_visibility"]
        }
        Update: {
          agenda_item_id?: string | null
          context?: string | null
          created_at?: string
          decided_at?: string
          decision?: string
          id?: string
          meeting_id?: string | null
          operation_id?: string
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["decision_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "fk_decisions_agenda_item_id"
            columns: ["agenda_item_id"]
            isOneToOne: false
            referencedRelation: "meeting_agenda_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_decisions_meeting_id"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_decisions_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostics: {
        Row: {
          action_plan: Json
          answers: Json
          client_id: string
          computed_scores: Json
          conducted_at: string | null
          created_at: string
          flags: Json
          form_type: string
          id: string
          na_answers: Json
          notes: string | null
          profile_data: Json
          recommended_product:
            | Database["public"]["Enums"]["product_recommendation"]
            | null
          status: string
          updated_at: string
          version: number
        }
        Insert: {
          action_plan?: Json
          answers?: Json
          client_id: string
          computed_scores?: Json
          conducted_at?: string | null
          created_at?: string
          flags?: Json
          form_type?: string
          id?: string
          na_answers?: Json
          notes?: string | null
          profile_data?: Json
          recommended_product?:
            | Database["public"]["Enums"]["product_recommendation"]
            | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          action_plan?: Json
          answers?: Json
          client_id?: string
          computed_scores?: Json
          conducted_at?: string | null
          created_at?: string
          flags?: Json
          form_type?: string
          id?: string
          na_answers?: Json
          notes?: string | null
          profile_data?: Json
          recommended_product?:
            | Database["public"]["Enums"]["product_recommendation"]
            | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_diagnostics_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      frentes: {
        Row: {
          actionable_status: string
          actionable_status_since: string
          archived_at: string | null
          created_at: string
          cycle_type: Database["public"]["Enums"]["frente_cycle_type"]
          domain: Database["public"]["Enums"]["frente_domain"]
          end_date: string | null
          id: string
          name: string
          operation_id: string
          phase: Database["public"]["Enums"]["frente_phase"]
          product_id: string | null
          responsible_person_id: string | null
          start_date: string | null
          updated_at: string
        }
        Insert: {
          actionable_status: string
          actionable_status_since?: string
          archived_at?: string | null
          created_at?: string
          cycle_type: Database["public"]["Enums"]["frente_cycle_type"]
          domain: Database["public"]["Enums"]["frente_domain"]
          end_date?: string | null
          id?: string
          name: string
          operation_id: string
          phase?: Database["public"]["Enums"]["frente_phase"]
          product_id?: string | null
          responsible_person_id?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          actionable_status?: string
          actionable_status_since?: string
          archived_at?: string | null
          created_at?: string
          cycle_type?: Database["public"]["Enums"]["frente_cycle_type"]
          domain?: Database["public"]["Enums"]["frente_domain"]
          end_date?: string | null
          id?: string
          name?: string
          operation_id?: string
          phase?: Database["public"]["Enums"]["frente_phase"]
          product_id?: string | null
          responsible_person_id?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_frentes_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_frentes_product_id"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "service_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_frentes_responsible_person_id"
            columns: ["responsible_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_agenda_items: {
        Row: {
          created_at: string
          granola_line: string | null
          id: string
          meeting_id: string
          notes: string | null
          sort_order: number
          source: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          granola_line?: string | null
          id?: string
          meeting_id: string
          notes?: string | null
          sort_order?: number
          source?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          granola_line?: string | null
          id?: string
          meeting_id?: string
          notes?: string | null
          sort_order?: number
          source?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_meeting_agenda_items_meeting"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_agenda_next_steps: {
        Row: {
          assignee_person_id: string | null
          created_at: string
          description: string
          due_date: string | null
          frente_id: string | null
          id: string
          meeting_id: string
          sort_order: number
          task_id: string | null
          updated_at: string
        }
        Insert: {
          assignee_person_id?: string | null
          created_at?: string
          description: string
          due_date?: string | null
          frente_id?: string | null
          id?: string
          meeting_id: string
          sort_order?: number
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          assignee_person_id?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          frente_id?: string | null
          id?: string
          meeting_id?: string
          sort_order?: number
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_meeting_agenda_next_steps_assignee"
            columns: ["assignee_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_meeting_agenda_next_steps_frente"
            columns: ["frente_id"]
            isOneToOne: false
            referencedRelation: "frentes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_meeting_agenda_next_steps_meeting"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_meeting_agenda_next_steps_task"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_attendees: {
        Row: {
          created_at: string
          meeting_id: string
          person_id: string
        }
        Insert: {
          created_at?: string
          meeting_id: string
          person_id: string
        }
        Update: {
          created_at?: string
          meeting_id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_meeting_attendees_meeting_id"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_meeting_attendees_person_id"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_connections: {
        Row: {
          access_token_ciphertext: string
          access_token_key_version: number
          account_email: string
          calendar_id: string
          calendar_summary: string | null
          created_at: string
          refresh_token_ciphertext: string
          refresh_token_key_version: number
          reconnect_required_at: string | null
          scopes: string
          token_expires_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token_ciphertext: string
          access_token_key_version?: number
          account_email: string
          calendar_id?: string
          calendar_summary?: string | null
          created_at?: string
          reconnect_required_at?: string | null
          refresh_token_ciphertext: string
          refresh_token_key_version?: number
          scopes?: string
          token_expires_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token_ciphertext?: string
          access_token_key_version?: number
          account_email?: string
          calendar_id?: string
          calendar_summary?: string | null
          created_at?: string
          reconnect_required_at?: string | null
          refresh_token_ciphertext?: string
          refresh_token_key_version?: number
          scopes?: string
          token_expires_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_orphan_events: {
        Row: {
          created_at: string
          creator_user_id: string | null
          google_event_id: string
          id: string
          meeting_id: string
          operation_id: string
          reason: string
        }
        Insert: {
          created_at?: string
          creator_user_id?: string | null
          google_event_id: string
          id?: string
          meeting_id: string
          operation_id: string
          reason: string
        }
        Update: {
          created_at?: string
          creator_user_id?: string | null
          google_event_id?: string
          id?: string
          meeting_id?: string
          operation_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_google_calendar_orphan_events_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          auto_create_tasks_from_next_steps: boolean
          created_at: string
          ended_at: string | null
          google_calendar_creator_user_id: string | null
          google_calendar_send_invites: boolean
          google_calendar_sync_error: string | null
          google_calendar_sync_status:
            | Database["public"]["Enums"]["google_calendar_sync_status"]
            | null
          google_event_html_link: string | null
          google_event_id: string | null
          google_meet_link: string | null
          granola_captured_at: string | null
          granola_source_ref: string | null
          granola_suggestion_text: string | null
          id: string
          kind: Database["public"]["Enums"]["meeting_kind"]
          notes: string | null
          operation_id: string
          scheduled_at: string
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["meeting_visibility"]
        }
        Insert: {
          auto_create_tasks_from_next_steps?: boolean
          created_at?: string
          ended_at?: string | null
          google_calendar_creator_user_id?: string | null
          google_calendar_send_invites?: boolean
          google_calendar_sync_error?: string | null
          google_calendar_sync_status?:
            | Database["public"]["Enums"]["google_calendar_sync_status"]
            | null
          google_event_html_link?: string | null
          google_event_id?: string | null
          google_meet_link?: string | null
          granola_captured_at?: string | null
          granola_source_ref?: string | null
          granola_suggestion_text?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["meeting_kind"]
          notes?: string | null
          operation_id: string
          scheduled_at?: string
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["meeting_visibility"]
        }
        Update: {
          auto_create_tasks_from_next_steps?: boolean
          created_at?: string
          ended_at?: string | null
          google_calendar_creator_user_id?: string | null
          google_calendar_send_invites?: boolean
          google_calendar_sync_error?: string | null
          google_calendar_sync_status?:
            | Database["public"]["Enums"]["google_calendar_sync_status"]
            | null
          google_event_html_link?: string | null
          google_event_id?: string | null
          google_meet_link?: string | null
          granola_captured_at?: string | null
          granola_source_ref?: string | null
          granola_suggestion_text?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["meeting_kind"]
          notes?: string | null
          operation_id?: string
          scheduled_at?: string
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["meeting_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "fk_meetings_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications_log: {
        Row: {
          event_type: string
          id: string
          operation_id: string | null
          payload: Json
          response_status: number | null
          sent_at: string
          subject_id: string
          subject_kind: string
        }
        Insert: {
          event_type: string
          id?: string
          operation_id?: string | null
          payload: Json
          response_status?: number | null
          sent_at?: string
          subject_id: string
          subject_kind: string
        }
        Update: {
          event_type?: string
          id?: string
          operation_id?: string | null
          payload?: Json
          response_status?: number | null
          sent_at?: string
          subject_id?: string
          subject_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_notifications_log_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_risk_blockers: {
        Row: {
          created_at: string
          decision_id: string | null
          description: string | null
          id: string
          kind: Database["public"]["Enums"]["operation_risk_kind"]
          meeting_id: string | null
          operation_id: string
          origin: Database["public"]["Enums"]["operation_risk_origin"]
          responsible_person_id: string | null
          severity: Database["public"]["Enums"]["operation_risk_severity"]
          status: Database["public"]["Enums"]["operation_risk_status"]
          task_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          decision_id?: string | null
          description?: string | null
          id?: string
          kind: Database["public"]["Enums"]["operation_risk_kind"]
          meeting_id?: string | null
          operation_id: string
          origin?: Database["public"]["Enums"]["operation_risk_origin"]
          responsible_person_id?: string | null
          severity?: Database["public"]["Enums"]["operation_risk_severity"]
          status?: Database["public"]["Enums"]["operation_risk_status"]
          task_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decision_id?: string | null
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["operation_risk_kind"]
          meeting_id?: string | null
          operation_id?: string
          origin?: Database["public"]["Enums"]["operation_risk_origin"]
          responsible_person_id?: string | null
          severity?: Database["public"]["Enums"]["operation_risk_severity"]
          status?: Database["public"]["Enums"]["operation_risk_status"]
          task_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_risk_blockers_decision"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_risk_blockers_meeting"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_risk_blockers_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_risk_blockers_responsible"
            columns: ["responsible_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_risk_blockers_task"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_system_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      operation_costs: {
        Row: {
          amount: number | null
          category: Database["public"]["Enums"]["operation_cost_category"]
          commission_mode:
            | Database["public"]["Enums"]["operation_cost_commission_mode"]
            | null
          commission_percent: number | null
          created_at: string
          ended_at: string | null
          id: string
          label: string
          notes: string | null
          operation_id: string
          recurrence: Database["public"]["Enums"]["cost_recurrence"]
          referral_partner_id: string | null
          started_at: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        Insert: {
          amount?: number | null
          category?: Database["public"]["Enums"]["operation_cost_category"]
          commission_mode?:
            | Database["public"]["Enums"]["operation_cost_commission_mode"]
            | null
          commission_percent?: number | null
          created_at?: string
          ended_at?: string | null
          id?: string
          label: string
          notes?: string | null
          operation_id: string
          recurrence?: Database["public"]["Enums"]["cost_recurrence"]
          referral_partner_id?: string | null
          started_at?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          amount?: number | null
          category?: Database["public"]["Enums"]["operation_cost_category"]
          commission_mode?:
            | Database["public"]["Enums"]["operation_cost_commission_mode"]
            | null
          commission_percent?: number | null
          created_at?: string
          ended_at?: string | null
          id?: string
          label?: string
          notes?: string | null
          operation_id?: string
          recurrence?: Database["public"]["Enums"]["cost_recurrence"]
          referral_partner_id?: string | null
          started_at?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_costs_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_costs_referral_partner"
            columns: ["referral_partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_members: {
        Row: {
          created_at: string
          created_by: string | null
          operation_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          operation_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          operation_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_members_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_members_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_members_profile"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_villain_narratives: {
        Row: {
          created_at: string
          id: string
          narrative_text: string
          operation_id: string
          period_yyyymm: string
          updated_at: string
          villain_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          narrative_text: string
          operation_id: string
          period_yyyymm: string
          updated_at?: string
          villain_id: string
        }
        Update: {
          created_at?: string
          id?: string
          narrative_text?: string
          operation_id?: string
          period_yyyymm?: string
          updated_at?: string
          villain_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_ovn_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ovn_villain_id"
            columns: ["villain_id"]
            isOneToOne: false
            referencedRelation: "villains"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_villains: {
        Row: {
          created_at: string
          evidence: string | null
          id: string
          initial_severity: Database["public"]["Enums"]["severity_level"]
          operation_id: string
          progress_pct: number
          updated_at: string
          villain_id: string
        }
        Insert: {
          created_at?: string
          evidence?: string | null
          id?: string
          initial_severity: Database["public"]["Enums"]["severity_level"]
          operation_id: string
          progress_pct?: number
          updated_at?: string
          villain_id: string
        }
        Update: {
          created_at?: string
          evidence?: string | null
          id?: string
          initial_severity?: Database["public"]["Enums"]["severity_level"]
          operation_id?: string
          progress_pct?: number
          updated_at?: string
          villain_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_villains_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_villains_villain_id"
            columns: ["villain_id"]
            isOneToOne: false
            referencedRelation: "villains"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_financials: {
        Row: {
          created_at: string
          monthly_fixed_cost: number | null
          monthly_recurring_revenue: number | null
          notification_webhook_url: string | null
          operation_id: string
          recurrence: Database["public"]["Enums"]["recurrence"] | null
          tax_rate_pct: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          monthly_fixed_cost?: number | null
          monthly_recurring_revenue?: number | null
          notification_webhook_url?: string | null
          operation_id: string
          recurrence?: Database["public"]["Enums"]["recurrence"] | null
          tax_rate_pct?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          monthly_fixed_cost?: number | null
          monthly_recurring_revenue?: number | null
          notification_webhook_url?: string | null
          operation_id?: string
          recurrence?: Database["public"]["Enums"]["recurrence"] | null
          tax_rate_pct?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_financials_operation"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      person_compensation: {
        Row: {
          contracted_weekly_hours: number | null
          created_at: string
          hourly_rate: number | null
          monthly_compensation: number | null
          person_id: string
          updated_at: string
        }
        Insert: {
          contracted_weekly_hours?: number | null
          created_at?: string
          hourly_rate?: number | null
          monthly_compensation?: number | null
          person_id: string
          updated_at?: string
        }
        Update: {
          contracted_weekly_hours?: number | null
          created_at?: string
          hourly_rate?: number | null
          monthly_compensation?: number | null
          person_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_person_compensation_person"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      allocation_cost_metrics: {
        Row: {
          allocation_id: string
          created_at: string
          monthly_cost: number | null
          updated_at: string
          weekly_hours: number | null
        }
        Insert: {
          allocation_id: string
          created_at?: string
          monthly_cost?: number | null
          updated_at?: string
          weekly_hours?: number | null
        }
        Update: {
          allocation_id?: string
          created_at?: string
          monthly_cost?: number | null
          updated_at?: string
          weekly_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_allocation_cost_metrics_allocation"
            columns: ["allocation_id"]
            isOneToOne: true
            referencedRelation: "allocations"
            referencedColumns: ["id"]
          },
        ]
      }
      operations: {
        Row: {
          archived_at: string | null
          client_id: string
          created_at: string
          diagnostic_id: string | null
          end_date: string | null
          id: string
          is_delivery: boolean
          name: string
          catalog_group:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          product_line: Database["public"]["Enums"]["product_line"] | null
          resolution_hours: number | null
          response_hours: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["operation_status"]
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          client_id: string
          created_at?: string
          diagnostic_id?: string | null
          end_date?: string | null
          id?: string
          is_delivery?: boolean
          name: string
          catalog_group?:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          product_line?: Database["public"]["Enums"]["product_line"] | null
          resolution_hours?: number | null
          response_hours?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["operation_status"]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          created_at?: string
          diagnostic_id?: string | null
          end_date?: string | null
          id?: string
          is_delivery?: boolean
          name?: string
          catalog_group?:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          product_line?: Database["public"]["Enums"]["product_line"] | null
          resolution_hours?: number | null
          response_hours?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["operation_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operations_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operations_diagnostic_id"
            columns: ["diagnostic_id"]
            isOneToOne: false
            referencedRelation: "diagnostics"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_commission_payouts: {
        Row: {
          amount: number
          client_id: string | null
          competence: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          paid_on: string
          partner_id: string
          source_charge_disbursement_id: string | null
        }
        Insert: {
          amount: number
          client_id?: string | null
          competence: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          paid_on: string
          partner_id: string
          source_charge_disbursement_id?: string | null
        }
        Update: {
          amount?: number
          client_id?: string | null
          competence?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          paid_on?: string
          partner_id?: string
          source_charge_disbursement_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_partner_payouts_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_partner_payouts_partner"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_referrals: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          operation_id: string | null
          partner_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          operation_id?: string | null
          partner_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          operation_id?: string | null
          partner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_partner_referrals_client"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_partner_referrals_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_partner_referrals_partner"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      persons: {
        Row: {
          archived_at: string | null
          client_id: string | null
          created_at: string
          email: string | null
          external_role: string | null
          id: string
          kind: Database["public"]["Enums"]["person_kind"]
          name: string
          specialty: string | null
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          external_role?: string | null
          id?: string
          kind: Database["public"]["Enums"]["person_kind"]
          name: string
          specialty?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          external_role?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["person_kind"]
          name?: string
          specialty?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_persons_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_areas: {
        Row: {
          area_id: string
          created_at: string
          created_by: string | null
          profile_id: string
        }
        Insert: {
          area_id: string
          created_at?: string
          created_by?: string | null
          profile_id: string
        }
        Update: {
          area_id?: string
          created_at?: string
          created_by?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_profile_areas_area_id"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_profile_areas_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_profile_areas_profile_id"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_partners: {
        Row: {
          archived_at: string | null
          commission_payment_day: number | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          profile_id: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          commission_payment_day?: number | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          profile_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          commission_payment_day?: number | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          profile_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_referral_partners_profile"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string | null
          person_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id: string
          name?: string | null
          person_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string | null
          person_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_profiles_person_id"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_idempotent_responses: {
        Row: {
          created_at: string
          idempotency_key: string
          profile_id: string
          result: Json
          scope: string
        }
        Insert: {
          created_at?: string
          idempotency_key: string
          profile_id: string
          result: Json
          scope: string
        }
        Update: {
          created_at?: string
          idempotency_key?: string
          profile_id?: string
          result?: Json
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_mcp_idempotent_profile_id"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_agent_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          last_used_at: string | null
          name: string
          profile_id: string
          revoked_at: string | null
          scopes: Database["public"]["Enums"]["mcp_agent_token_scope"][]
          token_fingerprint: string
          token_hash: string
          token_prefix: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          token_prefix?: string | null
          id?: string
          last_used_at?: string | null
          name: string
          profile_id: string
          revoked_at?: string | null
          scopes?: Database["public"]["Enums"]["mcp_agent_token_scope"][]
          token_fingerprint: string
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          profile_id?: string
          revoked_at?: string | null
          scopes?: Database["public"]["Enums"]["mcp_agent_token_scope"][]
          token_fingerprint?: string
          token_hash?: string
          token_prefix?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_pat_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_pat_profile_id"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      public_links: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          label: string | null
          last_accessed_at: string | null
          operation_id: string
          revoked_at: string | null
          token: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          last_accessed_at?: string | null
          operation_id: string
          revoked_at?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          last_accessed_at?: string | null
          operation_id?: string
          revoked_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_public_links_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_win_catalog: {
        Row: {
          archived_at: string | null
          created_at: string
          default_impact_pct: number | null
          description: string | null
          id: string
          suggested_villain_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_impact_pct?: number | null
          description?: string | null
          id?: string
          suggested_villain_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_impact_pct?: number | null
          description?: string | null
          id?: string
          suggested_villain_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_qwc_villain"
            columns: ["suggested_villain_id"]
            isOneToOne: false
            referencedRelation: "villains"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_win_impacts: {
        Row: {
          created_at: string
          id: string
          impact_pct: number
          operation_villain_id: string
          quick_win_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          impact_pct: number
          operation_villain_id: string
          quick_win_id: string
        }
        Update: {
          created_at?: string
          id?: string
          impact_pct?: number
          operation_villain_id?: string
          quick_win_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_quick_win_impacts_operation_villain_id"
            columns: ["operation_villain_id"]
            isOneToOne: false
            referencedRelation: "operation_villains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_quick_win_impacts_quick_win_id"
            columns: ["quick_win_id"]
            isOneToOne: false
            referencedRelation: "quick_wins"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_wins: {
        Row: {
          created_at: string
          description: string | null
          executor_id: string | null
          frente_id: string | null
          happened_at: string
          id: string
          operation_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          executor_id?: string | null
          frente_id?: string | null
          happened_at?: string
          id?: string
          operation_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          executor_id?: string | null
          frente_id?: string | null
          happened_at?: string
          id?: string
          operation_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_quick_wins_frente_id"
            columns: ["frente_id"]
            isOneToOne: false
            referencedRelation: "frentes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_quick_wins_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_products: {
        Row: {
          archived_at: string | null
          catalog_group:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          catalog_kind: Database["public"]["Enums"]["catalog_offer_kind"]
          content_ref: string | null
          created_at: string
          default_cycle_type:
            | Database["public"]["Enums"]["frente_cycle_type"]
            | null
          description: string | null
          id: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          catalog_group?:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          catalog_kind?: Database["public"]["Enums"]["catalog_offer_kind"]
          content_ref?: string | null
          created_at?: string
          default_cycle_type?:
            | Database["public"]["Enums"]["frente_cycle_type"]
            | null
          description?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          catalog_group?:
            | Database["public"]["Enums"]["catalog_offer_group"]
            | null
          catalog_kind?: Database["public"]["Enums"]["catalog_offer_kind"]
          content_ref?: string | null
          created_at?: string
          default_cycle_type?:
            | Database["public"]["Enums"]["frente_cycle_type"]
            | null
          description?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      ntfy_message_receipts: {
        Row: {
          created_at: string
          incident_id: string | null
          ntfy_message_id: string
          outcome: string
          payload: Json
          received_at: string
          topic: string
          unmapped_alert_id: string | null
        }
        Insert: {
          created_at?: string
          incident_id?: string | null
          ntfy_message_id: string
          outcome: string
          payload: Json
          received_at: string
          topic: string
          unmapped_alert_id?: string | null
        }
        Update: {
          created_at?: string
          incident_id?: string | null
          ntfy_message_id?: string
          outcome?: string
          payload?: Json
          received_at?: string
          topic?: string
          unmapped_alert_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_ntfy_receipts_incident"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "sla_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ntfy_receipts_unmapped"
            columns: ["unmapped_alert_id"]
            isOneToOne: false
            referencedRelation: "ntfy_unmapped_alerts"
            referencedColumns: ["id"]
          },
        ]
      }
      ntfy_unmapped_alerts: {
        Row: {
          created_at: string
          id: string
          message: string | null
          ntfy_message_id: string
          payload: Json
          priority: number | null
          received_at: string
          tags: string[] | null
          title: string | null
          topic: string
          triage_status: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          ntfy_message_id: string
          payload: Json
          priority?: number | null
          received_at: string
          tags?: string[] | null
          title?: string | null
          topic: string
          triage_status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          ntfy_message_id?: string
          payload?: Json
          priority?: number | null
          received_at?: string
          tags?: string[] | null
          title?: string | null
          topic?: string
          triage_status?: string
        }
        Relationships: []
      }
      operation_ntfy_topics: {
        Row: {
          created_at: string
          default_problem_origin: Database["public"]["Enums"]["sla_problem_origin"]
          id: string
          label: string | null
          operation_id: string
          priority_severity_map: Json
          recovery_tags: string[]
          topic: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_problem_origin?: Database["public"]["Enums"]["sla_problem_origin"]
          id?: string
          label?: string | null
          operation_id: string
          priority_severity_map?: Json
          recovery_tags?: string[]
          topic: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_problem_origin?: Database["public"]["Enums"]["sla_problem_origin"]
          id?: string
          label?: string | null
          operation_id?: string
          priority_severity_map?: Json
          recovery_tags?: string[]
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_ntfy_topics_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_incidents: {
        Row: {
          closed_via: string | null
          created_at: string
          dedupe_key: string | null
          description: string | null
          id: string
          last_occurrence_at: string | null
          ntfy_last_message_id: string | null
          ntfy_topic: string | null
          occurrence_count: number
          opened_at: string
          opened_by: string | null
          operation_id: string
          problem_origin: Database["public"]["Enums"]["sla_problem_origin"]
          resolved_at: string | null
          responded_at: string | null
          severity: Database["public"]["Enums"]["sla_severity"]
          source: Database["public"]["Enums"]["sla_incident_source"]
          status: Database["public"]["Enums"]["sla_incident_status"]
          title: string
          updated_at: string
        }
        Insert: {
          closed_via?: string | null
          created_at?: string
          dedupe_key?: string | null
          description?: string | null
          id?: string
          last_occurrence_at?: string | null
          ntfy_last_message_id?: string | null
          ntfy_topic?: string | null
          occurrence_count?: number
          opened_at?: string
          opened_by?: string | null
          operation_id: string
          problem_origin?: Database["public"]["Enums"]["sla_problem_origin"]
          resolved_at?: string | null
          responded_at?: string | null
          severity?: Database["public"]["Enums"]["sla_severity"]
          source?: Database["public"]["Enums"]["sla_incident_source"]
          status?: Database["public"]["Enums"]["sla_incident_status"]
          title: string
          updated_at?: string
        }
        Update: {
          closed_via?: string | null
          created_at?: string
          dedupe_key?: string | null
          description?: string | null
          id?: string
          last_occurrence_at?: string | null
          ntfy_last_message_id?: string | null
          ntfy_topic?: string | null
          occurrence_count?: number
          opened_at?: string
          opened_by?: string | null
          operation_id?: string
          problem_origin?: Database["public"]["Enums"]["sla_problem_origin"]
          resolved_at?: string | null
          responded_at?: string | null
          severity?: Database["public"]["Enums"]["sla_severity"]
          source?: Database["public"]["Enums"]["sla_incident_source"]
          status?: Database["public"]["Enums"]["sla_incident_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_sla_incidents_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      task_assignees: {
        Row: {
          created_at: string
          person_id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          person_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          person_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_assignees_person_id"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_assignees_task_id"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_comments: {
        Row: {
          author_profile_id: string
          body: string
          created_at: string
          id: string
          operation_id: string
          updated_at: string
        }
        Insert: {
          author_profile_id?: string
          body: string
          created_at?: string
          id?: string
          operation_id: string
          updated_at?: string
        }
        Update: {
          author_profile_id?: string
          body?: string
          created_at?: string
          id?: string
          operation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_operation_comments_author"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_operation_comments_operation"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      task_comments: {
        Row: {
          author_profile_id: string
          body: string
          created_at: string
          id: string
          task_id: string
          updated_at: string
        }
        Insert: {
          author_profile_id?: string
          body: string
          created_at?: string
          id?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          author_profile_id?: string
          body?: string
          created_at?: string
          id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_comments_author"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_comments_task"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_webhook_destinations: {
        Row: {
          created_at: string
          enabled: boolean
          event_task_comment_added: boolean
          event_task_completed: boolean
          event_task_created: boolean
          event_task_status_changed: boolean
          id: string
          name: string
          signing_secret_prefix: string | null
          target_url: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          event_task_comment_added?: boolean
          event_task_completed?: boolean
          event_task_created?: boolean
          event_task_status_changed?: boolean
          id?: string
          name: string
          signing_secret_prefix?: string | null
          target_url: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          event_task_comment_added?: boolean
          event_task_completed?: boolean
          event_task_created?: boolean
          event_task_status_changed?: boolean
          id?: string
          name?: string
          signing_secret_prefix?: string | null
          target_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_webhook_destination_secrets: {
        Row: {
          destination_id: string
          secret_prefix: string
          signing_secret: string
          updated_at: string
        }
        Insert: {
          destination_id: string
          secret_prefix: string
          signing_secret: string
          updated_at?: string
        }
        Update: {
          destination_id?: string
          secret_prefix?: string
          signing_secret?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_webhook_destination_secrets_destination"
            columns: ["destination_id"]
            isOneToOne: true
            referencedRelation: "task_webhook_destinations"
            referencedColumns: ["id"]
          },
        ]
      }
      task_webhook_outbox: {
        Row: {
          actor_snapshot: Json
          attempt_count: number
          comment_id: string | null
          created_at: string
          delivered_at: string | null
          destination_id: string
          event_type: string
          id: string
          idempotency_key: string
          last_error: string | null
          last_http_status: number | null
          last_response_excerpt: string | null
          locked_until: string | null
          next_attempt_at: string
          occurred_at: string
          payload: Json
          status: Database["public"]["Enums"]["task_webhook_outbox_status"]
          task_id: string | null
          task_new_status: string | null
          task_previous_status: string | null
          updated_at: string
        }
        Insert: {
          actor_snapshot?: Json
          attempt_count?: number
          comment_id?: string | null
          created_at?: string
          delivered_at?: string | null
          destination_id: string
          event_type: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          last_http_status?: number | null
          last_response_excerpt?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          occurred_at?: string
          payload?: Json
          status?: Database["public"]["Enums"]["task_webhook_outbox_status"]
          task_id?: string | null
          task_new_status?: string | null
          task_previous_status?: string | null
          updated_at?: string
        }
        Update: {
          actor_snapshot?: Json
          attempt_count?: number
          comment_id?: string | null
          created_at?: string
          delivered_at?: string | null
          destination_id?: string
          event_type?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          last_http_status?: number | null
          last_response_excerpt?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          occurred_at?: string
          payload?: Json
          status?: Database["public"]["Enums"]["task_webhook_outbox_status"]
          task_id?: string | null
          task_new_status?: string | null
          task_previous_status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_webhook_outbox_comment"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "task_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_webhook_outbox_destination"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "task_webhook_destinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_webhook_outbox_task"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_webhook_enqueue_errors: {
        Row: {
          comment_id: string | null
          context: string
          created_at: string
          id: string
          message: string
          sqlstate: string | null
          task_id: string | null
        }
        Insert: {
          comment_id?: string | null
          context: string
          created_at?: string
          id?: string
          message: string
          sqlstate?: string | null
          task_id?: string | null
        }
        Update: {
          comment_id?: string | null
          context?: string
          created_at?: string
          id?: string
          message?: string
          sqlstate?: string | null
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_webhook_enqueue_errors_comment"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "task_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_webhook_enqueue_errors_task"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_checklist_items: {
        Row: {
          created_at: string
          created_by: string
          done: boolean
          id: string
          label: string
          task_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          done?: boolean
          id?: string
          label: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          done?: boolean
          id?: string
          label?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_delivery_versions: {
        Row: {
          created_at: string
          created_by: string
          file_id: string | null
          delivery_url: string | null
          delivery_description: string | null
          id: string
          is_current: boolean
          note: string | null
          task_id: string
          version_no: number
        }
        Insert: {
          created_at?: string
          created_by: string
          file_id?: string | null
          delivery_url?: string | null
          delivery_description?: string | null
          id?: string
          is_current?: boolean
          note?: string | null
          task_id: string
          version_no: number
        }
        Update: {
          created_at?: string
          created_by?: string
          file_id?: string | null
          delivery_url?: string | null
          delivery_description?: string | null
          id?: string
          is_current?: boolean
          note?: string | null
          task_id?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "task_delivery_versions_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: true
            referencedRelation: "task_files"
            referencedColumns: ["id"]
          },
        ]
      }
      task_design_references: {
        Row: {
          created_at: string
          created_by: string
          id: string
          label: string
          task_id: string
          url: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          label: string
          task_id: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          label?: string
          task_id?: string
          url?: string
        }
        Relationships: []
      }
      task_files: {
        Row: {
          comment_id: string | null
          created_at: string
          filename: string
          id: string
          mime_type: string
          purpose: "comment" | "reference" | "delivery"
          size_bytes: number
          storage_path: string
          task_id: string
          uploaded_by: string
          verified_at: string | null
        }
        Insert: {
          comment_id?: string | null
          created_at?: string
          filename: string
          id?: string
          mime_type: string
          purpose: "comment" | "reference" | "delivery"
          size_bytes: number
          storage_path: string
          task_id: string
          uploaded_by?: string
          verified_at?: string | null
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          filename?: string
          id?: string
          mime_type?: string
          purpose?: "comment" | "reference" | "delivery"
          size_bytes?: number
          storage_path?: string
          task_id?: string
          uploaded_by?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      task_review_events: {
        Row: {
          action: "submitted" | "approved" | "changes_requested" | "version_added"
          actor_profile_id: string
          created_at: string
          id: string
          reason: string | null
          task_id: string
          version_id: string | null
        }
        Insert: {
          action: "submitted" | "approved" | "changes_requested" | "version_added"
          actor_profile_id: string
          created_at?: string
          id?: string
          reason?: string | null
          task_id: string
          version_id?: string | null
        }
        Update: {
          action?: "submitted" | "approved" | "changes_requested" | "version_added"
          actor_profile_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          task_id?: string
          version_id?: string | null
        }
        Relationships: []
      }
      task_status_catalog: {
        Row: {
          archived_at: string | null
          created_at: string
          is_active: boolean
          is_system: boolean
          key: string
          label: string
          pill_variant: string
          semantic_category: Database["public"]["Enums"]["task_status_semantic"]
          sort_order: number
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          is_active?: boolean
          is_system?: boolean
          key: string
          label: string
          pill_variant?: string
          semantic_category: Database["public"]["Enums"]["task_status_semantic"]
          sort_order: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          is_active?: boolean
          is_system?: boolean
          key?: string
          label?: string
          pill_variant?: string
          semantic_category?: Database["public"]["Enums"]["task_status_semantic"]
          sort_order?: number
        }
        Relationships: []
      }
      task_template_items: {
        Row: {
          created_at: string
          default_status: string | null
          description: string | null
          due_offset_days: number | null
          id: string
          parent_item_id: string | null
          sort_order: number
          task_kind: string
          template_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_status?: string | null
          description?: string | null
          due_offset_days?: number | null
          id?: string
          parent_item_id?: string | null
          sort_order?: number
          task_kind?: string
          template_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_status?: string | null
          description?: string | null
          due_offset_days?: number | null
          id?: string
          parent_item_id?: string | null
          sort_order?: number
          task_kind?: string
          template_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_template_items_default_status"
            columns: ["default_status"]
            isOneToOne: false
            referencedRelation: "task_status_catalog"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "fk_task_template_items_parent"
            columns: ["parent_item_id"]
            isOneToOne: false
            referencedRelation: "task_template_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_task_template_items_template"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          archived_at: string | null
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          tags: string[] | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          tags?: string[] | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          tags?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_task_templates_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          design_approved_at: string | null
          design_approved_by: string | null
          design_approved_version_id: string | null
          task_kind: "general" | "design"
          design_briefing: string | null
          design_copy: string | null
          design_format: string | null
          design_dimensions: string | null
          design_quantity: number | null
          design_reviewer_id: string | null
          area_id: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          frente_id: string | null
          id: string
          operation_id: string
          parent_task_id: string | null
          quick_win_id: string | null
          sla_incident_id: string | null
          source_meeting_id: string | null
          start_date: string | null
          status: string
          tags: string[] | null
          title: string
          updated_at: string
        }
        Insert: {
          design_approved_at?: string | null
          design_approved_by?: string | null
          design_approved_version_id?: string | null
          task_kind?: "general" | "design"
          design_briefing?: string | null
          design_copy?: string | null
          design_format?: string | null
          design_dimensions?: string | null
          design_quantity?: number | null
          design_reviewer_id?: string | null
          area_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          frente_id?: string | null
          id?: string
          operation_id: string
          parent_task_id?: string | null
          quick_win_id?: string | null
          sla_incident_id?: string | null
          source_meeting_id?: string | null
          start_date?: string | null
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          design_approved_at?: string | null
          design_approved_by?: string | null
          design_approved_version_id?: string | null
          task_kind?: "general" | "design"
          design_briefing?: string | null
          design_copy?: string | null
          design_format?: string | null
          design_dimensions?: string | null
          design_quantity?: number | null
          design_reviewer_id?: string | null
          area_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          frente_id?: string | null
          id?: string
          operation_id?: string
          parent_task_id?: string | null
          quick_win_id?: string | null
          sla_incident_id?: string | null
          source_meeting_id?: string | null
          start_date?: string | null
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_tasks_area_id"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_frente_id"
            columns: ["frente_id"]
            isOneToOne: false
            referencedRelation: "frentes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_operation_id"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_parent_task_id"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_quick_win_id"
            columns: ["quick_win_id"]
            isOneToOne: false
            referencedRelation: "quick_wins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_sla_incident_id"
            columns: ["sla_incident_id"]
            isOneToOne: false
            referencedRelation: "sla_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tasks_source_meeting_id"
            columns: ["source_meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      zapsign_webhook_events: {
        Row: {
          created_at: string
          dedupe_key: string
          doc_token: string
          error_message: string | null
          event_type: string
          id: string
          payload: Json
          processed_at: string | null
          signer_token: string | null
          status: string
        }
        Insert: {
          created_at?: string
          dedupe_key: string
          doc_token: string
          error_message?: string | null
          event_type: string
          id?: string
          payload: Json
          processed_at?: string | null
          signer_token?: string | null
          status: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          doc_token?: string
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          signer_token?: string | null
          status?: string
        }
        Relationships: []
      }
      villains: {
        Row: {
          archived_at: string | null
          created_at: string
          description: string
          display_order: number
          icon_name: string
          id: string
          name: string
          pill_variant: string
          quote: string
          slug: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          description: string
          display_order: number
          icon_name: string
          id?: string
          name: string
          pill_variant: string
          quote: string
          slug: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          description?: string
          display_order?: number
          icon_name?: string
          id?: string
          name?: string
          pill_variant?: string
          quote?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      profile_display_names: {
        Row: {
          display_name: string | null
          profile_id: string
        }
        Relationships: []
      }
    }
    Functions: {
      finalize_task_file: {
        Args: { p_file_id: string; p_mime: string; p_size: number }
        Returns: string
      }
      create_design_delivery_version: {
        Args: { p_file_id: string; p_note?: string | null; p_task_id: string }
        Returns: string
      }
      register_design_delivery_version: {
        Args: { p_task_id: string; p_delivery_url?: string | null; p_delivery_description?: string | null; p_note?: string | null }
        Returns: string
      }
      get_design_delivery_summaries: {
        Args: { p_task_ids: string[] }
        Returns: { task_id: string; task_snapshot: Json; current_delivery_version: Json; review: Json }[]
      }
      decide_design_review: {
        Args: { p_decision: string; p_reason: string; p_task_id: string; p_version_id: string }
        Returns: string
      }
      submit_design_review: {
        Args: { p_task_id: string }
        Returns: string
      }
      can_write_task: {
        Args: { t_id: string }
        Returns: boolean
      }
      list_design_reviewers: {
        Args: { p_area_id?: string | null; p_operation_id: string }
        Returns: { id: string; name: string }[]
      }
      replace_task_assignees: {
        Args: { p_task_id: string; p_person_ids: string[] }
        Returns: undefined
      }
      task_webhook_actor_snapshot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      create_task_webhook_destination: {
        Args: {
          p_name: string
          p_target_url: string
          p_signing_secret: string
          p_enabled?: boolean
          p_event_task_created?: boolean
          p_event_task_status_changed?: boolean
          p_event_task_completed?: boolean
          p_event_task_comment_added?: boolean
        }
        Returns: Json
      }
      update_task_webhook_destination: {
        Args: {
          p_id: string
          p_name?: string | null
          p_target_url?: string | null
          p_enabled?: boolean | null
          p_event_task_created?: boolean | null
          p_event_task_status_changed?: boolean | null
          p_event_task_completed?: boolean | null
          p_event_task_comment_added?: boolean | null
          p_signing_secret?: string | null
        }
        Returns: Json
      }
      enqueue_task_webhook_test: {
        Args: { p_destination_id: string }
        Returns: Json
      }
      claim_task_webhook_outbox_batch: {
        Args: { p_limit?: number }
        Returns: {
          outbox_id: string
          destination_id: string
          target_url: string
          signing_secret: string
          event_type: string
          task_id: string | null
          comment_id: string | null
          occurred_at: string
          actor_snapshot: Json
          task_previous_status: string | null
          task_new_status: string | null
          payload: Json
          attempt_count: number
        }[]
      }
      finish_task_webhook_outbox_delivery: {
        Args: {
          p_outbox_id: string
          p_ok: boolean
          p_http_status?: number
          p_response_excerpt?: string
          p_error?: string
        }
        Returns: undefined
      }
      promote_step: {
        Args: {
          p_step: string
          p_caller?: string
          p_explicit_frente?: string | null
          p_title?: string | null
          p_description?: string | null
          p_assignee?: string | null
          p_fallback_title?: string | null
          p_fallback_description?: string | null
        }
        Returns: Json
      }
      archive_client_cascade: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      archive_client_impact: {
        Args: { p_client_id: string }
        Returns: {
          alocacoes: number
          frentes: number
          operacoes: number
        }[]
      }
      archive_frente_cascade: {
        Args: { p_frente_id: string }
        Returns: undefined
      }
      archive_operation_cascade: {
        Args: { p_operation_id: string }
        Returns: undefined
      }
      archive_operation_impact: {
        Args: { p_operation_id: string }
        Returns: {
          alocacoes: number
          frentes: number
        }[]
      }
      area_can_reach_operation: {
        Args: { p_area_id: string; p_op_id: string }
        Returns: boolean
      }
      can_access_client_vault: {
        Args: { p_client_id: string }
        Returns: boolean
      }
      resolve_operation_notification_webhook: {
        Args: { p_operation_id: string }
        Returns: string
      }
      catalog_picker_villains: {
        Args: { p_operation_id: string }
        Returns: {
          icon_name: string
          id: string
          name: string
          slug: string
        }[]
      }
      catalog_picker_quick_wins: {
        Args: { p_operation_id: string }
        Returns: { id: string; title: string }[]
      }
      catalog_picker_service_products: {
        Args: { p_operation_id: string }
        Returns: {
          catalog_group: string
          catalog_kind: string
          default_cycle_type: Database["public"]["Enums"]["frente_cycle_type"]
          id: string
          name: string
          slug: string
          sort_order: number
        }[]
      }
      can_read_operation: { Args: { op_id: string }; Returns: boolean }
      can_see_operation: { Args: { op_id: string }; Returns: boolean }
      current_referral_partner_id: { Args: Record<PropertyKey, never>; Returns: string }
      is_partner: { Args: Record<PropertyKey, never>; Returns: boolean }
      partner_commission_payment_due_date: {
        Args: { p_payment_day: number | null; p_generating_month: string }
        Returns: string
      }
      partner_portal_snapshot: {
        Args: { p_months_back?: number }
        Returns: Json
      }
      partner_portal_snapshot_for_admin: {
        Args: { p_partner_id: string; p_months_back?: number }
        Returns: Json
      }
      can_see_task: { Args: { t_id: string }; Returns: boolean }
      can_read_activity_subject: {
        Args: {
          p_subject_id: string
          p_subject_type: Database["public"]["Enums"]["activity_subject_type"]
        }
        Returns: boolean
      }
      create_mcp_agent_token: {
        Args: {
          p_expires_at: string | null
          p_name: string
          p_profile_id: string
          p_scopes: Database["public"]["Enums"]["mcp_agent_token_scope"][]
        }
        Returns: Json
      }
      revoke_mcp_agent_token: { Args: { p_id: string }; Returns: Json }
      verify_mcp_agent_token: { Args: { p_token_plaintext: string }; Returns: Json }
      mcp_token_fingerprint: { Args: { p_plaintext: string }; Returns: string }
      log_activity_event: {
        Args: {
          p_action: string
          p_client_id: string | null
          p_field_key: string | null
          p_metadata?: Json
          p_new_value: Json | null
          p_old_value: Json | null
          p_operation_id: string | null
          p_subject_id: string
          p_subject_type: Database["public"]["Enums"]["activity_subject_type"]
        }
        Returns: string
      }
      resolve_profile_display_name: {
        Args: { p_profile_id: string }
        Returns: string
      }
      set_profile_display_name: {
        Args: { p_profile_id: string; p_name: string }
        Returns: undefined
      }
      is_admin: { Args: never; Returns: boolean }
      is_area_granted: { Args: { p_op_id: string }; Returns: boolean }
      restore_frente: { Args: { p_frente_id: string }; Returns: undefined }
      restore_operation: {
        Args: { p_operation_id: string }
        Returns: undefined
      }
      user_in_area: { Args: { p_area_id: string }; Returns: boolean }
      recalculate_pending_partner_commission_disbursements_for_cost: {
        Args: { p_operation_cost_id: string }
        Returns: Json
      }
      activate_partner_commission_rules_v2: {
        Args: { p_conversions?: Json }
        Returns: Json
      }
    }
    Enums: {
      activity_subject_type:
        | "client"
        | "operation"
        | "frente"
        | "task"
        | "client_contract"
        | "profile"
        | "meeting"
        | "decision"
        | "operation_risk_blocker"
        | "operation_cost"
        | "sla_incident"
        | "client_charge"
      client_custom_field_type:
        | "text"
        | "long_text"
        | "number"
        | "currency"
        | "date"
        | "select"
        | "multi_select"
        | "url"
      client_charge_disbursement_category: "comissao" | "outros"
      account_payable_category:
        | "ferramentas"
        | "servicos"
        | "time"
        | "impostos"
        | "outros"
      account_payable_kind:
        | "operation_cost"
        | "tool_subscription"
        | "contractor"
        | "tax_das"
        | "other"
      account_payable_status: "prevista" | "paga" | "cancelada"
      financial_liability_kind:
        | "emprestimo"
        | "parcelamento_imposto"
        | "cartao_parcelado"
        | "fornecedor"
        | "outro"
      financial_liability_status: "ativo" | "quitado" | "renegociado"
      company_payable_category:
        | "ferramentas"
        | "servicos"
        | "time"
        | "impostos"
        | "outros"
      commission_disbursement_kind: "percent" | "fixed_monthly"
      client_charge_type: "mensalidade" | "implantacao" | "avulsa"
      client_charge_discount_kind: "none" | "fixed" | "percent"
      client_acquisition_cost_category:
        | "anuncios_midia"
        | "horas_venda_diagnostico"
        | "comissao_indicacao"
        | "ferramentas"
        | "outros"
      client_credential_audit_action:
        | "create"
        | "update"
        | "archive"
        | "delete"
        | "reveal"
        | "copy"
      client_charge_status:
        | "prevista"
        | "emitida"
        | "paga"
        | "atrasada"
        | "cancelada"
      operation_cost_commission_mode: "percent" | "fixed_monthly"
      operation_cost_category:
        | "comissoes"
        | "servicos_terceiros"
        | "time"
        | "infra"
        | "a_classificar"
      operation_risk_kind: "risk" | "blocker"
      operation_risk_origin: "dryos" | "client" | "vendor"
      operation_risk_severity: "low" | "medium" | "high"
      operation_risk_status: "open" | "mitigated" | "resolved"
      allocation_role: "responsavel" | "executor" | "aprovador" | "plantao"
      attachment_visibility: "interno" | "cliente"
      catalog_offer_group:
        | "funcionarios_digitais"
        | "automacoes"
        | "dryos_os"
        | "revenue"
        | "studio"
      catalog_offer_kind: "product" | "plan" | "studio_category"
      cost_recurrence: "mensal" | "unica"
      decision_visibility: "interno" | "cliente"
      frente_cycle_type: "a" | "b" | "c" | "d" | "e"
      frente_domain: "infra" | "dados_analiticos" | "dados_tecnicos"
      frente_phase: "descoberta" | "execucao" | "entrega" | "encerrada"
      meeting_visibility: "interno" | "cliente"
      operation_status:
        | "em_construcao"
        | "em_operacao"
        | "janela_critica"
        | "arquivada"
        | "concluida"
        | "cancelada"
      person_kind: "internal" | "external"
      product_line: "core" | "spark" | "studio"
      product_recommendation: "core" | "spark" | "studio"
      recurrence: "mensal" | "trimestral" | "anual" | "unica"
      severity_level: "low" | "medium" | "high" | "critical"
      sla_incident_source: "manual" | "mcp" | "ntfy"
      sla_incident_status: "open" | "responded" | "resolved" | "cancelled"
      sla_problem_origin: "dryos" | "client" | "vendor" | "unclassified"
      sla_severity: "low" | "medium" | "high"
      task_webhook_outbox_status:
        | "pending"
        | "processing"
        | "delivered"
        | "failed"
        | "dead"
      task_status_semantic:
        | "open"
        | "in_progress"
        | "waiting"
        | "review"
        | "done"
      user_role: "admin" | "member" | "partner"
      client_contract_status:
        | "rascunho"
        | "aguardando_assinatura"
        | "vigente"
        | "encerrada"
        | "em_teste"
      client_registration_invitation_status:
        | "enviado"
        | "preenchido"
        | "aprovado"
        | "expirado"
        | "cancelado"
      client_web_profile_kind:
        | "website"
        | "instagram"
        | "tiktok"
        | "google_business"
      client_journey_status:
        | "em_cadastro"
        | "onboarding_pendente"
        | "onboarding_agendado"
        | "em_implantacao"
        | "ativo"
        | "pausado"
        | "encerrado"
      google_calendar_sync_status:
        | "synced"
        | "pending"
        | "failed"
        | "skipped"
      meeting_kind: "general" | "onboarding"
      mcp_agent_token_scope: "read" | "write"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      activity_subject_type: [
        "client",
        "operation",
        "frente",
        "task",
        "client_contract",
        "profile",
        "meeting",
        "decision",
        "operation_risk_blocker",
        "operation_cost",
        "sla_incident",
        "client_charge",
      ],
      client_charge_disbursement_category: ["comissao", "outros"],
      account_payable_category: [
        "ferramentas",
        "servicos",
        "time",
        "impostos",
        "outros",
      ],
      account_payable_kind: [
        "operation_cost",
        "tool_subscription",
        "contractor",
        "tax_das",
        "other",
      ],
      account_payable_status: ["prevista", "paga", "cancelada"],
      financial_liability_kind: [
        "emprestimo",
        "parcelamento_imposto",
        "cartao_parcelado",
        "fornecedor",
        "outro",
      ],
      financial_liability_status: ["ativo", "quitado", "renegociado"],
      company_payable_category: [
        "ferramentas",
        "servicos",
        "time",
        "impostos",
        "outros",
      ],
      commission_disbursement_kind: ["percent", "fixed_monthly"],
      client_charge_type: ["mensalidade", "implantacao", "avulsa"],
      client_charge_discount_kind: ["none", "fixed", "percent"],
      client_acquisition_cost_category: [
        "anuncios_midia",
        "horas_venda_diagnostico",
        "comissao_indicacao",
        "ferramentas",
        "outros",
      ],
      client_credential_audit_action: [
        "create",
        "update",
        "archive",
        "delete",
        "reveal",
        "copy",
      ],
      client_charge_status: [
        "prevista",
        "emitida",
        "paga",
        "atrasada",
        "cancelada",
      ],
      operation_cost_commission_mode: ["percent", "fixed_monthly"],
      operation_cost_category: [
        "comissoes",
        "servicos_terceiros",
        "time",
        "infra",
        "a_classificar",
      ],
      operation_risk_kind: ["risk", "blocker"],
      operation_risk_origin: ["dryos", "client", "vendor"],
      operation_risk_severity: ["low", "medium", "high"],
      operation_risk_status: ["open", "mitigated", "resolved"],
      allocation_role: ["responsavel", "executor", "aprovador", "plantao"],
      attachment_visibility: ["interno", "cliente"],
      catalog_offer_group: [
        "funcionarios_digitais",
        "automacoes",
        "dryos_os",
        "revenue",
        "studio",
      ],
      catalog_offer_kind: ["product", "plan", "studio_category"],
      cost_recurrence: ["mensal", "unica"],
      decision_visibility: ["interno", "cliente"],
      frente_cycle_type: ["a", "b", "c", "d", "e"],
      frente_domain: ["infra", "dados_analiticos", "dados_tecnicos"],
      frente_phase: ["descoberta", "execucao", "entrega", "encerrada"],
      meeting_visibility: ["interno", "cliente"],
      operation_status: [
        "em_construcao",
        "em_operacao",
        "janela_critica",
        "arquivada",
        "concluida",
        "cancelada",
      ],
      person_kind: ["internal", "external"],
      product_line: ["core", "spark", "studio"],
      product_recommendation: ["core", "spark", "studio"],
      recurrence: ["mensal", "trimestral", "anual", "unica"],
      severity_level: ["low", "medium", "high", "critical"],
      sla_incident_source: ["manual", "mcp", "ntfy"],
      sla_incident_status: ["open", "responded", "resolved", "cancelled"],
      sla_problem_origin: ["dryos", "client", "vendor", "unclassified"],
      sla_severity: ["low", "medium", "high"],
      task_webhook_outbox_status: [
        "pending",
        "processing",
        "delivered",
        "failed",
        "dead",
      ],
      task_status_semantic: [
        "open",
        "in_progress",
        "waiting",
        "review",
        "done",
      ],
      user_role: ["admin", "member", "partner"],
      client_contract_status: [
        "rascunho",
        "aguardando_assinatura",
        "vigente",
        "encerrada",
        "em_teste",
      ],
      client_registration_invitation_status: [
        "enviado",
        "preenchido",
        "aprovado",
        "expirado",
        "cancelado",
      ],
      client_web_profile_kind: [
        "website",
        "instagram",
        "tiktok",
        "google_business",
      ],
      client_custom_field_type: [
        "text",
        "long_text",
        "number",
        "currency",
        "date",
        "select",
        "multi_select",
        "url",
      ],
      client_journey_status: [
        "em_cadastro",
        "onboarding_pendente",
        "onboarding_agendado",
        "em_implantacao",
        "ativo",
        "pausado",
        "encerrado",
      ],
      google_calendar_sync_status: [
        "synced",
        "pending",
        "failed",
        "skipped",
      ],
      meeting_kind: ["general", "onboarding"],
      mcp_agent_token_scope: ["read", "write"],
    },
  },
} as const

