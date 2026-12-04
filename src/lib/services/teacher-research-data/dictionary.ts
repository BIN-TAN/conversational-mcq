import { stringify } from "csv-stringify/sync";
import { processEventTypes } from "@/lib/domain/enums";
import { PROFILE_PROVENANCE_COLUMNS, PROFILE_EVIDENCE_COLUMNS, PROFILE_FIELD_DEFINITIONS } from "@/lib/services/student-assessment/profile-record";
import { measurementAvailability } from "./measurement-availability";
import { RAPID_SELECTION_THRESHOLD_MS } from "@/lib/services/student-assessment/interpretation-v8/rules";
import { FIRST_OPTION_SELECTION_SOURCES } from "@/lib/services/student-assessment/timing-contract";
import { CONVERSATION_UPDATE_SUMMARY_COLUMNS, CONVERSATION_UPDATE_SUMMARY_DEFINITIONS, UNDERSTANDING_SUMMARY_COLUMNS, UNDERSTANDING_SUMMARY_DEFINITIONS } from "@/lib/services/student-assessment/learning-profile-summary";
import {
  INTERPRETATION_V8_MEASUREMENT_LEVELS,
  INTERPRETATION_V8_PROFILE_COLUMNS,
  INTERPRETATION_V8_RESTRICTED_COLUMNS,
  INTERPRETATION_V8_RESTRICTED_TABLES,
  INTERPRETATION_V8_ROW_FUNCTIONS,
  INTERPRETATION_V8_TABLE_COLUMNS,
  INTERPRETATION_V8_TABLES,
  ITEM_ADMINISTRATION_V4_COLUMNS,
  interpretationV8ColumnDoc,
  interpretationV8LegacyNote,
  type InterpretationV8Table,
  type V8ColumnDoc
} from "./interpretation-v8-dictionary";
import {
  STUDY_PARTICIPATION_ATTEMPT_POLICY,
  STUDY_PARTICIPATION_MEASUREMENT_LEVELS,
  STUDY_PARTICIPATION_NOT_APPLICABLE,
  STUDY_PARTICIPATION_RESTRICTED_COLUMNS,
  STUDY_PARTICIPATION_RESTRICTED_TABLES,
  STUDY_PARTICIPATION_ROW_FUNCTIONS,
  STUDY_PARTICIPATION_TABLE_COLUMNS,
  STUDY_PARTICIPATION_TABLES,
  studyParticipationColumnDoc,
  type StudyParticipationTable
} from "./study-participation-dictionary";
import {
  ITEM_WORDING_CORRECTIONS_ATTEMPT_POLICY,
  ITEM_WORDING_CORRECTIONS_MEASUREMENT_LEVEL,
  ITEM_WORDING_CORRECTIONS_NOT_APPLICABLE,
  ITEM_WORDING_CORRECTIONS_RESTRICTED_COLUMNS,
  ITEM_WORDING_CORRECTIONS_ROW_FUNCTION,
  ITEM_WORDING_CORRECTIONS_SOURCE_FILE,
  ITEM_WORDING_CORRECTIONS_TABLE_COLUMNS,
  ITEM_WORDING_CORRECTIONS_TABLES,
  isItemWordingCorrectionsTable,
  itemWordingCorrectionColumnDoc
} from "./item-wording-corrections-dictionary";

export const RESEARCH_DATASET_EXPORT_VERSION = "research-dataset-v2" as const;
export const ANALYSIS_READY_EXPORT_VERSION = RESEARCH_DATASET_EXPORT_VERSION;
export const RESEARCH_DATA_DICTIONARY_VERSION = "research-data-dictionary-v3" as const;
export const RESEARCH_DATA_DICTIONARY_SCHEMA_VERSION = "research-data-dictionary-v3" as const;

export const RESEARCH_DATASET_TABLES = [
  "sessions",
  "item_responses",
  "process_events",
  "conversation_turns",
  "agent_activity_records",
  "assessment_content",
  "assessment_summary",
  ...INTERPRETATION_V8_TABLES,
  ...ITEM_WORDING_CORRECTIONS_TABLES,
  ...STUDY_PARTICIPATION_TABLES
] as const;

export const ANALYSIS_READY_TABLES = RESEARCH_DATASET_TABLES;

export type AnalysisReadyTableName = (typeof RESEARCH_DATASET_TABLES)[number];

export const SESSIONS_COLUMNS = [
  ...PROFILE_PROVENANCE_COLUMNS,
  ...PROFILE_EVIDENCE_COLUMNS,
  "research_student_id",
  "student_id",
  "student_public_id",
  "research_pseudonym_version",
  "pseudonymization_method",
  "pseudonymization_version",
  "pseudonymization_key_fingerprint",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "session_public_id",
  "attempt_number",
  "assessment_family_public_id",
  "family_attempt_number",
  "export_run_public_id",
  "export_generated_at",
  "export_schema_version",
  "app_environment",
  "app_commit_sha",
  "database_instance_fingerprint",
  "context_schema_version",
  "assessment_context_hash",
  "assessment_title",
  "assessment_status",
  "folder_week_module",
  "release_at",
  "close_at",
  "session_status",
  "current_phase",
  "started_at",
  "last_activity_at",
  "completed_at",
  "resumed_at",
  "exited_at",
  "collecting_application_git_commit",
  "data_collection_rules_version",
  "data_collection_rules_changed_during_attempt",
  "attempt_tab_claim_count",
  "initial_package_sealed",
  "feedback_shown",
  "conversation_started",
  "conversation_student_message_count",
  "finish_chosen",
  "other_ai_tool_use",
  "other_ai_tool_use_reported_at",
  "evidence_stage",
  "attempt_lifecycle_status",
  "terminal_reason",
  "ended_by_actor",
  "pause_count",
  "resume_count",
  "last_runtime_state",
  "formative_activity_completion_status",
  "activity_skip_reason",
  "selected_navigation_destination",
  "assessment_completion_reason",
  "attempt_policy_version",
  "teacher_override_metadata",
  "actual_initial_item_count",
  "completed_initial_item_count",
  "current_item_index",
  "session_completion_status",
  "session_limitations",
  "session_wall_clock_elapsed_ms",
  "session_observation_end_at",
  "session_observation_end_source",
  "session_resumable_active_window_ms",
  "session_visible_window_ms",
  "session_active_interaction_time_ms",
  "session_idle_time_ms",
  "active_interaction_time_ms",
  "elapsed_session_time_ms",
  "timing_metric_available",
  "timing_metric_type",
  "total_idle_time_ms",
  "total_page_hidden_ms",
  "page_hidden_interval_count",
  "page_hidden_timing_quality_status",
  "idle_ratio",
  "long_pause_count",
  "total_long_pause_ms",
  "maximum_long_pause_ms",
  "timing_contract_version",
  "timing_source_version",
  "timing_quality_status",
  "timing_limitations",
  "derived_at",
  "instrumentation_complete",
  "item_response_count",
  "process_event_count",
  "conversation_turn_count",
  "agent_call_count",
  "total_input_tokens",
  "total_output_tokens",
  "total_tokens",
  "formative_activity_attempt_count",
  "post_activity_evidence_count",
  "diagnostic_snapshot_count",
  "assessment_specific_understanding_category",
  "reasoning_quality_category",
  "confidence_calibration_category",
  "evidence_limitation_codes",
  "growth_target",
  "answer_reveal_policy",
  "correctness_status_reveal_policy",
  "next_interaction_type",
  "package_completion_operation_id",
  "package_completion_workflow_stage",
  "package_completion_recovery_status",
  "canonical_runtime_state",
  "active_next_interaction_id",
  "active_activity_id",
  "display_acknowledgement",
  "display_event_contract_version",
  "answer_review_display_acknowledgement",
  "answer_review_display_event_contract_version",
  "conflict_recovery_metadata",
  "activity_type",
  "routing_policy_version",
  "activity_taxonomy_version",
  "evidence_profile_schema_version",
  "effective_evidence_package_hash",
  "engagement_review_category",
  "latest_student_safe_status",
  ...UNDERSTANDING_SUMMARY_COLUMNS,
  ...CONVERSATION_UPDATE_SUMMARY_COLUMNS,
  ...INTERPRETATION_V8_PROFILE_COLUMNS,
  "evidence_sufficiency",
  "interpretation_limitations",
  "unsupported_correct_response_count",
  "estimated_guessing_risk_max"
] as const;

export const ITEM_RESPONSES_COLUMNS = [
  "session_public_id",
  "attempt_number",
  "research_student_id",
  "student_id",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "item_public_id",
  "item_snapshot_public_id",
  "item_version",
  "item_order",
  "response_public_id",
  "media_snapshot_public_ids",
  "selected_option",
  "reasoning_text",
  "confidence_rating",
  "no_tempting_option",
  "tempting_option",
  "tempting_option_reason",
  "insufficient_knowledge_selected",
  "final_idk_selected",
  "ever_idk_selected",
  "ai_flagged_insufficient_knowledge",
  "skipped_item",
  "skipped_reasoning",
  "skipped_confidence",
  "response_finalized",
  "answer_explanation_revealed",
  "revealed_at",
  "reveal_trigger",
  "explanation_version",
  "student_display_acknowledged_at",
  "answer_review_explanation",
  "submitted_at",
  "revised_at",
  "revision_count",
  "correct_option",
  "correctness",
  "correctness_support_level",
  "unsupported_correct_response",
  "estimated_guessing_risk",
  "answer_selection_evidence_weight",
  "item_presented_at",
  "first_student_action_at",
  "time_to_first_action_ms",
  "time_to_first_response_action_ms",
  "first_option_selected_at",
  "time_to_first_option_selection_ms",
  "time_to_first_option_selection_source",
  "post_option_completion_time_ms",
  "reasoning_prompted_at",
  "reasoning_started_at",
  "reasoning_submitted_at",
  "reasoning_prompt_to_submission_ms",
  "reasoning_elapsed_time_ms",
  "reasoning_active_time_ms",
  "reasoning_active_typing_time_ms",
  "reasoning_input_elapsed_time_ms",
  "reasoning_start_latency_ms",
  "confidence_prompted_at",
  "confidence_selected_at",
  "confidence_prompt_to_selection_ms",
  "confidence_response_time_ms",
  "tempting_option_prompted_at",
  "tempting_option_submitted_at",
  "tempting_option_response_time_ms",
  "last_student_action_at",
  "item_submitted_at",
  "last_action_to_submission_ms",
  "item_elapsed_response_time_ms",
  "item_response_time_ms",
  "timing_contract_version",
  "timing_source_version",
  "timing_quality_status",
  "timing_limitations",
  "derived_at",
  "instrumentation_complete",
  "option_selection_count",
  "option_revision_count",
  "reasoning_submission_count",
  "reasoning_revision_count",
  "confidence_selection_count",
  "confidence_revision_count",
  "navigation_event_count",
  "page_hidden_count",
  "blocked_paste_count",
  "longest_pause_ms",
  "first_explanation_length_chars",
  "final_explanation_length_chars",
  "final_explanation_word_count",
  "typing_activity_event_count",
  "response_quality_check_count",
  "response_quality_rejection_count",
  "insufficient_knowledge_count",
  "procedural_clarification_count",
  "content_question_count",
  "invalid_help_request_count",
  ...ITEM_ADMINISTRATION_V4_COLUMNS,
  "reasoning_quality_signal",
  "observed_evidence_summary",
  "misconception_hypothesis",
  "alternative_explanations",
  "evidence_sufficiency",
  "interpretation_limitations",
  "teacher_diagnostic_guidance_available",
  "teacher_guidance_considered",
  "diagnostic_snapshot_before",
  "diagnostic_snapshot_after"
] as const;

export const PROCESS_EVENTS_COLUMNS = [
  "event_public_id",
  "session_public_id",
  "research_student_id",
  "student_id",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "item_public_id",
  "item_snapshot_public_id",
  "event_sequence_index",
  "event_type",
  "event_category",
  "event_source",
  "phase",
  "occurred_at",
  "created_at",
  "client_occurred_at",
  "server_received_at",
  "persisted_at",
  "clock_source",
  "timing_contract_version",
  "timing_source_version",
  "timing_quality_status",
  "item_position",
  "authoring_item_order",
  "actual_total_item_count",
  "payload_source",
  "payload_action_status",
  "payload_prompt_type",
  "payload_text_length",
  "payload_selected_option",
  "payload_confidence_rating",
  "payload_no_tempting_option",
  "client_event_id",
  "browser_tab_id",
  "payload_key_count",
  "payload_backspace_count",
  "payload_enter_key_count",
  "payload_pasted_text_length_band",
  "payload_target_kind",
  "payload_clipboard_type_count",
  "payload_includes_plain_text",
  "payload_paste_blocked",
  "payload_unanswered_message_count",
  "payload_replaced_other_tab",
  "payload_delivery_gap_count",
  "duration_ms",
  "visibility_duration_ms",
  "visibility_interval_start_at",
  "visibility_interval_end_at",
  "visibility_interval_duration_ms",
  "visibility_interval_quality_status",
  "pause_duration_ms",
  "limitation_code"
] as const;

export const CONVERSATION_TURNS_COLUMNS = [
  "session_public_id",
  "research_student_id",
  "student_id",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "item_public_id",
  "turn_index",
  "actor_type",
  "actor_name",
  "phase",
  "context_label",
  "created_at",
  "message_text",
  "student_visibility",
  "conversation_visibility_version",
  "response_or_action_latency_ms",
  "prompt_to_student_action_latency_ms",
  "latency_recorded_on_turn",
  "response_text_present",
  "turn_status",
  "limitation_code"
] as const;

export const AGENT_ACTIVITY_RECORDS_COLUMNS = [
  ...PROFILE_PROVENANCE_COLUMNS,
  ...PROFILE_EVIDENCE_COLUMNS,
  "reasoning_quality_category",
  "confidence_calibration_category",
  "evidence_profile_schema_version",
  "record_type",
  "authority_status",
  "session_public_id",
  "research_student_id",
  "student_id",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "item_snapshot_public_id",
  "agent_call_public_id",
  "agent_name",
  "provider",
  "model",
  "status",
  "blocked_reason",
  "started_at",
  "completed_at",
  "retry_count",
  "input_token_count",
  "output_token_count",
  "total_token_count",
  "prompt_version",
  "schema_version",
  "output_validated",
  "repair_attempted",
  "repair_status",
  "context_schema_version",
  "assessment_context_hash",
  "teacher_diagnostic_context_present",
  "interpretation_caution_present",
  "student_evidence_present",
  "context_version_bound",
  "answer_key_internal_only",
  "protected_content_exposed",
  "understanding_category",
  "engagement_category",
  "response_profile",
  "initial_profile_transfer_rule",
  ...INTERPRETATION_V8_PROFILE_COLUMNS,
  "diagnostic_purpose",
  "formative_value",
  "selected_strategy",
  "evidence_sufficiency",
  "uncertainty",
  "limitations",
  "activity_public_id",
  "activity_type",
  "activity_target",
  "activity_source_item_id",
  "activity_source_option_label",
  "expected_response_mode",
  "activity_deduplication_key",
  "activity_deduplication_version",
  "activity_switch_count",
  "activity_switch_history_reference",
  "activity_switch_reason",
  "activity_prompt",
  "attempt_number",
  "student_response",
  "evaluation_status",
  "misconception_persisted",
  "misconception_weakened",
  "misconception_changed",
  "misconception_resolved",
  "evidence_insufficient",
  "next_action"
] as const;

export const AGENT_AND_ACTIVITY_RECORDS_COLUMNS = AGENT_ACTIVITY_RECORDS_COLUMNS;

export const ASSESSMENT_CONTENT_COLUMNS = [
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "assessment_title",
  "assessment_diagnostic_focus",
  "topic_learning_objective",
  "topic_description",
  "folder_week_module",
  "item_public_id",
  "item_snapshot_public_id",
  "item_version",
  "item_order",
  "stem",
  "option_a_text",
  "option_b_text",
  "option_c_text",
  "option_d_text",
  "option_e_text",
  "option_f_text",
  "media_public_ids",
  "student_alt_text",
  "teacher_llm_media_description",
  "target_reasoning_note",
  "essential_elements",
  "option_rationales_json",
  "correct_option",
  "snapshot_created_at"
] as const;

export const ASSESSMENT_SUMMARY_COLUMNS = [
  "research_student_id",
  "student_id",
  "student_public_id",
  "research_pseudonym_version",
  "pseudonymization_method",
  "pseudonymization_version",
  "pseudonymization_key_fingerprint",
  "assessment_public_id",
  "assessment_title",
  "session_public_id",
  "attempt_number",
  "session_status",
  "completion_status",
  "started_at",
  "completed_at",
  "item_response_count",
  "completed_initial_item_count",
  "process_event_count",
  "conversation_turn_count",
  "agent_call_count",
  "formative_activity_attempt_count",
  "latest_student_safe_status",
  ...UNDERSTANDING_SUMMARY_COLUMNS,
  ...CONVERSATION_UPDATE_SUMMARY_COLUMNS,
  ...INTERPRETATION_V8_PROFILE_COLUMNS,
  "assessment_specific_understanding_category",
  "reasoning_quality_category",
  "confidence_calibration_category",
  "growth_target",
  "next_interaction_type",
  "activity_type",
  "engagement_review_category",
  "evidence_sufficiency",
  "elapsed_session_time_ms",
  "active_interaction_time_ms",
  "unsupported_correct_response_count",
  "estimated_guessing_risk_max",
  "summary_limitations"
] as const;

export const DATA_DICTIONARY_COLUMNS = [
  "entity_type",
  "qualified_name",
  "dataset_name",
  "table_name",
  "variable_name",
  "display_name",
  "documentation_tier",
  "research_category_id",
  "research_category_display_name",
  "substantive_category",
  "measurement_level",
  "definition",
  "data_type",
  "unit",
  "allowed_values",
  "nullable",
  "missing_value_meaning",
  "zero_value_meaning",
  "false_value_meaning",
  "not_applicable_condition",
  "data_availability_flag",
  "source_nature",
  "source_table_or_event",
  "source_code_reference",
  "source_service_or_function",
  "semantic_review_status",
  "semantic_review_notes",
  "collection_or_generation_method",
  "calculation_formula",
  "timing_construct",
  "timing_start_event",
  "timing_end_event",
  "idle_time_handling",
  "page_hidden_handling",
  "aggregation_rule",
  "attempt_policy",
  "version_binding",
  "generating_agent",
  "generating_schema_version",
  "interpretation_guidance",
  "interpretation_caution",
  "privacy_level",
  "audience",
  "export_policy",
  "example_value",
  "deprecated",
  "replacement_variable",
  "duplicate_relationship",
  "canonical_qualified_name",
  "applicable_record_types",
  "notes"
] as const;

export type DataDictionaryEntry = Record<(typeof DATA_DICTIONARY_COLUMNS)[number], string>;

export const PROCESS_EVENT_CODEBOOK_COLUMNS = [
  "entity_type",
  "event_type",
  "event_category",
  "process_event_tier",
  "trigger",
  "actor_or_source",
  "measurement_level",
  "session_or_item_scope",
  "timestamp_meaning",
  "payload_fields",
  "derived_variables",
  "source_code_reference",
  "source_service_or_function",
  "semantic_review_status",
  "semantic_review_notes",
  "directly_recorded",
  "interpretation_guidance",
  "interpretation_caution",
  "deprecated",
  "notes"
] as const;

export type ProcessEventCodebookEntry = Record<(typeof PROCESS_EVENT_CODEBOOK_COLUMNS)[number], string>;

export const INTERNAL_SCHEMA_APPENDIX_COLUMNS = [
  "entity_type",
  "qualified_name",
  "model_name",
  "field_name",
  "database_type",
  "nullable",
  "relation_role",
  "internal_purpose",
  "research_variable_mapping",
  "privacy_level",
  "audience",
  "export_policy",
  "notes"
] as const;

export type InternalSchemaAppendixEntry = Record<(typeof INTERNAL_SCHEMA_APPENDIX_COLUMNS)[number], string>;

export const EXCLUDED_PLATFORM_VARIABLE_COLUMNS = [
  "entity_type",
  "qualified_name",
  "source_table",
  "field_name",
  "research_variable_mapping",
  "exclusion_category",
  "exclusion_reason",
  "permitted_audience",
  "export_policy",
  "notes"
] as const;

export type ExcludedPlatformVariableEntry = Record<(typeof EXCLUDED_PLATFORM_VARIABLE_COLUMNS)[number], string>;

export type DictionaryEntityType =
  | "research_variable"
  | "process_event_code"
  | "internal_schema_field"
  | "excluded_platform_field";

export type DictionaryEntityEntry =
  | DataDictionaryEntry
  | ProcessEventCodebookEntry
  | InternalSchemaAppendixEntry
  | ExcludedPlatformVariableEntry;

const TABLE_COLUMNS: Record<AnalysisReadyTableName, readonly string[]> = {
  sessions: SESSIONS_COLUMNS,
  item_responses: ITEM_RESPONSES_COLUMNS,
  process_events: PROCESS_EVENTS_COLUMNS,
  conversation_turns: CONVERSATION_TURNS_COLUMNS,
  agent_activity_records: AGENT_ACTIVITY_RECORDS_COLUMNS,
  assessment_content: ASSESSMENT_CONTENT_COLUMNS,
  assessment_summary: ASSESSMENT_SUMMARY_COLUMNS,
  ...INTERPRETATION_V8_TABLE_COLUMNS,
  ...ITEM_WORDING_CORRECTIONS_TABLE_COLUMNS,
  ...STUDY_PARTICIPATION_TABLE_COLUMNS
};

export const DATA_DICTIONARY_PAGE_SIZES = [25, 50, 100, 250, 500] as const;

export const DATA_DICTIONARY_CATEGORIES = [
  "Assessment design and content",
  "Session and participation variables",
  "Item response data",
  "Process event data",
  "Timing and interaction data",
  "Diagnostic and interpretation outputs",
  "Formative activity and follow-up data",
  "Outcome and scoring data",
  "LLM execution and reproducibility data",
  "Export, provenance, and versioning data",
  "Platform administration",
  "Internal security"
] as const;

export type DataDictionaryCategory = (typeof DATA_DICTIONARY_CATEGORIES)[number];

export const DOCUMENTATION_TIERS = [
  "core_research",
  "supplementary_research",
  "technical_documentation",
  "excluded_platform"
] as const;

export type DocumentationTier = (typeof DOCUMENTATION_TIERS)[number];

export const PROCESS_EVENT_TIERS = [
  "core_learning_process",
  "supplementary_process",
  "operational_system",
  "security_or_excluded"
] as const;

export type ProcessEventTier = (typeof PROCESS_EVENT_TIERS)[number];

export const RESEARCH_CATEGORY_REGISTRY = [
  {
    category_id: "research_identifiers_and_joins",
    display_name: "Research identifiers and joins",
    definition: "Safe pseudonymous identifiers and version fields needed to join core research tables without exposing account identities.",
    inclusion_criteria: "Pseudonymous student, assessment, session, item, snapshot, package, export, and dictionary identifiers required for analysis joins.",
    exclusion_criteria: "Login usernames, emails, internal database IDs, credential fields, and unrestricted linkage data.",
    typical_measurement_levels: "student, assessment, session, item, export",
    included_datasets: "sessions; item_responses; process_events; conversation_turns; agent_activity_records; assessment_content; assessment_summary; interpretation v8 files",
    examples_of_data_collected: "research_student_id, study_code, assessment_public_id, session_public_id, item_public_id, snapshot identifiers, pseudonymization version, profile_record_id, research_instructor_id",
    interpretation_boundaries: "Identifiers support linkage and reproducibility only; they are not substantive outcomes.",
    display_order: 1
  },
  {
    category_id: "assessment_and_item_context",
    display_name: "Assessment and item context",
    definition: "Assessment, item, option, media, snapshot, and teacher-authored diagnostic context that describes what was administered.",
    inclusion_criteria: "Assessment title/public ID, item order, item type, option labels/text, authored diagnostic notes when export policy permits, and administered snapshots.",
    exclusion_criteria: "Student responses, raw account data, and unrestricted answer-key fields in ordinary exports.",
    typical_measurement_levels: "assessment, item, option, snapshot",
    included_datasets: "assessment_content; sessions; item_responses; mini_test_catalog; item_wording_corrections",
    examples_of_data_collected: "assessment_title, item_order, option text, media_public_ids, teacher diagnostic notes in restricted mode",
    interpretation_boundaries: "Context fields describe materials and design; they do not measure student understanding by themselves.",
    display_order: 2
  },
  {
    category_id: "session_and_participation",
    display_name: "Session and participation",
    definition: "Attempt-level participation, progress, completion, and availability variables.",
    inclusion_criteria: "Attempt number, session status, started/completed timestamps, completed item counts, interruption/completion state, and progress state.",
    exclusion_criteria: "Fine-grained browser events and internal worker status.",
    typical_measurement_levels: "session, attempt",
    included_datasets: "sessions; assessment_summary; student_roster; student_participation_summary",
    examples_of_data_collected: "attempt_number, session_status, current_phase, completed_initial_item_count, session_completion_status, families_submitted, released_completion_proportion",
    interpretation_boundaries: "Participation variables describe workflow status, not ability or motivation.",
    display_order: 3
  },
  {
    category_id: "item_responses_metacognitive_reports",
    display_name: "Item responses and metacognitive reports",
    definition: "Student answer, reasoning, confidence, tempting-option, revision, and response-availability variables.",
    inclusion_criteria: "Selected option, reasoning text, confidence, tempting option, response/revision indicators, missingness, and protected correctness fields where permitted.",
    exclusion_criteria: "Teacher-only item design fields and process-event internals.",
    typical_measurement_levels: "item response",
    included_datasets: "item_responses",
    examples_of_data_collected: "selected_option, reasoning_text, confidence_rating, tempting_option, revision_count, correctness in restricted research mode",
    interpretation_boundaries: "Responses are evidence for assessment-specific interpretation; correctness fields remain protected and context-dependent.",
    display_order: 4
  },
  {
    category_id: "timing_and_interaction",
    display_name: "Timing and interaction",
    definition: "Analytically meaningful elapsed, active, idle, hidden, latency, pause, and interaction-count measures.",
    inclusion_criteria: "Item/session elapsed time, active response time, prompt-to-response time, time to first action, page-hidden time, idle time, long-pause counts, and selection/revision counts.",
    exclusion_criteria: "Every raw browser event and unrestricted process payloads.",
    typical_measurement_levels: "session, item, turn, event",
    included_datasets: "sessions; item_responses; process_events; conversation_turns; assessment_summary",
    examples_of_data_collected: "item_response_time_ms, reasoning_prompt_to_submission_ms, idle_ratio, page_hidden_count, response_or_action_latency_ms",
    interpretation_boundaries: "Timing is contextual evidence only and must not be treated as proof of effort, attention, cheating, or motivation.",
    display_order: 5
  },
  {
    category_id: "conversation_revision_process",
    display_name: "Conversation and revision process",
    definition: "Turn-level conversational and revision-process data that document what students and agents said or did.",
    inclusion_criteria: "Actor type, turn sequence, student/agent message text, revision requests, revised responses, and move-on decisions.",
    exclusion_criteria: "Hidden prompts, raw provider payloads, answer keys, and technical metadata.",
    typical_measurement_levels: "conversation turn, item, session",
    included_datasets: "conversation_turns; process_events; item_responses",
    examples_of_data_collected: "actor_type, turn_index, message_text, reasoning_revised events, next_choice_selected events",
    interpretation_boundaries: "Conversation text is contextual evidence and may require qualitative review before inference.",
    display_order: 6
  },
  {
    category_id: "diagnostic_interpretations",
    display_name: "Diagnostic interpretations",
    definition: "Validated assessment-specific interpretation fields derived from student responses, process context, and LLM-supported diagnostic workflows.",
    inclusion_criteria: "Understanding category, reasoning quality signal, misconception hypothesis, confidence calibration, evidence sufficiency, guessing-risk interpretation, and limitations.",
    exclusion_criteria: "Raw provider output, hidden prompts, token accounting, and trait-like aggregate learner profiles.",
    typical_measurement_levels: "session, item response, diagnostic snapshot",
    included_datasets: "sessions; item_responses; agent_activity_records; assessment_summary; interpretation_item_ratings; interpretation_claims; interpretation_summaries; interpretation_process_audit; feedback_turn_records; item_review_decisions",
    examples_of_data_collected: "assessment_specific_understanding_category, misconception_hypothesis, evidence_sufficiency, estimated_guessing_risk, interpretation_limitations; for interpretation v8: explanation_quality, item_status, stored_label, label_with_decisions, possible misconceptions and turn records",
    interpretation_boundaries: "These are provisional diagnostic interpretations, not confirmed traits, misconduct findings, or complete learning claims.",
    display_order: 7
  },
  {
    category_id: "formative_activity_followup",
    display_name: "Formative activity and follow-up",
    definition: "Matched formative activity, follow-up, response evaluation, targeted feedback, and move-on/continue variables.",
    inclusion_criteria: "Selected formative value, activity type, student-facing prompt, activity response, evaluation result, feedback, follow-up round, and next action.",
    exclusion_criteria: "Raw LLM packets, hidden agent prompts, retries, and provider implementation details.",
    typical_measurement_levels: "activity, follow-up round, session",
    included_datasets: "agent_activity_records; conversation_turns; process_events",
    examples_of_data_collected: "formative_value, activity_type, activity_prompt, student_response, evaluation_status, next_action",
    interpretation_boundaries: "Activity data describe an intervention and student response within this assessment, not broad tutoring effectiveness.",
    display_order: 8
  },
  {
    category_id: "transfer_and_outcomes",
    display_name: "Transfer and outcomes",
    definition: "Revision, transfer-item, post-activity, and completion/outcome variables.",
    inclusion_criteria: "Revision outcome, transfer responses, transfer correctness where permitted, post-activity evidence, and completion outcome variables.",
    exclusion_criteria: "Summative course outcomes and external grade data outside summative_outcomes (restricted exports only).",
    typical_measurement_levels: "session, item response, activity evidence, summative outcome record",
    included_datasets: "item_responses; sessions; assessment_summary; agent_activity_records; summative_outcomes (restricted)",
    examples_of_data_collected: "transfer_item_completed, transfer response fields, unsupported_correct_response_count, post_activity_evidence_count",
    interpretation_boundaries: "Transfer/outcome variables are local to this assessment workflow and do not establish general course mastery.",
    display_order: 9
  },
  {
    category_id: "data_quality_research_provenance",
    display_name: "Data quality and research provenance",
    definition: "Minimum fields needed to interpret missingness, availability, dictionary/export versions, prompt/schema/model lineage, and reproducibility limits.",
    inclusion_criteria: "Dataset version, dictionary version, snapshot version, model/prompt/schema version when needed for LLM-derived variables, availability flags, limitations, and derivation versions.",
    exclusion_criteria: "Detailed provider retries, raw validation output, worker internals, and operational queue state.",
    typical_measurement_levels: "export, session, item, agent call",
    included_datasets: "sessions; item_responses; agent_activity_records; assessment_summary",
    examples_of_data_collected: "export_schema_version, context_schema_version, data_availability_flag, schema_version, prompt_version, limitations",
    interpretation_boundaries: "Provenance supports reproducibility and data quality review; it is not a student-performance variable.",
    display_order: 10
  }
] as const;

export type ResearchCategoryId = (typeof RESEARCH_CATEGORY_REGISTRY)[number]["category_id"];

export const DICTIONARY_ENTITY_LABELS: Record<DictionaryEntityType, string> = {
  research_variable: "Research dataset variables",
  process_event_code: "Learning-process event definitions",
  internal_schema_field: "Internal database schema — Technical",
  excluded_platform_field: "Excluded platform and security fields — Not exported"
};

const categoryById = new Map(RESEARCH_CATEGORY_REGISTRY.map((category) => [category.category_id, category]));

const JOIN_KEY_VARIABLES = new Set([
  "research_student_id",
  "student_id",
  "student_public_id",
  "assessment_public_id",
  "assessment_snapshot_public_id",
  "session_public_id",
  "item_public_id",
  "item_snapshot_public_id",
  "response_public_id",
  "agent_call_public_id",
  "activity_public_id",
  "media_snapshot_public_ids"
]);

const SESSION_PARTICIPATION_VARIABLES = new Set([
  "attempt_number",
  "assessment_status",
  "session_status",
  "current_phase",
  "completion_status",
  "session_completion_status",
  "started_at",
  "last_activity_at",
  "completed_at",
  "resumed_at",
  "exited_at",
  "attempt_lifecycle_status",
  "terminal_reason",
  "ended_by_actor",
  "pause_count",
  "resume_count",
  "last_runtime_state",
  "formative_activity_completion_status",
  "activity_skip_reason",
  "selected_navigation_destination",
  "assessment_completion_reason",
  "attempt_policy_version",
  "teacher_override_metadata",
  "actual_initial_item_count",
  "completed_initial_item_count",
  "current_item_index",
  "item_response_count",
  "process_event_count",
  "conversation_turn_count",
  "agent_call_count",
  "formative_activity_attempt_count",
  "post_activity_evidence_count",
  "diagnostic_snapshot_count"
]);

const FORMATIVE_ACTIVITY_VARIABLES = new Set([
  "formative_value",
  "selected_strategy",
  "activity_public_id",
  "activity_type",
  "activity_target",
  "activity_prompt",
  "attempt_number",
  "student_response",
  "evaluation_status",
  "misconception_persisted",
  "misconception_weakened",
  "misconception_changed",
  "misconception_resolved",
  "evidence_insufficient",
  "next_action"
]);

const PROVIDER_AUDIT_VARIABLES = new Set([
  "provider",
  "model",
  "status",
  "blocked_reason",
  "retry_count",
  "input_token_count",
  "output_token_count",
  "total_token_count",
  "prompt_version",
  "schema_version",
  "output_validated",
  "repair_attempted",
  "repair_status",
  "context_schema_version",
  "assessment_context_hash",
  "teacher_diagnostic_context_present",
  "context_version_bound",
  "answer_key_internal_only",
  "protected_content_exposed"
]);

const SUPPLEMENTARY_SESSION_VARIABLES = new Set([
  "app_environment",
  "app_commit_sha",
  "database_instance_fingerprint",
  "total_input_tokens",
  "total_output_tokens",
  "total_tokens"
]);

const CORE_PROCESS_EVENT_TYPES = new Set([
  "attempt_started",
  "attempt_paused",
  "attempt_resumed",
  "attempt_end_requested",
  "attempt_ended_by_student",
  "attempt_ended_by_teacher",
  "attempt_expired",
  "new_attempt_available",
  "session_started",
  "session_paused",
  "session_resumed",
  "session_exited",
  "session_completed",
  "item_presented",
  "agent_message_shown",
  "option_clicked",
  "option_selected",
  "answer_changed",
  "reasoning_submitted",
  "reasoning_entered",
  "reasoning_revised",
  "confidence_clicked",
  "confidence_selected",
  "tempting_option_submitted",
  "tempting_option_reason_submitted",
  "item_completed",
  "package_review_opened",
  "package_submitted",
  "page_hidden",
  "page_visible",
  "typing_activity_summary",
  "long_pause",
  "formative_activity_shown",
  "formative_activity_skipped",
  "alternative_activity_requested",
  "continue_to_transfer_selected",
  "continue_to_next_concept_selected",
  "finish_assessment_selected",
  "followup_response_submitted",
  "assessment_completion_summary_shown",
  "student_activity_response_submitted",
  "targeted_feedback_shown",
  "revision_requested",
  "revision_submitted",
  "next_choice_selected",
  "transfer_item_presented",
  "transfer_answer_selected",
  "transfer_reasoning_submitted",
  "transfer_confidence_clicked",
  "transfer_tempting_option_submitted",
  "transfer_tempting_option_reason_submitted",
  "transfer_item_completed",
  "assessment_completed"
]);

function categoryDisplayName(categoryId: ResearchCategoryId) {
  return categoryById.get(categoryId)?.display_name ?? categoryId;
}

function researchCategoryIdFor(table: string, variable: string): ResearchCategoryId {
  if (JOIN_KEY_VARIABLES.has(variable) || /pseudonym|export_run_public_id|export_schema_version|dictionary_version/.test(variable)) {
    return "research_identifiers_and_joins";
  }
  if (table === "assessment_content" || /assessment_title|assessment_status|release_at|close_at|folder_week_module|item_order|item_version|media|option_[a-d]_text|diagnostic_guidance|teacher_guidance/.test(variable)) {
    return "assessment_and_item_context";
  }
  if (isTimingVariable(variable) || variable.endsWith("_at") || /duration|latency|idle|hidden|pause|typing|first_action|time_to_first|blocked_paste|selection_count|revision_count|event_count|_ms|_ratio/.test(variable)) {
    return "timing_and_interaction";
  }
  if (table === "conversation_turns" || /revision|revised|message_text|actor_type|turn_|next_choice/.test(variable)) {
    return "conversation_revision_process";
  }
  if (table === "item_responses" || /selected_option|reasoning|confidence|tempting|correctness|guessing|skipped|response_finalized|evidence_weight/.test(variable)) {
    return "item_responses_metacognitive_reports";
  }
  if (LLM_INTERPRETIVE_COLUMNS.has(variable) || /misconception|understanding|engagement|profile|evidence_sufficiency|interpretation|diagnostic|uncertainty|alternative_explanations|student_safe/.test(variable)) {
    return "diagnostic_interpretations";
  }
  if (table === "agent_activity_records" && FORMATIVE_ACTIVITY_VARIABLES.has(variable)) {
    return "formative_activity_followup";
  }
  if (/transfer|outcome|unsupported_correct_response|completed_with_unresolved|post_activity/.test(variable)) {
    return "transfer_and_outcomes";
  }
  if (SESSION_PARTICIPATION_VARIABLES.has(variable) || table === "sessions" || table === "assessment_summary") {
    return "session_and_participation";
  }
  return "data_quality_research_provenance";
}

function documentationTierFor(table: string, variable: string): DocumentationTier {
  if (measurementAvailability(table, variable).collection_status === "not_collected_by_current_browser" || variable === "profile_valid_for_learning_analysis") return "supplementary_research";
  if (variable === "student_id" || variable === "student_public_id") return "supplementary_research";
  if (table === "assessment_summary") return "supplementary_research";
  if (table === "agent_activity_records" && PROVIDER_AUDIT_VARIABLES.has(variable)) return "supplementary_research";
  if (table === "sessions" && SUPPLEMENTARY_SESSION_VARIABLES.has(variable)) return "supplementary_research";
  if (/provider|model|prompt|schema|token|retry|repair|blocked|workflow|queue|worker/.test(variable)) return "supplementary_research";
  return "core_research";
}

function duplicateRelationshipFor(table: string, variable: string): string {
  if (variable === "profile_valid_for_learning_analysis") return "deprecated_alias";
  if (variable === "student_id" || variable === "student_public_id") return "deprecated_alias";
  if (table === "assessment_summary") return "derived_convenience_copy";
  if (JOIN_KEY_VARIABLES.has(variable) || variable === "attempt_number") return "required_join_key_repetition";
  return "unique";
}

function canonicalQualifiedNameFor(table: string, variable: string) {
  if (variable === "profile_valid_for_learning_analysis") return `${table}.profile_provenance_eligible`;
  if (variable === "student_id" || variable === "student_public_id") return `${table}.research_student_id`;
  if (table === "assessment_summary" && SESSIONS_COLUMNS.includes(variable as (typeof SESSIONS_COLUMNS)[number])) {
    return `sessions.${variable}`;
  }
  if (table === "assessment_summary" && variable === "completion_status") return "sessions.session_completion_status";
  return `${table}.${variable}`;
}

function processEventTier(eventType: string): ProcessEventTier {
  if (eventType.startsWith("response_stage_")) return "core_learning_process";
  if (CORE_PROCESS_EVENT_TYPES.has(eventType)) return "core_learning_process";
  if (/auth|password|login|logout|credential|security/.test(eventType)) return "security_or_excluded";
  if (/workflow|worker|retry|export|provider|agent_call|schema|llm_runtime|repair|automation|configuration|job/.test(eventType)) {
    return "operational_system";
  }
  return "supplementary_process";
}

const RESTRICTED_COLUMNS = new Set([
  "correct_option",
  "correctness",
  "correctness_support_level",
  "unsupported_correct_response",
  "estimated_guessing_risk",
  "answer_selection_evidence_weight",
  "teacher_llm_media_description",
  "target_reasoning_note",
  "essential_elements",
  "option_rationales_json",
  "answer_review_explanation",
  ...INTERPRETATION_V8_RESTRICTED_COLUMNS,
  ...STUDY_PARTICIPATION_RESTRICTED_COLUMNS,
  ...ITEM_WORDING_CORRECTIONS_RESTRICTED_COLUMNS
]);

const SENSITIVE_TEXT_COLUMNS = new Set([
  "reasoning_text",
  "tempting_option_reason",
  "message_text",
  "student_response",
  "activity_prompt"
]);

const LLM_INTERPRETIVE_COLUMNS = new Set([
  "assessment_specific_understanding_category",
  "engagement_review_category",
  "latest_student_safe_status",
  "evidence_sufficiency",
  "interpretation_limitations",
  "observed_evidence_summary",
  "misconception_hypothesis",
  "alternative_explanations",
  "diagnostic_snapshot_before",
  "diagnostic_snapshot_after",
  "understanding_category",
  "engagement_category",
  "response_profile",
  "diagnostic_purpose",
  "formative_value",
  "selected_strategy",
  "uncertainty"
]);

const ALL_AGENT_ACTIVITY_RECORD_TYPES =
  "agent_call; profile_result; formative_decision; legacy_followup_round; workflow_job; formative_activity; post_activity_evidence; diagnostic_snapshot";

const AGENT_ACTIVITY_APPLICABILITY: Record<string, string> = {
  record_type: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  authority_status: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  session_public_id: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  research_student_id: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  student_id: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  assessment_public_id: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  assessment_snapshot_public_id: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  item_snapshot_public_id: "agent_call when item-scoped context exists; otherwise null for current serializer branches",
  agent_call_public_id: "agent_call",
  agent_name: "agent_call",
  provider: "agent_call",
  model: "agent_call",
  status: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  blocked_reason: "agent_call",
  started_at: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  completed_at: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  retry_count: "agent_call; workflow_job",
  input_token_count: "agent_call",
  output_token_count: "agent_call",
  total_token_count: "agent_call",
  prompt_version: "agent_call",
  schema_version: "agent_call",
  output_validated: "agent_call",
  repair_attempted: "agent_call",
  repair_status: "agent_call",
  context_schema_version: "agent_call",
  assessment_context_hash: "agent_call",
  teacher_diagnostic_context_present: "agent_call",
  interpretation_caution_present: "agent_call",
  student_evidence_present: "agent_call",
  context_version_bound: "agent_call",
  answer_key_internal_only: "agent_call",
  protected_content_exposed: "agent_call",
  understanding_category: "profile_result",
  engagement_category: "profile_result",
  response_profile: "profile_result",
  initial_profile_transfer_rule: "profile_result",
  ...Object.fromEntries(INTERPRETATION_V8_PROFILE_COLUMNS.map((column) => [column, "profile_result"])),
  diagnostic_purpose: "formative_activity; post_activity_evidence; diagnostic_snapshot",
  formative_value: "formative_decision",
  selected_strategy: "formative_decision",
  evidence_sufficiency: "profile_result",
  uncertainty: "profile_result",
  limitations: ALL_AGENT_ACTIVITY_RECORD_TYPES,
  activity_public_id: "legacy_followup_round; workflow_job; formative_activity; post_activity_evidence; diagnostic_snapshot",
  activity_type: "legacy_followup_round; workflow_job; formative_activity; post_activity_evidence",
  activity_target: "formative_activity",
  activity_source_item_id: "formative_activity",
  activity_source_option_label: "formative_activity",
  expected_response_mode: "formative_activity",
  activity_deduplication_key: "formative_activity",
  activity_deduplication_version: "formative_activity",
  activity_switch_count: "formative_activity",
  activity_switch_history_reference: "formative_activity",
  activity_switch_reason: "formative_activity",
  activity_prompt: "formative_activity",
  attempt_number: "legacy_followup_round; formative_activity",
  student_response: "reserved for post_activity_evidence or activity evaluation response text when a safe excerpt is explicitly populated; current serializer leaves null",
  evaluation_status: "post_activity_evidence; diagnostic_snapshot",
  misconception_persisted: "post_activity_evidence",
  misconception_weakened: "post_activity_evidence",
  misconception_changed: "post_activity_evidence",
  misconception_resolved: "post_activity_evidence",
  evidence_insufficient: "post_activity_evidence",
  next_action: "post_activity_evidence; diagnostic_snapshot"
};

const AGENT_ACTIVITY_DEFINITIONS: Record<string, string> = {
  record_type: "Discriminator naming which concrete agent/activity serializer branch produced the row.",
  authority_status: "Authority classification for the row. legacy_non_authoritative records are retained for historical analysis but excluded from current formative-conversation activity summaries.",
  agent_call_public_id: "Public or deterministic identifier for the LLM or mock-provider agent-call audit record.",
  agent_name: "Agent identifier recorded by the agent-call audit layer for the executed or attempted backend agent.",
  provider: "Provider family recorded for the agent call, such as mock or OpenAI, when the agent-call branch is populated.",
  model: "Model name recorded for the provider-backed agent call when available.",
  status: "Lifecycle status for the exported agent call, profile result, formative decision, legacy follow-up, workflow job, post-activity evidence record, or diagnostic snapshot.",
  blocked_reason: "Sanitized readiness, guard, validation, or provider-blocking reason recorded for an agent call when a call could not complete normally.",
  started_at: "Timestamp when the exported agent, profile, decision, activity, job, evidence, or snapshot record began or was created.",
  completed_at: "Timestamp when the exported agent, activity, job, evidence, or snapshot record reached a terminal or persisted state.",
  retry_count: "Number of bounded retry attempts recorded for an agent call or workflow job.",
  input_token_count: "Input token count reported by provider usage metadata for an agent-call row.",
  output_token_count: "Output token count reported by provider usage metadata for an agent-call row.",
  total_token_count: "Total token count reported by provider usage metadata for an agent-call row when the provider supplies it.",
  prompt_version: "Prompt version recorded for the agent-call row to support reproducibility review.",
  schema_version: "Provider-facing output schema version recorded for the agent-call row.",
  output_validated: "Boolean indicating whether the agent-call output passed the applicable schema and safety validation.",
  repair_attempted: "Boolean derived from the presence of sanitized validation error metadata on an agent-call row.",
  repair_status: "Sanitized repair or validation-error status for an agent-call row.",
  context_schema_version: "Assessment-context schema version bound to an agent-call row.",
  assessment_context_hash: "Hash of the exported assessment/session context used to bind an agent call to its source context without exposing the full context payload.",
  teacher_diagnostic_context_present: "Agent-call branch flag indicating whether teacher-authored diagnostic context was present in the allowed input.",
  interpretation_caution_present: "Agent-call branch flag indicating that interpretive outputs require caution and human review.",
  student_evidence_present: "Agent-call branch flag indicating that the allowed input included student response evidence.",
  context_version_bound: "Agent-call branch flag indicating that the call was bound to a versioned assessment/session context.",
  answer_key_internal_only: "Agent-call branch flag documenting that answer-key material remained internal-only in the call/audit path.",
  protected_content_exposed: "Agent-call branch safety flag indicating whether protected content was exposed in the audited output path.",
  understanding_category: "Assessment-specific understanding category persisted by the profile-result branch.",
  engagement_category: "Engagement evidence category persisted by the profile-result branch; this is an evidence-quality signal, not a trait.",
  response_profile: "Profile-result branch value summarizing the student's response pattern evidence for the assessment context.",
  initial_profile_transfer_rule: "D13 rule for profiles saved from student_profiling_agent output (the profile produced from the submitted mini-test). The mini-test has no transfer task, so from initial-profile-transfer-labels-blocked-v1 (2026-10-19) the saved profile carries no transfer label: transfer_label_replaced means the model chose robust_transfer_ready_understanding or the transfer_ready flag and the profile was saved with mostly_correct_understanding and without that flag (the original output stays in the agent call record); no_transfer_label means the model chose neither; saved_before_rule means a transfer label was stored before the rule existed. Blank for other profiles, including conversation updates, where a transfer label requires independent transfer evidence from the conversation. The integrated code robust_understanding_ready_for_transfer is kept in mini-test profiles because no non-transfer counterpart exists; read it there as robust understanding with transfer not assessed.",
  diagnostic_purpose: "Diagnostic purpose associated with a formative activity, post-activity evidence record, or diagnostic snapshot.",
  formative_value: "Formative value selected by the formative-decision branch from validated evidence and mapping rules.",
  selected_strategy: "Strategy classification for the formative-decision branch, including whether the default mapping was followed or deviated with rationale.",
  evidence_sufficiency: "Profile-result branch classification of whether available evidence was sufficient for the diagnostic interpretation.",
  uncertainty: "Profile-result branch provenance marker describing whether the profile was initial or updated.",
  limitations: "Sanitized limitation, caution, or failure summary carried by the exported branch without raw provider payloads or secret values.",
  activity_public_id: "Public identifier for a follow-up round, workflow job, formative activity attempt, post-activity evidence record, or diagnostic snapshot.",
  activity_type: "Activity family, follow-up type, workflow job type, or post-activity activity family for activity-related branches.",
  activity_target: "Concept-unit or activity target recorded for a formative-activity runtime attempt.",
  activity_source_item_id: "Administered item identifier that anchored the formative activity, when the activity was selected from item-level package evidence.",
  activity_source_option_label: "Option label or distractor anchor used to focus the formative activity, when a safe option-level anchor was selected.",
  expected_response_mode: "Student response mode expected by the activity prompt, such as short_text or free_text.",
  activity_deduplication_key: "One-way semantic deduplication signature used to avoid serving the same activity prompt repeatedly within an attempt.",
  activity_deduplication_version: "Version label for the activity routing or deduplication policy that produced activity_deduplication_key.",
  activity_switch_count: "Number of recorded choose-another activity switches in the exported session context for this formative-activity row.",
  activity_switch_history_reference: "Public activity-attempt identifier for the activity replaced by this one, when the student chose another activity.",
  activity_switch_reason: "Safe reason code for why this activity replaced a prior activity attempt.",
  activity_prompt: "Student-facing prompt used to initiate a generated formative activity when a validated runtime activity prompt is explicitly persisted for export.",
  attempt_number: "Attempt or round number for follow-up/activity-attempt branches.",
  student_response: "Safe student activity response excerpt when an activity-evaluation branch explicitly emits one; current export does not populate raw student response text.",
  evaluation_status: "Evaluation source or evidence-quality status recorded by post-activity evidence and diagnostic snapshot branches.",
  misconception_persisted: "Boolean indicating that post-activity evidence supported keeping the candidate misconception hypothesis.",
  misconception_weakened: "Boolean indicating that post-activity evidence weakened the candidate misconception hypothesis.",
  misconception_changed: "Boolean indicating that post-activity evidence changed the candidate misconception hypothesis.",
  misconception_resolved: "Boolean indicating that post-activity evidence supported resolving the candidate misconception hypothesis.",
  evidence_insufficient: "Boolean indicating that post-activity evidence quality was insufficient for a diagnostic update.",
  next_action: "Recommended next diagnostic purpose emitted by post-activity evidence or diagnostic snapshot branches."
};

const AGENT_ACTIVITY_METHODS: Record<string, string> = {
  authority_status:
    "Assigned in agentAndActivityRows() from the session runtime mode and source branch. FollowupRound records and activity-era rows attached to a formative-conversation session are legacy_non_authoritative.",
  input_token_count: "Copied in agentAndActivityRows() from AgentCall.input_tokens after the provider adapter stores usage metadata; null means the provider did not return usable usage for that call.",
  output_token_count: "Copied in agentAndActivityRows() from AgentCall.output_tokens after the provider adapter stores usage metadata; null means the provider did not return usable usage for that call.",
  total_token_count: "Copied in agentAndActivityRows() from AgentCall.total_tokens after the provider adapter stores usage metadata; null means the provider did not return usable usage for that call.",
  activity_prompt: "Copied in agentAndActivityRows() from ActivityRuntimeAttempt.source_activity_packet_ref.safe_activity_prompt after the runtime packet has been validated and redacted for student-safe use.",
  activity_source_item_id: "Copied in agentAndActivityRows() from ActivityRuntimeAttempt.source_activity_packet_ref.target_item_id after the source packet has been redacted for audit.",
  activity_source_option_label: "Copied in agentAndActivityRows() from ActivityRuntimeAttempt.source_activity_packet_ref.target_option_label when an option-level source anchor is present.",
  expected_response_mode: "Copied in agentAndActivityRows() from ActivityRuntimeAttempt.source_activity_packet_ref.expected_response_mode.",
  activity_deduplication_key: "Copied in agentAndActivityRows() from ActivityRuntimeAttempt.source_activity_packet_ref.semantic_deduplication_key; this is a one-way routing signature, not an answer key or credential.",
  activity_deduplication_version: "Copied in agentAndActivityRows() from routing_policy_version, runtime_loop_version, or next_interaction_schema_version stored in the activity source reference.",
  activity_switch_count: "Calculated in agentAndActivityRows() by counting formative activity attempts in the same session whose source reference names a replaced activity attempt.",
  activity_switch_history_reference: "Copied in agentAndActivityRows() from source_activity_packet_ref.replaced_activity_attempt_public_id when this activity replaced another activity.",
  activity_switch_reason: "Copied in agentAndActivityRows() from source_activity_packet_ref.activity_switch_reason when present.",
  student_response: "Reserved for a future safe activity-response projection; current agentAndActivityRows() does not copy raw student activity text into this column.",
  evaluation_status: "Copied from ActivityMisconceptionEvidenceRecord.evaluation_source for post_activity_evidence rows and PostActivityDiagnosticSnapshot.evidence_quality for diagnostic_snapshot rows.",
  activity_type: "Copied from FollowupRound, WorkflowJob.job_type, ActivityRuntimeAttempt.activity_family, or ActivityMisconceptionEvidenceRecord.activity_family according to record_type.",
  status: "Copied from the status field of the source branch: AgentCall.call_status, profile/decision recorded status, FollowupRound.status, WorkflowJob.status, ActivityRuntimeAttempt.status, evidence recorded status, or snapshot activity_update_status.",
  limitations: "Copied only from sanitized limitation/status fields such as validation_error markers, mapping-deviation reason, follow-up trigger type, workflow error category, or limitations summary/code."
};

function titleize(name: string) {
  return name.replace(/_/g, " ").replace(/\b\w/g, (match) => match.toUpperCase());
}

function sentenceTitle(name: string) {
  return titleize(name).replace(/\bId\b/g, "ID").replace(/\bLlm\b/g, "LLM");
}

function guessDataType(variable: string) {
  if (variable.endsWith("_at")) return "datetime";
  if (variable.endsWith("_ms")) return "integer";
  if (variable.endsWith("_count") || variable.endsWith("_chars") || variable.endsWith("_index") || variable === "attempt_number" || variable === "item_order") return "integer";
  if (variable.endsWith("_pct") || variable.endsWith("_ratio") || variable.endsWith("_proportion")) return "decimal";
  if (
    variable === "profile_valid_for_learning_analysis" ||
    variable === "profile_provenance_eligible" ||
    variable === "no_tempting_option" ||
    variable.startsWith("is_") ||
    variable.startsWith("has_") ||
    variable.endsWith("_available") ||
    variable.endsWith("_present") ||
    variable.endsWith("_exposed") ||
    variable.endsWith("_validated") ||
    variable.endsWith("_only") ||
    variable.endsWith("_bound") ||
    variable.endsWith("_finalized") ||
    variable.endsWith("_revealed") ||
    variable.endsWith("_selected") ||
    variable.endsWith("_changed") ||
    variable.endsWith("_skipped")
  ) {
    return "boolean";
  }
  return "string";
}

function isTimingVariable(variable: string) {
  return (
    variable.endsWith("_ms") ||
    variable.endsWith("_duration") ||
    variable.endsWith("_duration_ms") ||
    variable.endsWith("_latency") ||
    variable.endsWith("_latency_ms") ||
    variable.endsWith("_time") ||
    /elapsed|duration|latency|pause|idle|hidden|typing|time_to|active_interaction|response_time/.test(variable)
  );
}

function sourceNature(table: string, variable: string): string {
  if (variable.endsWith("confidence_alignment_scope")) return "deterministic_derived";
  if (variable === "answer_review_explanation" || variable === "time_to_first_option_selection_source" || variable.endsWith("_length_chars")) {
    return "deterministic_derived";
  }
  if (table === "assessment_content" && variable.startsWith("topic_")) return "teacher_authored";
  if (variable === "profile_native_confidence_alignment") return "persisted_llm_interpretation";
  if (variable.startsWith("profile_") || (PROFILE_EVIDENCE_COLUMNS as readonly string[]).includes(variable)) {
    return "deterministic_derived";
  }
  if (variable === "research_student_id" || variable === "student_id" || variable === "student_public_id") {
    return "deterministic_derived";
  }
  if (/^research_pseudonym_version$|^pseudonymization_method$|^pseudonymization_version$|^pseudonymization_key_fingerprint$/.test(variable)) {
    return "system_configuration";
  }
  if (table === "conversation_turns" && variable === "message_text") return "mixed_by_actor_type";
  if (variable === "reasoning_quality_signal") return "persisted_llm_interpretation";
  if (variable === "correctness") return "deterministic_derived";
  if (variable === "correctness_support_level" || variable === "estimated_guessing_risk" || variable === "answer_selection_evidence_weight") {
    return "persisted_llm_interpretation";
  }
  if (variable === "teacher_diagnostic_guidance_available" || variable === "teacher_guidance_considered") {
    return "deterministic_derived";
  }
  if (variable === "app_environment") return "system_configuration";
  if (table === "agent_activity_records" && /input_token_count|output_token_count|total_token_count/.test(variable)) {
    return "provider_reported_usage_metadata";
  }
  if ((table === "sessions" || table === "assessment_summary") && /total_input_tokens|total_output_tokens|total_tokens|agent_call_count/.test(variable)) {
    return "aggregate_derived";
  }
  if (table === "agent_activity_records" && /model|provider|prompt_version|schema_version|retry|validated|repair|status|context_schema_version/.test(variable)) {
    return "system_configuration";
  }
  if (table === "agent_activity_records" && variable === "activity_prompt") return "persisted_llm_interpretation";
  if (table === "agent_activity_records" && /evaluation_status|misconception_|evidence_insufficient|next_action/.test(variable)) {
    return "deterministic_derived";
  }
  if (variable.endsWith("_ratio")) return "aggregate_derived";
  if (variable.endsWith("_count")) return "aggregate_derived";
  if (isTimingVariable(variable) || variable.endsWith("_at")) return "timestamp_derived";
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) return "persisted_llm_interpretation";
  if (RESTRICTED_COLUMNS.has(variable)) return "teacher_authored";
  if (variable.includes("diagnostic") || variable.includes("teacher_guidance")) return "teacher_authored";
  if (variable.includes("outcome")) return "externally_imported";
  if (variable.startsWith("export_") || variable.includes("schema_version") || variable.includes("commit") || variable.includes("fingerprint")) {
    return "system_configuration";
  }
  if (/reasoning|confidence|selected_option|tempting_option|student_response|message_text/.test(variable)) return "student_reported";
  return "directly_recorded";
}

function researchPrivacyLevel(variable: string) {
  if (RESTRICTED_COLUMNS.has(variable)) return "restricted_answer_key_or_teacher_diagnostic";
  if (SENSITIVE_TEXT_COLUMNS.has(variable)) return "research_sensitive_text";
  if (variable === "research_student_id" || variable === "student_id" || variable === "student_public_id") return "pseudonymous_research_id";
  if (/pseudonymization|research_pseudonym_version/.test(variable)) return "export_provenance";
  if (variable.includes("provider_request") || variable.includes("provider_response")) return "advanced_audit_only";
  return "ordinary_research";
}

function researchExportPolicy(variable: string) {
  if (RESTRICTED_COLUMNS.has(variable)) return "restricted_research_dataset_only";
  if (variable === "student_id" || variable === "student_public_id") return "research_dataset_deprecated_alias";
  return "research_dataset";
}

function categoryFor(table: string, variable: string): DataDictionaryCategory {
  if (/pseudonymization|research_pseudonym_version/.test(variable)) return "Export, provenance, and versioning data";
  if (isTimingVariable(variable) || variable.endsWith("_at")) return "Timing and interaction data";
  if (table === "item_responses") {
    if (/correctness|score|unsupported_correct/.test(variable)) return "Outcome and scoring data";
    if (/reasoning_quality|misconception|evidence_sufficiency|interpretation|diagnostic|teacher_guidance|alternative|guessing|answer_selection_evidence_weight/.test(variable)) {
      return "Diagnostic and interpretation outputs";
    }
    return "Item response data";
  }
  if (table === "conversation_turns" || table === "process_events") return "Process event data";
  if (table === "sessions" || table === "assessment_summary") {
    if (/export_|schema_version|version|snapshot|hash|commit|fingerprint|context_|source_|provenance|app_environment/i.test(variable)) {
      return "Export, provenance, and versioning data";
    }
    if (/understanding|engagement|profile|misconception|evidence_sufficiency|interpretation|alternative|guessing|uncertainty/i.test(variable)) {
      return "Diagnostic and interpretation outputs";
    }
    if (/correctness|outcome|score|unsupported_correct|completed_initial|session_completion/i.test(variable)) return "Outcome and scoring data";
    return "Session and participation variables";
  }
  if (LLM_INTERPRETIVE_COLUMNS.has(variable) || /understanding|engagement|profile|misconception|evidence_sufficiency|interpretation|alternative|guessing|uncertainty/i.test(variable)) {
    return "Diagnostic and interpretation outputs";
  }
  if (/formative|activity|followup|revision|transfer|post_activity/i.test(variable)) {
    return "Formative activity and follow-up data";
  }
  if (/correctness|outcome|score|unsupported_correct|completed_initial|session_completion/i.test(variable)) return "Outcome and scoring data";
  if (/export_|schema_version|version|snapshot|hash|commit|fingerprint|context_|source_|provenance/i.test(variable)) {
    return "Export, provenance, and versioning data";
  }
  if (table === "agent_activity_records" || /agent|provider|model|prompt|token|workflow|retry|validated|blocked|repair/i.test(variable)) {
    return "LLM execution and reproducibility data";
  }
  if (table === "assessment_content" || /stem|option|media|diagnostic_focus|teacher_llm|distractor|correct_option|item_|assessment_title/i.test(variable)) {
    return "Assessment design and content";
  }
  return "Session and participation variables";
}

function normalizedSubject(variable: string) {
  return variable.replace(/_at$|_ms$|_count$|_ratio$/g, "").replace(/_/g, " ");
}

function timestampDefinition(table: string, variable: string) {
  const overrides: Record<string, string> = {
    "sessions.started_at": "Timestamp when the assessment attempt was first opened or created for the student.",
    "sessions.last_activity_at": "Timestamp of the latest recorded session activity used to represent the most recent interaction before export.",
    "sessions.completed_at": "Timestamp when the assessment session was marked complete.",
    "sessions.resumed_at": "Timestamp when the student resumed the assessment after a save-and-exit or interrupted session.",
    "sessions.exited_at": "Timestamp when the student explicitly saved and exited the assessment.",
    "sessions.export_generated_at": "Timestamp when the research export file set was generated.",
    "sessions.release_at": "Assessment release timestamp used to document the availability window for the assessment attempt context.",
    "sessions.close_at": "Assessment close timestamp used to document the availability window for new starts.",
    "item_responses.submitted_at": "Timestamp when the item response row was submitted or finalized.",
    "item_responses.revised_at": "Timestamp of the latest accepted edit to the item response during package review or revision.",
    "item_responses.item_presented_at": "Timestamp when the application recorded that the administered item was presented to the student.",
    "item_responses.first_student_action_at": "Earliest timestamp for an accepted student action on the administered item.",
    "item_responses.first_option_selected_at": "Timestamp of the first accepted option selection for the administered item.",
    "item_responses.reasoning_prompted_at": "Timestamp when the application presented the reasoning prompt for the administered item.",
    "item_responses.reasoning_started_at": "Timestamp when the first available reasoning-start signal was recorded for the administered item.",
    "item_responses.reasoning_submitted_at": "Timestamp when the student's reasoning response was accepted for the administered item.",
    "item_responses.confidence_prompted_at": "Timestamp when the confidence prompt was presented for the administered item.",
    "item_responses.confidence_selected_at": "Timestamp when the student's confidence selection was accepted for the administered item.",
    "item_responses.last_student_action_at": "Timestamp of the latest accepted student action before item submission.",
    "item_responses.item_submitted_at": "Timestamp when the item response was completed for progression to the next assessment step.",
    "conversation_turns.created_at": "Timestamp when the conversation turn was persisted in the transcript.",
    "process_events.occurred_at": "Timestamp when the application or browser observed the process event.",
    "process_events.created_at": "Timestamp when the process-event row was persisted by the backend.",
    "agent_activity_records.started_at": "Timestamp when the agent, activity, or workflow record started processing.",
    "agent_activity_records.completed_at": "Timestamp when the agent, activity, or workflow record reached a terminal status.",
    "assessment_content.snapshot_created_at": "Timestamp when the administered assessment or item snapshot represented by this content row was created.",
    "assessment_summary.started_at": "Timestamp when the summarized assessment attempt started.",
    "assessment_summary.completed_at": "Timestamp when the summarized assessment attempt completed."
  };
  return (
    overrides[`${table}.${variable}`] ??
    `${sentenceTitle(variable)} timestamp recorded for the ${measurementLevel(table, variable)} row from the ${sourceServiceOrFunction(table, variable)} export source.`
  );
}

function countDefinition(table: string, variable: string) {
  const overrides: Record<string, string> = {
    retry_count: "Number of bounded retry attempts recorded for the agent or workflow record.",
    input_token_count: "Number of input tokens reported by provider usage metadata for the agent call.",
    output_token_count: "Number of output tokens reported by provider usage metadata for the agent call.",
    total_token_count: "Total provider token count recorded for the agent call, usually input plus output tokens when available.",
    actual_initial_item_count: "Number of initial package items scheduled or administered for the assessment attempt.",
    completed_initial_item_count: "Number of initial package items completed by the student in the assessment attempt.",
    current_item_index: "Zero-based or one-based item-progress index used by the session state machine for the current item position.",
    pause_count: "Number of explicit pause-and-leave events recorded for the assessment attempt.",
    resume_count: "Number of explicit resume events recorded for the assessment attempt.",
    item_response_count: "Number of item-response rows associated with the assessment attempt or assessment-summary row.",
    process_event_count: "Number of process-event rows associated with the assessment attempt or assessment-summary row.",
    conversation_turn_count: "Number of conversation-turn rows associated with the assessment attempt or assessment-summary row.",
    agent_call_count: "Number of agent-call audit records associated with the assessment attempt or assessment-summary row.",
    formative_activity_attempt_count:
      "Number of authoritative formative activity runtime attempts associated with the assessment attempt. Formative-conversation sessions report zero; retained legacy_non_authoritative rows are excluded.",
    post_activity_evidence_count: "Number of post-activity misconception-evidence records associated with the assessment attempt.",
    diagnostic_snapshot_count: "Number of post-activity diagnostic snapshots associated with the assessment attempt.",
    unsupported_correct_response_count: "Number of correct selected answers whose accompanying evidence did not strongly support the correctness classification.",
    revision_count: "Number of accepted response revisions recorded for the item response.",
    option_selection_count: "Number of accepted option-selection events recorded for the administered item.",
    option_revision_count: "Number of answer-change events recorded after the first option selection for the administered item.",
    reasoning_submission_count: "Number of accepted reasoning submissions recorded for the administered item.",
    reasoning_revision_count: "Number of accepted reasoning edits recorded for the administered item.",
    confidence_selection_count: "Number of accepted confidence selections recorded for the administered item.",
    confidence_revision_count: "Number of confidence-change events recorded after the first confidence selection for the administered item.",
    navigation_event_count: "Number of item-scoped navigation process events recorded during the response.",
    page_hidden_count: "Number of times the page was hidden while this item was current: item-scoped page_visibility_hidden events, legacy page_hidden included. window_blur (another window or application in front) is not counted, so one tab switch counts once although it also logs a blur. page_switch_count in the master and detailed exports and the process summary's page-hidden count use the same definition.",
    blocked_paste_count: "Number of paste attempts blocked in this item's written answer fields (paste_detected with paste_blocked true); no text was inserted. Computed as interpretation v8's blocked_paste_attempts indicator, which counts only events up to the sealed response package.",
    final_explanation_word_count: "Number of words in the final explanation (reasoning_text in this row) by Unicode word segmentation, so Chinese text written without spaces is split into dictionary words; numbers count as words, punctuation and spaces do not. Blank when no explanation was recorded.",
    typing_activity_event_count: "Number of item-scoped typing activity summaries or typing instrumentation events recorded for the response. Browser activity events (typing summaries, pastes, focus and visibility) are scoped to the question the student is working on. From the 2026-10-18 data-collection rules this includes revising the question in the final review; attempts under earlier rules recorded review-phase activity without a question, so it is absent from their item counts. Students can edit only the current question during the item flow, so activity is not recorded against a later unfinished question.",
    response_quality_check_count: "Number of response-quality checks applied to the item response.",
    response_quality_rejection_count: "Number of response-quality checks that rejected or requested repair for the item response.",
    insufficient_knowledge_count: "Number of times the student selected or expressed insufficient knowledge for the item response.",
    procedural_clarification_count: "Number of procedural clarification requests recorded for the item response.",
    content_question_count: "Number of content-help requests recorded before feedback eligibility for the item response.",
    invalid_help_request_count: "Number of help requests rejected because they were not allowed in the current protected assessment phase.",
    actual_total_item_count: "Number of items represented in the process-event context when the event was recorded.",
    long_pause_count: "Number of session-scoped long-pause process events recorded during the assessment attempt."
  };
  return (
    overrides[variable] ??
    `Number of ${normalizedSubject(variable)} records or events represented in the ${table} row at ${measurementLevel(table, variable)} scope.`
  );
}

function measuredValueDefinition(table: string, variable: string) {
  const overrides: Record<string, string> = {
    session_wall_clock_elapsed_ms: "Session timing v4: observation end minus attempt start, milliseconds, including pauses. Closed: completion or terminal event. Open: latest server-recorded process/conversation activity or last_activity_at; updated_at only when these are missing.",
    session_observation_end_at: "Actual upper bound used for session timing. Late acknowledgements do not extend a closed attempt. Browser client time does not determine this endpoint.",
    session_observation_end_source: "completion, terminal_event, latest_recorded_activity, updated_at_fallback, or unavailable. Conversation activity includes persisted turns and lifecycle events.",
    item_position: "Student-facing initial item position from persisted item_presented.payload.item_position; blank for missing/conflicting evidence. Not the authoring order.",
    authoring_item_order: "Content-library item order retained separately from the administered position.",
    session_resumable_active_window_ms: "Sum of resumable active attempt windows in milliseconds from started/resumed events to paused/ended/completed events.",
    session_visible_window_ms: "Resumable active window time minus paired page-hidden intervals when visibility instrumentation is available.",
    session_active_interaction_time_ms: "Validated active interaction time in milliseconds; null when active-interaction instrumentation is insufficient.",
    session_idle_time_ms: "Recorded idle duration in milliseconds within active windows when explicit idle/pause instrumentation is available.",
    active_interaction_time_ms: "Deprecated compatibility field for session active interaction time; use session_active_interaction_time_ms.",
    elapsed_session_time_ms: "Compatibility alias of session_wall_clock_elapsed_ms, calculated with the same session timing contract.",
    total_idle_time_ms: "Total recorded idle duration in milliseconds across eligible idle or long-pause process events.",
    total_page_hidden_ms: "Total paired page-hidden duration in milliseconds from page_visibility_hidden/page_hidden to the next page_visibility_visible/page_visible event; window blur is not double-counted.",
    page_hidden_interval_count: "Number of valid paired page-hidden intervals.",
    page_hidden_timing_quality_status: "Quality status for page-hidden interval pairing.",
    idle_ratio: "Ratio of recorded idle time to elapsed session time when both numerator and denominator are available.",
    total_long_pause_ms: "Sum of recorded long-pause durations in milliseconds for the assessment session.",
    maximum_long_pause_ms: "Largest recorded long-pause duration in milliseconds for the assessment session.",
    time_to_first_action_ms: "Milliseconds between item presentation and the first accepted student action for the administered item.",
    time_to_first_response_action_ms: "Milliseconds between item presentation and the first qualifying student response action for the administered item.",
    time_to_first_option_selection_ms: `Milliseconds from item presentation to the student's first answer choice: the browser's answer-stage observation (ready to first submission) when recorded, otherwise the sealed response package's server value; time_to_first_option_selection_source names which, and the value is blank when neither exists. It is exactly the value interpretation v8's rapid-selection indicator reads: a first choice under ${RAPID_SELECTION_THRESHOLD_MS / 1000} seconds (below ${RAPID_SELECTION_THRESHOLD_MS} ms) is rapid selection, which makes an incorrect answer with no usable explanation not interpretable instead of not supported (rules.ts itemStatus). It can differ from first_option_selected_at minus item_presented_at, which may come from other events.`,
    longest_pause_ms: "Longest pause attributed to this item, in milliseconds: the largest pause_duration_ms among its long_pause and inactivity_detected events (computed as interpretation v8's longest_pause indicator, which reports seconds and uses only events up to the sealed response package). The browser logs a pause when inactivity crosses its threshold (long_pause at 2 minutes, inactivity_detected at 5 minutes by default, checked every 30 seconds) with the inactivity so far, so values cluster just above 120000 and 300000 ms and are lower bounds of the full pause. 0 when no pause was recorded.",
    post_option_completion_time_ms: "Milliseconds between first accepted option selection and completed item submission.",
    reasoning_prompt_to_submission_ms: "Compatibility alias for reasoning_elapsed_time_ms.",
    reasoning_elapsed_time_ms: "Milliseconds between the reasoning prompt and the accepted reasoning submission. V4 uses browser-ready and linked accepted-submission monotonic observations; V3 uses legacy timestamps.",
    reasoning_start_latency_ms: "Browser-ready justification stage to first text input in V4; null when first-input observation is unavailable. This is not a measure of thinking time.",
    reasoning_active_time_ms: "Deprecated compatibility alias for reasoning_active_typing_time_ms.",
    reasoning_active_typing_time_ms: "Sum of validated active reasoning typing intervals in milliseconds; null when active typing instrumentation is insufficient.",
    reasoning_input_elapsed_time_ms: "Elapsed reasoning input-field time from frontend typing summaries when available; may include idle time.",
    confidence_prompt_to_selection_ms: "Compatibility alias for confidence_response_time_ms.",
    confidence_response_time_ms: "Milliseconds between the confidence prompt and the accepted confidence selection.",
    tempting_option_response_time_ms: "Milliseconds between the tempting-option prompt and the accepted tempting-option response.",
    last_action_to_submission_ms: "Milliseconds between the latest accepted student action and item submission.",
    item_elapsed_response_time_ms: "Milliseconds from item presentation to item submission under timing-contract-v3. Includes system and AI waiting, time with the page hidden or another window in front, pauses and idle time, so it is not time spent thinking about the item. For analysis prefer student_focused_response_time_ms in item_behavior_summary.csv (student intervals only, hidden and unfocused time removed).",
    item_response_time_ms: "Deprecated legacy backend-finalized item-response duration. Historical values may start at response-row creation rather than item presentation.",
    timing_contract_version: "Version label for timing formulas used to derive the exported timing fields.",
    timing_source_version: "Version label for timing source extraction and event-pairing logic.",
    timing_quality_status: "Safe status describing whether timing endpoints were valid, partial, missing, or legacy ambiguous.",
    timing_limitations: "Pipe-separated safe limitation codes explaining missing, partial, or legacy timing evidence.",
    derived_at: "Timestamp when the exported derived timing value was generated.",
    instrumentation_complete: "Boolean indicating whether all required instrumentation for the timing construct was available.",
    duration_ms: "Allow-listed process-event duration in milliseconds when an event payload reports a measured interval.",
    visibility_duration_ms: "Raw browser value. On page_visibility_hidden events it is the time the page had been visible before it was hidden, not time away; other events leave it blank or carry historical values. For time away use visibility_interval_duration_ms and total_page_hidden_ms.",
    visibility_interval_duration_ms: "Duration in milliseconds for a paired page-hidden interval derived from hidden and visible event timestamps.",
    pause_duration_ms: "Duration in milliseconds for a recorded pause or inactivity interval.",
    response_or_action_latency_ms: "Compatibility field for prompt_to_student_action_latency_ms, stored on the preceding agent prompt turn.",
    prompt_to_student_action_latency_ms: "Server-record elapsed milliseconds from a nonempty, non-internal tutor/system turn to the next non-internal student turn. Not display time, active work time, or proof of a reply to that particular prompt. Null for internal or empty-text turns. Legacy visibility remains uncertain.",
    latency_recorded_on_turn: "Indicates that prompt-to-student latency is recorded on the prompt turn rather than the student response row."
  };
  return (
    overrides[variable] ??
    `${sentenceTitle(variable)} measured value for the ${measurementLevel(table, variable)} row, computed by ${sourceServiceOrFunction(table, variable)} from documented source timestamps or payload values.`
  );
}

// sessions.csv columns that otherwise fall back to a generic row template.
const LEGACY_ACTIVITY_NOTE = "(legacy activity runtime); blank for attempts with a learning conversation and when the record is absent.";
const EVIDENCE_PROFILE_NOTE = "blank when the profile has no such record, including interpretation v8 profiles.";
const SESSION_DEFINITIONS: Record<string, string> = {
  ...UNDERSTANDING_SUMMARY_DEFINITIONS,
  ...CONVERSATION_UPDATE_SUMMARY_DEFINITIONS,
  export_run_public_id: "Identifier of the export run that produced this file set (rex_<UTC time>_<random>); the same on every row and file of one export.",
  export_schema_version: "Version of the research dataset layout of this export (research-dataset-v2).",
  app_commit_sha: "Git commit of the application that generated this export (deployment variable or git HEAD; unknown when unavailable). The commit that served the attempt is collecting_application_git_commit.",
  database_instance_fingerprint: "SHA-256 of the exporting server's database connection setting (database_url_missing when unset): equal values mean the same database configuration; no connection details are exported.",
  assessment_public_id: "Public identifier of the mini-test version (assessment) of the attempt; a corrected version has a new identifier in the same assessment_family_public_id.",
  context_schema_version: "Version of the structure hashed into assessment_context_hash (assessment-session-context-v1).",
  assessment_context_hash: "SHA-256 of the assessment_public_id, session_public_id and the item snapshots stored with the attempt's item responses; differs when the administered item content differs.",
  assessment_title: "Mini-test title at export time (not a snapshot from the attempt).",
  assessment_status: "Mini-test status at export time: draft, published or archived.",
  folder_week_module: "Instructor-entered folder, week or module label of the mini-test at export time; blank when none was entered.",
  session_status: "Stored attempt status at export time: not_started, active, paused, completed, student_exited (ended by the student or an instructor) or needs_review. attempt_lifecycle_status separates the actors.",
  current_phase: "Stored state-machine phase of the attempt at export time (for example session_completed or student_exited); a workflow position, not a learning measure.",
  session_completion_status: "Compatibility copy of session_status.",
  other_ai_tool_use: "The student's answer to \"Did you use another AI tool while answering the questions?\" (ai-use-question-v1), asked once per attempt after the answers are submitted (release 40); it covers answering the mini-test questions, not the conversation: yes or no; blank when the attempt was not asked (attempts before release 40, or an attempt that ended before the question) or the student did not answer. Self-report. The note under the question says the answer is not used for feedback and the instructor will not see it; from 2026-12-04 (release 42) it also says \"It is for research purposes only.\" Research dataset only: instructor pages never show it, and interpretation, feedback and the attempt summary do not use it.",
  other_ai_tool_use_reported_at: "When the student answered other_ai_tool_use (ISO 8601 UTC); blank when other_ai_tool_use is blank.",
  current_item_index: "Highest authoring item_order among the attempt's item responses; blank without responses. Not the student-facing item position (item_position in item_responses.csv).",
  session_limitations: "Pipe-separated codes: no_item_responses_recorded (the attempt has no item response) and initial_feedback_unavailable (an initial_feedback_skipped or initial_feedback_terminated event exists); blank when neither applies.",
  item_response_count: "Number of item-response rows of the attempt across its topics (rows in item_responses.csv for this session_public_id).",
  agent_call_count: "Number of model calls (AgentCall rows) linked to the attempt for every AI role and outcome, including failed, blocked, rejected and retried calls; each interpretation v8 attempt is its own call. Calls of the instructor's one-time reinterpretation of submitted responses (release 27) are not part of the attempt and are not counted. Restricted exports list every call in ai_call_audit.csv (call_purpose).",
  post_activity_evidence_count: "Number of post-activity misconception-evidence records of the legacy activity runtime for the attempt; 0 for attempts without that runtime.",
  conversation_profile_update_count: CONVERSATION_UPDATE_SUMMARY_DEFINITIONS.conversation_profile_update_count,
  understanding_profile_created_at: UNDERSTANDING_SUMMARY_DEFINITIONS.understanding_profile_created_at,
  canonical_runtime_state: "SESSION_COMPLETE when attempt_lifecycle_status is completed, ended_by_student or ended_by_teacher; FORMATIVE_CONVERSATION when the attempt has a learning conversation; AWAIT_FORMATIVE_ACTIVITY_RESPONSE when current_phase is planning_completed and the latest legacy activity awaits a response; otherwise current_phase.",
  display_acknowledgement: "acknowledged when the browser acknowledged displaying any feedback content of the attempt (a package_results_shown, formative_feedback_shown, profile_feedback_shown, next_interaction_shown or formative_activity_shown event), otherwise not_acknowledged. Display, not reading.",
  display_event_contract_version: "Display contract of the latest of those acknowledgements: display-ack-v1 (legacy mount acknowledgement) or display-ack-v2 (part of the content visible for 500 ms); blank without one.",
  answer_review_display_acknowledgement: "acknowledged when a package_results_shown event records that the browser displayed the answer review of the submitted mini-test (results summary), otherwise not_acknowledged. Item-level item_correctness_status_shown and tutor-message displays do not count. Display, not reading.",
  answer_review_display_event_contract_version: "Display contract of the latest package_results_shown acknowledgement: display-ack-v1 (legacy mount acknowledgement) or display-ack-v2 (part of the review visible for 500 ms); blank without one.",
  package_completion_operation_id: "Public identifier of the operation that sealed the submitted answers and prepared feedback (latest package_completion_operation_completed event); blank without that event.",
  package_completion_workflow_stage: "Stage that operation reached (for example presenter_ready), from the latest package_completion_operation_completed event; blank without it.",
  package_completion_recovery_status: "Recovery status of that operation (completed, replayed or recovered after a partial failure), from the latest package_completion_operation_completed event; blank without it.",
  conflict_recovery_metadata: "JSON with the latest package_completion_operation_completed event (operation_public_id, workflow_stage, recovery_status, already_completed) and the latest package_completion_reconciled event (recovered_stages, reason); each null when absent. No student responses.",
  reasoning_quality_category: `Reasoning-quality category stored in the mini-test profile's evidence_integrated_profile_v2.reasoning_quality.value; ${EVIDENCE_PROFILE_NOTE}`,
  confidence_calibration_category: `Confidence-calibration category stored in evidence_integrated_profile_v2.confidence_calibration.value of the mini-test profile; ${EVIDENCE_PROFILE_NOTE}`,
  evidence_limitation_codes: `Pipe-separated limitation codes from evidence_integrated_profile_v2.evidence_limitations of the mini-test profile; ${EVIDENCE_PROFILE_NOTE}`,
  growth_target: `Single next focus stored in evidence_integrated_profile_v2.growth_target.target of the mini-test profile; ${EVIDENCE_PROFILE_NOTE}`,
  answer_reveal_policy: `Answer-reveal policy stored in evidence_integrated_profile_v2.outcome_summary.restricted_answer_reveal_state of the mini-test profile; ${EVIDENCE_PROFILE_NOTE}`,
  correctness_status_reveal_policy: `Correctness-status reveal policy stored in evidence_integrated_profile_v2.outcome_summary.restricted_answer_reveal_state of the mini-test profile; ${EVIDENCE_PROFILE_NOTE}`,
  evidence_profile_schema_version: `Schema version of the mini-test profile's evidence_integrated_profile_v2 record; ${EVIDENCE_PROFILE_NOTE}`,
  effective_evidence_package_hash: "Hash of the evidence package stored with the mini-test profile (item_level_evidence.effective_evidence_package_hash); blank when not stored.",
  next_interaction_type: `Next interaction selected after package feedback, from the mini-test profile's next_interaction_v2.interaction_type ${LEGACY_ACTIVITY_NOTE}`,
  routing_policy_version: `Activity routing policy version from the mini-test profile's next_interaction_v2 record ${LEGACY_ACTIVITY_NOTE}`,
  activity_type: `Activity form (distractor, scaffold, foundational or clarification activity) from the mini-test profile's next_interaction_v2 record ${LEGACY_ACTIVITY_NOTE}`,
  activity_taxonomy_version: `Activity taxonomy version from the mini-test profile's next_interaction_v2 record ${LEGACY_ACTIVITY_NOTE}`,
  active_activity_id: `Public identifier of the attempt's latest formative activity attempt, whatever its status ${LEGACY_ACTIVITY_NOTE}`,
  active_next_interaction_id: `Identifier (session_public_id:turn:<saved time>) of the latest next-interaction message in the attempt's transcript ${LEGACY_ACTIVITY_NOTE}`,
  estimated_guessing_risk_max: "Always blank: retained for column compatibility and not computed. Item-level estimated_guessing_risk is a restricted item_responses.csv column.",
  session_observation_end_at: "Session timing v4 upper bound used for the attempt's timing: completion or terminal event for closed attempts; latest server-recorded process or conversation activity (or last_activity_at) for open attempts. Browser time does not set it.",
  session_observation_end_source: "Which endpoint set session_observation_end_at: completion, terminal_event, latest_recorded_activity, updated_at_fallback or unavailable.",
  timing_contract_version: "Version of the session timing formulas (session-timing-v4).",
  timing_source_version: "Version of the timing source extraction and event pairing (student-assessment-timing-source-v3).",
  timing_quality_status: "valid when the start, end and visibility evidence are complete and ordered; invalid_order when an end precedes its start; partial otherwise (missing start or end, or insufficient visibility instrumentation).",
  timing_limitations: "Pipe-separated limitation codes of the session timing (for example session_end_uses_administrative_updated_at_fallback, visibility_instrumentation_insufficient, active_interaction_interval_instrumentation_unavailable); blank when none.",
  timing_metric_available: "True when session_wall_clock_elapsed_ms could be computed.",
  timing_metric_type: "legacy_elapsed_session_time when elapsed_session_time_ms is available; blank otherwise.",
  instrumentation_complete: "True only when timing_quality_status is valid and validated active interaction time is available. Session timing v4 does not compute active interaction time (session_active_interaction_time_ms is blank), so the value is false.",
  derived_at: "Export generation time at which the derived timing values on this row were computed.",
  page_hidden_interval_count: "Number of valid paired page-hidden intervals (hidden to the next visible event) recorded for the attempt."
};

function definition(table: string, variable: string) {
  if (table === "sessions" && SESSION_DEFINITIONS[variable]) return SESSION_DEFINITIONS[variable];
  if (variable === "student_visibility") return "conversation-visibility-v1 projection: internal_only when explicitly hidden/draft or suppressed by the active formative-conversation route; student_visible when explicitly eligible for the student transcript; legacy_unspecified when no visibility marker exists. Eligibility is not viewport exposure or reading. All original rows remain in this table.";
  if (variable === "conversation_visibility_version") return "Version of the read-only visibility projection applied at export time; not a historical collection version. No source turns or profiles are rewritten.";
  if (variable.startsWith("profile_") || variable.endsWith("confidence_alignment_scope") || (PROFILE_EVIDENCE_COLUMNS as readonly string[]).includes(variable)) {
    if (PROFILE_FIELD_DEFINITIONS[variable]) return PROFILE_FIELD_DEFINITIONS[variable];
  }
  const overrides: Record<string, string> = {
    attempt_number:
      "Assessment-session attempt number within one assessment version, used with session_public_id and item_public_id to distinguish repeated attempts or reruns. A corrected version (new assessment_public_id, same assessment_family_public_id) starts again at 1 although the attempt limit counts the family; use family_attempt_number for the student's attempt order across versions.",
    research_student_id:
      "Pseudonymous student join key used to connect the same student's rows across authorized research tables under the same pseudonymization configuration. It is not the student's login username, email, or internal database UUID.",
    student_id:
      "Deprecated compatibility alias for research_student_id. New analyses should use research_student_id.",
    student_public_id:
      "Deprecated compatibility alias for research_student_id retained for older analysis scripts.",
    research_pseudonym_version:
      "Version label for the pseudonymization algorithm used to generate research_student_id in this export.",
    pseudonymization_method:
      "Safe method label for the pseudonymization process used to generate research_student_id; no key material is exported.",
    pseudonymization_version:
      "Compatibility version label for the pseudonymization process; this duplicates research_pseudonym_version for explicit provenance.",
    pseudonymization_key_fingerprint:
      "Short one-way fingerprint of the server-side pseudonymization key used only to verify that exports were generated with the same key configuration.",
    session_public_id: "Public assessment-session identifier used as the primary join key across session-level export files.",
    attempt_lifecycle_status:
      "Assessment-attempt lifecycle status after normalizing active, paused, completed, student-ended, teacher-ended, and expired/unknown terminal states from AssessmentSession status and lifecycle process events.",
    terminal_reason:
      "Terminal or current lifecycle reason for the attempt, such as completed, paused, ended_by_student, or ended_by_teacher.",
    ended_by_actor:
      "Actor category that ended the attempt when applicable. Values are student, teacher, system, or null for non-ended attempts.",
    last_runtime_state:
      "Latest formative activity runtime attempt status associated with this assessment attempt, if any.",
    formative_activity_completion_status:
      "Session-level formative activity outcome summary. Skipped activities are not completed. Any initial_feedback_skipped (historical) or initial_feedback_terminated event yields incomplete_technical_failure; this is an operational limitation, not a learning outcome.",
    activity_skip_reason:
      "Reason for a recorded skip. initial_feedback_unavailable derives from initial_feedback_skipped; otherwise read formative_activity_skipped. Original topic events distinguish multiple skips.",
    selected_navigation_destination:
      "Destination selected by the student or backend after a formative activity decision, such as skip_activity_to_transfer.",
    assessment_completion_reason:
      "Reason code describing assessment completion or termination. ended_after_initial_feedback_failure is an ended, not completed, attempt. Historical initial_feedback_unavailable means the student finished after AI support failed; neither establishes learning or successful feedback.",
    attempt_policy_version:
      "Version label for the attempt policy applied when the attempt started or was exported.",
    teacher_override_metadata:
      "Safe teacher-control metadata for an attempt close action, such as an attempt-control request identifier and terminal status. It does not include secrets or database UUIDs.",
    assessment_snapshot_public_id:
      "Deterministic assessment-session snapshot identifier binding exported rows to the administered content context.",
    item_snapshot_public_id:
      "Deterministic identifier for the item version or item context as administered in this session.",
    selected_option: "Option label selected by the student for the administered item snapshot in the chat-native answer step.",
    reasoning_text: "Student-authored reasoning text submitted for the item response. This is research-sensitive text.",
    confidence_rating: "Student-selected confidence rating for the item response after the reasoning prompt.",
    no_tempting_option: "Latest explicit no-alternative flag. True means no other option; false with a blank alternative can mean reconsideration after an answer edit. Blank means no retained evidence.",
    tempting_option: "Student-reported alternative option that seemed tempting, when the tempting-option step was administered and the student named one.",
    tempting_option_reason: "Student-authored explanation for why the reported tempting option seemed plausible.",
    correct_option: "Restricted item-key field. Export only in explicitly restricted teacher/research contexts.",
    correctness: "Restricted deterministic response classification comparing the student-selected option with the session-bound correct-option snapshot.",
    estimated_guessing_risk:
      "Restricted interpretive evidence-quality signal estimating whether the selected answer may be weakly supported by reasoning and confidence evidence. It is not a claim that the student guessed.",
    answer_selection_evidence_weight:
      "Restricted interpretive signal describing how much weight the selected answer should receive relative to reasoning, confidence, and tempting-option evidence.",
    teacher_guidance_considered:
      "Boolean indicator that teacher-authored diagnostic guidance was available and incorporated into the item-response interpretation path.",
    message_text:
      "Conversation turn text. Source meaning depends on actor_type: student turns are student-authored, agent turns are generated or scripted system messages, and system turns are application-authored messages.",
    event_type: "Allow-listed process-event code recorded for one process event row. Event-code semantics are documented in the process event codebook.",
    provider: "Provider family recorded for an agent call or activity record when a backend LLM or mock provider path is attempted.",
    model: "Model name recorded for an agent call when available.",
    output_validated: "Boolean indicator that the stored agent output passed the applicable schema and safety validation.",
    item_response_count:
      "Number of item-response records associated with the assessment attempt or assessment-summary row.",
    app_environment:
      "Application environment label captured with the export source identity for reproducibility.",
    release_at:
      "Assessment release timestamp used to document the availability window for the assessment attempt context.",
    total_input_tokens:
      "Number of provider-reported input tokens summed across agent-call audit records included in the assessment attempt.",
    total_output_tokens:
      "Number of provider-reported output tokens summed across agent-call audit records included in the assessment attempt.",
    total_tokens:
      "Number of provider-reported total tokens summed across agent-call audit records included in the assessment attempt.",
    insufficient_knowledge_selected: "Legacy combined flag: true when the student ever chose \"I don't know yet\" for the item or the response-quality check flagged insufficient knowledge. Use final_idk_selected, ever_idk_selected or ai_flagged_insufficient_knowledge instead.",
    final_idk_selected: "True when the final selected option is the \"I don't know yet\" choice (option E on an item without its own option E).",
    ever_idk_selected: "True when the student chose \"I don't know yet\" at any point for the item, including a choice later changed.",
    ai_flagged_insufficient_knowledge: "True when the response-quality check classified the typed reasoning as an insufficient-knowledge statement; a system judgement, not a student choice.",
    collecting_application_git_commit: "Application Git commit that served the attempt when it started; blank for attempts started before this field was recorded.",
    assessment_family_public_id: "Revision family of the assessment: the original version's assessment_public_id, shared by its corrected versions. The three-attempt limit applies per family, not per version.",
    family_attempt_number: "Order of this attempt among all of the student's attempts in the assessment family (every version), by attempt creation time, starting at 1. attempt_number restarts at 1 on a corrected version even though the attempt limit counts the whole family, so use family_attempt_number for the student's attempt order. Waived (restored) chances are still counted.",
    data_collection_rules_version: "Version of the data-collection rules the attempt ran under: data-collection-rules-2026-10-17 (timing from item presentation, no skipping, typed explanations, one active tab); data-collection-rules-2026-10-18 (the same, plus final-review activity attributed to the revised question and window focus recorded at each stage start, used by student_focused_response_time_ms); pre_2026_10_17_unversioned for earlier attempts.",
    initial_package_sealed: "True when the attempt has a sealed initial response package for its topic (the student submitted the answers, reasoning, confidence and alternative reasoning). Such a submitted attempt is always exported: include_incomplete_sessions false drops only attempts without a sealed package, whether or not the student chose Finish.",
    feedback_shown: "True when package results, answer review or formative feedback were displayed to the student (a formative_feedback_shown, package_results_shown or item_correctness_status_shown event exists).",
    conversation_started: "True when a learning conversation record exists for the attempt.",
    conversation_student_message_count: "Number of student messages in the attempt's learning conversation(s).",
    finish_chosen: "True when the attempt reached completed status (the student chose Finish). Early pilot attempts may be complete in substance without this. Not an export filter: submitted attempts (initial_package_sealed true) are exported with or without Finish, also when include_incomplete_sessions is false.",
    evidence_stage: "Furthest evidence stage reached, independent of session_status: responses_incomplete, package_sealed, feedback_shown, conversation_participated or finished. Recommended for selecting attempts in analyses.",
    data_collection_rules_changed_during_attempt: "True when an attempt was continued after an application update changed the data-collection rules: started before the 2026-10-17 rules (pre_2026_10_17_unversioned) and continued with the newer application (detected from tab claims), or started under data-collection-rules-2026-10-17 and continued after the 2026-10-18 update (detected from window-focus observations). Its later items used the newer rules; exclude or analyse such attempts separately when comparing timing or activity across rule versions.",
    attempt_tab_claim_count: "Number of times the attempt was opened in a browser tab or window under the one-active-tab rule (each reload, new tab or device counts, so values above 1 indicate reloads or multi-tab use and do not distinguish the two); blank for attempts with no recorded tab claim before those rules.",
    time_to_first_option_selection_source: `Source of time_to_first_option_selection_ms: browser (the answer stage's response_stage_observation records, ready to first submission on one browser document's clock), server_package (the sealed initial response package's server time from item start to the first accepted answer) or none (neither was recorded; the value is blank). The order is that of interpretation v8's rapid-selection indicator (first choice under ${RAPID_SELECTION_THRESHOLD_MS / 1000} seconds).`,
    answer_review_explanation: "Restricted. The answer explanation shown to the student for this item in the answer review after the responses were sealed (displayed only when answer_explanation_revealed is true). It explains why the keyed option is correct, so it reveals the key.",
    first_explanation_length_chars: "Length of the student's first submitted explanation for the item (reasoning_text_initial in the sealed response package), in Unicode characters after trimming: each Chinese character, letter, digit, space or punctuation mark counts once. Blank without a sealed package or explanation.",
    final_explanation_length_chars: "Length of the final explanation (reasoning_text in this row) in Unicode characters after trimming: each Chinese character, letter, digit, space or punctuation mark counts once. Blank when no explanation was recorded.",
    topic_learning_objective: "Learning objective of the item's topic as sealed in the first response package of the session holding the item. Interpretation v8 reference topic:objective (interpretation_item_ratings.reference_id, interpretation_claims.contradicts_reference_id). Blank without a sealed package.",
    topic_description: "Related concept description of the item's topic as sealed in the first response package of the session holding the item. Interpretation v8 reference topic:description. Blank without a sealed package.",
    target_reasoning_note: "Restricted. Target reasoning interpretation v8 judged the item's explanations against, reference <item_public_id>:target: the instructor's target reasoning note, else the first two expected reasoning patterns joined, else the student-safe answer explanation. From the first sealed response package of the session holding the item; blank without one.",
    essential_elements: "Restricted. Essential elements (the one to three points under \"Strong reasoning should mention\") interpretation v8 rated explanations against, reference <item_public_id>:elements, pipe-separated in the order written. From the first sealed response package of the session holding the item; blank when none were written or no package exists.",
    option_rationales_json: "Restricted. JSON array with one entry per incorrect option of the administered item, in option order: label; reference_id, the interpretation v8 reference <item_public_id>:option:<label> (null when the model received no rationale for that option); rationale, the text the model received (the item's distractor rationale for the option, else the option note's misconception reasoning pattern, else its why-tempting note; null when none); idea_label, the instructor's idea label used for answer patterns (null when none); not_tied_to_an_idea, true when the instructor marked the option as plausible but not tied to a specific idea (it then has no rationale, reference or idea label; release 22); what_rules_it_out, the instructor's note on what rules such an option out (null otherwise). From the first sealed response package of the session holding the item.",
    payload_paste_blocked: "True when the recorded paste was blocked in a written-explanation field (D10), so no text was inserted; empty for events recorded before typed explanations were required.",
    payload_unanswered_message_count: "For formative_conversation_ended_by_student events: number of student messages still awaiting a tutor reply when the student ended the conversation (the system opening message is not counted); empty for other events.",
    payload_replaced_other_tab: "For attempt_tab_claimed events: true when an earlier page load or another tab or window already held the attempt (a reload also counts, because each page load is a new tab identity), false for the first claim; empty for other events."
  };
  if (overrides[variable]) return overrides[variable];
  if (table === "agent_activity_records" && AGENT_ACTIVITY_DEFINITIONS[variable]) {
    return AGENT_ACTIVITY_DEFINITIONS[variable];
  }
  if (variable.endsWith("_at")) return timestampDefinition(table, variable);
  if (variable.endsWith("_count")) return countDefinition(table, variable);
  if (isTimingVariable(variable)) return measuredValueDefinition(table, variable);
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) {
    return `${sentenceTitle(variable)} persisted as an assessment-specific interpretation from validated diagnostic, profile, activity, or post-activity evidence.`;
  }
  if (RESTRICTED_COLUMNS.has(variable)) {
    return `${sentenceTitle(variable)} restricted teacher/research context for interpreting the administered item or response.`;
  }
  if (table === "sessions") {
    return `${sentenceTitle(variable)} describes the canonical session-level assessment attempt row in sessions.csv; source fields are AssessmentSession, assessment context, profile evidence, process-event aggregates, or supplemental activity counts identified by source_service_or_function.`;
  }
  if (table === "item_responses") {
    return `${sentenceTitle(variable)} item-response field drawn from the ItemResponse record, response package evidence, or item-scoped process events for one administered item snapshot.`;
  }
  if (table === "process_events") {
    return `${sentenceTitle(variable)} flattened allow-listed process-event attribute for one recorded event; raw payload JSON is excluded.`;
  }
  if (table === "conversation_turns") {
    return `${sentenceTitle(variable)} conversation-turn attribute for one visible or research-readable transcript turn.`;
  }
  if (table === "agent_activity_records") {
    return `${sentenceTitle(variable)} from the agent/activity union export; use applicable_record_types to identify the exact serializer branch that populates this field.`;
  }
  if (table === "assessment_content") {
    return `${sentenceTitle(variable)} administered-content snapshot field for the assessment or item version shown in a student session.`;
  }
  if (table === "assessment_summary") {
    return `${sentenceTitle(variable)} in the derived assessment_summary.csv convenience view; duplicated session fields originate from sessions.csv and aggregate fields follow the documented session-level inclusion rule.`;
  }
  return `${sentenceTitle(variable)} research-export field documented at ${measurementLevel(table, variable)} scope.`;
}

function collectionMethod(table: string, variable: string) {
  const processSummaryFields: Record<string, string> = {
    client_event_id: "client_event_id UUID, used for session-scoped idempotent delivery",
    browser_tab_id: "browser_tab_id UUID identifying the originating browser document",
    payload_key_count: "key_count aggregate (no raw keystrokes)",
    payload_backspace_count: "backspace_count aggregate including Delete key",
    payload_enter_key_count: "enter_key_count aggregate",
    payload_pasted_text_length_band: "pasted_text_length_band: empty, 1_20, 21_100, 101_500, over_500; no pasted text",
    payload_target_kind: "target_kind: textarea, input, contenteditable, other, unknown",
    payload_clipboard_type_count: "clipboard_type_count, the number of advertised clipboard formats",
    payload_includes_plain_text: "includes_plain_text boolean indicating text/plain format availability, not pasted content",
    payload_paste_blocked: "paste_blocked boolean, true when the paste was blocked in a written-explanation field (D10; present only for attempts with data_collection_rules_version data-collection-rules-2026-10-17 or later) so no text was inserted; empty for earlier events",
    payload_unanswered_message_count: "unanswered_message_count on formative_conversation_ended_by_student events: student messages still awaiting a tutor reply when the student ended the conversation, excluding the system opening",
    payload_replaced_other_tab: "replaced_other_tab boolean on attempt_tab_claimed events: true when an earlier page load or another tab already held the attempt (reloads included)",
    payload_delivery_gap_count: "delivery_gap_count, unacknowledged entries discarded by the bounded browser queue; some may already have reached the server"
  };
  if (table === "process_events" && processSummaryFields[variable]) {
    return `Copied from ProcessEvent.payload.${processSummaryFields[variable]}; empty when absent or inapplicable. Historical delivery gaps cannot be reconstructed.`;
  }
  const overrides: Record<string, string> = {
    event_public_id: "SHA-256 of the namespaced persisted ProcessEvent.id; stable across exports and independent of event ordering. No raw database ID is exported.",
    actual_initial_item_count: "Sum of each topic's recorded initial_item_count, falling back to response rows classified by administered role; no three-item cutoff.",
    completed_initial_item_count: "Count submitted initial response rows using item role, not item order.",
    confidence_selection_count: "Count confidence_selected events; use confidence_clicked then transfer_confidence_clicked only when the canonical stream is absent. Alias events are not added together.",
    option_selection_count: "Count option_selected events; use option_clicked then transfer_answer_selected only when the canonical stream is absent. Alias events are not added together.",
    research_student_id:
      "Computed in researchStudentId() with versioned HMAC-SHA-256 over the canonical operational user identifier using RESEARCH_PSEUDONYMIZATION_KEY; raw usernames, emails, and key material are not written to research dataset files.",
    student_id:
      "Filled with the same pseudonymous value as research_student_id for backward compatibility with older analysis scripts.",
    student_public_id:
      "Filled with the same pseudonymous value as research_student_id for backward compatibility with older analysis scripts.",
    attempt_number:
      table === "item_responses"
        ? "Copied from AssessmentSession.attempt_number into item_responses.csv so item-level timing rows carry the attempt join key directly."
        : "Copied from AssessmentSession.attempt_number for session/summary rows, or from the activity/follow-up attempt source for compatible agent/activity records.",
    research_pseudonym_version:
      "Written by sessionBase() from researchPseudonymizationMetadata() so each exported row identifies the pseudonymization algorithm version.",
    pseudonymization_method:
      "Written by sessionBase() from researchPseudonymizationMetadata() as a safe method label; the key and input identifier are never exported.",
    pseudonymization_version:
      "Written by sessionBase() from researchPseudonymizationMetadata() as an explicit compatibility version for downstream provenance checks.",
    pseudonymization_key_fingerprint:
      "Written by sessionBase() from a short SHA-256 fingerprint of the server-side pseudonymization key so authorized operators can detect key changes without exposing the key.",
    selected_option: "Recorded when the student submits or confirms an option selection for the administered item snapshot.",
    reasoning_text: "Recorded from the student's submitted reasoning response for the current item.",
    confidence_rating: "Recorded when the student selects the confidence control for the administered item.",
    no_tempting_option: "Latest accepted alternative-choice transcript by sequence_index, including review edits and resets; sealed package fallback only when no accepted transcript evidence remains. Not inferred from a blank option.",
    tempting_option: "Latest accepted alternative-choice transcript by sequence_index, including partial attempts, review edits and resets; sealed package fallback when transcript evidence is unavailable.",
    tempting_option_reason: "Explanation from the same latest accepted alternative-choice record; never carry a reason forward from a superseded choice.",
    time_to_first_action_ms:
      "Compatibility alias calculated in itemResponseRows() as first_student_action_at minus item_presented_at for the same administered item when both timestamps are available.",
    time_to_first_response_action_ms:
      "Calculated in itemResponseRows() as first_student_action_at minus item_presented_at for the same administered item when both timestamps are available.",
    time_to_first_option_selection_ms:
      "Calculated in itemResponseRows() by firstOptionSelectionTiming() (timing-contract.ts): the answer stage's response_elapsed_ms from browserItemTiming() over the item's response_stage_observation events when present, else response_time_answer_ms of the item in the latest sealed initial response package (ItemResponse.item_started_at to the first accepted answer turn). The same order as timeToFirstChoiceMs() in interpretation-v8/indicators.ts.",
    time_to_first_option_selection_source:
      "Set in itemResponseRows() by firstOptionSelectionTiming() (timing-contract.ts) to the source it used for time_to_first_option_selection_ms.",
    blocked_paste_count: "Calculated in itemResponseRows() by itemProcessColumns() (item-research-columns.ts) from the item's paste_detected events whose payload.paste_blocked is true (isBlockedPasteEvent).",
    longest_pause_ms: "Calculated in itemResponseRows() by itemProcessColumns() as the maximum ProcessEvent.pause_duration_ms over the item's long_pause and inactivity_detected events, as computeProcessIndicators() does for longest_pause.",
    first_explanation_length_chars: "Calculated in itemResponseRows() by itemProcessColumns() as the code-point count (Array.from) of the trimmed reasoning_text_initial of the item in the latest sealed initial response package.",
    final_explanation_length_chars: "Calculated in itemResponseRows() by itemProcessColumns() as the code-point count (Array.from) of the trimmed ItemResponse.reasoning_text.",
    final_explanation_word_count: "Calculated in itemResponseRows() by itemProcessColumns() as the number of word-like segments of ItemResponse.reasoning_text under Intl.Segmenter word granularity.",
    answer_review_explanation: "Copied in itemResponseRows(), restricted exports only, with studentSafeAnswerExplanationFromResponse(), the function that builds the answer review, from the item in the latest sealed initial response package (its student_safe_answer_explanation, as sealed: from release 22 the item's target reasoning, else its expected reasoning note; in packages sealed earlier, the first two expected reasoning patterns, which for imported items were the essential elements; else a sentence with the keyed option's text). Since release 22 the review page itself shows the target reasoning from the sealed item context even for earlier packages, so for those packages this column records what the review showed before release 22.",
    topic_learning_objective: "Copied in assessmentContentRows() from concept_unit.learning_objective of the first sealed initial response package of the session holding the item, the topic reference interpretation v8 received.",
    topic_description: "Copied in assessmentContentRows() from concept_unit.related_concept_description of the first sealed initial response package of the session holding the item, the topic reference interpretation v8 received.",
    target_reasoning_note: "Rebuilt in assessmentContentRows(), restricted exports only, by itemReferenceColumns() (item-research-columns.ts), which applies the profiling input builder's itemReferences() to the item in the first sealed initial response package of the session holding it (its teacher_diagnostic_context and student_safe_answer_explanation), so the text is what the model received.",
    essential_elements: "Rebuilt in assessmentContentRows(), restricted exports only, by itemReferenceColumns(): itemReferences() on the first sealed package item, split into elements with essentialElementsList() and joined with |.",
    option_rationales_json: "Rebuilt in assessmentContentRows(), restricted exports only, by itemReferenceColumns(): itemReferences() on the first sealed package item gives each incorrect option's rationale and reference_id; optionIdeaLabels() reads the idea labels from the same teacher_diagnostic_context, and notDiagnosticOptions() the options marked as not tied to an idea (not_tied_to_an_idea, what_rules_it_out; release 22).",
    item_elapsed_response_time_ms:
      "Calculated in itemResponseRows() as item_submitted_at minus item_presented_at under timing-contract-v3.",
    post_option_completion_time_ms:
      "Calculated in itemResponseRows() as item_submitted_at minus first_option_selected_at.",
    reasoning_elapsed_time_ms:
      "Calculated in itemResponseRows() as reasoning_submitted_at minus reasoning_prompted_at.",
    confidence_response_time_ms:
      "Calculated in itemResponseRows() as confidence_selected_at minus confidence_prompted_at.",
    tempting_option_response_time_ms:
      "Calculated in itemResponseRows() as tempting_option_submitted_at minus tempting_option_prompted_at.",
    reasoning_active_typing_time_ms:
      "Copied only from validated active_typing_time_ms frontend typing summaries; null when unavailable.",
    reasoning_input_elapsed_time_ms:
      "Copied from frontend typing summary elapsed-time fields when available and labeled as elapsed input time, not active typing.",
    option_revision_count: "Calculated in itemResponseRows() from item-scoped answer_changed process events after the first option selection.",
    reasoning_revision_count: "Calculated in itemResponseRows() from item-scoped reasoning_revised and reasoning_edited process events.",
    confidence_revision_count: "Count item-scoped confidence_changed events, confidence_selected with payload.revised=true, and legacy confidence_clicked in event_category=package_review (emitted only on a changed value). New package-review edits emit confidence_changed instead of the legacy alias, not both. Raw event names remain unchanged in historical exports.",
    page_hidden_count: "Calculated in itemResponseRows() by summarizePageVisibility() (timing-contract.ts), the helper shared with the master export, detailed CSV export, teacher process log and process summary: item-scoped page_visibility_hidden and legacy page_hidden events. window_blur is counted separately by that helper and is not included.",
    long_pause_count: "Calculated in sessionRows() by counting session-scoped long_pause process events.",
    idle_ratio: "Calculated in sessionRows() as total_idle_time_ms divided by elapsed_session_time_ms; null when the denominator is missing or zero.",
    item_response_time_ms: "Read from legacy ItemResponse.item_response_time_ms for backward compatibility; use item_elapsed_response_time_ms for corrected timing-contract-v3 analysis.",
    total_page_hidden_ms:
      "Calculated in sessionRows() from paired page_visibility_hidden/page_hidden to page_visibility_visible/page_visible timestamp intervals, not from frontend cumulative duration payloads.",
    page_hidden_interval_count: "Calculated in sessionRows() from valid paired page-hidden intervals.",
    session_wall_clock_elapsed_ms:
      "Calculated by deriveSessionTiming() as session_observation_end_at minus started_at (created_at fallback); includes process and conversation timestamps for open attempts.",
    session_resumable_active_window_ms:
      "Calculated in sessionRows() as the sum of attempt started/resumed to paused/ended/completed intervals.",
    session_visible_window_ms:
      "Calculated as active lifecycle intervals minus their intersection with the union of paired hidden intervals; null for absent, incomplete, or multi-document visibility evidence.",
    session_active_interaction_time_ms:
      "Left null unless validated active interaction intervals are available; timing-contract-v3 does not manufacture active time from elapsed time.",
    session_idle_time_ms:
      "Union of [event timestamp minus duration, event timestamp] idle intervals intersected with active lifecycle windows. Overlapping threshold signals count once; empty when absent.",
    prompt_to_student_action_latency_ms:
      "Calculated in conversationRows() as next non-internal student turn created_at minus eligible nonempty non-internal prompt created_at, in stored sequence order within the same session. Null for internal/empty turns or missing endpoints. Overlapping intervals must not be summed; not client display or active work time.",
    assessment_specific_understanding_category:
      "Persisted output from the assessment-specific profile/evidence integration workflow using response package, item evidence, and process context.",
    reasoning_quality_category:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.reasoning_quality.value when available; it summarizes reasoning evidence separately from scored correctness.",
    confidence_calibration_category:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.confidence_calibration.value when available; confidence is contextual evidence and does not determine understanding by itself.",
    evidence_limitation_codes:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.evidence_limitations as a pipe-separated list of limitation codes, not as a motivation or misconduct claim.",
    growth_target:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.growth_target.target as the single evidence-linked next focus selected after the initial response package.",
    answer_reveal_policy:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.outcome_summary.restricted_answer_reveal_state.answer_reveal_policy.",
    correctness_status_reveal_policy:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.outcome_summary.restricted_answer_reveal_state.correctness_status_reveal_policy.",
    next_interaction_type:
      "Extracted by sessionRows() from next_interaction_v2.interaction_type to show the single next wait-state interaction selected after package feedback.",
    package_completion_operation_id:
      "Extracted by sessionRows() from the package_completion_operation_completed process event payload; it identifies the idempotent package-to-feedback operation without exposing database transaction IDs.",
    package_completion_workflow_stage:
      "Extracted by sessionRows() from package-completion operation metadata to show whether the package-to-feedback workflow reached presenter_ready.",
    package_completion_recovery_status:
      "Extracted by sessionRows() from package-completion operation metadata to show completed, replayed, or recovered partial-success status.",
    canonical_runtime_state:
      "Calculated by sessionRows() from current phase and active activity records; planning_completed with an active activity is reported as AWAIT_FORMATIVE_ACTIVITY_RESPONSE.",
    active_next_interaction_id:
      "Extracted by sessionRows() from the persisted next-interaction conversation turn when package feedback has selected an actionable next interaction.",
    active_activity_id:
      "Extracted by sessionRows() from the active ActivityRuntimeAttempt public ID when a student activity is awaiting response.",
    display_acknowledgement:
      "Calculated by sessionRows() from frontend display acknowledgement events using display_event_contract_version; backend generated/persisted events alone do not count as shown.",
    display_event_contract_version:
      "Extracted by sessionRows() from frontend display acknowledgement payloads when the browser confirms package feedback or activity display.",
    answer_review_display_acknowledgement:
      "Calculated by sessionRows() from the package_results_shown frontend acknowledgement event for the immediate initial-package answer review.",
    answer_review_display_event_contract_version:
      "Extracted by sessionRows() from the package_results_shown acknowledgement payload when the browser confirms that the answer review was displayed.",
    conflict_recovery_metadata:
      "Sanitized JSON summary from package-completion operation metadata and reconciliation events documenting recovery without raw student package payloads.",
    activity_type:
      "Extracted by sessionRows() from next_interaction_v2.activity_type to identify the distractor, scaffold, foundational, or clarification activity form.",
    routing_policy_version:
      "Extracted by sessionRows() from next_interaction_v2.routing_policy_version so analysis can distinguish distractor-first routing policy versions.",
    activity_taxonomy_version:
      "Extracted by sessionRows() from next_interaction_v2.activity_taxonomy_version for activity-family compatibility checks.",
    evidence_profile_schema_version:
      "Extracted by sessionRows() from evidence_integrated_profile_v2.profile_schema_version.",
    effective_evidence_package_hash:
      "Extracted by sessionRows() from the stored evidence-integrated profile artifact hash; it supports reproducibility without exposing protected raw payloads.",
    engagement_review_category:
      "Persisted evidence-quality review output from the profile integration or engagement evidence workflow; agent and prompt/schema provenance are recorded in adjacent audit fields when available; it is not a motivation or misconduct label.",
    misconception_hypothesis:
      "Generated by the validated profile/activity interpretation agent workflow or teacher-reviewed as a tentative interpretation from response-package evidence. It is inferred, not directly observed.",
    reasoning_quality_signal:
      "itemResponseRows() emits this from response-package evidence produced by the validated response/profile interpretation workflow.",
    correctness_support_level:
      "itemResponseRows() emits this restricted scalar from response-package evidence that qualifies correctness with reasoning and confidence support.",
    estimated_guessing_risk:
      "itemResponseRows() emits this restricted scalar from response-package evidence generated by the validated interpretation workflow; it is not teacher-authored and not student-facing.",
    answer_selection_evidence_weight:
      "itemResponseRows() emits this restricted scalar from response-package evidence describing how much the selected answer should contribute to interpretation.",
    answer_explanation_revealed:
      "Copied from ItemResponse.answer_explanation_revealed after the initial-package answer review is made available to the student.",
    revealed_at:
      "Copied from ItemResponse.revealed_at when the application records that the initial-package answer explanation became available.",
    reveal_trigger:
      "Copied from ItemResponse.reveal_trigger to identify why the answer explanation became visible, currently initial_package_completed.",
    explanation_version:
      "Copied from ItemResponse.explanation_version to bind the student-facing answer explanation to its renderer/version.",
    student_display_acknowledged_at:
      "Server ingestion time of the first answer-review acknowledgement. display-ack-v2 updates only the observed item's explanation; legacy v1 package-level acknowledgements updated all released items in that topic. This is not client exposure time or proof of reading.",
    event_type: "Recorded by the frontend, backend, agent, or workflow component that emits the process event; event meanings are maintained in process_event_codebook.csv.",
    provider: "Recorded by the agent execution audit layer when an LLM or mock provider call is attempted.",
    total_token_count:
      "Copied in agentAndActivityRows() from AgentCall.total_tokens after the provider adapter stores usage metadata; null means the provider did not return usable usage for that call."
  };
  if (overrides[variable]) return overrides[variable];
  if (table === "agent_activity_records" && AGENT_ACTIVITY_METHODS[variable]) {
    return AGENT_ACTIVITY_METHODS[variable];
  }
  if (variable.endsWith("_count")) {
    return `Computed by the ${sourceServiceOrFunction(table, variable)} export path from the relevant ${table} records or allow-listed event types at ${measurementLevel(table, variable)} scope.`;
  }
  if (isTimingVariable(variable)) return timingMetadata(variable, table).method;
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) {
    return "Generated by a validated LLM-backed or effective-system interpretation workflow from response packages, process evidence, and approved context; generating agent and prompt/schema versions are recorded in agent/workflow audit fields when available; missing values mean no valid output was recorded.";
  }
  if (sourceNature(table, variable) === "teacher_authored") return "Recorded when a teacher authors or imports assessment/item diagnostic context for the selected assessment or item.";
  if (sourceNature(table, variable) === "externally_imported") return "Imported through the validated external outcome workflow and linked to the assessment/session scope recorded in the row.";
  if (sourceNature(table, variable) === "system_configuration") return `${sourceServiceOrFunction(table, variable)} writes version, snapshot, configuration, or application provenance metadata at export time.`;
  if (table === "sessions") return `sessionRows() or sessionBase() emits this canonical session-level value from AssessmentSession, Assessment, profile, event, or supplemental activity source records according to the variable definition.`;
  if (table === "item_responses") return `itemResponseRows() emits this item-response value from ItemResponse, administered item snapshots, response-package evidence, or item-scoped process events according to the variable definition.`;
  if (table === "process_events") return `processEventRows() emits this allow-listed process-event value from ProcessEvent fields and selected safe payload keys; raw payload JSON is excluded.`;
  if (table === "conversation_turns") return `conversationRows() emits this transcript value from ConversationTurn fields with safe context labels and latency calculations.`;
  if (table === "agent_activity_records") return `agentAndActivityRows() emits this union value only for the serializer branches listed in applicable_record_types.`;
  if (table === "assessment_content") return `assessmentContentRows() emits this content snapshot value from administered item snapshots and active media metadata.`;
  if (table === "assessment_summary") return `assessmentSummaryRows() emits this derived convenience value from sessionRows() and related session aggregates.`;
  return `analysis-ready export service emits this value for ${measurementLevel(table, variable)} scope.`;
}

function interpretationGuidance(variable: string) {
  if (LLM_INTERPRETIVE_COLUMNS.has(variable) || /misconception|guessing|engagement|understanding|profile/i.test(variable)) {
    return "Use as assessment-context evidence requiring human interpretation; do not treat it as a stable trait or ground truth.";
  }
  if (variable.endsWith("_ms") || /time|latency|duration|pause|idle|hidden|typing/i.test(variable)) {
    return "Use as process context. Short or long timing alone does not prove understanding, guessing, disengagement, cheating, or misconduct.";
  }
  if (/correct_option|correctness/i.test(variable)) return "Restricted scoring/key context for teacher/research analysis only; never show to students during protected phases.";
  if (/password|access_code|hash|secret|cookie|token/i.test(variable)) return "Documented only to prevent export; values must never be exposed.";
  return "Interpret within the documented row grain and alongside adjacent status and limitation fields.";
}

function interpretationCaution(variable: string) {
  if (variable === "research_student_id" || variable === "student_id" || variable === "student_public_id") {
    return "Pseudonymous, not anonymous. Authorized operators with operational identity access or approved linkage procedures may still re-identify records; changing the HMAC key or version changes cross-export joins.";
  }
  if (/pseudonymization|research_pseudonym_version/.test(variable)) {
    return "Provenance only. The fingerprint is not the key and cannot support reversal, but key rotation changes research_student_id values across exports.";
  }
  if (variable === "activity_prompt") {
    return "Generated student-facing activity text when populated; not a stable trait, not a confirmed misconception, and not a raw provider payload.";
  }
  if (/reasoning_quality_signal|correctness_support_level|estimated_guessing_risk|answer_selection_evidence_weight/.test(variable)) {
    return "Interpretive evidence-quality signal; not a directly observed fact, not confirmed guessing, not a stable trait, not a student-facing label, and not ground truth.";
  }
  if (variable === "profile_native_confidence_alignment") {
    return "LLM-derived confidence-alignment category from a validated profile; not a directly observed fact, not a stable trait, and not ground truth.";
  }
  if (/misconception|guessing/i.test(variable)) return "Inferred hypothesis; not confirmed misconception or confirmed guessing, not a stable trait, and not ground truth.";
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) return "LLM-derived interpretive signal; not a directly observed fact, not a stable trait, and not ground truth.";
  if (/engagement/i.test(variable)) return "Evidence-quality signal; not a motivation, effort, cheating, or misconduct label.";
  if (variable.endsWith("_ms") || /latency|duration|pause|idle|hidden|typing/i.test(variable)) {
    return "Timing context may include reading, thinking, idle, connectivity, or device effects.";
  }
  return "";
}

function timingMetadata(variable: string, table: string) {
  const fallback = {
    construct: "timing_timestamp_or_duration",
    start: "documented source timestamp or event payload",
    end: "documented endpoint timestamp or event payload",
    formula: "Endpoint timestamp minus start timestamp when both are available.",
    idle: "Idle time is included unless a paired active-time or idle-adjusted variable says otherwise.",
    hidden: "Page-hidden time is included unless a paired focus-adjusted or visibility-adjusted variable says otherwise.",
    aggregation: variable.endsWith("_count") ? "Counted within the documented row grain." : "",
    method: "Calculated from the recorded timestamps or allow-listed timing payload field named by this variable."
  };
  const overrides: Record<string, Partial<typeof fallback>> = {
    active_interaction_time_ms: {
      construct: "deprecated_session_active_interaction_time_alias",
      start: "not applicable for timing-contract-v3 unless active interaction intervals are available",
      end: "not applicable for timing-contract-v3 unless active interaction intervals are available",
      formula: "deprecated compatibility alias; use session_active_interaction_time_ms",
      idle: "Null unless explicit active interaction intervals are available.",
      hidden: "Null unless explicit active interaction intervals are available.",
      method: "Exported as a deprecated compatibility field; timing-contract-v3 does not manufacture active time from elapsed minus idle."
    },
    session_wall_clock_elapsed_ms: {
      construct: "session_wall_clock_elapsed_time",
      start: "started_at",
      end: "session_observation_end_at",
      formula: "session_observation_end_at minus started_at (created_at fallback)",
      idle: "Includes pauses, idle periods, and offline time.",
      hidden: "Includes page-hidden periods.",
      method: "Session timing v4 combines assessment, process-event server receipts and conversation activity; terminal/completion timestamps remain authoritative."
    },
    session_resumable_active_window_ms: {
      construct: "session_resumable_active_window_time",
      start: "attempt_started or attempt_resumed",
      end: "attempt_paused, attempt_ended_by_student, attempt_ended_by_teacher, assessment_completed, or latest activity",
      formula: "sum of each started/resumed to paused/ended/completed interval",
      idle: "Includes idle time inside active windows.",
      hidden: "Includes page-hidden time inside active windows.",
      method: "Calculated by deriveSessionTiming() from lifecycle process-event timestamps."
    },
    session_visible_window_ms: {
      construct: "session_visible_window_time",
      start: "session_resumable_active_window_ms",
      end: "paired page-hidden intervals",
      formula: "duration of active lifecycle windows minus duration of their intersection with unioned hidden intervals",
      idle: "Includes idle visible time unless explicit idle variables are used separately.",
      hidden: "Excludes paired page-hidden intervals.",
      method: "Calculated by deriveSessionTiming() from active windows and paired visibility intervals."
    },
    session_active_interaction_time_ms: {
      construct: "session_active_interaction_time",
      start: "validated active interaction interval start",
      end: "validated active interaction interval end",
      formula: "sum of validated active interaction intervals; null when instrumentation is insufficient",
      idle: "Excludes idle only when active interaction instrumentation supports it.",
      hidden: "Excludes hidden only when active interaction instrumentation supports it.",
      method: "Left null by deriveSessionTiming() unless validated active interaction intervals are available."
    },
    session_idle_time_ms: {
      construct: "session_recorded_idle_time",
      start: "long_pause or inactivity_detected event start",
      end: "event duration endpoint",
      formula: "duration of unioned idle intervals intersected with active lifecycle windows",
      idle: "This variable is the recorded idle duration.",
      hidden: "Page-hidden time is separate unless also explicitly recorded as idle.",
      method: "Calculated by deriveSessionTiming() from explicit idle event durations."
    },
    elapsed_session_time_ms: {
      construct: "session_elapsed_time",
      start: "session.started_at or session.created_at",
      end: "session_observation_end_at",
      formula: "session_wall_clock_elapsed_ms (compatibility alias)",
      idle: "Includes idle periods.",
      hidden: "Includes page-hidden periods.",
      method: "Shares deriveSessionTiming() with the canonical session elapsed field; uses the recorded observation endpoint."
    },
    total_idle_time_ms: {
      construct: "session_recorded_idle_time",
      start: "long_pause or inactivity_detected event start",
      end: "event payload pause duration endpoint",
      formula: "session_idle_time_ms; union of overlapping idle observations within active windows",
      idle: "This variable is the recorded idle duration.",
      hidden: "Page-hidden intervals are separate unless also logged as idle events."
    },
    total_page_hidden_ms: {
      construct: "session_page_hidden_time",
      start: "page_visibility_hidden or page_hidden timestamp",
      end: "next page_visibility_visible or page_visible timestamp",
      formula: "sum of paired visible timestamp minus hidden timestamp intervals",
      hidden: "This variable is the paired page-hidden duration; window_blur is not double-counted.",
      method: "Calculated by deriveVisibilityIntervals() from hidden/visible event timestamp pairs."
    },
    page_hidden_interval_count: {
      construct: "session_page_hidden_interval_count",
      start: "started_at",
      end: "completed_at or latest activity",
      formula: "count of valid paired page-hidden intervals",
      hidden: "Counts paired page-hidden intervals.",
      aggregation: "Counted across the session.",
      method: "Calculated by deriveVisibilityIntervals() from hidden/visible event timestamp pairs."
    },
    maximum_long_pause_ms: {
      construct: "maximum_recorded_pause_duration",
      formula: "maximum pause_duration_ms among long_pause events in the session",
      idle: "Represents the largest recorded pause interval."
    },
    total_long_pause_ms: {
      construct: "session_long_pause_time",
      formula: "sum of pause_duration_ms across long_pause events in the session"
    },
    item_response_time_ms: {
      construct: "deprecated_legacy_item_response_time",
      start: "ItemResponse.item_started_at: for attempts with data_collection_rules_version data-collection-rules-2026-10-17 or later, the first item_presented/transfer_item_presented event (or the row-creation time when no presentation event exists); attempts recorded before those rules used response-row creation (the student's first answer action)",
      end: "item_submitted_at",
      formula: "persisted ItemResponse.item_response_time_ms; for attempts recorded before the 2026-10-17 data-collection rules it starts at the first answer action, not at item presentation (see data_collection_rules_version in sessions.csv)",
      idle: "Includes idle periods unless adjusted by separate active-time fields.",
      hidden: "Includes page-hidden periods unless adjusted by separate focus/visibility fields.",
      method: "Read from the legacy item_responses column for backward compatibility; use item_elapsed_response_time_ms for timing-contract-v3."
    },
    item_elapsed_response_time_ms: {
      construct: "item_elapsed_response_time",
      start: "item_presented_at",
      end: "item_submitted_at",
      formula: "item_submitted_at minus item_presented_at",
      idle: "Includes idle periods unless paired with separate active-time variables.",
      hidden: "Includes page-hidden and unfocused periods and system/AI waiting; student_focused_response_time_ms in item_behavior_summary.csv removes them (idle time with the page visible and focused remains).",
      method: "Calculated by deriveItemTiming() from item_presented and item_submitted timestamps."
    },
    time_to_first_action_ms: {
      construct: "deprecated_alias_item_prompt_to_first_student_action_latency",
      start: "item_presented_at",
      end: "first_student_action_at",
      formula: "first_student_action_at minus item_presented_at",
      method: "Compatibility alias for time_to_first_response_action_ms."
    },
    time_to_first_response_action_ms: {
      construct: "item_prompt_to_first_student_action_latency",
      start: "item_presented_at",
      end: "first_student_action_at",
      formula: "first_student_action_at minus item_presented_at",
      method: "Calculated by deriveItemTiming() using only qualifying student response actions."
    },
    time_to_first_option_selection_ms: {
      construct: "item_presentation_to_first_answer_choice_latency",
      start: "answer stage ready (browser) or ItemResponse.item_started_at (sealed package value)",
      end: "first answer submission (browser) or first accepted answer turn (sealed package value)",
      formula: `answer stage first submission monotonic_ms minus its ready monotonic_ms when observed, otherwise response_time_answer_ms of the sealed package item; rapid selection when below ${RAPID_SELECTION_THRESHOLD_MS}`,
      idle: "Includes reading, thinking and idle time before the first choice.",
      hidden: "Includes page-hidden and unfocused time before the first choice.",
      method: "Calculated by firstOptionSelectionTiming() in timing-contract.ts with the precedence of interpretation v8's rapid-selection indicator."
    },
    time_to_first_option_selection_source: {
      construct: "item_first_answer_choice_latency_source",
      start: "not applicable: labels the source of time_to_first_option_selection_ms",
      end: "not applicable: labels the source of time_to_first_option_selection_ms",
      formula: "browser when the answer stage was observed in the browser; otherwise server package when the sealed package holds the value; otherwise none (time_to_first_option_selection_ms blank)",
      idle: "Not a duration; see time_to_first_option_selection_ms.",
      hidden: "Not a duration; see time_to_first_option_selection_ms.",
      method: "Set by firstOptionSelectionTiming() in timing-contract.ts with time_to_first_option_selection_ms."
    },
    longest_pause_ms: {
      construct: "item_longest_recorded_pause",
      start: "start of the pause (event time minus pause_duration_ms)",
      end: "long_pause or inactivity_detected event time",
      formula: "maximum pause_duration_ms among the item's long_pause and inactivity_detected events; 0 when none",
      idle: "This variable is a recorded idle duration, a lower bound because the browser logs the pause when its threshold is crossed.",
      hidden: "Includes page-hidden time when the student was away without activity.",
      aggregation: "Maximum within the item.",
      method: "Calculated by itemProcessColumns() in item-research-columns.ts."
    },
    post_option_completion_time_ms: {
      construct: "post_option_completion_time",
      start: "first_option_selected_at",
      end: "item_submitted_at",
      formula: "item_submitted_at minus first_option_selected_at",
      method: "Calculated by deriveItemTiming() from option and item submission timestamps."
    },
    reasoning_prompt_to_submission_ms: {
      construct: "deprecated_alias_reasoning_prompt_to_response_latency",
      start: "reasoning prompt agent message timestamp",
      end: "reasoning submitted event timestamp",
      formula: "reasoning_submitted_at minus reasoning_prompted_at",
      method: "Compatibility alias for reasoning_elapsed_time_ms."
    },
    reasoning_elapsed_time_ms: {
      construct: "reasoning_prompt_to_response_latency",
      start: "reasoning_prompted_at",
      end: "reasoning_submitted_at",
      formula: "reasoning_submitted_at minus reasoning_prompted_at",
      method: "V4 uses within-document monotonic observations linked to server acceptance. V3 uses reasoning prompt and submission timestamps."
    },
    reasoning_start_latency_ms: {
      construct: "justification_pre_input_latency",
      start: "browser-ready reasoning stage",
      end: "first observed text input",
      formula: "first_input.monotonic_ms minus ready.monotonic_ms",
      method: "V4 browser observations only; missing observations remain null."
    },
    reasoning_active_time_ms: {
      construct: "deprecated_alias_reasoning_active_typing_time",
      start: "first reasoning input activity event",
      end: "reasoning submission or typing summary endpoint",
      formula: "active_typing_time_ms when available",
      idle: "Null when active typing intervals are unavailable.",
      hidden: "Page-hidden handling depends on frontend typing instrumentation.",
      method: "Compatibility alias for reasoning_active_typing_time_ms."
    },
    reasoning_active_typing_time_ms: {
      construct: "reasoning_active_typing_time",
      start: "validated active typing interval start",
      end: "validated active typing interval end",
      formula: "sum of active_typing_time_ms from validated typing summaries",
      idle: "Excludes idle only when active typing instrumentation supports it; null otherwise.",
      hidden: "Page-hidden handling depends on frontend typing instrumentation.",
      method: "Copied by deriveItemTiming() only from active_typing_time_ms payloads."
    },
    reasoning_input_elapsed_time_ms: {
      construct: "reasoning_input_elapsed_time",
      start: "reasoning input field start",
      end: "reasoning submission or typing summary endpoint",
      formula: "reasoning_input_elapsed_time_ms or typing_duration_ms from typing summary payload",
      idle: "May include idle time.",
      hidden: "May include hidden time unless frontend excludes it.",
      method: "V4 uses first input to linked accepted submission in one document. V3 uses elapsed typing summary payload fields. Neither measures active typing time."
    },
    confidence_prompt_to_selection_ms: {
      construct: "deprecated_alias_confidence_prompt_to_selection_latency",
      start: "confidence_prompted_at",
      end: "confidence_selected_at",
      formula: "confidence_selected_at minus confidence_prompted_at",
      method: "Compatibility alias for confidence_response_time_ms."
    },
    confidence_response_time_ms: {
      construct: "confidence_prompt_to_selection_latency",
      start: "confidence_prompted_at",
      end: "confidence_selected_at",
      formula: "confidence_selected_at minus confidence_prompted_at",
      method: "Calculated by deriveItemTiming() from confidence prompt and selection timestamps."
    },
    tempting_option_response_time_ms: {
      construct: "tempting_option_prompt_to_response_latency",
      start: "tempting_option_prompted_at",
      end: "tempting_option_submitted_at",
      formula: "tempting_option_submitted_at minus tempting_option_prompted_at",
      method: "Calculated by deriveItemTiming() from tempting-option prompt and response timestamps."
    },
    last_action_to_submission_ms: {
      construct: "last_student_action_to_item_submission_latency",
      start: "last qualifying student action timestamp",
      end: "item_submitted_at",
      formula: "item_submitted_at minus last_student_action_at"
    },
    response_or_action_latency_ms: {
      construct: "conversation_prompt_to_next_student_turn_latency",
      start: "agent conversation turn timestamp",
      end: "next student conversation turn timestamp",
      formula: "next student turn created_at minus agent turn created_at"
    },
    page_hidden_count: {
      construct: "item_page_hidden_event_count",
      start: "item_presented_at",
      end: "item_submitted_at",
      formula: "count of page_hidden and page_visibility_hidden process events for the item; window_blur is not counted",
      idle: "Not an idle-duration measure; it counts page-hidden events.",
      hidden: "This count is evidence that the page was hidden, not for how long; window_blur is not counted.",
      aggregation: "Counted across item-scoped page-hidden events.",
      method: "Calculated by summarizePageVisibility() in timing-contract.ts, shared with every export that counts page switches."
    },
    idle_ratio: {
      construct: "session_idle_time_ratio",
      start: "started_at",
      end: "completed_at or last_activity_at",
      formula: "total_idle_time_ms divided by elapsed_session_time_ms; null when elapsed_session_time_ms is missing or zero",
      idle: "Numerator is recorded idle time. A zero value means no idle duration was recorded while elapsed time was positive.",
      hidden: "Page-hidden time is separate unless it was also logged as idle.",
      aggregation: "Ratio ranges from 0 to 1.",
      method: "Calculated in sessionRows() after elapsed_session_time_ms and total_idle_time_ms are available."
    },
    long_pause_count: {
      construct: "session_long_pause_event_count",
      start: "started_at",
      end: "completed_at or last_activity_at",
      formula: "count of long_pause process events for the session",
      idle: "Counts long-pause events; durations are reported separately in total_long_pause_ms and maximum_long_pause_ms.",
      hidden: "Page-hidden handling is separate unless the pause event also represents hidden time.",
      aggregation: "Counted across session-scoped long_pause events.",
      method: "Calculated in sessionRows() from session-scoped long_pause process events."
    },
    duration_ms: {
      construct: "process_event_payload_duration",
      start: "process event start indicated by event timestamp or payload",
      end: "process event endpoint indicated by payload duration",
      formula: "duration_ms payload value or pause/visibility duration fallback"
    },
    pause_duration_ms: {
      construct: "recorded_pause_duration",
      start: "pause event start",
      end: "pause event end",
      formula: "pause_duration_ms payload value"
    },
    visibility_duration_ms: {
      construct: "legacy_raw_visibility_duration_payload",
      start: "frontend event payload start, if known",
      end: "frontend event payload endpoint, if known",
      formula: "raw visibility_duration_ms event field when provided; may be cumulative in historical data",
      hidden: "Do not use as the canonical page-hidden interval without event-pair validation.",
      method: "Copied from ProcessEvent.visibility_duration_ms as a raw browser duration for audit, not summed as measured hidden time."
    },
    visibility_interval_duration_ms: {
      construct: "paired_page_hidden_interval_duration",
      start: "visibility_interval_start_at",
      end: "visibility_interval_end_at",
      formula: "visibility_interval_end_at minus visibility_interval_start_at",
      hidden: "Canonical single hidden interval duration when pairing is valid.",
      method: "Calculated by deriveVisibilityIntervals() from hidden/visible event timestamp pairs."
    },
    prompt_to_student_action_latency_ms: {
      construct: "prompt_to_student_action_latency",
      start: "agent prompt turn created_at",
      end: "next student turn created_at",
      formula: "next student turn created_at minus prompt turn created_at",
      idle: "Includes idle time between prompt display and student action.",
      hidden: "Includes page-hidden time unless analyzed separately.",
      method: "Calculated in conversationRows() and stored on the prompt turn."
    },
    latency_ms: {
      construct: "agent_call_latency",
      start: "agent call started_at",
      end: "agent call completed_at",
      formula: "completed_at minus started_at"
    }
  };
  const entry = { ...fallback, ...(overrides[variable] ?? {}) };
  if (variable.endsWith("_count") && !overrides[variable]) {
    return {
      ...entry,
      construct: `${variable.replace(/_count$/, "")}_event_or_record_count`,
      start: `${measurementLevel(table, variable)} scope start`,
      end: `${measurementLevel(table, variable)} scope end`,
      formula: `count of qualifying ${variable.replace(/_count$/, "").replace(/_/g, " ")} records or allow-listed process events at ${measurementLevel(table, variable)} scope`,
      idle: "Not a duration measure; idle handling is not applicable except through the source events being counted.",
      hidden: "Not a duration measure; page-hidden handling is not applicable except through the source events being counted.",
      aggregation: "Counted within the documented row grain.",
      method: `Computed by ${sourceServiceOrFunction(table, variable)} from source records or allow-listed process events.`
    };
  }
  if (variable.endsWith("_at")) {
    return {
      ...entry,
      construct: "event_timestamp",
      start: `${variable} recorded by ${table}`,
      end: "not_applicable_timestamp_value",
      formula: "Timestamp value; not a duration.",
      idle: "Not applicable to timestamp fields.",
      hidden: "Not applicable to timestamp fields.",
      method: "Recorded as the timestamp for the named lifecycle event or persisted record."
    };
  }
  return entry;
}

function measurementLevel(table: string, variable: string) {
  if (table === "sessions" || table === "assessment_summary") return "session";
  if (table === "item_responses") return "item_response";
  if (table === "process_events") return "process_event";
  if (table === "conversation_turns") return "conversation_turn";
  if (table === "agent_activity_records") {
    const applicable = AGENT_ACTIVITY_APPLICABILITY[variable] ?? "";
    if (applicable.includes(";")) return "agent_activity_union";
    if (applicable.includes("formative_activity")) return "formative_activity";
    if (applicable.includes("post_activity_evidence")) return "post_activity_evidence";
    if (applicable.includes("diagnostic_snapshot")) return "diagnostic_snapshot";
    if (applicable.includes("formative_decision")) return "formative_decision";
    if (applicable.includes("profile_result")) return "profile_result";
    if (applicable.includes("workflow_job")) return "workflow_job";
    if (applicable.includes("activity_attempt")) return "activity_attempt";
    return "agent_call";
  }
  if (table === "assessment_content") return variable.startsWith("assessment_") ? "assessment" : "item";
  if (isInterpretationV8Table(table)) return INTERPRETATION_V8_MEASUREMENT_LEVELS[table];
  if (isStudyParticipationTable(table)) return STUDY_PARTICIPATION_MEASUREMENT_LEVELS[table];
  if (isItemWordingCorrectionsTable(table)) return ITEM_WORDING_CORRECTIONS_MEASUREMENT_LEVEL;
  return "not_applicable";
}

function nullableSemantics(variable: string) {
  if (variable === "research_student_id" || variable.endsWith("_public_id") || variable.startsWith("export_")) return "false";
  return "true";
}

function missingValueMeaning(variable: string) {
  if (variable === "research_student_id" || variable.endsWith("_public_id")) return "Missing value indicates an export construction error for a required join key.";
  if (/pseudonymization|research_pseudonym_version/.test(variable)) return "Missing value indicates an export provenance construction error.";
  if (AGENT_ACTIVITY_APPLICABILITY[variable]) return "Null means the field was not applicable to the row's record_type, the source branch did not populate it, or the provider/source record lacked that safe scalar value.";
  if (isTimingVariable(variable)) return "Null means the timing construct was not applicable, the relevant start/end event was absent, or instrumentation was insufficient; consult limitation and availability fields.";
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) return "Null means no validated interpretive output was recorded for this row and scope.";
  if (RESTRICTED_COLUMNS.has(variable)) return "Blank in the default dataset means the restricted field was intentionally omitted; available only in explicitly confirmed restricted exports.";
  return "Null means no valid value was recorded for this row or the construct did not apply at this row grain.";
}

function zeroValueMeaning(variable: string) {
  if (variable.endsWith("_chars")) return "Zero means a text was recorded but was empty after trimming.";
  if (variable.endsWith("_source")) return "Not a numeric count or duration field.";
  if (variable.endsWith("_count")) return "Zero means the construct was applicable and observed, but no qualifying records or events occurred.";
  if (variable.endsWith("_ratio")) return "Zero means the ratio was evaluated and the numerator was zero while the denominator was positive.";
  if (isTimingVariable(variable)) return "Zero means the interval was applicable and the recorded start and end were simultaneous or the observed duration was zero.";
  return "Not a numeric count or duration field.";
}

function falseValueMeaning(variable: string) {
  return guessDataType(variable) === "boolean"
    ? "False means the condition was explicitly evaluated and did not hold for this row."
    : "Not a Boolean field.";
}

function notApplicableCondition(table: string, variable: string) {
  if (table === "agent_activity_records" && AGENT_ACTIVITY_APPLICABILITY[variable]) {
    return `Not applicable outside these record_type values: ${AGENT_ACTIVITY_APPLICABILITY[variable]}.`;
  }
  if (variable.includes("reasoning")) return "Not applicable when the item or activity did not include a reasoning step.";
  if (variable.includes("confidence")) return "Not applicable when the workflow did not ask for confidence.";
  if (variable.includes("tempting")) return "Not applicable when the tempting-option step was not administered or the student reported no tempting option.";
  if (table === "agent_activity_records" && /token|model|provider/.test(variable)) return "Not applicable to deterministic workflow or activity records that did not call a provider.";
  if (RESTRICTED_COLUMNS.has(variable)) return "Not applicable in ordinary exports without restricted-field confirmation.";
  return "Not applicable when the documented construct is outside the row's phase, source, or workflow path.";
}

function dataAvailabilityFlag(variable: string) {
  if (isTimingVariable(variable)) return "timing_metric_available or limitation_code";
  if (LLM_INTERPRETIVE_COLUMNS.has(variable)) return "output_validated, evidence_sufficiency, interpretation_limitations, or status";
  if (RESTRICTED_COLUMNS.has(variable)) return "include_restricted_fields";
  return "adjacent status or limitation fields when available";
}

function allowedValues(variable: string) {
  if (variable === "research_pseudonym_version" || variable === "pseudonymization_version") return "hmac_sha256_v1; legacy_sha256_v1";
  if (variable === "confidence_rating") return "low; medium; high";
  if (variable === "actor_type") return "student; agent; system; orchestrator; teacher_researcher";
  if (variable === "event_type") return "See process_event_codebook.csv.";
  if (variable === "reveal_trigger") return "initial_package_completed";
  if (variable === "time_to_first_option_selection_source") return FIRST_OPTION_SELECTION_SOURCES.join("; ");
  if (variable === "expected_response_mode") return "short_text; free_text";
  if (variable in UNDERSTANDING_SUMMARY_DEFINITIONS) {
    return UNDERSTANDING_SUMMARY_DEFINITIONS[variable as keyof typeof UNDERSTANDING_SUMMARY_DEFINITIONS];
  }
  if (variable in CONVERSATION_UPDATE_SUMMARY_DEFINITIONS) {
    return CONVERSATION_UPDATE_SUMMARY_DEFINITIONS[variable as keyof typeof CONVERSATION_UPDATE_SUMMARY_DEFINITIONS];
  }
  if (variable === "latest_student_safe_status") {
    return "Compatibility alias of understanding_label using the shared versioned dashboard/export projection. Not a record of wording shown to the student. Historical profile fields and messages are unchanged.";
  }
  if (variable === "assessment_specific_understanding_category") {
    return "Mostly understood; Still developing; Needs more work; Insufficient evidence; Profile unavailable; or stored internal diagnostic categories. Use profile_valid_for_learning_analysis before interpreting a profile.";
  }
  if (variable === "engagement_review_category" || variable === "engagement_category") return "low_engagement; moderate_engagement; high_engagement; insufficient_evidence; or validated workflow categories";
  if (guessDataType(variable) === "boolean") return "true; false";
  return "";
}

function sourceServiceOrFunction(table: string, variable: string) {
  if (isInterpretationV8Table(table) && !/^research_student_id$|pseudonym|research_instructor_id/.test(variable)) {
    return INTERPRETATION_V8_ROW_FUNCTIONS[table];
  }
  if (variable === "study_code") return "studyCodeFromResearchStudentId";
  if (variable === "research_instructor_id") return "researchInstructorId";
  if (isStudyParticipationTable(table) && !/^research_student_id$|pseudonym/.test(variable)) {
    return STUDY_PARTICIPATION_ROW_FUNCTIONS[table];
  }
  if (isItemWordingCorrectionsTable(table) && !/pseudonym/.test(variable)) return ITEM_WORDING_CORRECTIONS_ROW_FUNCTION;
  if (variable.startsWith("profile_") || (PROFILE_EVIDENCE_COLUMNS as readonly string[]).includes(variable)) {
    return "profileRecordProvenance; profileEvidenceCounts";
  }
  if (variable === "research_student_id" || variable === "student_id" || variable === "student_public_id") {
    return "researchStudentId";
  }
  if (/pseudonymization|research_pseudonym_version/.test(variable)) {
    return "researchPseudonymizationMetadata; sessionBase";
  }
  const functions: Record<string, string> = {
    sessions: "sessionRows; sessionBase",
    item_responses: "itemResponseRows",
    process_events: "processEventRows",
    conversation_turns: "conversationRows",
    agent_activity_records: "agentAndActivityRows",
    assessment_content: "assessmentContentRows",
    assessment_summary: "assessmentSummaryRows",
    ...INTERPRETATION_V8_ROW_FUNCTIONS
  };
  return functions[table] ?? "analysis-ready export service";
}

function sourceCodeReference(table: string, variable: string) {
  if (isInterpretationV8Table(table) && !/^research_student_id$|pseudonym|research_instructor_id/.test(variable)) {
    return `src/lib/services/teacher-research-data/interpretation-v8-export.ts:${INTERPRETATION_V8_ROW_FUNCTIONS[table]}`;
  }
  if (variable === "research_instructor_id") {
    return "src/lib/services/teacher-research-data/pseudonymization.ts:researchInstructorId";
  }
  if (variable === "study_code") {
    return "src/lib/services/teacher-research-data/pseudonymization.ts:studyCodeFromResearchStudentId";
  }
  if (isStudyParticipationTable(table) && !/^research_student_id$|pseudonym/.test(variable)) {
    return `src/lib/services/teacher-research-data/study-participation-export.ts:${STUDY_PARTICIPATION_ROW_FUNCTIONS[table]}`;
  }
  if (isItemWordingCorrectionsTable(table) && !/pseudonym/.test(variable)) {
    return `${ITEM_WORDING_CORRECTIONS_SOURCE_FILE}:${ITEM_WORDING_CORRECTIONS_ROW_FUNCTION}`;
  }
  if (variable.startsWith("profile_") || (PROFILE_EVIDENCE_COLUMNS as readonly string[]).includes(variable)) {
    return "src/lib/services/student-assessment/profile-record.ts";
  }
  if (variable === "research_student_id" || variable === "student_id" || variable === "student_public_id") {
    return "src/lib/services/teacher-research-data/pseudonymization.ts:researchStudentId";
  }
  if (/pseudonymization|research_pseudonym_version/.test(variable)) {
    return "src/lib/services/teacher-research-data/pseudonymization.ts:researchPseudonymizationMetadata; src/lib/services/teacher-research-data/analysis-ready-export.ts:sessionBase";
  }
  const references: Record<string, string> = {
    sessions: "src/lib/services/teacher-research-data/analysis-ready-export.ts:sessionRows/sessionBase",
    item_responses: "src/lib/services/teacher-research-data/analysis-ready-export.ts:itemResponseRows",
    process_events: "src/lib/services/teacher-research-data/analysis-ready-export.ts:processEventRows",
    conversation_turns: "src/lib/services/teacher-research-data/analysis-ready-export.ts:conversationRows",
    agent_activity_records: "src/lib/services/teacher-research-data/analysis-ready-export.ts:agentAndActivityRows",
    assessment_content: "src/lib/services/teacher-research-data/analysis-ready-export.ts:assessmentContentRows",
    assessment_summary: "src/lib/services/teacher-research-data/analysis-ready-export.ts:assessmentSummaryRows",
    ...Object.fromEntries(Object.entries(INTERPRETATION_V8_ROW_FUNCTIONS).map(([name, fn]) =>
      [name, `src/lib/services/teacher-research-data/interpretation-v8-export.ts:${fn}`]))
  };
  return references[table] ?? "src/lib/services/teacher-research-data/analysis-ready-export.ts";
}

function semanticReviewStatus(table: string, variable: string) {
  void table;
  void variable;
  return "source_verified";
}

function semanticReviewNotes(table: string, variable: string) {
  const suffix = LLM_INTERPRETIVE_COLUMNS.has(variable) || RESTRICTED_COLUMNS.has(variable)
    ? " Source path is verified; domain-owner interpretation remains pending."
    : " Source path is verified from code; domain-owner review remains pending for final research wording.";
  if (table === "assessment_summary") {
    return `Convenience view derived from canonical session-level rows.${suffix}`;
  }
  if (table === "agent_activity_records") {
    return `Record-type union export; use record_type and applicable_record_types before analysis.${suffix}`;
  }
  return suffix.trim();
}

function applicableRecordTypes(table: string, variable: string) {
  if (table !== "agent_activity_records") return `all ${table} rows when the construct applies`;
  return AGENT_ACTIVITY_APPLICABILITY[variable] ?? ALL_AGENT_ACTIVITY_RECORD_TYPES;
}

export function analysisReadyColumnsByTable() {
  return TABLE_COLUMNS;
}

function replacementVariable(table: string, variable: string) {
  if (variable === "profile_valid_for_learning_analysis") return "profile_provenance_eligible";
  if (variable === "student_id" || variable === "student_public_id") return "research_student_id";
  const replacements: Record<string, string> = {
    "item_responses.item_response_time_ms": "item_elapsed_response_time_ms",
    "item_responses.time_to_first_action_ms": "time_to_first_response_action_ms",
    "item_responses.reasoning_prompt_to_submission_ms": "reasoning_elapsed_time_ms",
    "item_responses.reasoning_active_time_ms": "reasoning_active_typing_time_ms",
    "item_responses.confidence_prompt_to_selection_ms": "confidence_response_time_ms",
    "conversation_turns.response_or_action_latency_ms": "prompt_to_student_action_latency_ms",
    "sessions.active_interaction_time_ms": "session_active_interaction_time_ms",
    "sessions.elapsed_session_time_ms": "session_wall_clock_elapsed_ms"
  };
  return replacements[`${table}.${variable}`] ?? "";
}

function isInterpretationV8Table(table: string): table is InterpretationV8Table {
  return (INTERPRETATION_V8_TABLES as readonly string[]).includes(table);
}

/**
 * Interpretation v8 files, the v8 columns on existing rows and the item administration v4
 * columns carry their own documentation (interpretation-v8-dictionary.ts); legacy columns
 * that are blank for v8 profiles or read differently for v4 records get an appended note.
 */
function withInterpretationV8Documentation(entry: DataDictionaryEntry, table: string, variable: string): DataDictionaryEntry {
  const doc = interpretationV8ColumnDoc(table, variable);
  const note = interpretationV8LegacyNote(table, variable);
  const v8Table = isInterpretationV8Table(table);
  if (!doc && !note && !v8Table) return entry;
  const next: DataDictionaryEntry = doc ? withColumnDoc(entry, doc) : { ...entry };
  if (v8Table) {
    next.missing_value_meaning = "Blank means the value does not apply to this row or was not recorded (for example a fallback profile has no ratings, a considered idea has no endorsement, an opening message has no focus status). Never read blank as zero or false.";
    next.not_applicable_condition = table === "item_review_decisions"
      ? "Not applicable to items no instructor has reviewed; they have no rows."
      : table === "feedback_turn_records"
        ? "Not applicable to conversations before feedback v8 (no turn records were produced); their outputs remain in formative_conversation_llm_calls.csv."
        : "Not applicable to profiles saved before interpretation v8, which have no rows in this file; use their legacy profile columns.";
    next.attempt_policy = "Attempts remain separate by session_public_id, attempt_number and attempt_role; first attempts (initial diagnosis) and later attempts (after feedback) are never merged.";
    if ((INTERPRETATION_V8_RESTRICTED_TABLES as readonly string[]).includes(table)) {
      next.export_policy = "restricted_research_dataset_only";
      next.audience = "restricted_researcher; audit only, never shown to instructors or students";
      next.documentation_tier = "supplementary_research";
      next.notes = "Restricted exports only. Model input and output kept for audit (section 6 of the redesign): never shown to instructors or students.";
    }
  }
  if (note) {
    next.definition = `${next.definition} ${note}`;
    next.notes = next.notes ? `${next.notes} ${note}` : note;
  }
  return next;
}

function isStudyParticipationTable(table: string): table is StudyParticipationTable {
  return (STUDY_PARTICIPATION_TABLES as readonly string[]).includes(table);
}

/**
 * Study-design files (study-participation-dictionary.ts): every column carries its own
 * definition, method, type and unit; blank, zero and not-applicable meanings follow the file.
 */
function withStudyParticipationDocumentation(entry: DataDictionaryEntry, table: string, variable: string): DataDictionaryEntry {
  const doc = studyParticipationColumnDoc(table, variable);
  if (!doc || !isStudyParticipationTable(table)) return entry;
  const next = withColumnDoc(entry, doc);
  const numeric = next.data_type === "integer" || next.data_type === "decimal";
  const restrictedTable = STUDY_PARTICIPATION_RESTRICTED_TABLES.includes(table);
  return {
    ...next,
    measurement_level: STUDY_PARTICIPATION_MEASUREMENT_LEVELS[table],
    missing_value_meaning: doc.missing ?? (restrictedTable || RESTRICTED_COLUMNS.has(variable)
      ? "Blank means the value does not apply or was not recorded; the column (or file) is absent from default exports and present only in restricted exports."
      : "Blank means the value does not apply to this row or was not recorded (see the definition); never read blank as zero or false."),
    zero_value_meaning: doc.zero ?? (numeric ? "Zero is an observed value, not a missing one." : "Not a numeric count or duration field."),
    not_applicable_condition: STUDY_PARTICIPATION_NOT_APPLICABLE[table],
    aggregation_rule: doc.aggregation ?? (numeric && next.source_nature === "aggregate_derived" ? "Counted within the documented row grain (see the definition)." : next.aggregation_rule),
    attempt_policy: STUDY_PARTICIPATION_ATTEMPT_POLICY[table],
    applicable_record_types: `all ${table} rows`,
    notes: restrictedTable || RESTRICTED_COLUMNS.has(variable)
      ? "Restricted exports only (include_restricted_fields true); the safety scan refuses it in a default export."
      : next.notes
  };
}

/**
 * Instructor wording fixes (item-wording-corrections-dictionary.ts): every column carries its own
 * definition and method; blank, zero and not-applicable meanings follow the file.
 */
function withItemWordingCorrectionDocumentation(entry: DataDictionaryEntry, table: string, variable: string): DataDictionaryEntry {
  if (!isItemWordingCorrectionsTable(table)) return entry;
  const doc = itemWordingCorrectionColumnDoc(table, variable);
  const next = doc ? withColumnDoc(entry, doc) : { ...entry };
  const restricted = RESTRICTED_COLUMNS.has(variable);
  const numeric = next.data_type === "integer" || next.data_type === "decimal";
  return {
    ...next,
    measurement_level: ITEM_WORDING_CORRECTIONS_MEASUREMENT_LEVEL,
    missing_value_meaning: restricted
      ? "Blank means the value was not recorded; the column is absent from default exports and present only in restricted exports."
      : "Blank means the value does not apply to this row or was not recorded (for example no instructor account is linked); never read blank as zero or false.",
    zero_value_meaning: numeric && next.unit === "count"
      ? "Zero is an observed value: no answers or attempts existed when the fix was saved."
      : next.zero_value_meaning,
    not_applicable_condition: ITEM_WORDING_CORRECTIONS_NOT_APPLICABLE,
    attempt_policy: ITEM_WORDING_CORRECTIONS_ATTEMPT_POLICY,
    applicable_record_types: `all ${table} rows`,
    notes: restricted
      ? "Restricted exports only (include_restricted_fields true); the safety scan refuses it in a default export."
      : next.notes
  };
}

/** Applies one column's own documentation (definition, method, type, unit, category, timing) to its entry. */
function withColumnDoc(entry: DataDictionaryEntry, doc: V8ColumnDoc): DataDictionaryEntry {
  const researchCategoryId = (doc.research_category_id ?? entry.research_category_id) as ResearchCategoryId;
  const llm = doc.source_nature === "persisted_llm_interpretation";
  return {
    ...entry,
    definition: doc.definition,
    collection_or_generation_method: doc.method,
    source_nature: doc.source_nature,
    data_type: doc.data_type ?? entry.data_type,
    unit: doc.unit ?? entry.unit,
    allowed_values: doc.allowed_values ?? entry.allowed_values,
    substantive_category: doc.category ?? (researchCategoryId === "diagnostic_interpretations"
      ? "Diagnostic and interpretation outputs" : entry.substantive_category),
    research_category_id: researchCategoryId,
    research_category_display_name: categoryDisplayName(researchCategoryId),
    documentation_tier: doc.tier ?? entry.documentation_tier,
    privacy_level: doc.privacy ?? entry.privacy_level,
    audience: doc.audience ?? entry.audience,
    export_policy: doc.export_policy ?? entry.export_policy,
    interpretation_caution: doc.caution ?? entry.interpretation_caution,
    interpretation_guidance: doc.guidance ?? (llm || doc.source_nature === "deterministic_derived"
      ? "Use as assessment-context evidence requiring human interpretation; do not treat it as a stable trait or ground truth."
      : entry.interpretation_guidance),
    generating_agent: llm ? doc.generating_agent ?? entry.generating_agent : "",
    generating_schema_version: llm ? doc.generating_schema_version ?? entry.generating_schema_version : "",
    applicable_record_types: doc.applicable ?? entry.applicable_record_types,
    calculation_formula: doc.timing?.formula ?? doc.formula ?? entry.calculation_formula,
    false_value_meaning: doc.data_type === "boolean"
      ? "False means the condition was explicitly evaluated and did not hold for this row; blank means it was not evaluated."
      : doc.data_type && doc.data_type !== "boolean" ? "Not a Boolean field." : entry.false_value_meaning,
    ...(doc.timing ? {
      timing_construct: doc.timing.construct,
      timing_start_event: doc.timing.start,
      timing_end_event: doc.timing.end,
      idle_time_handling: doc.timing.idle,
      page_hidden_handling: doc.timing.hidden
    } : {})
  };
}

export function buildAnalysisReadyDictionaryEntries(): DataDictionaryEntry[] {
  const entries: DataDictionaryEntry[] = [];
  for (const [tableName, columns] of Object.entries(TABLE_COLUMNS)) {
    for (const variable of columns) {
      const timing = timingMetadata(variable, tableName);
      const replacement = replacementVariable(tableName, variable);
      const deprecated = Boolean(replacement);
      const researchCategoryId = researchCategoryIdFor(tableName, variable);
      entries.push(withItemWordingCorrectionDocumentation(withStudyParticipationDocumentation(withInterpretationV8Documentation({
        entity_type: "research_variable",
        qualified_name: `${tableName}.${variable}`,
        dataset_name: tableName,
        table_name: tableName,
        variable_name: variable,
        display_name: titleize(variable),
        documentation_tier: documentationTierFor(tableName, variable),
        research_category_id: researchCategoryId,
        research_category_display_name: categoryDisplayName(researchCategoryId),
        substantive_category: categoryFor(tableName, variable),
        measurement_level: measurementLevel(tableName, variable),
        definition: definition(tableName, variable),
        data_type: guessDataType(variable),
        unit: variable.endsWith("_ms")
          ? "milliseconds"
          : variable.endsWith("_chars")
            ? "Unicode characters"
          : variable.endsWith("_count")
            ? "count"
            : variable.endsWith("_ratio")
              ? "ratio"
              : variable.endsWith("_status") || variable.endsWith("_on_turn") || variable.endsWith("_source")
                ? "category"
              : variable.endsWith("_at")
                ? "ISO 8601 UTC timestamp"
                : "",
        allowed_values: allowedValues(variable),
        nullable: nullableSemantics(variable),
        missing_value_meaning: missingValueMeaning(variable),
        zero_value_meaning: zeroValueMeaning(variable),
        false_value_meaning: falseValueMeaning(variable),
        not_applicable_condition: notApplicableCondition(tableName, variable),
        data_availability_flag: dataAvailabilityFlag(variable),
        source_nature: sourceNature(tableName, variable),
        source_table_or_event: tableName,
        source_code_reference: sourceCodeReference(tableName, variable),
        source_service_or_function: sourceServiceOrFunction(tableName, variable),
        semantic_review_status: semanticReviewStatus(tableName, variable),
        semantic_review_notes: semanticReviewNotes(tableName, variable),
        collection_or_generation_method: collectionMethod(tableName, variable),
        calculation_formula: isTimingVariable(variable) || variable.endsWith("_at") ? timing.formula : "",
        timing_construct: isTimingVariable(variable) || variable.endsWith("_at") ? timing.construct : "",
        timing_start_event: isTimingVariable(variable) || variable.endsWith("_at") ? timing.start : "",
        timing_end_event: isTimingVariable(variable) || variable.endsWith("_at") ? timing.end : "",
        idle_time_handling: isTimingVariable(variable) || variable.endsWith("_at") ? timing.idle : "",
        page_hidden_handling: isTimingVariable(variable) || variable.endsWith("_at") ? timing.hidden : "",
        aggregation_rule: variable.endsWith("_count") ? "Count matching records or events within the documented row grain." : timing.aggregation,
        attempt_policy: "Attempts remain separate by session_public_id and attempt_number.",
        version_binding:
          variable.includes("snapshot") || variable.includes("context") || variable.includes("schema")
            ? "Bound to exported snapshot/context/schema metadata."
            : "",
        generating_agent: sourceNature(tableName, variable) === "persisted_llm_interpretation" ? "validated profile, activity, or diagnostic interpretation workflow" : "",
        generating_schema_version: sourceNature(tableName, variable) === "persisted_llm_interpretation" ? "recorded in adjacent agent_activity_records schema_version when available" : "",
        interpretation_guidance: interpretationGuidance(variable),
        interpretation_caution: interpretationCaution(variable),
        privacy_level: researchPrivacyLevel(variable),
        audience: RESTRICTED_COLUMNS.has(variable) ? "restricted_researcher" : "teacher; researcher",
        export_policy: researchExportPolicy(variable),
        example_value: "",
        deprecated: deprecated ? "true" : "false",
        replacement_variable: replacement,
        duplicate_relationship: duplicateRelationshipFor(tableName, variable),
        canonical_qualified_name: canonicalQualifiedNameFor(tableName, variable),
        applicable_record_types: applicableRecordTypes(tableName, variable),
        notes: RESTRICTED_COLUMNS.has(variable)
          ? "Excluded from default research dataset exports unless explicitly requested in restricted research mode."
          : deprecated
            ? "Legacy or compatibility column retained for backward compatibility; use replacement_variable for the current analysis construct."
          : ""
      }, tableName, variable), tableName, variable), tableName, variable));
    }
  }

  return entries.sort((left, right) =>
    left.qualified_name.localeCompare(right.qualified_name)
  );
}

export function buildCoreResearchDictionaryEntries(entries = buildAnalysisReadyDictionaryEntries()) {
  return entries.filter((entry) =>
    entry.documentation_tier === "core_research" &&
    entry.deprecated !== "true" &&
    entry.duplicate_relationship !== "derived_convenience_copy"
  );
}

export function buildSupplementaryResearchDictionaryEntries(entries = buildAnalysisReadyDictionaryEntries()) {
  return entries.filter((entry) => entry.documentation_tier === "supplementary_research" || entry.duplicate_relationship === "derived_convenience_copy");
}

export function buildCoreProcessEventCodebookEntries(entries = buildProcessEventCodebookEntries()) {
  return entries.filter((entry) => entry.process_event_tier === "core_learning_process" && entry.deprecated !== "true");
}

const RESEARCH_RELEVANT_MODEL_FIELDS: Record<string, readonly string[]> = {
  User: [
    "id", "user_id", "user_id_normalized", "display_name", "email", "email_normalized", "email_verified_at",
    "pending_email", "pending_email_normalized", "email_change_requested_at", "role", "password_hash",
    "access_code_hash", "account_status", "auth_version", "must_change_password", "deactivated_at",
    "credential_updated_at", "credential_reset_at", "password_changed_at", "last_login_at",
    "created_by_teacher_user_id", "created_at", "updated_at"
  ],
  Assessment: [
    "id", "assessment_public_id", "title", "description", "diagnostic_focus", "folder_label",
    "folder_order_index", "assessment_order_index", "status", "workflow_mode", "response_collection_mode",
    "release_at", "close_at", "created_by_user_db_id", "created_at", "updated_at"
  ],
  ConceptUnit: [
    "id", "concept_unit_public_id", "assessment_db_id", "title", "learning_objective",
    "related_concept_description", "administration_rules", "order_index", "status", "version",
    "latest_item_verification_run_db_id", "created_at", "updated_at"
  ],
  Item: [
    "id", "item_public_id", "concept_unit_db_id", "item_order", "item_stem", "options", "correct_option",
    "distractor_rationales", "expected_reasoning_patterns", "possible_misconception_indicators",
    "administration_rules", "included_in_published_set", "status", "version", "created_at", "updated_at"
  ],
  ItemMediaAsset: [
    "id", "media_public_id", "item_db_id", "option_label", "placement", "media_type", "source_type",
    "storage_key", "public_or_signed_url", "external_url", "title", "alt_text_or_description",
    "student_alt_text", "teacher_llm_media_description", "caption", "transcript_or_content_summary",
    "source_attribution", "media_context_hash", "order_index", "active", "media_version", "created_at", "updated_at"
  ],
  AssessmentSession: [
    "id", "session_public_id", "user_db_id", "assessment_db_id", "attempt_number", "status", "current_phase",
    "workflow_mode_snapshot", "response_collection_mode_snapshot", "current_concept_unit_db_id", "resume_phase",
    "resume_context", "needs_review", "needs_review_reason", "automation_paused_at", "automation_exception_reason",
    "started_at", "last_activity_at", "completed_at", "other_ai_tool_use", "other_ai_tool_use_reported_at",
    "created_at", "updated_at"
  ],
  ConceptUnitSession: [
    "id", "assessment_session_db_id", "concept_unit_db_id", "status", "initial_started_at", "initial_completed_at",
    "followup_started_at", "followup_completed_at", "followup_status", "followup_round_count",
    "latest_student_profile_db_id", "latest_formative_decision_db_id", "created_at", "updated_at"
  ],
  ItemResponse: [
    "id", "concept_unit_session_db_id", "item_db_id", "selected_option", "correct_option_snapshot", "correctness",
    "reasoning_text", "confidence_rating", "item_response_time_ms", "item_started_at", "item_submitted_at",
    "skipped_reasoning", "skipped_confidence", "skipped_item", "revision_count",
    "missing_evidence_repair_offered", "item_version_snapshot", "item_snapshot", "client_submission_id",
    "created_at", "updated_at"
  ],
  ConversationTurn: [
    "id", "assessment_session_db_id", "concept_unit_session_db_id", "item_db_id", "followup_round_db_id",
    "phase", "actor_type", "agent_name", "message_text", "structured_payload", "created_at"
  ],
  ProcessEvent: [
    "id", "assessment_session_db_id", "concept_unit_session_db_id", "item_db_id", "event_type",
    "event_category", "event_source", "visibility_duration_ms", "pause_duration_ms", "payload", "occurred_at", "created_at"
  ],
  WorkflowJob: [
    "id", "job_public_id", "job_type", "status", "assessment_session_db_id", "concept_unit_session_db_id",
    "idempotency_key", "payload", "attempt_count", "max_attempts", "run_after", "locked_at", "locked_by",
    "last_error_category", "last_error_message", "created_at", "updated_at", "completed_at"
  ],
  AgentCall: [
    "id", "assessment_session_db_id", "concept_unit_session_db_id", "followup_round_db_id", "agent_name",
    "agent_version", "model_name", "provider", "provider_response_id", "provider_request_id", "client_request_id",
    "agent_invocation_key", "prompt_hash", "temperature", "reasoning_effort", "verbosity", "max_output_tokens",
    "prompt_version", "schema_version", "input_payload", "raw_output", "output_payload", "output_validated",
    "validation_error", "refusal_text", "incomplete_reason", "error_category", "blocked_reason",
    "usage_guard_snapshot", "live_call_allowed", "usage_window_start", "usage_window_end", "retry_count",
    "call_status", "latency_ms", "input_tokens", "output_tokens", "total_tokens", "token_usage",
    "estimated_cost", "started_at", "completed_at", "created_at", "updated_at"
  ],
  ActivityRuntimeAttempt: [
    "id", "activity_attempt_public_id", "session_public_id", "student_public_id", "assessment_public_id",
    "concept_unit_id", "source_activity_packet_ref", "activity_family", "diagnostic_purpose", "generation_source",
    "first_turn_agent_call_db_id", "reviewer_agent_call_db_id", "repair_agent_call_db_id", "status", "started_at",
    "completed_at", "latest_activity_response_reference", "latest_evidence_record_public_id", "latest_snapshot_public_id",
    "limitations", "created_at", "updated_at"
  ],
  ActivityMisconceptionEvidenceRecord: [
    "id", "evidence_public_id", "session_public_id", "student_public_id", "assessment_public_id", "concept_unit_id",
    "activity_attempt_id", "source_activity_packet_ref", "source_evaluator_agent_call_db_id", "schema_version",
    "evaluation_source", "review_only", "runtime_servable_to_student", "production_mode", "diagnostic_purpose",
    "activity_family", "student_response_kind", "evidence_elicited_types", "misconception_update_status",
    "evidence_quality", "recommended_next_diagnostic_purpose", "student_safe_feedback", "safety_flags",
    "limitations", "evidence_packet", "evidence_hash", "created_at"
  ],
  PostActivityDiagnosticSnapshot: [
    "id", "snapshot_public_id", "evidence_record_db_id", "session_public_id", "student_public_id",
    "assessment_public_id", "concept_unit_id", "activity_attempt_id", "pre_activity_diagnostic_state",
    "activity_update_status", "post_activity_diagnostic_state", "update_strength", "evidence_quality",
    "next_diagnostic_purpose", "student_safe_feedback", "limitations", "snapshot_payload", "created_at"
  ],
  ResponsePackage: ["id", "concept_unit_session_db_id", "package_type", "payload", "created_at"],
  StudentProfile: [
    "id", "concept_unit_session_db_id", "profile_type", "ability_profile", "ability_pattern_flags",
    "engagement_profile", "engagement_pattern_flags", "integrated_diagnostic_profile",
    "integrated_profile_confidence", "integrated_profile_rationale", "evidence_sufficiency",
    "confidence_alignment", "independence_interpretability", "misconception_indicators",
    "item_level_evidence", "reasoning_quality_summary", "engagement_summary", "process_interpretation_cautions",
    "profile_confidence", "rationale", "recommended_next_evidence", "based_on_agent_call_db_id", "created_at"
  ],
  FormativeDecision: [
    "id", "concept_unit_session_db_id", "student_profile_db_id", "formative_value", "formative_action_plan",
    "target_evidence", "success_criteria", "followup_prompt_constraints", "profile_update_triggers",
    "rationale", "mapping_followed", "mapping_deviation_reason", "based_on_agent_call_db_id", "created_at"
  ],
  FollowupRound: [
    "id", "concept_unit_session_db_id", "round_index", "formative_decision_db_id", "status",
    "evidence_trigger_type", "started_at", "completed_at", "updated_student_profile_db_id", "created_at", "updated_at"
  ],
  ExportJob: [
    "id", "export_public_id", "requested_by_user_db_id", "status", "file_name", "storage_key", "row_count",
    "options", "export_schema_version", "created_at", "completed_at", "expires_at", "error_message"
  ],
  SummativeOutcome: [
    "id", "outcome_public_id", "user_db_id", "user_id_snapshot", "outcome_name", "outcome_score", "max_score",
    "assessment_date", "notes", "uploaded_by_user_db_id", "import_batch_db_id", "source_row_number",
    "record_status", "revision_number", "supersedes_outcome_db_id", "created_at", "updated_at"
  ]
};

function prismaFieldExportPolicy(field: string) {
  if (/password|access_code|token_hash|session|cookie|secret|database_url/i.test(field)) {
    return "never_exported";
  }
  if (/^id$|_db_id$|hash$|_hash$|raw_output|input_payload|raw_provider|prompt_hash/i.test(field)) {
    return "advanced_archive_only";
  }
  if (/correct_option|correctness|distractor|misconception|diagnostic_focus|teacher_llm/i.test(field)) {
    return "restricted_research_or_advanced_audit_only";
  }
  return "internal_schema_appendix_only";
}

function prismaFieldPrivacy(field: string) {
  if (/password|access_code|token_hash|session|cookie|secret|database_url/i.test(field)) {
    return "credential_secret";
  }
  if (/^id$|_db_id$|hash$|_hash$|raw_output|input_payload|output_payload|provider_request|provider_response/i.test(field)) {
    return "internal_audit_metadata";
  }
  if (/token_usage|input_tokens|output_tokens|total_tokens|max_output_tokens|estimated_cost|latency_ms/i.test(field)) {
    return "llm_usage_audit_metadata";
  }
  if (/correct_option|correctness|distractor|teacher_llm/i.test(field)) return "restricted_answer_key_or_teacher_diagnostic";
  if (/email|user_id|student_public_id|display_name/i.test(field)) return "account_pii";
  if (/reasoning|message|rationale|notes|payload/i.test(field)) return "research_sensitive_text_or_payload";
  if (/status|phase|attempt|started_at|completed_at|created_at|updated_at|release_at|close_at|version|order_index/i.test(field)) {
    return "internal_system_metadata";
  }
  return "internal_lineage_metadata";
}

function isExcludedPrismaField(modelName: string, field: string) {
  return (
    modelName === "User" ||
    /password|access_code|token_hash|account_security_token|secret|cookie|database_url|email|user_id|auth_version|credential|created_by_teacher_user_id/i.test(field) ||
    /^id$|_db_id$|raw_output|input_payload|output_payload|provider_request|provider_response|prompt_hash|lease|locked_by|storage_key|public_or_signed_url|external_url/i.test(field)
  );
}

function exclusionCategory(modelName: string, field: string) {
  if (/password|access_code|token_hash|account_security_token|secret|cookie|database_url/i.test(field)) return "credential_or_secret";
  if (/email|user_id|display_name|last_login|created_by_teacher_user_id/i.test(field) || modelName === "User") return "account_pii_or_administration";
  if (/^id$|_db_id$/.test(field)) return "internal_database_identifier";
  if (/raw_output|input_payload|output_payload|provider_request|provider_response|prompt_hash/i.test(field)) return "raw_provider_or_prompt_audit";
  if (/lease|locked_by|storage_key|public_or_signed_url|external_url/i.test(field)) return "platform_operations_metadata";
  return "not_in_ordinary_research_dataset";
}

function exclusionReason(modelName: string, field: string) {
  const category = exclusionCategory(modelName, field);
  const mapping = mappedResearchVariable(modelName, field);
  if (category === "credential_or_secret") return "Credential, token, hash, or secret field. Values are never exported.";
  if (mapping) return `The raw internal field is not separately exported. Its research-facing representation is ${mapping}.`;
  if (category === "account_pii_or_administration") return "Account administration or personally identifying information excluded from ordinary research exports.";
  if (category === "internal_database_identifier") return "Internal database identifier excluded from ordinary research exports; public IDs or research_student_id are used for research joins where needed.";
  if (category === "raw_provider_or_prompt_audit") return "Raw prompt/provider audit material may contain sensitive context and is not part of ordinary analysis exports.";
  if (category === "platform_operations_metadata") return "Operational storage or worker-coordination metadata, not student assessment evidence.";
  return "Excluded from ordinary research exports because it is not needed for teacher/research analysis.";
}

function prismaFieldNullable(modelName: string, field: string) {
  if (field === "id" || field.endsWith("_public_id") || field === "user_id" || field === "role" || field === "status" || field === "created_at" || field === "updated_at") {
    return "false";
  }
  if (/_db_id$/.test(field) && !/latest_|updated_|based_on_|supersedes_|import_batch|followup_round/.test(field)) return "false";
  if (modelName === "Assessment" && ["title", "status", "workflow_mode", "response_collection_mode"].includes(field)) return "false";
  if (modelName === "Item" && ["item_public_id", "item_stem", "options", "correct_option", "item_order", "status", "version"].includes(field)) return "false";
  if (modelName === "AssessmentSession" && ["session_public_id", "attempt_number", "status", "current_phase"].includes(field)) return "false";
  if (modelName === "ProcessEvent" && ["event_type", "event_category", "event_source", "occurred_at", "created_at"].includes(field)) return "false";
  if (modelName === "AgentCall" && ["agent_name", "provider", "call_status", "created_at"].includes(field)) return "false";
  return "true";
}

function prismaFieldRelationRole(field: string) {
  if (field === "id") return "internal primary key";
  if (/_db_id$/.test(field)) return "internal foreign key";
  if (field.endsWith("_public_id") || field === "user_id") return "public or login identifier source";
  return "";
}

function schemaFieldPurpose(modelName: string, field: string) {
  if (modelName === "ItemMediaAsset" && field === "placement") {
    return "Where the media asset is shown. Allowed values: item_stem (with the question text); option (with the answer option named in option_label); explanation (with the item's explanation: students see it only in the answer review, after their answers are sealed, and only when the explanation is shown; instructors see it in previews). explanation was added in release CMCQ-20261024-11; earlier rows hold item_stem or option and are unchanged.";
  }
  if (modelName === "AgentCall" && /token_usage|input_tokens|output_tokens|total_tokens|max_output_tokens/i.test(field)) {
    return "Source field for LLM provider usage, token-limit, and cost-audit lineage; it is not a credential or secret.";
  }
  if (/correct_option|correctness|distractor|teacher_llm/i.test(field)) return "Restricted item-key or teacher-authored diagnostic context used for authorized audit and item review.";
  if (/profile|formative|diagnostic|evidence|misconception|activity/i.test(field)) return "Source field for diagnostic, formative activity, or post-activity evidence lineage.";
  if (/event|payload|message|reasoning|response/i.test(field)) return "Source field for process, transcript, or response evidence lineage.";
  if (/status|phase|started_at|completed_at|created_at|updated_at|attempt/i.test(field)) return "Source field for lifecycle, timing, or attempt-state lineage.";
  return "Internal implementation field documented for reproducibility and data-lineage review.";
}

function mappedResearchVariable(modelName: string, field: string) {
  const directMappings: Record<string, Record<string, string>> = {
    User: {
      id: "sessions.research_student_id; item_responses.research_student_id; process_events.research_student_id; conversation_turns.research_student_id; agent_activity_records.research_student_id; assessment_summary.research_student_id",
      user_id: "sessions.research_student_id; item_responses.research_student_id; process_events.research_student_id; conversation_turns.research_student_id; agent_activity_records.research_student_id; assessment_summary.research_student_id",
      user_id_normalized: "sessions.research_student_id; item_responses.research_student_id; process_events.research_student_id; conversation_turns.research_student_id; agent_activity_records.research_student_id; assessment_summary.research_student_id",
      display_name: "not exported; research joins use research_student_id",
      email: "not exported; research joins use research_student_id",
      email_normalized: "not exported; research joins use research_student_id"
    },
    Assessment: {
      id: "sessions.assessment_public_id; item_responses.assessment_public_id; process_events.assessment_public_id; conversation_turns.assessment_public_id; agent_activity_records.assessment_public_id; assessment_content.assessment_public_id; assessment_summary.assessment_public_id",
      created_by_user_db_id: "not exported in ordinary research dataset",
      release_at: "sessions.release_at",
      close_at: "sessions.close_at"
    },
    AssessmentSession: {
      id: "sessions.session_public_id; item_responses.session_public_id; process_events.session_public_id; conversation_turns.session_public_id; agent_activity_records.session_public_id; assessment_summary.session_public_id",
      user_db_id: "sessions.research_student_id; assessment_summary.research_student_id",
      assessment_db_id: "sessions.assessment_public_id; assessment_summary.assessment_public_id",
      current_concept_unit_db_id: "not exported in ordinary research dataset"
    },
    ConceptUnit: {
      id: "assessment_content.assessment_public_id plus assessment_content.item_public_id context",
      assessment_db_id: "assessment_content.assessment_public_id"
    },
    Item: {
      id: "assessment_content.item_public_id; item_responses.item_public_id; process_events.item_public_id; conversation_turns.item_public_id",
      concept_unit_db_id: "assessment_content.assessment_public_id and item order context"
    },
    ProcessEvent: {
      id: "process_events.event_public_id",
      assessment_session_db_id: "process_events.session_public_id",
      concept_unit_session_db_id: "process_events.session_public_id plus item/context columns",
      item_db_id: "process_events.item_public_id",
      event_type: "process_events.event_type; process_event_codebook.event_type",
      payload: "process_events allow-listed payload_* scalar columns"
    },
    ConversationTurn: {
      id: "conversation_turns.session_public_id plus conversation_turns.turn_index",
      assessment_session_db_id: "conversation_turns.session_public_id",
      concept_unit_session_db_id: "conversation_turns.context_label",
      item_db_id: "conversation_turns.item_public_id",
      structured_payload: "conversation_turns.context_label and safe transcript fields where applicable"
    },
    AgentCall: {
      id: "agent_activity_records.agent_call_public_id",
      assessment_session_db_id: "agent_activity_records.session_public_id",
      concept_unit_session_db_id: "agent_activity_records.session_public_id plus context fields",
      followup_round_db_id: "agent_activity_records.activity_public_id when applicable",
      provider_request_id: "not exported in ordinary research dataset; advanced audit only",
      provider_response_id: "not exported in ordinary research dataset; advanced audit only",
      client_request_id: "agent_activity_records.agent_call_public_id",
      agent_invocation_key: "agent_activity_records.agent_call_public_id",
      prompt_hash: "not exported in ordinary research dataset; prompt_version/schema_version are exported",
      input_payload: "not exported; safe scalar provenance and validation fields are in agent_activity_records",
      raw_output: "not exported; safe scalar provenance and validation fields are in agent_activity_records",
      output_payload: "not exported; safe scalar provenance and validation fields are in agent_activity_records"
    },
    WorkflowJob: {
      id: "agent_activity_records.activity_public_id",
      assessment_session_db_id: "agent_activity_records.session_public_id",
      concept_unit_session_db_id: "agent_activity_records.session_public_id plus context fields",
      idempotency_key: "not exported in ordinary research dataset",
      payload: "not exported; workflow status and limitation fields are in agent_activity_records"
    },
    ActivityRuntimeAttempt: {
      id: "agent_activity_records.activity_public_id",
      student_public_id: "agent_activity_records.research_student_id",
      source_activity_packet_ref: "not exported in ordinary research dataset",
      first_turn_agent_call_db_id: "agent_activity_records.agent_call_public_id through linked agent-call audit when available",
      reviewer_agent_call_db_id: "agent_activity_records.agent_call_public_id through linked agent-call audit when available",
      repair_agent_call_db_id: "agent_activity_records.agent_call_public_id through linked agent-call audit when available"
    },
    ActivityMisconceptionEvidenceRecord: {
      id: "agent_activity_records.activity_public_id",
      student_public_id: "agent_activity_records.research_student_id",
      source_evaluator_agent_call_db_id: "agent_activity_records.agent_call_public_id through linked agent-call audit when available",
      evidence_packet: "not exported; safe scalar evidence update fields are in agent_activity_records"
    },
    PostActivityDiagnosticSnapshot: {
      id: "agent_activity_records.activity_public_id",
      evidence_record_db_id: "agent_activity_records.activity_public_id through linked evidence record",
      student_public_id: "agent_activity_records.research_student_id",
      snapshot_payload: "not exported; safe scalar diagnostic snapshot fields are in agent_activity_records"
    }
  };
  const direct = directMappings[modelName]?.[field];
  if (direct) return direct;
  if (modelName === "AgentCall") {
    const agentCallMappings: Record<string, string> = {
      input_tokens: "agent_activity_records.input_token_count; sessions.total_input_tokens",
      output_tokens: "agent_activity_records.output_token_count; sessions.total_output_tokens",
      total_tokens: "agent_activity_records.total_token_count; sessions.total_tokens",
      token_usage: "agent_activity_records.input_token_count; agent_activity_records.output_token_count; agent_activity_records.total_token_count",
      max_output_tokens: "agent_activity_records schema/version/provenance fields; max output token limit is retained for audit lineage and not exported as an ordinary research variable"
    };
    if (agentCallMappings[field]) return agentCallMappings[field];
  }
  const fieldOnly = field.replace(/_snapshot$/, "");
  const match = buildAnalysisReadyDictionaryEntries().find((entry) => entry.variable_name === fieldOnly || entry.variable_name === field);
  if (match) return match.qualified_name;
  if (modelName === "ProcessEvent" && field === "event_type") return "process_events.event_type; process_event_codebook.event_type";
  return "";
}

export function buildInternalSchemaAppendixEntries(): InternalSchemaAppendixEntry[] {
  return Object.entries(RESEARCH_RELEVANT_MODEL_FIELDS)
    .flatMap(([modelName, fields]) =>
      fields
        .filter((field) => !isExcludedPrismaField(modelName, field))
        .map((field) => ({
          entity_type: "internal_schema_field",
          qualified_name: `prisma.${modelName}.${field}`,
          model_name: modelName,
          field_name: field,
          database_type: guessDataType(field),
          nullable: prismaFieldNullable(modelName, field),
          relation_role: prismaFieldRelationRole(field),
          internal_purpose: schemaFieldPurpose(modelName, field),
          research_variable_mapping: mappedResearchVariable(modelName, field),
          privacy_level: prismaFieldPrivacy(field),
          audience: "developer_internal; operator",
          export_policy: prismaFieldExportPolicy(field),
          notes: "Appendix row for data lineage; not counted as a research dataset variable."
        }))
    )
    .sort((left, right) => left.qualified_name.localeCompare(right.qualified_name));
}

export function buildExcludedPlatformVariableEntries(): ExcludedPlatformVariableEntry[] {
  return Object.entries(RESEARCH_RELEVANT_MODEL_FIELDS)
    .flatMap(([modelName, fields]) =>
      fields
        .filter((field) => isExcludedPrismaField(modelName, field))
        .map((field) => ({
          entity_type: "excluded_platform_field",
          qualified_name: `prisma.${modelName}.${field}`,
          source_table: `prisma.${modelName}`,
          field_name: field,
          research_variable_mapping: mappedResearchVariable(modelName, field),
          exclusion_category: exclusionCategory(modelName, field),
          exclusion_reason: exclusionReason(modelName, field),
          permitted_audience: /password|access_code|token_hash|account_security_token|secret|cookie|database_url/i.test(field)
            ? "never_exposed"
            : "operator_or_developer_internal",
          export_policy: /password|access_code|token_hash|account_security_token|secret|cookie|database_url/i.test(field)
            ? "never_exported"
            : "excluded_from_ordinary_research_dataset",
          notes: "No field values are exposed in this inventory."
        }))
    )
    .sort((left, right) => left.qualified_name.localeCompare(right.qualified_name));
}

export function prismaFieldClassificationEntries() {
  return [...buildInternalSchemaAppendixEntries(), ...buildExcludedPlatformVariableEntries()];
}

// Events added with the 2026-10-17 data-collection rules, described explicitly
// rather than by the name-based defaults below.
const EXPLICIT_EVENT_CODEBOOK: Record<string, { category: string; actor: string; trigger: string; payload: string }> = {
  attempt_tab_claimed: {
    category: "attempt_integrity",
    actor: "student_browser_or_student_action",
    trigger: "Recorded when a browser tab or window opens or reloads the attempt and claims it under the one-active-tab rule (D11); repeated claims by the tab already holding the attempt are not recorded.",
    payload: "browser_tab_id; replaced_other_tab"
  },
  attempt_save_refused_other_tab: {
    category: "attempt_integrity",
    actor: "application_backend",
    trigger: "Recorded when the backend refuses a saving request because another tab, window or a later page load now holds the attempt (D11). The refused change was not saved.",
    payload: "browser_tab_id"
  },
  formative_conversation_ended_by_student: {
    category: "agent_or_formative_workflow",
    actor: "student_browser_or_student_action",
    trigger: "Recorded when the student ends the learning conversation (D2), including while a tutor reply is still pending.",
    payload: "conversation_public_id; unanswered_message_count; policy"
  },
  formative_reply_marked_interrupted: {
    category: "agent_or_formative_workflow",
    actor: "application_backend",
    trigger: "Recorded when a tutor reply left pending in a live conversation is marked failed so the student can retry: after 6 minutes in a feedback v8 conversation (policy stale_reply_sweep_v2, from release CMCQ-20261024-09) and after 15 minutes otherwise (policy stale_reply_sweep_v1). The payload keeps the prior status, any earlier failure category, when the reply stalled and the policy.",
    payload: "client_message_id; prior_assistant_response_status; stale_since; prior_failure_category; policy"
  }
};

function eventCategory(eventType: string) {
  if (EXPLICIT_EVENT_CODEBOOK[eventType]) return EXPLICIT_EVENT_CODEBOOK[eventType].category;
  if (["formative_feedback_shown", "package_results_shown", "item_correctness_status_shown"].includes(eventType)) return "feedback_display";
  if (eventType.startsWith("response_stage_")) return "item_response_process";
  if (/session|assessment|package|completion|resume|exit|start/.test(eventType)) return "session_lifecycle";
  if (/item|option|answer|reasoning|confidence|tempting|idk|clarification|help/.test(eventType)) return "item_response_process";
  if (/page|window|focus|blur|visibility|pause|typing|navigation/.test(eventType)) return "interaction_instrumentation";
  if (/llm|agent|profile|formative|activity|feedback|followup|revision|transfer|workflow/.test(eventType)) return "agent_or_formative_workflow";
  return "platform_process";
}

function eventActor(eventType: string) {
  if (EXPLICIT_EVENT_CODEBOOK[eventType]) return EXPLICIT_EVENT_CODEBOOK[eventType].actor;
  if (["formative_feedback_shown", "package_results_shown", "item_correctness_status_shown"].includes(eventType)) return "student_browser";
  if (eventType === "response_stage_observation") return "student_browser_or_student_action";
  if (eventType === "response_stage_outcome") return "application_backend";
  if (/option|answer|reasoning|confidence|tempting|idk|clarification|help|typing|page|window|focus|blur|navigation/.test(eventType)) return "student_browser_or_student_action";
  if (/agent|llm|profile|formative|activity|feedback|followup|workflow/.test(eventType)) return "backend_agent_or_workflow_service";
  return "application_backend";
}

function eventScope(eventType: string) {
  if (eventType.startsWith("response_stage_")) return "one session, administered item, and browser response-stage visit; submission_id links outcome";
  if (/item|option|answer|reasoning|confidence|tempting|transfer/.test(eventType)) return "one session and one administered item when item_public_id is present";
  if (/activity|followup|feedback|revision/.test(eventType)) return "one session and one formative activity or follow-up phase when applicable";
  return "one assessment session";
}

function eventTrigger(eventType: string) {
  if (EXPLICIT_EVENT_CODEBOOK[eventType]) return EXPLICIT_EVENT_CODEBOOK[eventType].trigger;
  if (["formative_feedback_shown", "package_results_shown", "item_correctness_status_shown"].includes(eventType)) return "Browser acknowledges the identified feedback content. display-ack-v2 requires partial viewport intersection in a visible document continuously for 500 ms. Legacy v1 used mount acknowledgements. No proof of reading or understanding; no historical backfill.";
  const triggers: Record<string, string> = {
    response_stage_observation: "Browser reports a visible usable stage, first input, submission, request completion, next usable controls, interruption, or visit close. No response text is collected here.",
    response_stage_outcome: "Backend records the accepted or rejected result of an idempotent response action linked by stage_visit_id and submission_id. Client observations never determine acceptance.",
    item_presented:
      "Recorded when the application persists or acknowledges the item-presentation step for the administered item snapshot; it is not proof of browser paint or reading.",
    option_clicked: "Recorded when the student selects an answer option in the chat-native item administration UI.",
    answer_changed: "Recorded when a student revises an already recorded answer before package continuation.",
    reasoning_submitted: "Recorded when the student submits reasoning text for the current item.",
    confidence_clicked: "Recorded when the student selects a confidence option for the current item.",
    tempting_option_submitted: "Recorded when the student reports whether another option was tempting.",
    package_submitted: "Recorded when the completed initial response package is sent into the package-analysis workflow.",
    typing_activity_summary: "Recorded when the browser sends summarized typing-timing instrumentation without raw keystrokes or text.",
    page_hidden: "Recorded from the browser visibility API when the page becomes hidden; paired visible/blur/focus events are used for duration context when available.",
    page_visibility_hidden: "Recorded from the browser visibility API when visibilityState becomes hidden.",
    window_blur: "Recorded when the browser window loses focus during the assessment session.",
    agent_call_failed: "Recorded when an agent call fails because of provider transport, authentication, schema validation, safety validation, runtime readiness, or workflow failure; inspect AgentCall status/error metadata for subtype.",
    schema_validation_failed: "Recorded when structured provider output or effective output fails the schema or safety validation step.",
    llm_runtime_blocked: "Recorded when runtime readiness or configuration guards block an LLM-backed path before provider dispatch.",
    response_quality_rejected: "Recorded when response-quality validation rejects a student submission and requires a revised or more usable response."
  };
  if (triggers[eventType]) return triggers[eventType];
  if (/session_started/.test(eventType)) return "Recorded when a student assessment session is created or first opened.";
  if (/session_completed/.test(eventType)) return "Recorded when the application marks the assessment session complete.";
  if (/agent_message|message_shown/.test(eventType)) return "Recorded when a student-visible agent message is created or acknowledged as shown.";
  if (/profile/.test(eventType)) return `Recorded when the backend profile workflow emits ${eventType} while creating, validating, or storing profile evidence for the assessment session.`;
  if (/llm|agent/.test(eventType)) return `Recorded when the backend agent workflow emits ${eventType} during readiness, dispatch, validation, repair, or audit persistence.`;
  if (/activity/.test(eventType)) return `Recorded when the formative activity runtime emits ${eventType} while creating, starting, completing, evaluating, or persisting activity evidence.`;
  if (/followup/.test(eventType)) return `Recorded when the follow-up workflow emits ${eventType} while opening, handling, updating, or finalizing a follow-up round.`;
  if (/feedback/.test(eventType)) return `Recorded when targeted feedback generation or display emits ${eventType} for the assessment session.`;
  if (/revision/.test(eventType)) return `Recorded when the revision workflow emits ${eventType} after a student edit, revision prompt, or revision submission is accepted.`;
  if (/page|window|focus|blur|visibility|pause|typing|navigation/.test(eventType)) return "Recorded from allow-listed browser process instrumentation for visibility, navigation, typing, or pause context.";
  return `Recorded when the application emits the ${eventType} process event from the ${eventCategory(eventType)} workflow at the documented scope.`;
}

function eventPayloadFields(eventType: string) {
  if (EXPLICIT_EVENT_CODEBOOK[eventType]) return EXPLICIT_EVENT_CODEBOOK[eventType].payload;
  if (["formative_feedback_shown", "package_results_shown", "item_correctness_status_shown"].includes(eventType)) return "display_event_contract_version; content_id; content_kind; source_turn_sequence_index; turn_id; conversation_public_id; observation_method; minimum_visible_ms; client_event_id; browser_tab_id; client_occurred_at; server_received_at";
  if (eventType === "response_stage_observation") return "stage_visit_id; response_stage; response_phase; observation_kind; monotonic_ms; observation_sequence; submission_id; result; input_change_count; input_length; reason; observation_version; browser_tab_id; client_event_id; client_occurred_at; server_received_at";
  if (eventType === "response_stage_outcome") return "stage_visit_id; submission_id; action_type; phase; client_action_id; action_status; accepted; validation_rejected; observation_version";
  const fields = ["source", "action_status", "status", "phase"];
  if (/item|option|answer/.test(eventType)) fields.push("selected_option", "item_public_id");
  if (/reasoning|message|typing/.test(eventType)) fields.push("text_length", "reasoning_length", "active_typing_time_ms", "reasoning_input_elapsed_time_ms");
  if (/confidence/.test(eventType)) fields.push("confidence_rating");
  if (/tempting/.test(eventType)) fields.push("no_tempting_option", "tempting_option");
  if (/pause|visibility|hidden|blur|focus/.test(eventType)) fields.push("duration_ms", "pause_duration_ms", "visibility_duration_ms");
  return [...new Set(fields)].join("; ");
}

function eventTimestampMeaning(eventType: string) {
  if (["formative_feedback_shown", "package_results_shown", "item_correctness_status_shown"].includes(eventType)) return "Client UTC when visibility threshold was met; server_received_at is separate. Repeated observations are deduplicated per content identity. Neither is reading duration.";
  if (eventType === "response_stage_observation") return "Client UTC timestamp locates the observation; elapsed durations use monotonic_ms only within one browser document. Server receipt is separate. Neither proves attention.";
  if (eventType === "response_stage_outcome") return "Server timestamp of the recorded action result. Do not subtract it from a client timestamp to measure response latency.";
  if (eventType === "item_presented") {
    return "occurred_at is the application-side item-presentation acknowledgement timestamp, not guaranteed browser-render completion or reading time.";
  }
  if (/page_hidden|page_visibility_hidden|window_blur/.test(eventType)) {
    return "occurred_at marks the browser visibility or focus transition; duration fields, when present, describe the observed hidden/blur interval.";
  }
  if (/page_visible|page_visibility_visible|window_focus/.test(eventType)) {
    return "occurred_at marks the browser returning to visible or focused state.";
  }
  if (/typing_activity_summary/.test(eventType)) {
    return "occurred_at marks when the typing summary was received or flushed; payload durations summarize input timing without raw text.";
  }
  if (/agent_call|schema_validation|llm|profile|planning|followup/.test(eventType)) {
    return "occurred_at marks the backend agent/workflow lifecycle transition; provider timing lives in agent audit metadata when available.";
  }
  if (/option|answer|reasoning|confidence|tempting|revision|idk|clarification|help/.test(eventType)) {
    return "occurred_at marks when the backend accepted the student action or recorded the student-facing response event.";
  }
  if (/workflow_job/.test(eventType)) {
    return "occurred_at marks the workflow worker/job lifecycle transition.";
  }
  return "occurred_at records when the application observed the event; created_at records when the row was persisted.";
}

function eventDerivedVariables(eventType: string) {
  if (/page_hidden|page_visibility_hidden|window_blur|page_visible|window_focus|long_pause|inactivity/.test(eventType)) {
    return "visibility_interval_duration_ms, total_page_hidden_ms, session_visible_window_ms, pause_duration_ms, total_idle_time_ms, idle_ratio, long_pause_count, engagement process features";
  }
  if (/option|answer|transfer_answer/.test(eventType)) {
    return "selected_option, first_option_selected_at, time_to_first_option_selection_ms, time_to_first_response_action_ms, option_selection_count, option_revision_count, answer-change indicators";
  }
  if (/reasoning/.test(eventType)) {
    return "reasoning_submitted_at, reasoning_elapsed_time_ms, reasoning_active_typing_time_ms, reasoning_submission_count, reasoning_revision_count, reasoning-quality evidence";
  }
  if (/confidence/.test(eventType)) {
    return "confidence_selected_at, confidence_response_time_ms, confidence_selection_count, confidence_revision_count";
  }
  if (/tempting/.test(eventType)) {
    return "tempting_option, tempting_option_reason, tempting-option counts and evidence-completeness fields";
  }
  if (/agent_call|schema_validation|llm|profile|formative|activity|followup|workflow/.test(eventType)) {
    return "agent_activity_records status/provenance fields, profile/formative/activity rows, workflow limitations, validation status";
  }
  if (/item_presented|item_completed|item_submitted/.test(eventType)) {
    return "item_presented_at, item_submitted_at, item_elapsed_response_time_ms, item completion counts";
  }
  if (/package/.test(eventType)) {
    return "response package availability, package-level completion status, response-package evidence fields";
  }
  return "process_events flattened payload columns and session/item process-event counts when applicable";
}

function eventInterpretationGuidance(eventType: string) {
  if (/page|window|pause|typing|navigation|inactivity/.test(eventType)) {
    return "Use as instrumentation context for availability, timing, and evidence-quality review; pair with event durations and limitations.";
  }
  if (/agent|llm|schema|workflow/.test(eventType)) {
    return "Use to reconstruct backend agent/workflow lifecycle; inspect associated audit records before interpreting success or failure.";
  }
  if (/option|reasoning|confidence|tempting|idk|clarification|help|revision/.test(eventType)) {
    return "Use to reconstruct the chat-native evidence-collection sequence and response revisions for the scoped item.";
  }
  return "Use with event category, source, scope, timestamp, and allow-listed payload fields to reconstruct process evidence.";
}

function eventInterpretationCaution(eventType: string) {
  if (/page|window|pause|typing|navigation|inactivity/.test(eventType)) {
    return "Visibility, focus, typing, or pause events are imperfect proxies and must not be treated as effort, attention, cheating, or misconduct labels.";
  }
  if (/agent_call_failed|schema_validation_failed|llm_runtime_blocked/.test(eventType)) {
    return "Failure event names identify a blocked lifecycle point only; sanitized agent-call metadata is required to distinguish provider, validation, readiness, and workflow failures.";
  }
  if (/item_presented/.test(eventType)) {
    return "Presentation timestamp indicates application acknowledgement, not immediate student reading.";
  }
  if (/correct|quality|rejected|invalid_help|prompt_injection/.test(eventType)) {
    return "Use as workflow/safety context, not as a stable student trait or misconduct finding.";
  }
  return "Event presence, absence, or timing alone does not prove understanding, effort, motivation, cheating, or misconduct.";
}

export function buildProcessEventCodebookEntries(): ProcessEventCodebookEntry[] {
  return processEventTypes
    .map((eventType) => ({
      entity_type: "process_event_code",
      event_type: eventType,
      event_category: eventCategory(eventType),
      process_event_tier: processEventTier(eventType),
      trigger: eventTrigger(eventType),
      actor_or_source: eventActor(eventType),
      measurement_level: eventScope(eventType).includes("item") ? "process_event:item_scoped" : "process_event:session_scoped",
      session_or_item_scope: eventScope(eventType),
      timestamp_meaning: eventTimestampMeaning(eventType),
      payload_fields: eventPayloadFields(eventType),
      derived_variables: eventDerivedVariables(eventType),
      source_code_reference: "src/lib/domain/enums.ts:processEventTypes; process-event emitters in student assessment services and frontend instrumentation",
      source_service_or_function: `${eventCategory(eventType)} event emitter`,
      semantic_review_status: "source_verified",
      semantic_review_notes: "Event enum and export projection verified from source code; domain-owner review pending for final research wording.",
      directly_recorded: "true",
      interpretation_guidance: eventInterpretationGuidance(eventType),
      interpretation_caution: eventInterpretationCaution(eventType),
      deprecated: "false",
      notes: ""
    }))
    .sort((left, right) => left.event_type.localeCompare(right.event_type));
}

function csvSafe(value: unknown) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function dataDictionaryCsv(entries = buildAnalysisReadyDictionaryEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(DATA_DICTIONARY_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...DATA_DICTIONARY_COLUMNS] }
  );
}

export function processEventCodebookCsv(entries = buildProcessEventCodebookEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(PROCESS_EVENT_CODEBOOK_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...PROCESS_EVENT_CODEBOOK_COLUMNS] }
  );
}

export function internalSchemaAppendixCsv(entries = buildInternalSchemaAppendixEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(INTERNAL_SCHEMA_APPENDIX_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...INTERNAL_SCHEMA_APPENDIX_COLUMNS] }
  );
}

export function excludedPlatformVariablesCsv(entries = buildExcludedPlatformVariableEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(EXCLUDED_PLATFORM_VARIABLE_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...EXCLUDED_PLATFORM_VARIABLE_COLUMNS] }
  );
}

export function dictionaryEntityColumns(entityType: DictionaryEntityType) {
  switch (entityType) {
    case "process_event_code":
      return PROCESS_EVENT_CODEBOOK_COLUMNS;
    case "internal_schema_field":
      return INTERNAL_SCHEMA_APPENDIX_COLUMNS;
    case "excluded_platform_field":
      return EXCLUDED_PLATFORM_VARIABLE_COLUMNS;
    case "research_variable":
    default:
      return DATA_DICTIONARY_COLUMNS;
  }
}

export function dictionaryEntriesForEntityType(entityType: DictionaryEntityType): DictionaryEntityEntry[] {
  switch (entityType) {
    case "process_event_code":
      return buildProcessEventCodebookEntries();
    case "internal_schema_field":
      return buildInternalSchemaAppendixEntries();
    case "excluded_platform_field":
      return buildExcludedPlatformVariableEntries();
    case "research_variable":
    default:
      return buildAnalysisReadyDictionaryEntries();
  }
}

export function dictionaryCsvForEntityType(entityType: DictionaryEntityType, entries = dictionaryEntriesForEntityType(entityType)) {
  const columns = dictionaryEntityColumns(entityType);
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(columns.map((column) => [column, csvSafe((entry as Record<string, string>)[column])]))
    ),
    { header: true, columns: [...columns] }
  );
}

export type DictionaryFilters = {
  entity_type?: DictionaryEntityType | "all";
  search?: string;
  category?: string;
  documentation_tier?: string;
  process_event_tier?: string;
  table_name?: string;
  measurement_level?: string;
  actor_or_source?: string;
  scope?: string;
  source_nature?: string;
  privacy_level?: string;
  permitted_audience?: string;
  export_policy?: string;
  derivation?: string;
  field_family?: string;
  deprecated?: string;
};

export type DictionaryPageQuery = DictionaryFilters & {
  page?: number;
  page_size?: number;
};

function isAllowedPageSize(value: number): value is (typeof DATA_DICTIONARY_PAGE_SIZES)[number] {
  return DATA_DICTIONARY_PAGE_SIZES.includes(value as (typeof DATA_DICTIONARY_PAGE_SIZES)[number]);
}

function entryValue(entry: DictionaryEntityEntry, key: string) {
  return (entry as Record<string, string>)[key] ?? "";
}

function entryCategory(entry: DictionaryEntityEntry) {
  return entryValue(entry, "research_category_display_name") || entryValue(entry, "substantive_category") || entryValue(entry, "event_category") || entryValue(entry, "exclusion_category");
}

function entryCategoryValues(entry: DictionaryEntityEntry) {
  return [
    entryValue(entry, "research_category_display_name"),
    entryValue(entry, "research_category_id"),
    entryValue(entry, "substantive_category"),
    entryValue(entry, "event_category"),
    entryValue(entry, "exclusion_category")
  ].filter(Boolean);
}

function fieldFamily(entry: DictionaryEntityEntry) {
  const combined = Object.values(entry as Record<string, string>).join(" ").toLowerCase();
  if (/llm|agent|provider|model|prompt|workflow/.test(combined)) return "LLM fields";
  if (/time|timing|latency|duration|pause|idle|hidden|typing|_ms/.test(combined)) return "Timing fields";
  if (/process|event|response|reasoning|confidence|selected|tempting|turn/.test(combined)) return "Process/response fields";
  return "Other fields";
}

function derivationKind(entry: DictionaryEntityEntry) {
  const source = entryValue(entry, "source_nature") || entryValue(entry, "internal_purpose");
  if (/derived|calculated|count|timestamp|llm|interpretation|configuration|imported/i.test(source)) {
    return "derived_or_generated";
  }
  return "directly_recorded";
}

export function dictionaryFilterOptions(entries: DictionaryEntityEntry[] = buildAnalysisReadyDictionaryEntries()) {
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
  return {
    page_sizes: [...DATA_DICTIONARY_PAGE_SIZES],
    entity_types: Object.entries(DICTIONARY_ENTITY_LABELS).map(([value, label]) => ({ value, label })),
    categories: unique(entries.flatMap((entry) => [
      entryCategory(entry),
      entryValue(entry, "substantive_category"),
      entryValue(entry, "event_category"),
      entryValue(entry, "exclusion_category")
    ])),
    table_names: unique(entries.map((entry) => entryValue(entry, "table_name") || entryValue(entry, "source_table") || entryValue(entry, "model_name"))),
    measurement_levels: unique(entries.map((entry) => entryValue(entry, "measurement_level"))),
    documentation_tiers: unique(entries.map((entry) => entryValue(entry, "documentation_tier"))),
    process_event_tiers: unique(entries.map((entry) => entryValue(entry, "process_event_tier"))),
    actor_or_sources: unique(entries.map((entry) => entryValue(entry, "actor_or_source"))),
    scopes: unique(entries.map((entry) => entryValue(entry, "session_or_item_scope"))),
    source_natures: unique(entries.map((entry) => entryValue(entry, "source_nature"))),
    privacy_levels: unique(entries.map((entry) => entryValue(entry, "privacy_level"))),
    permitted_audiences: unique(entries.map((entry) => entryValue(entry, "permitted_audience") || entryValue(entry, "audience"))),
    export_policies: unique(entries.map((entry) => entryValue(entry, "export_policy"))),
    derivations: ["directly_recorded", "derived_or_generated"],
    field_families: ["Process/response fields", "Timing fields", "LLM fields", "Other fields"],
    deprecated_values: ["false", "true"]
  };
}

export function filterDictionaryEntries<T extends DictionaryEntityEntry>(entries: T[], filters: DictionaryFilters): T[] {
  const search = filters.search?.trim().toLowerCase() ?? "";
  return entries
    .filter((entry) => !filters.category || filters.category === "all" || entryCategoryValues(entry).includes(filters.category))
    .filter((entry) => !filters.documentation_tier || filters.documentation_tier === "all" || entryValue(entry, "documentation_tier") === filters.documentation_tier)
    .filter((entry) => !filters.process_event_tier || filters.process_event_tier === "all" || entryValue(entry, "process_event_tier") === filters.process_event_tier)
    .filter((entry) => !filters.table_name || filters.table_name === "all" || [entryValue(entry, "table_name"), entryValue(entry, "source_table"), entryValue(entry, "model_name")].includes(filters.table_name))
    .filter((entry) => !filters.measurement_level || filters.measurement_level === "all" || entryValue(entry, "measurement_level") === filters.measurement_level)
    .filter((entry) => !filters.actor_or_source || filters.actor_or_source === "all" || entryValue(entry, "actor_or_source") === filters.actor_or_source)
    .filter((entry) => !filters.scope || filters.scope === "all" || entryValue(entry, "session_or_item_scope") === filters.scope)
    .filter((entry) => !filters.source_nature || filters.source_nature === "all" || entryValue(entry, "source_nature") === filters.source_nature)
    .filter((entry) => !filters.privacy_level || filters.privacy_level === "all" || entryValue(entry, "privacy_level") === filters.privacy_level)
    .filter((entry) => !filters.permitted_audience || filters.permitted_audience === "all" || [entryValue(entry, "permitted_audience"), entryValue(entry, "audience")].includes(filters.permitted_audience))
    .filter((entry) => !filters.export_policy || filters.export_policy === "all" || entryValue(entry, "export_policy") === filters.export_policy)
    .filter((entry) => !filters.deprecated || filters.deprecated === "all" || entryValue(entry, "deprecated") === filters.deprecated)
    .filter((entry) => !filters.derivation || filters.derivation === "all" || derivationKind(entry) === filters.derivation)
    .filter((entry) => !filters.field_family || filters.field_family === "all" || fieldFamily(entry) === filters.field_family)
    .filter((entry) => {
      if (!search) return true;
      return Object.values(entry as Record<string, string>).some((value) => value.toLowerCase().includes(search));
    });
}

export function paginateDictionaryEntries<T extends DictionaryEntityEntry>(entries: T[], query: DictionaryPageQuery) {
  const pageSize = isAllowedPageSize(Number(query.page_size)) ? Number(query.page_size) : 100;
  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = Number.isFinite(Number(query.page)) ? Math.floor(Number(query.page)) : 1;
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * pageSize;
  const rows = entries.slice(start, start + pageSize);
  return {
    rows,
    total,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    first_visible_row: total === 0 ? 0 : start + 1,
    last_visible_row: Math.min(total, start + rows.length)
  };
}

function countBy(entries: DictionaryEntityEntry[], key: string) {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const value = entryValue(entry, key);
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Object.fromEntries([...counts.entries()].sort());
}

export function dictionaryStats(entries: DictionaryEntityEntry[] = buildAnalysisReadyDictionaryEntries()) {
  const allResearch = buildAnalysisReadyDictionaryEntries();
  const processEvents = buildProcessEventCodebookEntries();
  const internal = buildInternalSchemaAppendixEntries();
  const excluded = buildExcludedPlatformVariableEntries();
  const coreResearch = allResearch.filter((entry) => entry.documentation_tier === "core_research" && entry.deprecated !== "true");
  const supplementaryResearch = allResearch.filter((entry) => entry.documentation_tier === "supplementary_research");
  const coreProcessEvents = processEvents.filter((entry) => entry.process_event_tier === "core_learning_process");
  const operationalProcessEvents = processEvents.filter((entry) => entry.process_event_tier === "operational_system");
  return {
    variable_count: allResearch.length,
    research_variable_count: allResearch.length,
    core_research_variable_count: coreResearch.length,
    supplementary_research_variable_count: supplementaryResearch.length,
    process_event_type_count: processEvents.length,
    core_process_event_count: coreProcessEvents.length,
    operational_process_event_count: operationalProcessEvents.length,
    internal_schema_field_count: internal.length,
    excluded_platform_field_count: excluded.length,
    selected_entity_count: entries.length,
    by_category: countBy(entries, "substantive_category"),
    by_research_category: countBy(entries, "research_category_display_name"),
    by_documentation_tier: countBy(entries, "documentation_tier"),
    by_event_category: countBy(entries, "event_category"),
    by_process_event_tier: countBy(entries, "process_event_tier"),
    by_export_policy: countBy(entries, "export_policy"),
    by_privacy_level: countBy(entries, "privacy_level"),
    by_source_nature: countBy(entries, "source_nature")
  };
}

export const RESEARCH_CATEGORY_DICTIONARY_COLUMNS = [
  "category_id",
  "display_name",
  "definition",
  "inclusion_criteria",
  "exclusion_criteria",
  "typical_measurement_levels",
  "included_datasets",
  "examples_of_data_collected",
  "interpretation_boundaries",
  "variable_count",
  "display_order"
] as const;

export type ResearchCategoryDictionaryEntry = Record<(typeof RESEARCH_CATEGORY_DICTIONARY_COLUMNS)[number], string>;

export function buildResearchCategoryDictionaryEntries(entries = buildAnalysisReadyDictionaryEntries()): ResearchCategoryDictionaryEntry[] {
  const coreEntries = entries.filter((entry) => entry.documentation_tier === "core_research" && entry.deprecated !== "true");
  return RESEARCH_CATEGORY_REGISTRY.map((category) => ({
    category_id: category.category_id,
    display_name: category.display_name,
    definition: category.definition,
    inclusion_criteria: category.inclusion_criteria,
    exclusion_criteria: category.exclusion_criteria,
    typical_measurement_levels: category.typical_measurement_levels,
    included_datasets: category.included_datasets,
    examples_of_data_collected: category.examples_of_data_collected,
    interpretation_boundaries: category.interpretation_boundaries,
    variable_count: String(coreEntries.filter((entry) => entry.research_category_id === category.category_id).length),
    display_order: String(category.display_order)
  }));
}

export function researchCategoryDictionaryCsv(entries = buildResearchCategoryDictionaryEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(RESEARCH_CATEGORY_DICTIONARY_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...RESEARCH_CATEGORY_DICTIONARY_COLUMNS] }
  );
}

export function researchCategoryDictionaryJson(entries = buildResearchCategoryDictionaryEntries()) {
  return JSON.stringify(entries, null, 2);
}

export const DUPLICATE_VARIABLE_AUDIT_COLUMNS = [
  "variable_name",
  "qualified_name",
  "dataset_table",
  "category",
  "row_grain",
  "semantic_construct",
  "canonical_qualified_name",
  "duplicate_relationship",
  "justification",
  "core_visibility",
  "consistency_test"
] as const;

export type DuplicateVariableAuditEntry = Record<(typeof DUPLICATE_VARIABLE_AUDIT_COLUMNS)[number], string>;

function duplicateJustification(entry: DataDictionaryEntry) {
  switch (entry.duplicate_relationship) {
    case "required_join_key_repetition":
      return "Repeated join key needed to join row-grain-specific datasets.";
    case "derived_convenience_copy":
      return "Convenience-view copy retained for compatibility; canonical source identified.";
    case "deprecated_alias":
      return "Deprecated compatibility alias hidden from default core browsing.";
    default:
      return "Qualified variable is unique within the generated research dictionary.";
  }
}

export function buildDuplicateVariableAuditEntries(entries = buildAnalysisReadyDictionaryEntries()): DuplicateVariableAuditEntry[] {
  const unqualifiedCounts = new Map<string, number>();
  for (const entry of entries) {
    unqualifiedCounts.set(entry.variable_name, (unqualifiedCounts.get(entry.variable_name) ?? 0) + 1);
  }

  return entries.map((entry) => ({
    variable_name: entry.variable_name,
    qualified_name: entry.qualified_name,
    dataset_table: entry.table_name,
    category: entry.research_category_display_name,
    row_grain: entry.measurement_level,
    semantic_construct: entry.definition,
    canonical_qualified_name: entry.canonical_qualified_name || entry.qualified_name,
    duplicate_relationship:
      (unqualifiedCounts.get(entry.variable_name) ?? 0) > 1
        ? entry.duplicate_relationship
        : entry.duplicate_relationship === "unique"
          ? "unique"
          : entry.duplicate_relationship,
    justification: duplicateJustification(entry),
    core_visibility: entry.documentation_tier === "core_research" && entry.deprecated !== "true" && entry.duplicate_relationship !== "derived_convenience_copy"
      ? "visible_in_core"
      : "hidden_by_default_or_advanced",
    consistency_test: entry.duplicate_relationship === "derived_convenience_copy"
      ? `Compare ${entry.qualified_name} with ${entry.canonical_qualified_name} where both are present.`
      : entry.duplicate_relationship === "required_join_key_repetition"
        ? `Validate join key equality only within the documented relationship, not across unrelated row grains.`
        : "No equality consistency test required."
  }));
}

export function duplicateVariableAuditCsv(entries = buildDuplicateVariableAuditEntries()) {
  return stringify(
    entries.map((entry) =>
      Object.fromEntries(DUPLICATE_VARIABLE_AUDIT_COLUMNS.map((column) => [column, csvSafe(entry[column])]))
    ),
    { header: true, columns: [...DUPLICATE_VARIABLE_AUDIT_COLUMNS] }
  );
}

const PLACEHOLDER_PATTERNS = [
  "Captured Prisma field",
  "exported from",
  "See source and generation fields",
  "defined by the application domain enum",
  "Persisted by application services",
  "Read from persisted relational records",
  "Derived automatically",
  "System generated",
  "value recorded for one row",
  "timestamp associated with one row",
  "counted within one row",
  "measured for one row",
  "Read from the",
  "serialization path",
  "Calculated by counting matching records or process events",
  "lifecycle timestamp for the",
  "aggregate count for the",
  "timing construct documented for the",
  "measured value for the",
  "heterogeneous agent/activity attribute",
  "session-level field drawn from",
  "value associated with",
  "timestamp associated with",
  "Read from the serializer",
  "Derived by the export service",
  "applies according to record type",
  "record_type-specific; inspect record_type",
  "Serialized by"
];

function containsPlaceholder(value: string) {
  return PLACEHOLDER_PATTERNS.some((pattern) => value.includes(pattern));
}

const FORMULA_STOPWORDS = new Set([
  "and", "or", "when", "both", "are", "available", "minus", "divided", "by", "count", "of", "the",
  "for", "from", "to", "with", "as", "is", "a", "an", "null", "missing", "zero", "persisted", "backend",
  "finalized", "response", "available", "qualifying", "allow", "listed", "process", "events", "records",
  "scope", "timestamp", "timestamps", "value", "payload", "field", "fields", "duration", "durations",
  "endpoint", "start", "end", "item", "session", "turn", "row", "same", "recorded"
]);

function formulaReferences(formula: string) {
  return [...new Set((formula.match(/[a-z][a-z0-9_]+/g) ?? [])
    .filter((token) => token.includes("_"))
    .filter((token) => !FORMULA_STOPWORDS.has(token)))];
}

function formulaReferenceIssues(research: DataDictionaryEntry[]) {
  const exported = new Set(research.flatMap((entry) => [entry.variable_name, entry.qualified_name]));
  const eventNames = new Set<string>(processEventTypes);
  const documentedPayloadFields = new Set([
    "monotonic_ms",
    "first_input", // observation_kind value in response_stage_observation
    "duration_ms",
    "pause_duration_ms",
    "visibility_duration_ms",
    "active_typing_time_ms",
    "reasoning_input_elapsed_time_ms",
    "response_time_answer_ms", // sealed response package item field
    "typing_duration_ms",
    "text_length",
    "message_length",
    "reasoning_length",
    "item_response",
    "process_event",
    "conversation_turn",
    "agent_call",
    "formative_activity",
    "assessment_attempt"
  ]);
  return research.flatMap((entry) => {
    if (!entry.calculation_formula) return [];
    return formulaReferences(entry.calculation_formula)
      .filter((reference) => !exported.has(reference) && !eventNames.has(reference) && !documentedPayloadFields.has(reference) && !/^ItemResponse$/.test(reference))
      .map((reference) => `${entry.qualified_name}:${reference}`);
  });
}

function processEventBoilerplateIssues(processEvents: ProcessEventCodebookEntry[]) {
  const countIdentical = (field: keyof ProcessEventCodebookEntry) => new Set(processEvents.map((entry) => entry[field])).size;
  return {
    timestamp_meaning_unique_count: countIdentical("timestamp_meaning"),
    derived_variables_unique_count: countIdentical("derived_variables"),
    guidance_unique_count: countIdentical("interpretation_guidance"),
    caution_unique_count: countIdentical("interpretation_caution"),
    generic_trigger_count: processEvents.filter((entry) =>
      /workflow event at the relevant session or item scope|domain enum|Process event type|named lifecycle|named workflow|named step|corresponding action occurs/i.test(entry.trigger)
    ).length
  };
}

export function researchDataDictionarySemanticReport() {
  const research = buildAnalysisReadyDictionaryEntries();
  const processEvents = buildProcessEventCodebookEntries();
  const internal = buildInternalSchemaAppendixEntries();
  const excluded = buildExcludedPlatformVariableEntries();
  const exportedColumns = Object.entries(TABLE_COLUMNS).flatMap(([table, columns]) =>
    columns.map((column) => `${table}.${column}`)
  );
  const documentedColumns = new Set(research.map((entry) => entry.qualified_name));
  const timingVariables = research.filter((entry) => isTimingVariable(entry.variable_name) || entry.variable_name.endsWith("_at"));
  const duplicates = new Map<string, number>();
  for (const entry of research) duplicates.set(entry.variable_name, (duplicates.get(entry.variable_name) ?? 0) + 1);
  const ordinaryPii = research.filter((entry) =>
    /email|password|access_code|auth_token|session_token|secret|database_url/.test(entry.variable_name) ||
    (entry.variable_name === "user_id" && entry.export_policy === "research_dataset")
  );
  const contradictions = research.filter((entry) =>
    (entry.privacy_level.includes("never") && entry.export_policy.includes("research")) ||
    (entry.export_policy === "research_dataset" && /never expose|never exported/i.test(entry.interpretation_guidance + entry.interpretation_caution))
  );
  const missingZeroIssues = research.filter((entry) =>
    !entry.missing_value_meaning || !entry.zero_value_meaning || !entry.not_applicable_condition
  );
  const formulaIssues = formulaReferenceIssues(research);
  const processBoilerplate = processEventBoilerplateIssues(processEvents);
  const countDurationFormulaIssues = timingVariables.filter((entry) =>
    entry.variable_name.endsWith("_count") && /minus|duration|timestamp difference/i.test(entry.calculation_formula)
  );
  const ratioFormulaIssues = timingVariables.filter((entry) =>
    entry.variable_name.endsWith("_ratio") && !/divided by|numerator|denominator/i.test(entry.calculation_formula)
  );
  const internalNullableIssues = internal.filter((entry) => entry.nullable === "see Prisma schema");
  const internalPrivacyIssues = internal.filter((entry) =>
    entry.audience.includes("developer") && entry.privacy_level === "ordinary teacher data"
  );
  return {
    dictionary_schema_version: RESEARCH_DATA_DICTIONARY_SCHEMA_VERSION,
    research_variable_count: research.length,
    process_event_type_count: processEvents.length,
    internal_schema_field_count: internal.length,
    excluded_platform_field_count: excluded.length,
    placeholder_research_definitions: research.filter((entry) =>
      containsPlaceholder(entry.definition) || containsPlaceholder(entry.collection_or_generation_method)
    ).length,
    placeholder_process_event_definitions: processEvents.filter((entry) =>
      containsPlaceholder(entry.trigger) || containsPlaceholder(entry.interpretation_guidance)
    ).length,
    timing_variables_missing_level: timingVariables.filter((entry) => !entry.measurement_level).length,
    timing_variables_missing_formula: timingVariables.filter((entry) => !entry.calculation_formula).length,
    duplicate_variable_names_without_qualified_names: [...duplicates.entries()].filter(([name, count]) =>
      count > 1 && research.some((entry) => entry.variable_name === name && !entry.qualified_name)
    ).length,
    privacy_export_contradictions: contradictions.length,
    pii_fields_in_ordinary_research_export: ordinaryPii.length,
    undocumented_exported_columns: exportedColumns.filter((qualified) => !documentedColumns.has(qualified)),
    documented_but_absent_columns: research
      .map((entry) => entry.qualified_name)
      .filter((qualified) => !exportedColumns.includes(qualified)),
    fields_with_ambiguous_missing_zero_semantics: missingZeroIssues.length,
    generic_research_definitions: research.filter((entry) => containsPlaceholder(entry.definition)).length,
    generic_research_methods: research.filter((entry) => containsPlaceholder(entry.collection_or_generation_method)).length,
    formula_reference_issues: formulaIssues,
    count_duration_formula_issues: countDurationFormulaIssues.map((entry) => entry.qualified_name),
    ratio_formula_issues: ratioFormulaIssues.map((entry) => entry.qualified_name),
    process_event_generic_triggers: processBoilerplate.generic_trigger_count,
    process_event_timestamp_meaning_unique_count: processBoilerplate.timestamp_meaning_unique_count,
    process_event_derived_variables_unique_count: processBoilerplate.derived_variables_unique_count,
    process_event_guidance_unique_count: processBoilerplate.guidance_unique_count,
    process_event_caution_unique_count: processBoilerplate.caution_unique_count,
    internal_nullable_placeholder_count: internalNullableIssues.length,
    internal_privacy_audience_mismatch_count: internalPrivacyIssues.length,
    no_openai_call_occurred: true
  };
}
