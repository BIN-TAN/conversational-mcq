import { createHash } from "node:crypto";
import { RESPONSE_OBSERVATION_VERSION, ResponseObservationLinkSchema, ResponseObservationPayloadSchema } from "@/lib/student-assessment-ui/response-observation";
import { ASSESSMENT_ATTEMPT_POLICY_VERSION, assessmentFamily, assertAttemptChanceAvailable, readAttemptChances } from "./attempt-chances";
import { studentTurnId } from "./student-turn-id";
import { AI_USE_QUESTION_NOTE, AI_USE_QUESTION_TEXT, aiUseQuestionNeeded } from "./ai-use-report";
import { enqueueWorkflowJob } from "@/lib/workflow/jobs";
import { getInitialPreparationStatus } from "@/lib/workflow/initial-preparation-status";
import {
  Prisma,
  type AssessmentPhase,
  type Item,
  type ItemMediaAsset,
  type ItemResponse
} from "@prisma/client";
import { z } from "zod";
import { FEEDBACK_DISPLAY_VERSION, feedbackContentId } from "@/lib/student-assessment-ui/feedback-display";
import { prisma } from "@/lib/db";
import { conversationVisibility } from "./conversation-visibility";
import { recordFormativeConversationLifecycleEvent } from "./formative-conversation/telemetry";
import { ConfidenceLevelSchema, ProcessEventTypeSchema } from "@/lib/domain/enums";
import { getServerEnv } from "@/lib/env";
import {
  assessmentHasValidPublishedContent,
  computeAssessmentAvailability
} from "@/lib/services/assessment-availability/availability";
import { toPrismaJson } from "@/lib/services/json";
import { generatePublicId } from "@/lib/services/ids";
import { logConversationTurn } from "@/lib/services/conversation-turns";
import { orderLikeAssessmentLibrary, UNFILED_ASSESSMENT_FOLDER } from "@/lib/assessment-library-order";
import { studentDisplayText } from "@/lib/student-visible-safety";
import { getFollowupContextConfig } from "@/lib/agents/followup/context";
import { logProcessEvent } from "@/lib/services/process-events";
import { attemptBuildIdentity, DATA_COLLECTION_RULES_VERSION, updateAssessmentSessionPhase } from "@/lib/services/session-state";
import { createResponsePackage } from "@/lib/services/response-packages";
import { buildAssessmentInterpretationContextForItemAdministration } from "@/lib/services/student-assessment/assessment-interpretation-context";
import { FORMATIVE_ACTIVITY_AGENT_NAME } from "@/lib/services/student-assessment/formative-activity-design";
import {
  llmMediaContextForAssets,
  serializeItemMediaAsset
} from "@/lib/services/content/item-media";
import { INCLUDED_ITEM_RANGE } from "@/lib/services/content/governance";
import { getGuardedOperationalAgentIntegrationReadiness } from "@/lib/operational/guarded-agent-integration";
import { getStudentProgressionStateBySessionDbId } from "@/lib/services/concept-progression/progression";
import {
  planAttemptLifecycleReconciliation,
  resolveCanonicalAttemptLifecycle
} from "@/lib/services/student-assessment/attempt-lifecycle";
import { recentReviewableAttempts } from "@/lib/services/student-assessment/attempt-history";
import {
  canStartAssessmentFromCatalog,
  studentAssessmentCatalogWhere
} from "@/lib/services/student-assessment/catalog-access";
import {
  createCommittedLifecycleOperation,
  markLifecycleOperationPostCommitWarning,
  safePostCommitFailureCode,
  type LifecycleCommandResult
} from "@/lib/services/student-assessment/lifecycle-operations";
import {
  DISPLAY_EVENT_CONTRACT_VERSION,
  PACKAGE_COMPLETION_CANONICAL_AWAIT_STATE,
  PACKAGE_COMPLETION_OPERATION_VERSION,
  PACKAGE_FEEDBACK_PRESENTER_VERSION,
  reconcilePackageCompletionState,
  submitChatNativeFormativeActivityResponse,
  submitChatNativeNextChoice,
  submitChatNativeRevisionResponse
} from "@/lib/services/student-assessment/formative-profile";
import {
  responseQualityAllowsAdvance,
  responseQualityAuditPayload,
  type ResponseQualityResult,
  type ResponseQualityStage
} from "@/lib/services/student-assessment/response-quality";
import {
  itemAdministrationCollectionAuditFields,
  runItemAdministrationTutor,
  type ItemAdministrationTutorResult
} from "@/lib/services/student-assessment/item-administration-tutor";
import {
  resolveTopicDialogueExecutionPlan,
  type FormativeExecutionMode
} from "@/lib/services/student-assessment/formative-execution-mode";
import {
  TIMING_CONTRACT_VERSION,
  TIMING_SOURCE_VERSION
} from "@/lib/services/student-assessment/timing-contract";
import { projectStoredStudentProfileIntegration } from "@/lib/services/student-assessment/profile-integration";
import { prepareInitialInterpretationV8 } from "./interpretation-v8/prepare";
import { logProductionError } from "@/lib/observability/production-safe-logger";
import {
  ANSWER_EXPLANATION_VERSION,
  buildEvidenceIntegratedProfileBundle,
  EvidenceIntegratedProfileV2Schema,
  packageResultsForStudent,
  studentSafeProjectionFromEvidenceProfile
} from "@/lib/services/student-assessment/evidence-integrated-profile";
import {
  getStudentActivityRuntimeState,
  reopenFormativeEpisodeAfterTransferFailure
} from "@/lib/services/student-assessment/activity-runtime-ui";
import {
  FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE,
  getStudentFormativeConversationProjection
} from "@/lib/services/student-assessment/formative-conversation";
import {
  assertChatNativeActionAllowed,
  type ChatNativeAssessmentAction,
  type ChatNativeAssessmentState
} from "@/lib/student-assessment/state-machine";
import {
  buildInitialAdminPrompt,
  formatInitialAdminItemMessage,
  promptAuditPayload,
  studentIndicatedReasoningUncertainty,
  temptingOptionsForSelectedAnswer
} from "@/lib/student-assessment/initial-admin-prompts";
import {
  assertStudentPayloadIsSafe,
  serializeStudentAssessment,
  serializeStudentConceptUnit,
  serializeStudentSafeItem,
  serializeStudentSessionSummary,
  studentSafeExplanationMedia
} from "./serializers";
import { StudentAssessmentServiceError } from "./errors";
import { isReinterpretationProfile } from "@/lib/services/interpretation-relabel/calls";

const DEFAULT_ATTEMPT_NUMBER = 1;
const MAX_REASONING_LENGTH = 5000;
const MAX_EVENT_BATCH_SIZE = 20;
const MAX_EVENT_PAYLOAD_BYTES = 4000;
const IDK_OPTION_LABEL = "E";
/** D3: student-facing payloads never include the understanding profile. */
const STUDENT_LEARNING_PROFILE_VISIBLE = false as boolean;
const REPEATED_INVALID_RESPONSE_PROMPT =
  "Let's stay with this question. A short reason is enough, and it's fine to say you're not sure or that you have nothing to add.";

function repeatedInvalidOverride(input: {
  attempt_count: number;
  tutor_result: ItemAdministrationTutorResult;
}) {
  return input.tutor_result.item_admin_tutor_source !== "configuration_blocked" &&
    input.tutor_result.item_admin_tutor_source !== "safe_block_after_live_failure" &&
    input.attempt_count >= 2 &&
    ["incomplete", "off_topic", "gibberish", "off_task_or_unreadable"].includes(input.tutor_result.message_classification)
    ? REPEATED_INVALID_RESPONSE_PROMPT
    : undefined;
}

function itemAdminTutorInvocationKey(input: {
  session_db_id: string;
  item_db_id: string;
  stage: ResponseQualityStage;
  client_action_id?: string;
  text: string;
}) {
  const basis = input.client_action_id
    ? input.client_action_id
    : createHash("sha256").update(input.text).digest("hex").slice(0, 16);

  return [
    "item_admin_tutor",
    input.session_db_id,
    input.item_db_id,
    input.stage,
    basis
  ].join(":");
}

export const InitialAdministrationStep = z.enum([
  "concept_unit_intro",
  "present_item",
  "request_reasoning",
  "request_confidence",
  "request_tempting_option",
  "request_tempting_reason",
  "missing_evidence_repair",
  "item_complete",
  "package_review",
  "package_analysis",
  "initial_concept_unit_complete",
  "awaiting_profiling",
  "formative_activity",
  "formative_conversation",
  "formative_response_saved",
  "revision_requested",
  "transfer_item",
  "automatic_profiling_pending",
  "automatic_planning_pending",
  "automatic_followup_opening_pending",
  "automatic_workflow_failed",
  "followup_active",
  "followup_updating",
  "followup_stopped",
  "session_completed"
]);

type InitialAdministrationStep = z.infer<typeof InitialAdministrationStep>;
type MissingField = "answer" | "reasoning" | "confidence";
type ItemWithMedia = Item & { media_assets?: ItemMediaAsset[] };
type StudentSessionStateResult = Awaited<ReturnType<typeof getStudentSessionState>>;
type StudentSessionCommandResponse = {
  state: StudentSessionStateResult;
  session: StudentSessionStateResult["session"];
  command_result: LifecycleCommandResult;
};
type StudentSessionCommandDeliveryResponse = {
  state: StudentSessionStateResult | null;
  session: StudentSessionStateResult["session"];
  command_result: LifecycleCommandResult;
};
type StartOrResumeStudentAssessmentSessionInput = {
  student_user_db_id: string;
  assessment_public_id: string;
  new_attempt?: boolean;
  execution_mode?: FormativeExecutionMode;
};
type TemptingOptionEvidence = {
  no_tempting_option: boolean;
  tempting_option: string | null;
  tempting_option_reason: string | null;
};

const optionActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  selected_option: z.string().trim().min(1).max(16),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const reasoningActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  reasoning_text: z.string().max(MAX_REASONING_LENGTH),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const confidenceActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  confidence_rating: ConfidenceLevelSchema,
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const temptingOptionActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  tempting_option: z.string().trim().min(1).max(16).nullable().optional(),
  tempting_option_reason: z.string().trim().max(MAX_REASONING_LENGTH).nullable().optional(),
  no_tempting_option: z.boolean().default(false),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const packageReviewEditActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  selected_option: z.string().trim().min(1).max(16),
  reasoning_text: z.string().trim().min(1).max(MAX_REASONING_LENGTH),
  confidence_rating: ConfidenceLevelSchema,
  tempting_option: z.string().trim().min(1).max(16).nullable().optional(),
  tempting_option_reason: z.string().trim().max(MAX_REASONING_LENGTH).nullable().optional(),
  no_tempting_option: z.boolean().default(false),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const inFlowEditActionSchema = z.object({
  response_observation: ResponseObservationLinkSchema.optional(),
  selected_option: z.string().trim().min(1).max(16).optional(),
  reasoning_text: z.string().trim().min(1).max(MAX_REASONING_LENGTH).optional(),
  confidence_rating: ConfidenceLevelSchema.optional(),
  tempting_option: z.string().trim().min(1).max(16).nullable().optional(),
  tempting_option_reason: z.string().trim().max(MAX_REASONING_LENGTH).nullable().optional(),
  no_tempting_option: z.boolean().optional(),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict().refine((value) => {
  return (
    value.selected_option !== undefined ||
    value.reasoning_text !== undefined ||
    value.confidence_rating !== undefined ||
    value.tempting_option !== undefined ||
    value.tempting_option_reason !== undefined ||
    value.no_tempting_option !== undefined
  );
}, "At least one response field must be edited.");

const submitActionSchema = z.object({
  confirm_skip: z.boolean().default(false),
  skip_item: z.boolean().default(false),
  skip_reasoning: z.boolean().default(false),
  skip_confidence: z.boolean().default(false),
  client_action_id: z.string().trim().min(1).max(120).optional()
}).strict();

const frontendEventTypes = [
  "response_stage_observation",
  "page_hidden",
  "page_visible",
  "page_visibility_hidden",
  "page_visibility_visible",
  "window_blur",
  "window_focus",
  "paste_detected",
  "typing_activity_summary",
  "long_pause",
  "inactivity_detected",
  "navigation_event",
  "refresh_recovery",
  "package_results_shown",
  "formative_feedback_shown",
  "item_correctness_status_shown",
  "profile_feedback_shown",
  "next_interaction_shown",
  "distractor_activity_shown",
  "foundational_activity_shown",
  "diagnostic_clarification_requested",
  "formative_activity_shown"
] as const;
const FrontendEventTypeSchema = z.enum(frontendEventTypes);
const frontendEventSchema = z.object({
  client_event_id: z.string().uuid().optional(),
  browser_tab_id: z.string().uuid().optional(),
  event_type: FrontendEventTypeSchema,
  event_category: z.string().trim().min(1).max(80).default("student_process"),
  concept_unit_public_id: z.string().trim().min(1).optional(),
  item_public_id: z.string().trim().min(1).optional(),
  visibility_duration_ms: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).optional(),
  pause_duration_ms: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).optional(),
  client_occurred_at: z.coerce.date().optional(),
  payload: z.record(z.string(), z.unknown()).optional()
}).strict();
const frontendEventsInputSchema = z.union([
  frontendEventSchema,
  z.object({ events: z.array(frontendEventSchema).min(1).max(MAX_EVENT_BATCH_SIZE) }).strict()
]);

type PackageCompletionOutcome = {
  operation_public_id: string;
  session_public_id: string;
  concept_unit_public_id: string;
  response_package_hash: string;
  package_submission_status: "created" | "existing" | "missing";
  profile_status: "created" | "existing" | "missing";
  feedback_status: "persisted" | "existing" | "missing" | "not_applicable";
  next_interaction_status:
    | "persisted"
    | "existing"
    | "missing"
    | "not_applicable";
  activity_status: "awaiting_student_activity_response" | "existing" | "missing" | "unavailable";
  canonical_runtime_state:
    | typeof FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE
    | typeof PACKAGE_COMPLETION_CANONICAL_AWAIT_STATE
    | ChatNativeAssessmentState;
  presenter_version: typeof PACKAGE_FEEDBACK_PRESENTER_VERSION;
  already_completed: boolean;
  recovery_action: "none" | "reconciled" | "replayed_existing" | "completed";
  safe_warnings: string[];
  operation_audit: {
    operation_version: typeof PACKAGE_COMPLETION_OPERATION_VERSION;
    idempotency_hash: string;
    workflow_stage: string;
    recovery_status: string;
    active_next_interaction_id: string | null;
    active_activity_id: string | null;
    display_acknowledgement: "not_acknowledged" | "acknowledged";
    display_event_contract_version: typeof DISPLAY_EVENT_CONTRACT_VERSION;
    conflict_recovery_metadata: Record<string, unknown>;
  };
};

const displayAcknowledgementEventTypes = new Set<(typeof frontendEventTypes)[number]>([
  "formative_feedback_shown",
  "package_results_shown",
  "item_correctness_status_shown",
  "profile_feedback_shown",
  "next_interaction_shown",
  "distractor_activity_shown",
  "foundational_activity_shown",
  "diagnostic_clarification_requested",
  "formative_activity_shown"
]);

function publicConflict(message: string, details: Record<string, unknown> = {}) {
  return new StudentAssessmentServiceError("conflict", message, 409, details);
}

function hashValue(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function packageOperationPublicId(input: {
  session_public_id: string;
  concept_unit_public_id: string;
  response_package_hash: string;
}) {
  return `pkgop_${hashValue(input).slice(0, 24)}`;
}

async function latestInitialResponsePackageForConceptUnitSession(conceptUnitSessionDbId: string, db: Prisma.TransactionClient = prisma) {
  return db.responsePackage.findFirst({
    where: {
      concept_unit_session_db_id: conceptUnitSessionDbId,
      package_type: "initial_concept_unit_response_package"
    },
    orderBy: [{ created_at: "desc" }]
  });
}

/** The answer review of the sealed initial package, as interpretation v8 stores it (answer_review_v2). */
async function answerReviewFromSealedPackage(conceptUnitSessionDbId: string) {
  const sealed = await prisma.responsePackage.findFirst({
    where: { concept_unit_session_db_id: conceptUnitSessionDbId, package_type: "initial_concept_unit_response_package" },
    orderBy: [{ created_at: "desc" }],
    select: { payload: true }
  });
  if (!sealed) return null;
  try {
    return packageResultsForStudent(buildEvidenceIntegratedProfileBundle({ response_package_payload: sealed.payload }).profile);
  } catch (error) {
    logProductionError(error, { safe_error_code: "waiting_answer_review_failed" });
    return null;
  }
}

/**
 * Media placed with an item's explanation (release CMCQ-20261024-11), added to the answer
 * review only for items whose explanation the student may see. Display only: the stored
 * profile and response package are unchanged.
 */
function withExplanationMedia<
  T extends { items: Array<{ item_public_id: string; answer_explanation_revealed: boolean; answer_explanation: string | null }> }
>(results: T | null, items: ItemWithMedia[]): T | null {
  if (!results) return results;
  return {
    ...results,
    items: results.items.map((entry) => {
      if (!entry.answer_explanation_revealed || !entry.answer_explanation) return entry;
      const media = studentSafeExplanationMedia(items.find((item) => item.item_public_id === entry.item_public_id));
      return media.length > 0 ? { ...entry, explanation_media: media } : entry;
    })
  };
}

async function getOrCreateInitialResponsePackage(conceptUnitSessionDbId: string, db: Prisma.TransactionClient = prisma) {
  const existing = await latestInitialResponsePackageForConceptUnitSession(conceptUnitSessionDbId, db);

  if (existing) {
    return {
      status: "existing" as const,
      responsePackage: existing
    };
  }

  return {
    status: "created" as const,
    responsePackage: await createResponsePackage({ concept_unit_session_db_id: conceptUnitSessionDbId }, db)
  };
}

async function markInitialAnswerExplanationsRevealed(input: {
  concept_unit_session_db_id: string;
  item_db_ids: string[];
  revealed_at: Date;
}, db: Prisma.TransactionClient = prisma) {
  if (input.item_db_ids.length === 0) {
    return;
  }

  await db.itemResponse.updateMany({
    where: {
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: { in: input.item_db_ids },
      item_submitted_at: { not: null },
      answer_explanation_revealed: false
    },
    data: {
      answer_explanation_revealed: true,
      revealed_at: input.revealed_at,
      reveal_trigger: "initial_package_completed",
      explanation_version: ANSWER_EXPLANATION_VERSION
    }
  });

  await db.itemResponse.updateMany({
    where: {
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: { in: input.item_db_ids },
      item_submitted_at: { not: null },
      answer_explanation_revealed: true,
      reveal_trigger: null
    },
    data: {
      reveal_trigger: "initial_package_completed",
      explanation_version: ANSWER_EXPLANATION_VERSION
    }
  });
}

function packageCompletionIdentity(input: {
  session_public_id: string;
  concept_unit_public_id: string;
  response_package_id: string;
  response_package_payload: unknown;
}) {
  const responsePackageHash = hashValue(input.response_package_payload);
  const operationPublicId = packageOperationPublicId({
    session_public_id: input.session_public_id,
    concept_unit_public_id: input.concept_unit_public_id,
    response_package_hash: responsePackageHash
  });
  const requestFingerprint = {
    action_type: "complete_initial_concept_unit",
    operation_version: PACKAGE_COMPLETION_OPERATION_VERSION,
    session_public_id: input.session_public_id,
    concept_unit_public_id: input.concept_unit_public_id,
    response_package_id: input.response_package_id,
    response_package_hash: responsePackageHash
  };

  return {
    operation_public_id: operationPublicId,
    concept_unit_public_id: input.concept_unit_public_id,
    response_package_id: input.response_package_id,
    client_action_id: `package_completion:${operationPublicId}`,
    request_hash: hashValue(requestFingerprint),
    idempotency_hash: hashValue({
      operation_public_id: operationPublicId,
      response_package_hash: responsePackageHash
    }),
    response_package_hash: responsePackageHash
  };
}

function completedPackageOperationOutcome(value: Prisma.JsonValue | null) {
  const payload = recordValue(value);

  if (payload.status !== "completed") {
    return null;
  }

  const outcome = recordValue(payload.outcome);
  const conceptUnitPublicId =
    typeof outcome.concept_unit_public_id === "string"
      ? outcome.concept_unit_public_id
      : null;
  const responsePackageHash =
    typeof outcome.response_package_hash === "string"
      ? outcome.response_package_hash
      : null;

  return conceptUnitPublicId && responsePackageHash
    ? {
        concept_unit_public_id: conceptUnitPublicId,
        response_package_hash: responsePackageHash
      }
    : null;
}

async function assertNoCompletedPackageConflict(input: {
  assessment_session_db_id: string;
  identity: ReturnType<typeof packageCompletionIdentity>;
}) {
  const existingOperations = await prisma.studentActionIdempotencyKey.findMany({
    where: {
      assessment_session_db_id: input.assessment_session_db_id,
      action_type: "complete_initial_concept_unit"
    },
    select: {
      client_action_id: true,
      response_payload: true
    }
  });

  const conflictingOperation = existingOperations.find((operation) => {
    if (operation.client_action_id === input.identity.client_action_id) {
      return false;
    }

    const outcome = completedPackageOperationOutcome(operation.response_payload);

    return (
      outcome?.concept_unit_public_id === input.identity.concept_unit_public_id &&
      outcome.response_package_hash !== input.identity.response_package_hash
    );
  });

  if (conflictingOperation) {
    throw new StudentAssessmentServiceError(
      "package_completion_conflict",
      "This assessment was updated in another tab or window. Refresh the page to continue from your latest saved answers.",
      409,
      {
        operation_public_id: input.identity.operation_public_id,
        conflict_reason: "completed_package_payload_changed"
      }
    );
  }
}

async function findOrCreatePackageCompletionOperation(input: {
  assessment_session_db_id: string;
  identity: ReturnType<typeof packageCompletionIdentity>;
}) {
  const where = {
    assessment_session_db_id_client_action_id: {
      assessment_session_db_id: input.assessment_session_db_id,
      client_action_id: input.identity.client_action_id
    }
  };
  const existing = await prisma.studentActionIdempotencyKey.findUnique({ where });

  if (existing) {
    if (existing.request_hash !== input.identity.request_hash) {
      throw new StudentAssessmentServiceError(
        "package_completion_conflict",
        "This assessment was updated in another tab or window. Refresh the page to continue from your latest saved answers.",
        409,
        {
          operation_public_id: input.identity.operation_public_id,
          conflict_reason: "idempotency_request_hash_mismatch"
        }
      );
    }
    return {
      record: existing,
      already_seen: true
    };
  }

  await assertNoCompletedPackageConflict(input);

  try {
    return {
      record: await prisma.studentActionIdempotencyKey.create({
        data: {
          assessment_session_db_id: input.assessment_session_db_id,
          client_action_id: input.identity.client_action_id,
          action_type: "complete_initial_concept_unit",
          request_hash: input.identity.request_hash,
          response_payload: toPrismaJson({
            operation_public_id: input.identity.operation_public_id,
            operation_version: PACKAGE_COMPLETION_OPERATION_VERSION,
            concept_unit_public_id: input.identity.concept_unit_public_id,
            response_package_id: input.identity.response_package_id,
            response_package_hash: input.identity.response_package_hash,
            status: "started",
            created_at: new Date().toISOString()
          })
        }
      }),
      already_seen: false
    };
  } catch (error) {
    if (!isUniqueOrSerializationConflict(error)) {
      throw error;
    }
    const raced = await prisma.studentActionIdempotencyKey.findUniqueOrThrow({ where });

    if (raced.request_hash !== input.identity.request_hash) {
      throw new StudentAssessmentServiceError(
        "package_completion_conflict",
        "This assessment was updated in another tab or window. Refresh the page to continue from your latest saved answers.",
        409,
        {
          operation_public_id: input.identity.operation_public_id,
          conflict_reason: "idempotency_request_hash_mismatch_after_race"
        }
      );
    }

    await assertNoCompletedPackageConflict(input);

    return {
      record: raced,
      already_seen: true
    };
  }
}

function isCompletedPackageOperationPayload(value: unknown) {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (value as Record<string, unknown>).status === "completed"
  );
}

async function persistPackageCompletionOutcome(input: {
  assessment_session_db_id: string;
  identity: ReturnType<typeof packageCompletionIdentity>;
  outcome: PackageCompletionOutcome;
}) {
  await prisma.studentActionIdempotencyKey.update({
    where: {
      assessment_session_db_id_client_action_id: {
        assessment_session_db_id: input.assessment_session_db_id,
        client_action_id: input.identity.client_action_id
      }
    },
    data: {
      response_payload: toPrismaJson({
        status: "completed",
        completed_at: new Date().toISOString(),
        outcome: input.outcome
      })
    }
  });
}

async function buildPackageCompletionOutcome(input: {
  session_public_id: string;
  concept_unit_session_db_id: string;
  response_package_status: "created" | "existing";
  identity: ReturnType<typeof packageCompletionIdentity>;
  already_completed: boolean;
  recovery_action: PackageCompletionOutcome["recovery_action"];
  recovery_metadata?: Record<string, unknown>;
  state: Awaited<ReturnType<typeof getStudentSessionState>>;
}): Promise<PackageCompletionOutcome> {
  const [
    profileCount,
    feedbackTurn,
    nextTurn,
    formativeConversation,
    activityAttempt,
    shownCount
  ] = await Promise.all([
    prisma.studentProfile.count({ where: { concept_unit_session_db_id: input.concept_unit_session_db_id } }),
    prisma.conversationTurn.findFirst({
      where: {
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        actor_type: "agent",
        structured_payload: { path: ["message_type"], equals: "package_feedback" }
      },
      orderBy: [{ sequence_index: "desc" }],
      select: { id: true }
    }),
    prisma.conversationTurn.findFirst({
      where: {
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        actor_type: "agent",
        structured_payload: { path: ["message_type"], equals: "next_interaction" }
      },
      orderBy: [{ sequence_index: "desc" }],
      select: { id: true }
    }),
    prisma.formativeConversationSession.findUnique({
      where: {
        concept_unit_session_db_id: input.concept_unit_session_db_id
      },
      select: {
        conversation_public_id: true,
        status: true
      }
    }),
    prisma.activityRuntimeAttempt.findFirst({
      where: { session_public_id: input.session_public_id },
      orderBy: [{ created_at: "desc" }],
      select: {
        activity_attempt_public_id: true,
        status: true
      }
    }),
    prisma.processEvent.count({
      where: {
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        event_source: "frontend",
        event_type: { in: ["package_results_shown", "profile_feedback_shown", "next_interaction_shown", "formative_activity_shown"] }
      }
    })
  ]);
  const usesFormativeConversation = Boolean(formativeConversation);
  const canonicalRuntimeState =
    usesFormativeConversation
      ? FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE
      : input.state.assessment_state === "FORMATIVE_ACTIVITY"
      ? PACKAGE_COMPLETION_CANONICAL_AWAIT_STATE
      : input.state.assessment_state;
  const safeWarnings: string[] = [];

  // With the formative conversation the feedback is its opening message, not a package_feedback
  // turn, so a missing package_feedback turn is expected there and is not a warning.
  if (!feedbackTurn && !usesFormativeConversation) safeWarnings.push("package_feedback_turn_missing");
  if (!usesFormativeConversation && !nextTurn) {
    safeWarnings.push("next_interaction_turn_missing");
  }
  if (!usesFormativeConversation && !activityAttempt) {
    safeWarnings.push("activity_runtime_attempt_missing");
  }

  return {
    operation_public_id: input.identity.operation_public_id,
    session_public_id: input.session_public_id,
    concept_unit_public_id: input.identity.concept_unit_public_id,
    response_package_hash: input.identity.response_package_hash,
    package_submission_status: input.response_package_status,
    profile_status: profileCount > 0 ? "existing" : "missing",
    feedback_status: feedbackTurn ? "existing" : usesFormativeConversation ? "not_applicable" : "missing",
    next_interaction_status: usesFormativeConversation
      ? "not_applicable"
      : nextTurn
        ? "existing"
        : "missing",
    activity_status:
      usesFormativeConversation
        ? "unavailable"
        : activityAttempt?.status === "awaiting_student_activity_response"
        ? "awaiting_student_activity_response"
        : activityAttempt
          ? "existing"
          : "missing",
    canonical_runtime_state: canonicalRuntimeState,
    presenter_version: PACKAGE_FEEDBACK_PRESENTER_VERSION,
    already_completed: input.already_completed,
    recovery_action: input.recovery_action,
    safe_warnings: safeWarnings,
    operation_audit: {
      operation_version: PACKAGE_COMPLETION_OPERATION_VERSION,
      idempotency_hash: input.identity.idempotency_hash,
      workflow_stage:
        canonicalRuntimeState === FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE
          ? "formative_conversation_ready"
          : canonicalRuntimeState === PACKAGE_COMPLETION_CANONICAL_AWAIT_STATE
          ? "presenter_ready"
          : "presenter_not_ready",
      recovery_status:
        input.recovery_action === "reconciled"
          ? "recovered_from_partial_success"
          : input.recovery_action,
      active_next_interaction_id: usesFormativeConversation
        ? null
        : nextTurn?.id ?? null,
      active_activity_id: usesFormativeConversation
        ? null
        : activityAttempt?.activity_attempt_public_id ?? null,
      display_acknowledgement: shownCount > 0 ? "acknowledged" : "not_acknowledged",
      display_event_contract_version: DISPLAY_EVENT_CONTRACT_VERSION,
      conflict_recovery_metadata: input.recovery_metadata ?? {}
    }
  };
}

async function logPackageOperationEventOnce(input: {
  assessment_session_db_id: string;
  concept_unit_session_db_id: string;
  event_type: "package_completion_operation_started" | "package_completion_operation_completed";
  payload: Record<string, unknown>;
}) {
  const operationPublicId =
    typeof input.payload.operation_public_id === "string" ? input.payload.operation_public_id : null;

  if (operationPublicId) {
    const existing = await prisma.processEvent.findFirst({
      where: {
        assessment_session_db_id: input.assessment_session_db_id,
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        event_type: input.event_type,
        payload: {
          path: ["operation_public_id"],
          equals: operationPublicId
        }
      },
      select: { id: true }
    });

    if (existing) {
      return;
    }
  }

  await logProcessEvent({
    assessment_session_db_id: input.assessment_session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    event_type: input.event_type,
    event_category: "package_completion",
    event_source: "backend",
    payload: input.payload,
    occurred_at: new Date()
  });
}

function isUniqueOrSerializationConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  );
}

function isResumableAssessmentSession(session: {
  status: string;
  current_phase: string;
  completed_at: Date | null;
}) {
  return resolveCanonicalAttemptLifecycle(session).resumable;
}

function findResumableAssessmentSession<
  T extends {
    status: string;
    current_phase: string;
    completed_at: Date | null;
  }
>(sessions: T[]) {
  return sessions.find(isResumableAssessmentSession) ?? null;
}

function isCompletedAssessmentSession(session: {
  status: string;
  current_phase: string;
  completed_at: Date | null;
}) {
  return resolveCanonicalAttemptLifecycle(session).canonical_status === "completed";
}

function isTerminalAssessmentSession(session: {
  status: string;
  current_phase: string;
  completed_at: Date | null;
}) {
  return resolveCanonicalAttemptLifecycle(session).terminal;
}

function stableHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function loadStudentSessionCommandSummary(sessionPublicId: string) {
  const session = await prisma.assessmentSession.findUniqueOrThrow({
    where: { session_public_id: sessionPublicId },
    select: {
      session_public_id: true,
      status: true,
      current_phase: true,
      attempt_number: true
    }
  });

  return serializeStudentSessionSummary(session);
}

async function buildStudentStateForCommittedLifecycleCommand(input: {
  student_user_db_id: string;
  session_public_id: string;
  command_result: LifecycleCommandResult;
  post_commit_stage: string;
  allow_presenter_recovery?: boolean;
}) {
  try {
    const state = await getStudentSessionState({
      student_user_db_id: input.student_user_db_id,
      session_public_id: input.session_public_id
    });

    return {
      state,
      session: state.session,
      command_result: input.command_result
    };
  } catch (error) {
    const warned = await markLifecycleOperationPostCommitWarning({
      prisma,
      operation_public_id: input.command_result.operation_public_id,
      result: input.command_result,
      safe_failure_stage: input.post_commit_stage,
      safe_failure_code: safePostCommitFailureCode(error)
    }).catch(() => ({
      ...input.command_result,
      presenter_ready: false,
      recovery_required: true,
      safe_warning: input.post_commit_stage,
      safe_response_code: "committed_presenter_recovery_required"
    }));

    if (!input.allow_presenter_recovery) {
      throw error;
    }

    return {
      state: null,
      session: await loadStudentSessionCommandSummary(input.session_public_id),
      command_result: warned
    };
  }
}

function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function responseQualityIsInsufficientKnowledge(result: ResponseQualityResult) {
  return result.output.response_quality === "insufficient_knowledge";
}

function safeStringList(value: unknown, fallback: string[] = []) {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    : fallback;
}

function studentFacingPhrase(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (!normalized) {
    return null;
  }

  return normalized
    .replace(/\bThe student needs to\b/gi, "You may need to")
    .replace(/\bThe student needs\b/gi, "You may need")
    .replace(/\bThe student asked\b/gi, "You asked")
    .replace(/\bThe student\b/gi, "You")
    .replace(/\bstudents\b/gi, "you")
    .replace(/\btheir\b/gi, "your")
    .replace(/\bthey\b/gi, "you")
    .replace(/\bthem\b/gi, "you")
    .replace(/\blearner\b/gi, "you")
    .replace(/\bexaminee\b/gi, "you")
    .replace(/\bThe response\b/gi, "Your response")
    .replace(/\bThe answers\b/gi, "Your answers")
    .replace(/\bThe activity\b/gi, "This activity");
}

function studentFacingList(value: unknown) {
  return safeStringList(value)
    .map((entry) => studentFacingPhrase(entry))
    .filter((entry): entry is string => Boolean(entry));
}

function firstShortStudentFacing(values: string[], fallback: string) {
  const value = values.find((entry) => entry.trim().length > 0);

  if (!value) {
    return fallback;
  }

  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized.length > 150 ? `${normalized.slice(0, 147).trim()}...` : normalized;
}

type StudentLearningStatus = "Mostly understood" | "Still developing" | "Needs more work";

function evidenceIntegratedProfileFromStoredProfile(input: {
  item_level_evidence: Prisma.JsonValue;
} | null) {
  const record = recordValue(input?.item_level_evidence);
  // Interpretation v8 profiles keep the same deterministic answer review under its own key,
  // so that provenance does not mistake them for intermediate integration records.
  const parsed = EvidenceIntegratedProfileV2Schema.safeParse(
    record.evidence_integrated_profile_v2 ?? record.answer_review_v2
  );

  return parsed.success ? parsed.data : null;
}

function oneSentence(value: string) {
  const normalized = value.trim().replace(/\s+/g, " ");
  const first = normalized.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  const sentence = first && first.length >= 20 ? first : normalized;

  return sentence.length > 170 ? `${sentence.slice(0, 167).trim()}...` : sentence;
}

function nextFocusSentence(value: string) {
  const phrase = oneSentence(value);
  const cleaned = phrase
    .replace(/^You may still be working on\s+/i, "keep working on ")
    .replace(/^You may need to\s+/i, "")
    .replace(/^You need to\s+/i, "")
    .replace(/^You should\s+/i, "")
    .replace(/^You can\s+/i, "")
    .replace(/^Check\s+/i, "check ")
    .replace(/^Avoid\s+/i, "avoid ")
    .trim();

  if (/^your next focus\b/i.test(cleaned)) {
    return cleaned;
  }

  if (/^you\b/i.test(cleaned)) {
    return "Your next focus is to make that idea clearer in your next response.";
  }

  return `Your next focus is to ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}`;
}

function studentSafeLearningProfile(input: {
  profile: {
    ability_pattern_flags: Prisma.JsonValue;
    reasoning_quality_summary: string;
    confidence_alignment: string;
    evidence_sufficiency: string;
    integrated_profile_rationale?: string | null;
    rationale?: string | null;
    item_level_evidence: Prisma.JsonValue;
    recommended_next_evidence?: Prisma.JsonValue;
    created_at: Date;
  } | null;
  decision: {
    formative_action_plan: string;
  } | null;
}) {
  if (!input.profile) {
    return null;
  }

  const evidenceIntegratedProfile = evidenceIntegratedProfileFromStoredProfile(input.profile);
  if (evidenceIntegratedProfile) {
    return studentSafeProjectionFromEvidenceProfile(
      evidenceIntegratedProfile,
      input.profile.created_at.toISOString()
    );
  }

  const profileIntegrationProjection = projectStoredStudentProfileIntegration(input.profile);
  if (profileIntegrationProjection) {
    return {
      status: profileIntegrationProjection.status,
      explanation: oneSentence(profileIntegrationProjection.message),
      next_focus: oneSentence(`Knowledge focus: ${profileIntegrationProjection.knowledge_focus}`),
      updated_at: profileIntegrationProjection.updated_at
    };
  }

  const flags = recordValue(input.profile.ability_pattern_flags);
  const mostlyUnderstood = studentFacingList(flags.main_concept_understood);
  const stillDeveloping = studentFacingList(flags.remaining_issue);
  const needsMoreWork = studentFacingList(flags.misconception_evidence);

  if (mostlyUnderstood.length === 0 && input.profile.evidence_sufficiency === "strong") {
    mostlyUnderstood.push("You are connecting some of the main ideas in this concept.");
  }

  if (mostlyUnderstood.length === 0 && input.profile.integrated_profile_rationale) {
    mostlyUnderstood.push(
      studentFacingPhrase(input.profile.integrated_profile_rationale) ??
        "You have some useful starting evidence in your responses."
    );
  }

  if (stillDeveloping.length === 0 && input.profile.reasoning_quality_summary) {
    stillDeveloping.push(
      studentFacingPhrase(input.profile.reasoning_quality_summary) ??
        "You may still be working on making your reasoning more explicit."
    );
  }

  if (stillDeveloping.length === 0 && input.profile.rationale) {
    stillDeveloping.push(
      studentFacingPhrase(input.profile.rationale) ??
        "You may still be working on the main distinction in this concept."
    );
  }

  if (
    input.profile.confidence_alignment === "overconfident" ||
    input.profile.confidence_alignment === "underconfident" ||
    input.profile.confidence_alignment === "mixed"
  ) {
    needsMoreWork.push("Check how your confidence matches the explanation you can give.");
  }

  if (input.decision?.formative_action_plan && stillDeveloping.length < 3) {
    const focus = studentFacingPhrase(input.decision.formative_action_plan);

    if (focus) {
      stillDeveloping.push(focus);
    }
  }

  const recommendedEvidence = Array.isArray(input.profile.recommended_next_evidence)
    ? input.profile.recommended_next_evidence
    : [];
  for (const entry of recommendedEvidence) {
    const record = recordValue(entry);
    const reason = studentFacingPhrase(record.reason);

    if (reason) {
      needsMoreWork.push(reason);
    }
  }

  const status: StudentLearningStatus =
    needsMoreWork.length > 0
      ? "Needs more work"
      : stillDeveloping.length > 0
        ? "Still developing"
        : "Mostly understood";
  const explanation =
    status === "Needs more work"
      ? firstShortStudentFacing(
          needsMoreWork,
          "You still need more evidence about the main idea in this concept."
        )
      : status === "Still developing"
        ? firstShortStudentFacing(
            stillDeveloping,
            "You have started the main idea, but your explanation still needs more precision."
          )
        : firstShortStudentFacing(
            mostlyUnderstood,
            "You are connecting the main ideas in this concept."
          );
  const nextFocusSource =
    status === "Mostly understood"
      ? firstShortStudentFacing(
          stillDeveloping.concat(needsMoreWork),
          "apply the idea to a new question."
        )
      : firstShortStudentFacing(
          stillDeveloping.concat(needsMoreWork, mostlyUnderstood),
          "separate what belongs to the item from what belongs to the person."
        );

  return {
    status,
    explanation: oneSentence(explanation),
    next_focus: nextFocusSentence(nextFocusSource),
    updated_at: input.profile.created_at.toISOString()
  };
}

function shouldExposeLearningProfileToStudent(input: {
  assessment_state: ChatNativeAssessmentState;
  effective_phase: AssessmentPhase;
  current_item_role: "initial" | "transfer" | null;
}) {
  if (
    input.current_item_role === "initial" &&
    input.effective_phase === "initial_item_administration" &&
    [
      "ITEM_PRESENTED",
      "AWAIT_ANSWER",
      "AWAIT_REASON",
      "AWAIT_CONFIDENCE",
      "AWAIT_TEMPTING_OPTION",
      "AWAIT_TEMPTING_REASON"
    ].includes(input.assessment_state)
  ) {
    return false;
  }

  return [
    "PACKAGE_REVIEW",
    "PACKAGE_ANALYSIS",
    "FORMATIVE_ACTIVITY",
    "FOLLOWUP_RESPONSE",
    "TARGETED_FEEDBACK",
    "REVISION",
    "NEXT_CHOICE",
    "TRANSFER_ITEM",
    "SESSION_COMPLETE"
  ].includes(input.assessment_state);
}

function responseMissingFields(
  response: Pick<
    ItemResponse,
    "selected_option" | "reasoning_text" | "confidence_rating" | "skipped_reasoning" | "skipped_confidence" | "skipped_item"
  > | null
): MissingField[] {
  const missing: MissingField[] = [];

  if (!response || (!response.selected_option && !response.skipped_item)) {
    missing.push("answer");
  }

  if (
    !response?.skipped_item &&
    !response?.skipped_reasoning &&
    (!response?.reasoning_text || response.reasoning_text.trim().length === 0)
  ) {
    missing.push("reasoning");
  }

  if (!response?.skipped_item && !response?.skipped_confidence && !response?.confidence_rating) {
    missing.push("confidence");
  }

  return missing;
}

function correctnessFor(selectedOption: string | null, correctOption: string) {
  if (!selectedOption) {
    return "unanswered" as const;
  }

  if (selectedOption === IDK_OPTION_LABEL) {
    return "not_scored" as const;
  }

  return selectedOption === correctOption ? ("correct" as const) : ("incorrect" as const);
}

function optionLabels(item: Pick<Item, "options">): string[] {
  if (!Array.isArray(item.options)) {
    return [];
  }

  return item.options
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const label = (entry as Record<string, unknown>).label;
      return typeof label === "string" ? label : null;
    })
    .filter((label): label is string => Boolean(label));
}

function answerOptionLabels(item: Pick<Item, "options">): string[] {
  return [...optionLabels(item), IDK_OPTION_LABEL];
}

function normalizedOptionLabel(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toUpperCase() : null;
}

function validTemptingOptionLabels(
  item: Pick<Item, "options">,
  selectedOption: string | null | undefined
): string[] {
  return temptingOptionsForSelectedAnswer(
    { options: safeOptionEntries(item.options) },
    selectedOption
  ).map((option) => option.label);
}

function sameOptionTemptingMessage() {
  return "That is the answer you chose. Was a different option tempting? If so, choose it. If not, choose No. If you meant to change your answer, edit your answer instead.";
}

async function logSameOptionTemptingRejected(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id: string;
  phase: AssessmentPhase;
  item_public_id: string;
  selected_option: string;
  attempted_tempting_option: string;
  item_context: "initial" | "transfer";
}) {
  const now = new Date();
  const message = sameOptionTemptingMessage();
  const payload = {
    source: "same_option_tempting_rejected",
    item_public_id: input.item_public_id,
    selected_option: input.selected_option,
    attempted_tempting_option: input.attempted_tempting_option,
    item_context: input.item_context,
    remediation_options: ["choose_different_option", "record_no", "edit_original_answer"]
  };

  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: "same_option_tempting_rejected",
    event_category: input.item_context === "transfer" ? "transfer_item" : "initial_administration",
    event_source: "backend",
    payload,
    occurred_at: now
  });
  await logStudentShownTurn({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    phase: input.phase,
    actor_type: "agent",
    agent_name: input.item_context === "transfer" ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME,
    message_text: message,
    structured_payload: {
      ...payload,
      message_type: "same_option_tempting_rejected"
    },
    created_at: now
  });
}

function safeOptionEntries(value: unknown): Array<{ label: string; text: string }> {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const record = entry as Record<string, unknown>;
      const label = typeof record.label === "string" ? record.label : "";
      const text = typeof record.text === "string" ? record.text : "";

      if (!label || !text) {
        return null;
      }

      return { label, text };
    })
    .filter((entry): entry is { label: string; text: string } => Boolean(entry));
}

function itemRoleFromRules(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const role = (value as Record<string, unknown>).item_role;
  return typeof role === "string" && role.trim() ? role.trim() : null;
}

function isTransferItemCandidate(
  item: Pick<Item, "status" | "included_in_published_set" | "administration_rules">
) {
  return (
    item.status !== "archived" &&
    item.included_in_published_set === false &&
    itemRoleFromRules(item.administration_rules) === "transfer"
  );
}

function itemAgentMessage(
  item: Pick<Item, "item_public_id" | "item_order" | "item_stem" | "options">,
  questionLabel: string,
  itemRole: "initial" | "transfer" = "initial"
): string {
  return formatInitialAdminItemMessage({
    item: {
      item_public_id: item.item_public_id,
      item_order: item.item_order,
      item_stem: item.item_stem,
      options: safeOptionEntries(item.options)
    },
    questionLabel,
    itemRole
  });
}

function initialItemMeta<T extends { id: string }>(
  item: T | null | undefined,
  initialItems: T[]
): { position: number; total: number } | null {
  if (!item) return null;
  const index = initialItems.findIndex((initialItem) => initialItem.id === item.id);
  if (index < 0) return null;
  return {
    position: index + 1,
    total: initialItems.length
  };
}

function initialItemAgentMessage(
  item: Pick<Item, "item_public_id" | "item_order" | "item_stem" | "options">,
  meta: { position: number; total: number }
): string {
  return itemAgentMessage(item, `Item ${meta.position} of ${meta.total}`);
}

const INITIAL_ADMIN_AGENT_NAME = "deterministic_initial_administration";
const TRANSFER_ITEM_AGENT_NAME = "deterministic_transfer_item";
function packageReviewPrompt(initialItemTotal?: number | null) {
  return buildInitialAdminPrompt({
    kind: "package_review_prompt",
    assessmentState: "PACKAGE_REVIEW",
    initialItemTotal
  });
}
const TRANSFER_COMPLETION_MESSAGE =
  "Thanks. Your answer to the additional question is saved.";

function studentFacingConfidenceLabel(value: string | null | undefined) {
  if (value === "low") return "Low";
  if (value === "medium") return "Medium";
  if (value === "high") return "High";
  return "Not selected";
}

function studentResponseEditMessage(input: {
  item_order: number;
  changed_fields: string[];
  selected_option: string | null | undefined;
  reasoning_text: string | null | undefined;
  confidence_rating: string | null | undefined;
  no_tempting_option: boolean;
  tempting_option: string | null;
  tempting_option_reason: string | null;
}) {
  const parts: string[] = [];

  if (input.changed_fields.includes("answer")) {
    parts.push(`I changed my answer to ${input.selected_option ?? "the selected option"}.`);
  }

  if (input.changed_fields.includes("reasoning")) {
    const reasoningText = input.reasoning_text?.trim();
    parts.push(reasoningText || "I updated my reason.");
  }

  if (input.changed_fields.includes("confidence")) {
    parts.push(`I changed my confidence to ${studentFacingConfidenceLabel(input.confidence_rating)}.`);
  }

  if (input.changed_fields.includes("tempting_option")) {
    if (input.no_tempting_option) {
      parts.push("No other option was tempting.");
    } else if (input.tempting_option && input.tempting_option_reason) {
      parts.push(`I was tempted by ${input.tempting_option} because ${input.tempting_option_reason}`);
    } else if (input.tempting_option) {
      parts.push(`I was tempted by ${input.tempting_option}.`);
    } else {
      parts.push("I updated my tempting-option response.");
    }
  }

  return parts.length > 0
    ? parts.join("\n")
    : `I reviewed Question ${input.item_order} without changing it.`;
}

function isLegacyEditedResponsePlaceholder(value: string | null | undefined) {
  const text = value?.trim();
  return Boolean(text && (text === "Edited my response." || /^Edited Question \d+ response\.$/.test(text)));
}

function stringPayloadValue(payload: Record<string, unknown>, key: string) {
  const value = payload[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function booleanPayloadValue(payload: Record<string, unknown>, key: string) {
  const value = payload[key];
  return typeof value === "boolean" ? value : null;
}

function changedFieldsFromPayload(payload: Record<string, unknown>) {
  return Array.isArray(payload.changed_fields)
    ? payload.changed_fields.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function studentTranscriptEditFallbackMessage(input: {
  message_text: string | null;
  structured_payload: unknown;
  current_response?: {
    selected_option: string | null;
    reasoning_text: string | null;
    confidence_rating: string | null;
  } | null;
}) {
  if (!isLegacyEditedResponsePlaceholder(input.message_text)) {
    return input.message_text;
  }

  if (!input.structured_payload || typeof input.structured_payload !== "object" || Array.isArray(input.structured_payload)) {
    return "I updated my response.";
  }

  const payload = input.structured_payload as Record<string, unknown>;
  const source = stringPayloadValue(payload, "source");

  if (source !== "student_response_in_flow_edit" && source !== "package_review_tempting_option") {
    return "I updated my response.";
  }

  const changedFields = changedFieldsFromPayload(payload);
  const selectedOption =
    stringPayloadValue(payload, "selected_option") ?? input.current_response?.selected_option ?? null;
  const reasoningText = input.current_response?.reasoning_text ?? null;
  const confidenceRating =
    stringPayloadValue(payload, "confidence_rating") ?? input.current_response?.confidence_rating ?? null;
  const noTemptingOption = booleanPayloadValue(payload, "no_tempting_option") ?? false;
  const temptingOption = stringPayloadValue(payload, "tempting_option");
  const temptingOptionReason = stringPayloadValue(payload, "tempting_option_reason");

  const reconstructed = studentResponseEditMessage({
    item_order: 0,
    changed_fields: changedFields,
    selected_option: selectedOption,
    reasoning_text: reasoningText,
    confidence_rating: confidenceRating,
    no_tempting_option: noTemptingOption,
    tempting_option: temptingOption,
    tempting_option_reason: temptingOptionReason
  });

  return /^I reviewed Question 0/.test(reconstructed) ? "I updated my response." : reconstructed;
}

function normalizeTemptingOptionEvidence(value: unknown): TemptingOptionEvidence | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const payload = value as Record<string, unknown>;

  if (
    payload.source !== "initial_tempting_option" &&
    payload.source !== "transfer_tempting_option" &&
    payload.source !== "package_review_tempting_option"
  ) {
    return null;
  }

  const noTemptingOption = payload.no_tempting_option === true;
  const temptingOption =
    typeof payload.tempting_option === "string" && payload.tempting_option.trim()
      ? payload.tempting_option.trim()
      : null;
  const temptingOptionReason =
    typeof payload.tempting_option_reason === "string" && payload.tempting_option_reason.trim()
      ? payload.tempting_option_reason.trim()
      : null;

  if (!noTemptingOption && !temptingOption) {
    return null;
  }

  return {
    no_tempting_option: noTemptingOption,
    tempting_option: noTemptingOption ? null : temptingOption,
    tempting_option_reason: noTemptingOption ? null : temptingOptionReason
  };
}

async function findTransferItemForConceptUnit(conceptUnitDbId: string) {
  const candidates = await prisma.item.findMany({
    where: {
      concept_unit_db_id: conceptUnitDbId,
      included_in_published_set: false,
      status: { not: "archived" }
    },
    orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
    include: {
      media_assets: {
        where: { active: true },
        orderBy: [{ order_index: "asc" }, { created_at: "asc" }]
      }
    }
  });

  return candidates.find(isTransferItemCandidate) ?? null;
}

async function transferItemWasPresented(input: {
  assessment_session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id: string;
}) {
  const [eventCount, responseCount] = await Promise.all([
    prisma.processEvent.count({
      where: {
        assessment_session_db_id: input.assessment_session_db_id,
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        item_db_id: input.item_db_id,
        event_type: "transfer_item_presented"
      }
    }),
    prisma.itemResponse.count({
      where: {
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        item_db_id: input.item_db_id
      }
    })
  ]);

  return eventCount > 0 || responseCount > 0;
}

async function getLatestTemptingOptionEvidence(input: {
  concept_unit_session_db_id: string;
  item_db_id: string;
}): Promise<TemptingOptionEvidence | null> {
  const turns = await prisma.conversationTurn.findMany({
    where: {
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      actor_type: "student",
      OR: ["initial_tempting_option", "transfer_tempting_option", "package_review_tempting_option"].map(
        (source) => ({ structured_payload: { path: ["source"], equals: source } })
      )
    },
    orderBy: [{ sequence_index: "desc" }],
    select: { structured_payload: true },
    take: 1
  });
  // The latest record may explicitly clear superseded evidence after an answer edit.
  return normalizeTemptingOptionEvidence(turns[0]?.structured_payload);
}

function assertActionAllowedForState(input: {
  assessment_state: ChatNativeAssessmentState;
  action: ChatNativeAssessmentAction;
  item_public_id?: string;
}) {
  const allowed = assertChatNativeActionAllowed({
    state: input.assessment_state,
    action: input.action
  });

  if (!allowed.ok) {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action",
      "That step is not available right now. Refresh the page to continue.",
      409,
      {
        assessment_state: input.assessment_state,
        attempted_action: input.action,
        allowed_actions: allowed.allowed_actions,
        item_public_id: input.item_public_id
      }
    );
  }
}

function itemSnapshot(item: ItemWithMedia) {
  const mediaAssets = item.media_assets ?? [];

  return {
    item_public_id: item.item_public_id,
    item_order: item.item_order,
    item_stem: item.item_stem,
    options: item.options,
    correct_option: item.correct_option,
    version: item.version,
    media_assets: mediaAssets.map(serializeItemMediaAsset),
    llm_media_context: llmMediaContextForAssets(mediaAssets)
  };
}

async function txLogProcessEvent(
  tx: Prisma.TransactionClient,
  input: {
    assessment_session_db_id: string;
    concept_unit_session_db_id?: string;
    item_db_id?: string;
    event_type: z.infer<typeof ProcessEventTypeSchema>;
    event_category: string;
    event_source: "frontend" | "backend" | "agent" | "system";
    visibility_duration_ms?: number;
    pause_duration_ms?: number;
    payload?: unknown;
    occurred_at?: Date;
  }
) {
  return tx.processEvent.create({
    data: {
      assessment_session_db_id: input.assessment_session_db_id,
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      event_type: input.event_type,
      event_category: input.event_category,
      event_source: input.event_source,
      visibility_duration_ms: input.visibility_duration_ms,
      pause_duration_ms: input.pause_duration_ms,
      payload: toPrismaJson(input.payload),
      occurred_at: input.occurred_at ?? new Date()
    }
  });
}

async function validPublishedConceptUnits(
  tx: Prisma.TransactionClient,
  assessmentDbId: string
) {
  const conceptUnits = await tx.conceptUnit.findMany({
    where: {
      assessment_db_id: assessmentDbId,
      status: "published"
    },
    orderBy: [{ order_index: "asc" }, { created_at: "asc" }],
    include: {
      items: {
        where: {
          status: "published",
          included_in_published_set: true
        },
        orderBy: [{ item_order: "asc" }, { created_at: "asc" }]
      }
    }
  });

  if (conceptUnits.length === 0) {
    throw new StudentAssessmentServiceError(
      "assessment_has_no_valid_published_concept_unit",
      "This assessment is not set up correctly yet. Please let your instructor know.",
      409,
      { assessment_db_id: assessmentDbId }
    );
  }

  const invalid = conceptUnits
    .map((conceptUnit) => ({
      concept_unit_public_id: conceptUnit.concept_unit_public_id,
      included_active_item_count: conceptUnit.items.length
    }))
    .filter(
      (conceptUnit) =>
        conceptUnit.included_active_item_count < INCLUDED_ITEM_RANGE.min ||
        conceptUnit.included_active_item_count > INCLUDED_ITEM_RANGE.max
    );

  if (invalid.length > 0) {
    throw new StudentAssessmentServiceError(
      "assessment_has_no_valid_published_concept_unit",
      "This assessment is not set up correctly yet. Please let your instructor know.",
      409,
      { concept_units: invalid }
    );
  }

  return conceptUnits;
}

async function validPublishedConceptUnitsForResume(
  tx: Prisma.TransactionClient,
  assessmentDbId: string
) {
  try {
    return await validPublishedConceptUnits(tx, assessmentDbId);
  } catch (error) {
    if (
      error instanceof StudentAssessmentServiceError &&
      error.code === "assessment_has_no_valid_published_concept_unit"
    ) {
      return [];
    }

    throw error;
  }
}

async function getOwnedSession(input: { student_user_db_id: string; session_public_id: string }) {
  await assertActiveStudentAccount(input.student_user_db_id);
  const session = await prisma.assessmentSession.findFirst({
    where: {
      session_public_id: input.session_public_id,
      user_db_id: input.student_user_db_id
    },
    select: { id: true }
  });

  if (!session) {
    throw new StudentAssessmentServiceError(
      "session_not_owned",
      "We could not find this attempt. Go back to your assessments and open it again.",
      403
    );
  }

  return session;
}

async function assertActiveStudentAccount(
  studentUserDbId: string,
  db: Pick<Prisma.TransactionClient, "user"> = prisma
) {
  const user = await db.user.findUnique({
    where: { id: studentUserDbId },
    select: { role: true, account_status: true, created_by_teacher_user_id: true }
  });

  if (!user || user.role !== "student" || user.account_status !== "active") {
    throw new StudentAssessmentServiceError(
      "account_unavailable",
      "This account cannot be used right now. Please contact your instructor.",
      403
    );
  }

  return user;
}

/** Longer than any student action can run, including a slow model call. */
const ABANDONED_ACTION_KEY_MS = 5 * 60 * 1000;

async function withActionIdempotency<T extends Record<string, unknown>>(
  input: {
    assessment_session_db_id: string;
    client_action_id?: string;
    action_type: string;
    request_payload: unknown;
    research_context?: { item_db_id: string; concept_unit_session_db_id: string; phase: string };
    run: () => Promise<T>;
  }
): Promise<T> {
  if (!input.client_action_id) {
    return input.run();
  }

  const requestHash = stableHash(input.request_payload);
  const where = {
    assessment_session_db_id_client_action_id: {
      assessment_session_db_id: input.assessment_session_db_id,
      client_action_id: input.client_action_id
    }
  };
  const existing = await prisma.studentActionIdempotencyKey.findUnique({ where });

  if (existing) {
    if (existing.action_type !== input.action_type || existing.request_hash !== requestHash) {
      throw new StudentAssessmentServiceError(
        "idempotency_conflict",
        "Something went wrong while saving. Refresh the page and try again.",
        409
      );
    }

    if (existing.response_payload && typeof existing.response_payload === "object") {
      return existing.response_payload as T;
    }

    // A key with no stored response that is older than any request can run belongs to a
    // request that was interrupted (for example a server restart). Treat it as abandoned so
    // the student's retry can run, instead of failing with "in progress" forever.
    const abandoned = Date.now() - existing.updated_at.getTime() > ABANDONED_ACTION_KEY_MS;
    if (!abandoned) {
      throw new StudentAssessmentServiceError(
        "session_start_conflict",
        "We are still saving your last step. Wait a few seconds, then try again.",
        409
      );
    }
    await prisma.studentActionIdempotencyKey.deleteMany({
      where: { id: existing.id, response_payload: { equals: Prisma.DbNull }, updated_at: existing.updated_at }
    });
  }

  const created = await prisma.studentActionIdempotencyKey.create({
    data: {
      assessment_session_db_id: input.assessment_session_db_id,
      client_action_id: input.client_action_id,
      action_type: input.action_type,
      request_hash: requestHash
    }
  }).catch(async (error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Another tab or a rapid retry claimed this operation between read and insert.
      throw new StudentAssessmentServiceError(
        "session_start_conflict", "We are still saving your last step. Wait a few seconds, then try again.", 409
      );
    }
    throw error;
  });

  try {
    const response = await input.run();
    await prisma.$transaction(async (tx) => {
      const link = ResponseObservationLinkSchema.safeParse(recordValue(input.request_payload).response_observation);
      if (link.success && input.research_context) {
        const status = response.action_status ?? response.edit_status ?? response.submission_status;
        await logProcessEvent({ assessment_session_db_id: input.assessment_session_db_id,
          item_db_id: input.research_context.item_db_id, concept_unit_session_db_id: input.research_context.concept_unit_session_db_id,
          event_type: "response_stage_outcome", event_category: "response_observation", event_source: "backend",
          payload: { ...link.data, observation_version: RESPONSE_OBSERVATION_VERSION,
            action_type: input.action_type, phase: input.research_context.phase, client_action_id: input.client_action_id,
            action_status: typeof status === "string" ? status : "unknown",
            accepted: ["saved", "item_completed", "tempting_option_saved", "updated", "unchanged"].includes(String(status)),
            validation_rejected: ["response_quality_rejected", "same_option_tempting_rejected"].includes(String(status)) }
        }, tx);
      }
      await tx.studentActionIdempotencyKey.update({ where: { id: created.id }, data: { response_payload: toPrismaJson(response) } });
    });

    return response;
  } catch (error) {
    await prisma.studentActionIdempotencyKey.delete({ where: { id: created.id } }).catch(() => null);
    throw error;
  }
}

/**
 * Whether the guarded agent integration is ready, for the student state's display only. The
 * readiness check reads and hashes the approval files, which change only at deploy, so the answer is
 * kept for 60 seconds per process instead of being recomputed on every state build (several per
 * student action). The database itself is not pinged here: the state build has just queried it.
 * Gates on actual model calls do their own checks and are not affected.
 */
const AGENT_READINESS_TTL_MS = 60_000;
let agentReadinessCache: { allowed: boolean; at: number } | null = null;
async function cachedAutomaticAgentIntegrationReady() {
  const now = Date.now();
  // Only the production server keeps the answer; tests and local runs change settings between calls.
  const cacheable = process.env.NODE_ENV === "production";
  if (cacheable && agentReadinessCache && now - agentReadinessCache.at < AGENT_READINESS_TTL_MS) return agentReadinessCache.allowed;
  // A readiness check that throws must never take down the student's state.
  const allowed = (await getGuardedOperationalAgentIntegrationReadiness({ checkDatabase: false })
    .catch(() => ({ allowed: false }))).allowed;
  if (cacheable) agentReadinessCache = { allowed, at: now };
  return allowed;
}

const START_ATTEMPT_TRIES = 5;

/** Runs the work in groups of a few at a time, to bound concurrent database connections. */
async function inGroups<T>(values: T[], size: number, work: (value: T) => Promise<void>) {
  for (let index = 0; index < values.length; index += size) {
    await Promise.all(values.slice(index, index + size).map(work));
  }
}

function studentFolderName(folderLabel: string | null) {
  const folder = folderLabel?.trim() ?? "";
  if (!folder || folder === UNFILED_ASSESSMENT_FOLDER) return null;
  return studentDisplayText(folder, "") || null;
}

export async function listAvailableAssessments(input: { student_user_db_id: string }) {
  const student = await assertActiveStudentAccount(input.student_user_db_id);
  // Students see their mini tests in the instructor's assessment-library order (categories,
  // then mini tests); the newest first only breaks ties.
  const assessments = orderLikeAssessmentLibrary(await prisma.assessment.findMany({
    where: studentAssessmentCatalogWhere({
      student_user_db_id: input.student_user_db_id,
      student_teacher_db_id: student.created_by_teacher_user_id
    }),
    orderBy: [{ created_at: "desc" }],
    select: {
      id: true,
      assessment_public_id: true,
      created_by_user_db_id: true,
      revision_family_public_id: true,
      title: true,
      description: true,
      status: true,
      workflow_mode: true,
      release_at: true,
      close_at: true,
      folder_label: true,
      folder_order_index: true,
      assessment_order_index: true
    }
  }));
  const availability = [];
  // One query for the student's sessions across the catalog, and the per-mini-test reads in
  // small parallel groups, instead of several sequential round trips per mini test.
  const allSessions = assessments.length === 0 ? [] : await prisma.assessmentSession.findMany({
    where: {
      user_db_id: input.student_user_db_id,
      assessment_db_id: { in: assessments.map((assessment) => assessment.id) }
    },
    select: {
      assessment_db_id: true,
      session_public_id: true,
      status: true,
      current_phase: true,
      resume_phase: true,
      resume_context: true,
      completed_at: true,
      attempt_number: true,
      created_at: true,
      updated_at: true
    },
    orderBy: [{ attempt_number: "desc" }, { created_at: "desc" }]
  });
  const sessionsByAssessment = new Map<string, typeof allSessions>();
  for (const session of allSessions) {
    const list = sessionsByAssessment.get(session.assessment_db_id) ?? [];
    list.push(session);
    sessionsByAssessment.set(session.assessment_db_id, list);
  }
  const validContent = new Map<string, boolean>();
  const chancesByFamily = new Map<string, Awaited<ReturnType<typeof readAttemptChances>>>();
  const families = [...new Set(assessments.map((assessment) => assessmentFamily(assessment)))];
  await inGroups(assessments, 4, async (assessment) => {
    validContent.set(assessment.id, await assessmentHasValidPublishedContent(prisma, assessment.id));
  });
  await inGroups(families, 4, async (family) => {
    chancesByFamily.set(family, await readAttemptChances(input.student_user_db_id, family));
  });

  for (const assessment of assessments) {
    const hasValidContent = validContent.get(assessment.id) ?? false;
    const sessions = (sessionsByAssessment.get(assessment.id) ?? []).map(({ assessment_db_id: _assessment, ...session }) => session);
    const existingSession = findResumableAssessmentSession(sessions);
    const existingLifecycle = existingSession
      ? resolveCanonicalAttemptLifecycle(existingSession)
      : null;
    const latestCompletedSession = sessions.find(isCompletedAssessmentSession) ?? null;
    const latestTerminalSession = sessions.find(isTerminalAssessmentSession) ?? null;
    const reviewableAttempts = recentReviewableAttempts(sessions);
    const completed =
      !existingSession && Boolean(latestCompletedSession);
    const computed = computeAssessmentAvailability({
      assessment,
      has_valid_content: hasValidContent,
      existing_session: existingSession
    });
    const catalogStartAllowed = canStartAssessmentFromCatalog({
      student_teacher_db_id: student.created_by_teacher_user_id,
      assessment_creator_db_id: assessment.created_by_user_db_id,
      assessment_public_id: assessment.assessment_public_id
    });
    const availabilityState = catalogStartAllowed
      ? computed.availability_state
      : "closed_to_new_starts";
    const manualReviewNewStartBlocked =
      assessment.workflow_mode === "manual_review" &&
      !existingSession &&
      !getServerEnv().ALLOW_MANUAL_REVIEW_STUDENT_STARTS;
    const chances = chancesByFamily.get(assessmentFamily(assessment)) ??
      await readAttemptChances(input.student_user_db_id, assessmentFamily(assessment));
    const anotherFamilyAttemptOpen = Boolean(chances.family_resumable_session_public_id &&
      chances.family_resumable_session_public_id !== existingSession?.session_public_id);
    const attemptPolicy = {
      policy_version: ASSESSMENT_ATTEMPT_POLICY_VERSION,
      ...chances,
      resumable_attempt_present: Boolean(existingSession),
      student_may_end_attempt: Boolean(existingSession),
      student_ended_attempt_counts_toward_limit: true,
      completed_attempts_permit_new_attempt: catalogStartAllowed && chances.remaining_attempts > 0,
      start_window_state: availabilityState,
      resume_window_state: existingSession ? "resume_allowed_for_existing_attempt" : "no_resumable_attempt",
      teacher_override_state: chances.restored_attempts ? "technical_chance_restored" : "not_applicable"
    };
    const studentSafeAvailabilityMessage = existingSession
      ? "A resumable attempt already exists. Resume or end it before starting another attempt."
      : !catalogStartAllowed
        ? "This assessment is closed to new starts. Your previous attempts remain available."
        : manualReviewNewStartBlocked
            ? "This assessment is not available for student starts yet."
            : computed.student_safe_availability_message;
    // The item-administration tutor falls back to fixed wording when the model is not ready,
    // so a model hiccup never blocks a start (students are never stuck). Readiness is still
    // reported to instructors and logged.
    const canStart =
      computed.can_start_new_session &&
      chances.remaining_attempts > 0 &&
      !anotherFamilyAttemptOpen &&
      catalogStartAllowed &&
      !manualReviewNewStartBlocked;
    const canResume = Boolean(
      existingSession &&
      !completed &&
      computed.can_resume_existing_session
    );

    if (!canStart && !canResume && reviewableAttempts.length === 0) {
      continue;
    }

    availability.push({
      ...serializeStudentAssessment(assessment),
      // The instructor's library folder, so the student list shows the same folders (release 42).
      // Null for Unfiled, or for a name that cannot be shown to students.
      folder: studentFolderName(assessment.folder_label),
      availability_state: availabilityState,
      release_at_course_time: computed.release_at_course_time,
      close_at_course_time: computed.close_at_course_time,
      course_timezone: computed.course_timezone,
      student_safe_availability_message: studentSafeAvailabilityMessage,
      availability_status: completed
        ? "completed"
        : existingSession
          ? "resume_available"
          : availabilityState,
      existing_session_public_id: existingSession?.session_public_id ?? null,
      existing_session_status: existingSession?.status ?? null,
      existing_session_lifecycle_version: existingLifecycle?.lifecycle_version ?? null,
      existing_session_canonical_status: existingLifecycle?.canonical_status ?? null,
      existing_attempt_number: existingSession?.attempt_number ?? latestTerminalSession?.attempt_number ?? null,
      latest_completed_session_public_id: latestCompletedSession?.session_public_id ?? null,
      latest_completed_attempt_number: latestCompletedSession?.attempt_number ?? null,
      latest_terminal_session_public_id: latestTerminalSession?.session_public_id ?? null,
      latest_terminal_attempt_number: latestTerminalSession?.attempt_number ?? null,
      recent_reviewable_attempts: reviewableAttempts,
      attempt_policy: attemptPolicy,
      can_start: canStart,
      can_resume: canResume
    });
  }

  const result = { assessments: availability };
  assertStudentPayloadIsSafe(result);

  return result;
}

export async function startOrResumeStudentAssessmentSession(
  input: StartOrResumeStudentAssessmentSessionInput & {
    allow_post_commit_presenter_recovery: true;
  }
): Promise<StudentSessionCommandDeliveryResponse>;
export async function startOrResumeStudentAssessmentSession(
  input: StartOrResumeStudentAssessmentSessionInput
): Promise<StudentSessionCommandResponse>;
export async function startOrResumeStudentAssessmentSession(
  input: StartOrResumeStudentAssessmentSessionInput & {
    allow_post_commit_presenter_recovery?: boolean;
  }
): Promise<StudentSessionCommandResponse | StudentSessionCommandDeliveryResponse> {
  await assertActiveStudentAccount(input.student_user_db_id);
  // Validates the execution mode; the plan itself is resolved again where it is used.
  resolveTopicDialogueExecutionPlan(input.execution_mode ?? "production");
  let lastError: unknown = null;

  // When a class starts together, serializable transactions can conflict even between students:
  // retry a few times with a short random wait instead of failing on the second conflict.
  for (let attempt = 0; attempt < START_ATTEMPT_TRIES; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 40 * attempt + Math.floor(Math.random() * 120)));
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          const student = await assertActiveStudentAccount(input.student_user_db_id, tx);
          const assessment = await tx.assessment.findUnique({
            where: { assessment_public_id: input.assessment_public_id },
            select: {
              id: true,
              assessment_public_id: true,
              created_by_user_db_id: true,
              revision_family_public_id: true,
              title: true,
              description: true,
              status: true,
              workflow_mode: true,
              response_collection_mode: true,
              release_at: true,
              close_at: true
            }
          });

          if (!assessment) {
            throw new StudentAssessmentServiceError("not_found", "We could not find this assessment.", 404);
          }

          const now = new Date();
          const sessions = await tx.assessmentSession.findMany({
            where: {
              user_db_id: input.student_user_db_id,
              assessment_db_id: assessment.id
            },
            select: {
              id: true,
              session_public_id: true,
              status: true,
              current_phase: true,
              resume_phase: true,
              resume_context: true,
              completed_at: true,
              current_concept_unit_db_id: true,
              attempt_number: true,
              updated_at: true
            },
            orderBy: [{ attempt_number: "desc" }, { created_at: "desc" }]
          });
          const existing = findResumableAssessmentSession(sessions);

          if (existing) {
            const lifecycle = resolveCanonicalAttemptLifecycle(existing);
            if (lifecycle.blocking_reason) {
              await txLogProcessEvent(tx, {
                assessment_session_db_id: existing.id,
                event_type: "attempt_state_inconsistency_detected",
                event_category: "attempt_lifecycle",
                event_source: "backend",
                payload: {
                  command: "start_or_resume",
                  canonical_status: lifecycle.canonical_status,
                  consistency_issues: lifecycle.consistency_issues,
                  lifecycle_version: lifecycle.lifecycle_version
                },
                occurred_at: now
              });
              throw new StudentAssessmentServiceError(
                lifecycle.blocking_reason === "attempt_needs_review"
                  ? "attempt_needs_review"
                  : "attempt_state_inconsistent",
                "Your instructor needs to check this attempt before you can continue. Your answers are saved.",
                409,
                {
                  session_public_id: existing.session_public_id,
                  consistency_issues: lifecycle.consistency_issues,
                  lifecycle_version: lifecycle.lifecycle_version
                }
              );
            }

            const conceptUnits = existing.current_concept_unit_db_id
              ? []
              : await validPublishedConceptUnitsForResume(tx, assessment.id);
            const fallbackConceptUnitId =
              existing.current_concept_unit_db_id ?? conceptUnits[0]?.id;

            if (!fallbackConceptUnitId) {
              throw new StudentAssessmentServiceError(
                "current_concept_unit_unavailable",
                "This attempt cannot be continued because its topic is no longer available. Please contact your instructor.",
                409,
                { session_public_id: existing.session_public_id }
              );
            }

            const resumePhase =
              existing.current_phase === "student_exited" && existing.resume_phase
                ? existing.resume_phase
                : existing.current_phase;

            const alreadyActive = existing.status === "active";
            const shouldNormalizeResumeFields =
              alreadyActive &&
              planAttemptLifecycleReconciliation(existing).action ===
                "clear_stale_resume_fields";
            const shouldUpdateSession =
              !alreadyActive ||
              existing.current_phase !== resumePhase ||
              existing.current_concept_unit_db_id !== fallbackConceptUnitId ||
              shouldNormalizeResumeFields;

            const resumed = shouldUpdateSession
              ? await tx.assessmentSession.update({
                  where: { id: existing.id },
                  data: {
                    status: "active",
                    current_phase: resumePhase,
                    resume_phase: null,
                    resume_context: Prisma.JsonNull,
                    current_concept_unit_db_id: fallbackConceptUnitId,
                    last_activity_at: now
                  },
                  select: { id: true, session_public_id: true }
                })
              : { id: existing.id, session_public_id: existing.session_public_id };

            await tx.conceptUnitSession.upsert({
              where: {
                assessment_session_db_id_concept_unit_db_id: {
                  assessment_session_db_id: resumed.id,
                  concept_unit_db_id: fallbackConceptUnitId
                }
              },
              update: {},
              create: {
                assessment_session_db_id: resumed.id,
                concept_unit_db_id: fallbackConceptUnitId,
                status: "initial_in_progress",
                initial_started_at: now
              }
            });

            if (!alreadyActive) {
              await txLogProcessEvent(tx, {
                assessment_session_db_id: resumed.id,
                event_type: "attempt_resume_requested",
                event_category: "attempt_lifecycle",
                event_source: "backend",
                payload: {
                  prior_status: existing.status,
                  prior_phase: existing.current_phase,
                  lifecycle_version: lifecycle.lifecycle_version,
                  operation_identity: stableHash({
                    command: "resume_attempt",
                    actor: input.student_user_db_id,
                    session_public_id: existing.session_public_id,
                    lifecycle_version: lifecycle.lifecycle_version
                  }),
                  assessment_public_id: assessment.assessment_public_id
                },
                occurred_at: now
              });
              await txLogProcessEvent(tx, {
                assessment_session_db_id: resumed.id,
                event_type: "attempt_resumed",
                event_category: "attempt_lifecycle",
                event_source: "backend",
                payload: {
                  current_phase: resumePhase,
                  operation_identity: stableHash({
                    command: "resume_attempt",
                    actor: input.student_user_db_id,
                    session_public_id: existing.session_public_id,
                    lifecycle_version: lifecycle.lifecycle_version
                  }),
                  assessment_public_id: assessment.assessment_public_id
                },
                occurred_at: now
              });
              await txLogProcessEvent(tx, {
                assessment_session_db_id: resumed.id,
                event_type: "session_resumed",
                event_category: "session",
                event_source: "backend",
                payload: {
                  current_phase: resumePhase,
                  operation_identity: stableHash({
                    command: "resume_attempt",
                    actor: input.student_user_db_id,
                    session_public_id: existing.session_public_id,
                    lifecycle_version: lifecycle.lifecycle_version
                  }),
                  assessment_public_id: assessment.assessment_public_id
                },
                occurred_at: now
              });
            } else if (shouldNormalizeResumeFields) {
              await txLogProcessEvent(tx, {
                assessment_session_db_id: resumed.id,
                event_type: "attempt_state_reconciled",
                event_category: "attempt_lifecycle",
                event_source: "backend",
                payload: {
                  command: "start_or_resume",
                  reconciliation_action: "clear_stale_resume_fields",
                  lifecycle_version: lifecycle.lifecycle_version,
                  operation_identity: stableHash({
                    command: "resume_attempt",
                    actor: input.student_user_db_id,
                    session_public_id: existing.session_public_id,
                    lifecycle_version: lifecycle.lifecycle_version
                  }),
                  assessment_public_id: assessment.assessment_public_id
                },
                occurred_at: now
              });
            } else {
              const existingRecoveryEventCount = await tx.processEvent.count({
                where: {
                  assessment_session_db_id: resumed.id,
                  event_type: "attempt_resume_recovered"
                }
              });

              if (existingRecoveryEventCount === 0) {
                await txLogProcessEvent(tx, {
                  assessment_session_db_id: resumed.id,
                  event_type: "attempt_resume_recovered",
                  event_category: "attempt_lifecycle",
                  event_source: "backend",
                  payload: {
                    recovery: "already_active",
                    current_phase: resumePhase,
                    lifecycle_version: lifecycle.lifecycle_version,
                    operation_identity: stableHash({
                      command: "resume_attempt",
                      actor: input.student_user_db_id,
                      session_public_id: existing.session_public_id,
                      lifecycle_version: lifecycle.lifecycle_version
                    }),
                    assessment_public_id: assessment.assessment_public_id
                  },
                  occurred_at: now
                });
              }
            }

            const resultingSession = await tx.assessmentSession.findUniqueOrThrow({
              where: { id: resumed.id },
              select: {
                id: true,
                session_public_id: true,
                status: true,
                current_phase: true,
                resume_phase: true,
                resume_context: true,
                completed_at: true,
                attempt_number: true,
                updated_at: true
              }
            });
            const resultingLifecycle = resolveCanonicalAttemptLifecycle(resultingSession);
            const commandType = input.new_attempt ? "start_attempt" : "resume_attempt";
            const commandResult = await createCommittedLifecycleOperation(tx, {
              command_type: commandType,
              actor_type: "student",
              target_assessment_public_id: assessment.assessment_public_id,
              target_session_public_id: existing.session_public_id,
              prior_lifecycle: lifecycle,
              resulting_lifecycle: resultingLifecycle,
              resulting_session_public_id: resultingSession.session_public_id,
              resulting_attempt_number: resultingSession.attempt_number,
              assessment_session_db_id: resultingSession.id,
              mutation_committed: shouldUpdateSession,
              already_satisfied: !shouldUpdateSession,
              recovered: true,
              canonical_destination: "session",
              safe_response_code: input.new_attempt
                ? "existing_resumable_attempt"
                : alreadyActive
                  ? "already_active"
                  : "resumed"
            });

            return {
              session_public_id: resultingSession.session_public_id,
              command_result: commandResult
            };
          }

          if (!canStartAssessmentFromCatalog({
            student_teacher_db_id: student.created_by_teacher_user_id,
            assessment_creator_db_id: assessment.created_by_user_db_id,
            assessment_public_id: assessment.assessment_public_id
          })) {
            throw new StudentAssessmentServiceError(
              "assessment_not_available",
              "This assessment is not available for new starts. Please refresh the assessment list.",
              403
            );
          }

          const family = assessmentFamily(assessment);
          await assertAttemptChanceAvailable(input.student_user_db_id, family, tx);
          const otherFamilySessions = await tx.assessmentSession.findMany({
            where: {
              user_db_id: input.student_user_db_id,
              assessment_db_id: { not: assessment.id },
              assessment: { OR: [{ assessment_public_id: family }, { revision_family_public_id: family }] }
            }
          });
          const familyResumable = findResumableAssessmentSession(otherFamilySessions);
          if (familyResumable) {
            throw new StudentAssessmentServiceError("existing_resumable_attempt",
              "You already have an attempt in progress. Resume it or end it before starting a new one.", 409,
              { existing_session_public_id: familyResumable.session_public_id });
          }

          // The item-administration tutor's readiness is not checked here: when the model is not
          // ready, item administration uses its deterministic fallback and each response records
          // it, so a model hiccup never blocks a start.

          if (assessment.status === "archived") {
            throw new StudentAssessmentServiceError(
              "assessment_archived",
              "This assessment is closed to new attempts.",
              409,
              { assessment_public_id: assessment.assessment_public_id }
            );
          }

          if (assessment.status !== "published") {
            throw new StudentAssessmentServiceError(
              "assessment_not_published",
              "This assessment is not open yet.",
              409,
              { assessment_public_id: assessment.assessment_public_id }
            );
          }

          if (
            assessment.workflow_mode === "manual_review" &&
            !getServerEnv().ALLOW_MANUAL_REVIEW_STUDENT_STARTS
          ) {
            throw new StudentAssessmentServiceError(
              "assessment_manual_review_not_available",
              "This assessment is not open for new attempts.",
              409,
              { assessment_public_id: assessment.assessment_public_id }
            );
          }

          if (
            assessment.release_at &&
            assessment.close_at &&
            assessment.close_at <= assessment.release_at
          ) {
            throw new StudentAssessmentServiceError(
              "invalid_assessment_availability_window",
              "This assessment's dates are not set up correctly. Please let your instructor know.",
              409,
              { assessment_public_id: assessment.assessment_public_id }
            );
          }

          const hasValidContent = await assessmentHasValidPublishedContent(tx, assessment.id);
          const computedAvailability = computeAssessmentAvailability({
            assessment,
            has_valid_content: hasValidContent,
            now
          });

          if (computedAvailability.availability_state === "not_released") {
            throw new StudentAssessmentServiceError(
              "assessment_not_released",
              "This assessment is not open yet.",
              409,
              {
                assessment_public_id: assessment.assessment_public_id,
                release_at_course_time: computedAvailability.release_at_course_time,
                course_timezone: computedAvailability.course_timezone
              }
            );
          }

          if (computedAvailability.availability_state === "closed_to_new_starts") {
            throw new StudentAssessmentServiceError(
              "assessment_closed_to_new_starts",
              "This assessment is closed to new attempts.",
              409,
              {
                assessment_public_id: assessment.assessment_public_id,
                close_at_course_time: computedAvailability.close_at_course_time,
                course_timezone: computedAvailability.course_timezone
              }
            );
          }

          if (!computedAvailability.can_start_new_session) {
            throw new StudentAssessmentServiceError(
              "assessment_not_available",
              "Assessment is not available for new starts.",
              409,
              {
                assessment_public_id: assessment.assessment_public_id,
                availability_state: computedAvailability.availability_state
              }
            );
          }

          const conceptUnits = await validPublishedConceptUnits(tx, assessment.id);
          const firstConceptUnit = conceptUnits[0];
          const previousChance = await tx.assessmentAttemptChance.findFirst({
            where: { student_db_id: input.student_user_db_id, assessment_public_id: assessment.assessment_public_id },
            orderBy: { attempt_number: "desc" }, select: { attempt_number: true }
          });
          const nextAttemptNumber = Math.max(DEFAULT_ATTEMPT_NUMBER - 1,
            previousChance?.attempt_number ?? 0, ...sessions.map((entry) => entry.attempt_number)) + 1;

          const session = await tx.assessmentSession.create({
            data: {
              session_public_id: generatePublicId("session"),
              user_db_id: input.student_user_db_id,
              assessment_db_id: assessment.id,
              attempt_number: nextAttemptNumber,
              status: "active",
              current_phase: "concept_unit_intro",
              workflow_mode_snapshot: assessment.workflow_mode,
              response_collection_mode_snapshot: assessment.response_collection_mode,
              current_concept_unit_db_id: firstConceptUnit.id,
              started_at: now,
              last_activity_at: now
            },
            select: {
              id: true,
              session_public_id: true,
              status: true,
              current_phase: true,
              resume_phase: true,
              resume_context: true,
              completed_at: true,
              attempt_number: true,
              updated_at: true
            }
          });

          await tx.assessmentAttemptChance.create({ data: {
            session_public_id: session.session_public_id,
            student_db_id: input.student_user_db_id,
            assessment_public_id: assessment.assessment_public_id,
            assessment_family_public_id: family,
            attempt_number: nextAttemptNumber,
            policy_version: ASSESSMENT_ATTEMPT_POLICY_VERSION,
            used_at: now
          } });

          await tx.conceptUnitSession.create({
            data: {
              assessment_session_db_id: session.id,
              concept_unit_db_id: firstConceptUnit.id,
              status: "initial_in_progress",
              initial_started_at: now
            }
          });

          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "attempt_start_requested",
            event_category: "attempt_lifecycle",
            event_source: "backend",
            payload: {
              assessment_public_id: assessment.assessment_public_id,
              attempt_policy_version: ASSESSMENT_ATTEMPT_POLICY_VERSION,
              operation_identity: stableHash({
                command: "start_attempt",
                actor: input.student_user_db_id,
                assessment_public_id: assessment.assessment_public_id,
                session_public_id: session.session_public_id
              })
            },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "attempt_started",
            event_category: "attempt_lifecycle",
            event_source: "backend",
            payload: {
              attempt_number: nextAttemptNumber,
              assessment_public_id: assessment.assessment_public_id,
              attempt_policy_version: ASSESSMENT_ATTEMPT_POLICY_VERSION,
              operation_identity: stableHash({
                command: "start_attempt",
                actor: input.student_user_db_id,
                assessment_public_id: assessment.assessment_public_id,
                session_public_id: session.session_public_id
              })
            },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "session_started",
            event_category: "session",
            event_source: "backend",
            // R1: the rules version and build that collected this attempt.
            payload: {
              phase: "session_started",
              assessment_public_id: assessment.assessment_public_id,
              data_collection_rules_version: DATA_COLLECTION_RULES_VERSION,
              ...attemptBuildIdentity()
            },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "phase_entered",
            event_category: "phase",
            event_source: "backend",
            payload: { phase: "session_started" },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "phase_exited",
            event_category: "phase",
            event_source: "backend",
            payload: { phase: "session_started" },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "transition_validated",
            event_category: "phase",
            event_source: "backend",
            payload: {
              from_phase: "session_started",
              to_phase: "concept_unit_intro",
              validation_reason: "Transition is allowed by the deterministic phase map."
            },
            occurred_at: now
          });
          await txLogProcessEvent(tx, {
            assessment_session_db_id: session.id,
            event_type: "phase_entered",
            event_category: "phase",
            event_source: "backend",
            payload: { phase: "concept_unit_intro" },
            occurred_at: now
          });

          const commandResult = await createCommittedLifecycleOperation(tx, {
            command_type: "start_attempt",
            actor_type: "student",
            target_assessment_public_id: assessment.assessment_public_id,
            target_session_public_id: session.session_public_id,
            prior_lifecycle: null,
            resulting_lifecycle: resolveCanonicalAttemptLifecycle(session),
            resulting_session_public_id: session.session_public_id,
            resulting_attempt_number: session.attempt_number,
            assessment_session_db_id: session.id,
            mutation_committed: true,
            already_satisfied: false,
            recovered: false,
            canonical_destination: "session",
            safe_response_code: "created"
          });

          return {
            session_public_id: session.session_public_id,
            command_result: commandResult
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );

      return buildStudentStateForCommittedLifecycleCommand({
        student_user_db_id: input.student_user_db_id,
        session_public_id: result.session_public_id,
        command_result: result.command_result,
        post_commit_stage: "session_presenter_construction",
        allow_presenter_recovery: input.allow_post_commit_presenter_recovery
      });
    } catch (error) {
      lastError = error;

      if (isUniqueOrSerializationConflict(error)) {
        continue;
      }

      throw error;
    }
  }

  if (isUniqueOrSerializationConflict(lastError)) {
    const sessions = await prisma.assessmentSession.findMany({
      where: {
        user_db_id: input.student_user_db_id,
        assessment: { assessment_public_id: input.assessment_public_id }
      },
      select: {
        id: true,
        session_public_id: true,
        status: true,
        current_phase: true,
        resume_phase: true,
        resume_context: true,
        completed_at: true,
        attempt_number: true,
        created_at: true,
        updated_at: true
      },
      orderBy: [{ attempt_number: "desc" }, { created_at: "desc" }]
    });
    const existing = findResumableAssessmentSession(sessions);

    if (existing) {
      const lifecycle = resolveCanonicalAttemptLifecycle(existing);
      const commandResult = await prisma.$transaction(async (tx) => {
        await txLogProcessEvent(tx, {
          assessment_session_db_id: existing.id,
          event_type: "attempt_start_recovered",
          event_category: "attempt_lifecycle",
          event_source: "backend",
          payload: {
            assessment_public_id: input.assessment_public_id,
            recovery: "existing_resumable_attempt",
            lifecycle_version: lifecycle.lifecycle_version
          },
          occurred_at: new Date()
        });

        return createCommittedLifecycleOperation(tx, {
          command_type: "start_attempt",
          actor_type: "student",
          target_assessment_public_id: input.assessment_public_id,
          target_session_public_id: existing.session_public_id,
          prior_lifecycle: lifecycle,
          resulting_lifecycle: lifecycle,
          resulting_session_public_id: existing.session_public_id,
          resulting_attempt_number: existing.attempt_number,
          assessment_session_db_id: existing.id,
          mutation_committed: false,
          already_satisfied: true,
          recovered: true,
          canonical_destination: "session",
          safe_response_code: "existing_resumable_attempt"
        });
      });

      return buildStudentStateForCommittedLifecycleCommand({
        student_user_db_id: input.student_user_db_id,
        session_public_id: existing.session_public_id,
        command_result: commandResult,
        post_commit_stage: "session_presenter_construction_after_conflict_recovery",
        allow_presenter_recovery: input.allow_post_commit_presenter_recovery
      });
    }

    throw new StudentAssessmentServiceError(
      "session_start_conflict",
      "We could not open the assessment. Refresh the page and try again.",
      409,
      {
        assessment_public_id: input.assessment_public_id,
        recovery: "refresh_assessment_list"
      }
    );
  }

  throw lastError;
}

function conversationPayloadSource(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const source = (value as Record<string, unknown>).source;
  return typeof source === "string" ? source : null;
}

function conversationPayloadMessageType(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const type = (value as Record<string, unknown>).message_type;
  return typeof type === "string" ? type : null;
}

function conversationPayloadPromptType(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const type = (value as Record<string, unknown>).prompt_type;
  return typeof type === "string" ? type : null;
}

function conversationPromptRequiresStudentResponse(value: unknown) {
  const messageType = conversationPayloadMessageType(value);
  return (
    messageType === "revision_prompt" ||
    messageType === "scaffold_prompt" ||
    messageType === "clarification_prompt"
  );
}

async function getChatNativeRoundState(followupRoundDbId: string) {
  const turns = await prisma.conversationTurn.findMany({
    where: { followup_round_db_id: followupRoundDbId },
    select: {
      actor_type: true,
      structured_payload: true,
      created_at: true
    },
    orderBy: [{ sequence_index: "asc" }]
  });
  const promptTurns = turns.filter(
    (turn) =>
      turn.actor_type === "agent" &&
      conversationPayloadSource(turn.structured_payload) === "chat_native_targeted_feedback" &&
      conversationPromptRequiresStudentResponse(turn.structured_payload)
  );
  const responseTurns = turns.filter(
    (turn) =>
      turn.actor_type === "student" &&
      (conversationPayloadSource(turn.structured_payload) === "chat_native_revision" ||
        conversationPayloadSource(turn.structured_payload) === "chat_native_formative_activity_response")
  );
  const latestPromptAt = promptTurns.at(-1)?.created_at.getTime() ?? null;
  const latestResponseAt = responseTurns.at(-1)?.created_at.getTime() ?? null;
  const pendingPromptResponse =
    latestPromptAt !== null && (latestResponseAt === null || latestResponseAt < latestPromptAt);

  return {
    has_activity_response: turns.some(
      (turn) =>
        turn.actor_type === "student" &&
        conversationPayloadSource(turn.structured_payload) === "chat_native_formative_activity_response"
    ),
    has_revision_prompt: pendingPromptResponse,
    has_revision_response: turns.some(
      (turn) =>
        turn.actor_type === "student" &&
        conversationPayloadSource(turn.structured_payload) === "chat_native_revision"
    )
  };
}

export async function getStudentSessionState(input: {
  student_user_db_id: string;
  session_public_id: string;
  execution_mode?: FormativeExecutionMode;
}) {
  await assertActiveStudentAccount(input.student_user_db_id);
  const session = await prisma.assessmentSession.findFirst({
    where: {
      session_public_id: input.session_public_id,
      user_db_id: input.student_user_db_id
    },
    include: {
      assessment: {
        select: {
          id: true,
          assessment_public_id: true,
          title: true,
          description: true
        }
      },
      current_concept_unit: {
        include: {
          items: {
            where: {
              status: "published",
              included_in_published_set: true
            },
            orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
            include: {
              media_assets: {
                where: { active: true },
                orderBy: [{ order_index: "asc" }, { created_at: "asc" }]
              }
            }
          }
        }
      }
    }
  });

  if (!session) {
    throw new StudentAssessmentServiceError(
      "session_not_owned",
      "We could not find this attempt. Go back to your assessments and open it again.",
      403
    );
  }

  const publishedConceptUnits = await prisma.conceptUnit.findMany({
    where: {
      assessment_db_id: session.assessment_db_id,
      status: "published"
    },
    orderBy: [{ order_index: "asc" }, { created_at: "asc" }],
    select: {
      id: true,
      concept_unit_public_id: true,
      title: true,
      learning_objective: true,
      order_index: true
    }
  });
  const currentConceptUnit = session.current_concept_unit;
  const conceptUnitSession = currentConceptUnit
    ? await prisma.conceptUnitSession.findUnique({
        where: {
          assessment_session_db_id_concept_unit_db_id: {
            assessment_session_db_id: session.id,
            concept_unit_db_id: currentConceptUnit.id
          }
        },
        include: {
          item_responses: true
        }
      })
    : null;
  const responsesByItemId = new Map(
    (conceptUnitSession?.item_responses ?? []).map((response) => [response.item_db_id, response])
  );
  const items = currentConceptUnit?.items ?? [];
  const effectivePhase =
    session.current_phase === "student_exited" && session.resume_phase
      ? session.resume_phase
      : session.current_phase;
  const transferCandidate =
    currentConceptUnit && conceptUnitSession && effectivePhase === "followup_stopped"
      ? await findTransferItemForConceptUnit(currentConceptUnit.id)
      : null;
  const transferStarted =
    transferCandidate && conceptUnitSession
      ? await transferItemWasPresented({
          assessment_session_db_id: session.id,
          concept_unit_session_db_id: conceptUnitSession.id,
          item_db_id: transferCandidate.id
        })
      : false;
  const transferItem = transferStarted ? transferCandidate : null;
  const activeItems = transferItem ? [transferItem] : items;
  const completedInitialItemCount = items.filter((item) =>
    Boolean(responsesByItemId.get(item.id)?.item_submitted_at)
  ).length;
  const completedItemCount = activeItems.filter((item) =>
    Boolean(responsesByItemId.get(item.id)?.item_submitted_at)
  ).length;
  const firstMissingRepairItem = activeItems.find((item) => {
    const response = responsesByItemId.get(item.id);
    return response?.missing_evidence_repair_offered && !response.item_submitted_at;
  });
  const firstIncompleteItem = activeItems.find((item) => {
    const response = responsesByItemId.get(item.id);
    return !response?.item_submitted_at;
  });
  const currentItem = transferItem
    ? firstIncompleteItem ?? transferItem
    : effectivePhase === "missing_evidence_repair"
      ? firstMissingRepairItem ?? firstIncompleteItem ?? null
      : firstIncompleteItem ?? null;
  const currentResponse = currentItem ? responsesByItemId.get(currentItem.id) ?? null : null;
  const currentInitialItemMeta = transferItem ? null : initialItemMeta(currentItem, items);
  const missingEvidence = responseMissingFields(currentResponse);
  const temptingOptionEvidence =
    currentItem && conceptUnitSession
      ? await getLatestTemptingOptionEvidence({
          concept_unit_session_db_id: conceptUnitSession.id,
          item_db_id: currentItem.id
        })
      : null;
  let assessmentState: ChatNativeAssessmentState = "SESSION_START";
  let nextStep: InitialAdministrationStep = "concept_unit_intro";
  const automaticJobs =
    session.workflow_mode_snapshot === "automatic"
      ? await prisma.workflowJob.findMany({
          where: { assessment_session_db_id: session.id },
          select: {
            status: true,
            job_type: true
          }
        })
      : [];
  const automaticWorkflowFailed =
    session.workflow_mode_snapshot === "automatic" &&
    (Boolean(session.automation_exception_reason) ||
      automaticJobs.some((job) => job.status === "failed"));
  const automaticAgentIntegrationReady =
    session.workflow_mode_snapshot === "automatic"
      ? await cachedAutomaticAgentIntegrationReady()
      : false;
  const phaseFiveFormativeRound =
    conceptUnitSession && ["planning_completed", "followup_active", "followup_stopped"].includes(effectivePhase)
      ? await prisma.followupRound.findFirst({
          where: {
            concept_unit_session_db_id: conceptUnitSession.id,
            status: { in: ["active", "completed", "stopped"] }
          },
          orderBy: [{ round_index: "desc" }],
          select: {
            id: true,
            round_index: true,
            status: true,
            started_at: true,
            completed_at: true
          }
        })
      : null;
  const phaseSixRoundState = phaseFiveFormativeRound
    ? await getChatNativeRoundState(phaseFiveFormativeRound.id)
    : null;

  if (resolveCanonicalAttemptLifecycle(session).terminal) {
    assessmentState = "SESSION_COMPLETE";
    nextStep = "session_completed";
  } else if (effectivePhase === "followup_stopped" && transferItem && currentItem) {
    if (currentResponse?.item_submitted_at) {
      assessmentState = "SESSION_COMPLETE";
      nextStep = "session_completed";
    } else if (!currentResponse || !currentResponse.selected_option) {
      assessmentState = "TRANSFER_ITEM";
      nextStep = "transfer_item";
    } else if (
      !currentResponse.skipped_reasoning &&
      (!currentResponse.reasoning_text || currentResponse.reasoning_text.trim().length === 0)
    ) {
      assessmentState = "AWAIT_REASON";
      nextStep = "request_reasoning";
    } else if (!currentResponse.skipped_confidence && !currentResponse.confidence_rating) {
      assessmentState = "AWAIT_CONFIDENCE";
      nextStep = "request_confidence";
    } else if (!temptingOptionEvidence) {
      assessmentState = "AWAIT_TEMPTING_OPTION";
      nextStep = "request_tempting_option";
    } else if (
      !temptingOptionEvidence.no_tempting_option &&
      temptingOptionEvidence.tempting_option &&
      !temptingOptionEvidence.tempting_option_reason
    ) {
      assessmentState = "AWAIT_TEMPTING_REASON";
      nextStep = "request_tempting_reason";
    } else {
      assessmentState = "ITEM_COMPLETE";
      nextStep = "item_complete";
    }
  } else if (
    phaseFiveFormativeRound?.status === "active" &&
    phaseSixRoundState?.has_revision_prompt &&
    !phaseSixRoundState.has_revision_response
  ) {
    assessmentState = "REVISION";
    nextStep = "revision_requested";
  } else if (effectivePhase === "followup_active") {
    assessmentState = "FOLLOWUP_RESPONSE";
    nextStep = "followup_active";
  } else if (
    effectivePhase === "followup_profile_update_pending" ||
    effectivePhase === "followup_planning_update_pending"
  ) {
    assessmentState = "TARGETED_FEEDBACK";
    nextStep = "followup_updating";
  } else if (effectivePhase === "followup_stopped") {
    assessmentState = "NEXT_CHOICE";
    nextStep = "followup_stopped";
  } else if (automaticWorkflowFailed) {
    assessmentState = "PACKAGE_ANALYSIS";
    nextStep = "automatic_workflow_failed";
  } else if (
    automaticAgentIntegrationReady &&
    (effectivePhase === "profiling_pending" || effectivePhase === "initial_concept_unit_completed")
  ) {
    assessmentState = "PACKAGE_ANALYSIS";
    nextStep = "automatic_profiling_pending";
  } else if (
    automaticAgentIntegrationReady &&
    (effectivePhase === "profiling_completed" || effectivePhase === "planning_pending")
  ) {
    assessmentState = "PACKAGE_ANALYSIS";
    nextStep = "automatic_planning_pending";
  } else if (effectivePhase === "planning_completed" && phaseFiveFormativeRound?.status === "active") {
    assessmentState = "FORMATIVE_ACTIVITY";
    nextStep = "formative_activity";
  } else if (effectivePhase === "planning_completed" && phaseFiveFormativeRound?.status === "completed") {
    assessmentState = "FOLLOWUP_RESPONSE";
    nextStep = "formative_response_saved";
  } else if (
    automaticAgentIntegrationReady &&
    effectivePhase === "planning_completed"
  ) {
    assessmentState = "FORMATIVE_ACTIVITY";
    nextStep = "automatic_followup_opening_pending";
  } else if (
    effectivePhase === "profiling_pending" ||
    effectivePhase === "initial_concept_unit_completed" ||
    conceptUnitSession?.initial_completed_at
  ) {
    assessmentState = "PACKAGE_ANALYSIS";
    nextStep = "awaiting_profiling";
  } else if (effectivePhase === "concept_unit_intro" || !conceptUnitSession) {
    assessmentState = "SESSION_START";
    nextStep = "concept_unit_intro";
  } else if (effectivePhase === "missing_evidence_repair") {
    assessmentState = missingEvidence.includes("answer")
      ? "AWAIT_ANSWER"
      : missingEvidence.includes("reasoning")
        ? "AWAIT_REASON"
        : missingEvidence.includes("confidence")
          ? "AWAIT_CONFIDENCE"
          : "ITEM_COMPLETE";
    nextStep = "missing_evidence_repair";
  } else if (!currentItem && completedItemCount === items.length && items.length > 0) {
    assessmentState = "PACKAGE_REVIEW";
    nextStep = "package_review";
  } else if (!currentResponse || !currentResponse.selected_option) {
    assessmentState = "AWAIT_ANSWER";
    nextStep = "present_item";
  } else if (
    !currentResponse.skipped_reasoning &&
    (!currentResponse.reasoning_text || currentResponse.reasoning_text.trim().length === 0)
  ) {
    assessmentState = "AWAIT_REASON";
    nextStep = "request_reasoning";
  } else if (!currentResponse.skipped_confidence && !currentResponse.confidence_rating) {
    assessmentState = "AWAIT_CONFIDENCE";
    nextStep = "request_confidence";
  } else if (!temptingOptionEvidence) {
    assessmentState = "AWAIT_TEMPTING_OPTION";
    nextStep = "request_tempting_option";
  } else if (
    !temptingOptionEvidence.no_tempting_option &&
    temptingOptionEvidence.tempting_option &&
    !temptingOptionEvidence.tempting_option_reason
  ) {
    assessmentState = "AWAIT_TEMPTING_REASON";
    nextStep = "request_tempting_reason";
  } else {
    assessmentState = "ITEM_COMPLETE";
    nextStep = "item_complete";
  }

  const conceptUnitIndex = currentConceptUnit
    ? publishedConceptUnits.findIndex((unit) => unit.id === currentConceptUnit.id)
    : -1;
  const activeOrLatestFollowupRound =
    conceptUnitSession &&
    ([
      "planning_completed",
      "followup_active",
      "followup_profile_update_pending",
      "followup_planning_update_pending",
      "followup_stopped"
    ].includes(effectivePhase) ||
      nextStep === "formative_activity" ||
      nextStep === "formative_response_saved")
      ? await prisma.followupRound.findFirst({
          where: {
            concept_unit_session_db_id: conceptUnitSession.id,
            status:
              effectivePhase === "followup_stopped"
                ? "stopped"
                : effectivePhase === "planning_completed"
                  ? { in: ["active", "completed"] }
                  : "active"
          },
          orderBy: [{ round_index: "desc" }],
          select: {
            round_index: true,
            status: true,
            started_at: true,
            completed_at: true
          }
        })
      : null;
  const followupConfig = getFollowupContextConfig();
  const progression = await getStudentProgressionStateBySessionDbId({
    assessment_session_db_id: session.id,
    concept_unit_session_db_id: conceptUnitSession?.id ?? null,
    current_phase: effectivePhase,
    assessment_db_id: session.assessment_db_id,
    current_concept_unit_db_id: currentConceptUnit?.id ?? null
  });
  const studentProfiles = conceptUnitSession
    ? await prisma.studentProfile.findMany({
        where: { concept_unit_session_db_id: conceptUnitSession.id },
        orderBy: [{ created_at: "desc" }],
        select: {
          ability_pattern_flags: true,
          reasoning_quality_summary: true,
          confidence_alignment: true,
          evidence_sufficiency: true,
          integrated_profile_rationale: true,
          rationale: true,
          item_level_evidence: true,
          recommended_next_evidence: true,
          created_at: true
        }
      })
    : [];
  // A reinterpretation saved later for instructors (release 27) is never part of what the student sees.
  const attemptProfiles = studentProfiles.filter((profile) => !isReinterpretationProfile(profile.item_level_evidence));
  const latestStudentProfile =
    attemptProfiles.find((profile) => evidenceIntegratedProfileFromStoredProfile(profile)) ??
    attemptProfiles.find((profile) => projectStoredStudentProfileIntegration(profile)) ??
    attemptProfiles[0] ??
    null;
  const latestEvidenceIntegratedProfile = evidenceIntegratedProfileFromStoredProfile(latestStudentProfile);
  // Release CMCQ-20261024-09: once the answers are submitted, the answer key and explanations
  // are shown while feedback is prepared, not only when it is ready. revealed_at is written when
  // the package is sealed, so the display now follows it. Before the stored profile exists, the
  // review is built from the sealed package with the same function interpretation v8 stores as
  // answer_review_v2, so the student sees the same review before and after. Read only once
  // answering is over.
  const packageResultsExposed = shouldExposeLearningProfileToStudent({
    assessment_state: assessmentState,
    effective_phase: effectivePhase,
    current_item_role: transferItem ? "transfer" : currentItem ? "initial" : null
  });
  const waitingAnswerReview = packageResultsExposed && assessmentState !== "PACKAGE_REVIEW" &&
    !latestEvidenceIntegratedProfile && conceptUnitSession
    ? await answerReviewFromSealedPackage(conceptUnitSession.id)
    : null;
  const latestFormativeDecision = conceptUnitSession
    ? await prisma.formativeDecision.findFirst({
        where: { concept_unit_session_db_id: conceptUnitSession.id },
        orderBy: [{ created_at: "desc" }],
        select: {
          formative_action_plan: true
        }
      })
    : null;
  // Read once above with the same item and session; the state build writes nothing in between.
  const currentTemptingOptionEvidence = temptingOptionEvidence;
  const formativeConversation = latestStudentProfile
    ? await getStudentFormativeConversationProjection({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      })
    : null;
  if (formativeConversation && !resolveCanonicalAttemptLifecycle(session).terminal) {
    assessmentState = "FORMATIVE_ACTIVITY";
    nextStep = "formative_conversation";
  }
  const activityRuntime =
    assessmentState === "FORMATIVE_ACTIVITY" && !formativeConversation
      ? await getStudentActivityRuntimeState({
          student_user_db_id: input.student_user_db_id,
          session_public_id: input.session_public_id,
          execution_mode: input.execution_mode
        })
    : null;
  const canonicalRuntimeState =
    formativeConversation && !resolveCanonicalAttemptLifecycle(session).terminal
      ? FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE
      : assessmentState === "FORMATIVE_ACTIVITY" &&
          activityRuntime?.activity_attempt_public_id
      ? PACKAGE_COMPLETION_CANONICAL_AWAIT_STATE
      : assessmentState;
  const attemptLifecycle = resolveCanonicalAttemptLifecycle(session);
  const result = {
    preparation: await getInitialPreparationStatus(session),
    session: serializeStudentSessionSummary(session),
    session_public_id: session.session_public_id,
    session_status: session.status,
    current_phase: session.current_phase,
    effective_phase: effectivePhase,
    assessment_state: assessmentState,
    canonical_runtime_state: canonicalRuntimeState,
    attempt_lifecycle: {
      canonical_status: attemptLifecycle.canonical_status,
      canonical_runtime_state: attemptLifecycle.canonical_runtime_state,
      lifecycle_version: attemptLifecycle.lifecycle_version,
      terminal: attemptLifecycle.terminal,
      resumable: attemptLifecycle.resumable,
      can_resume: attemptLifecycle.can_resume,
      can_pause: attemptLifecycle.can_pause,
      can_end: attemptLifecycle.can_end,
      can_start_another: attemptLifecycle.can_start_another,
      blocking_reason: attemptLifecycle.blocking_reason,
      consistency_issues: attemptLifecycle.consistency_issues
    },
    assessment: serializeStudentAssessment(session.assessment),
    progress: {
      concept_unit_index: conceptUnitIndex >= 0 ? conceptUnitIndex + 1 : 0,
      concept_unit_count: publishedConceptUnits.length,
      completed_item_count: completedItemCount,
      total_item_count: activeItems.length,
      completed_initial_item_count: completedInitialItemCount,
      initial_item_count: items.length
    },
    current_concept_unit: currentConceptUnit
      ? serializeStudentConceptUnit(currentConceptUnit)
      : null,
    next_step: nextStep,
    current_item: currentItem
      ? serializeStudentSafeItem(currentItem, currentResponse, currentTemptingOptionEvidence, currentInitialItemMeta)
      : null,
    missing_evidence: nextStep === "missing_evidence_repair" ? missingEvidence : [],
    can_exit: !attemptLifecycle.terminal,
    can_resume: attemptLifecycle.can_resume,
    can_end_attempt: attemptLifecycle.can_end,
    initial_chat: {
      message_max_chars: getServerEnv().INITIAL_CHAT_MESSAGE_MAX_CHARS
    },
    followup: !formativeConversation && activeOrLatestFollowupRound
      ? {
          round_index: activeOrLatestFollowupRound.round_index,
          status: activeOrLatestFollowupRound.status,
          started_at: activeOrLatestFollowupRound.started_at?.toISOString() ?? null,
          completed_at: activeOrLatestFollowupRound.completed_at?.toISOString() ?? null,
          can_send:
            (effectivePhase === "followup_active" || nextStep === "formative_activity") &&
            activeOrLatestFollowupRound.status === "active",
          can_stop:
            effectivePhase !== "planning_completed" &&
            [
              "followup_active",
              "followup_profile_update_pending",
              "followup_planning_update_pending"
            ].includes(effectivePhase) && activeOrLatestFollowupRound.status === "active",
          can_save_exit: true,
          message_max_chars: followupConfig.message_max_chars
        }
      : null,
    formative_activity:
      !formativeConversation &&
      effectivePhase === "planning_completed" &&
      activeOrLatestFollowupRound
        ? {
            round_index: activeOrLatestFollowupRound.round_index,
            status: activeOrLatestFollowupRound.status,
            started_at: activeOrLatestFollowupRound.started_at?.toISOString() ?? null,
            completed_at: activeOrLatestFollowupRound.completed_at?.toISOString() ?? null,
            can_send:
              nextStep === "formative_activity" &&
              activeOrLatestFollowupRound.status === "active",
            message_max_chars: followupConfig.message_max_chars
          }
        : null,
    activity_runtime: activityRuntime,
    formative_conversation: formativeConversation,
    // Release 40: one question after the answers are submitted; the answer is research data only.
    ai_use_question: {
      needed: aiUseQuestionNeeded({
        answered: session.other_ai_tool_use !== null,
        terminal: attemptLifecycle.terminal,
        current_topic_submitted: Boolean(conceptUnitSession?.initial_completed_at),
        current_topic_is_last: publishedConceptUnits.length <= 1 || conceptUnitIndex === publishedConceptUnits.length - 1
      }),
      question: AI_USE_QUESTION_TEXT,
      note: AI_USE_QUESTION_NOTE
    },
    package_results: packageResultsExposed
      ? withExplanationMedia(
          latestEvidenceIntegratedProfile
            ? packageResultsForStudent(latestEvidenceIntegratedProfile)
            : waitingAnswerReview,
          items
        )
      : null,
    progression: formativeConversation ? null : progression,
    // D3 (DESIGN_ALIGNMENT_2026-10-17.md): understanding profiles inform instructors
    // only. Students receive answer review and tailored feedback, not their profile.
    learning_profile: STUDENT_LEARNING_PROFILE_VISIBLE && shouldExposeLearningProfileToStudent({
      assessment_state: assessmentState,
      effective_phase: effectivePhase,
      current_item_role: transferItem ? "transfer" : currentItem ? "initial" : null
    })
      ? studentSafeLearningProfile({
          profile: latestStudentProfile,
          decision: latestFormativeDecision
        })
      : null
  };

  assertStudentPayloadIsSafe(result);

  return result;
}

export async function startConceptUnitInitialAdministration(input: {
  student_user_db_id: string;
  session_public_id: string;
  concept_unit_public_id: string;
}) {
  const owned = await getOwnedSession(input);
  const session = await prisma.assessmentSession.findUniqueOrThrow({
    where: { id: owned.id },
    include: {
      current_concept_unit: true
    }
  });

  if (resolveCanonicalAttemptLifecycle(session).terminal || session.status !== "active") {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action", "Resume an active attempt before starting the questions.", 409
    );
  }

  if (!session.current_concept_unit) {
    throw publicConflict("No current concept unit is set for this session.");
  }

  if (session.current_concept_unit.concept_unit_public_id !== input.concept_unit_public_id) {
    throw new StudentAssessmentServiceError(
      "concept_unit_not_current",
      "The requested concept unit is not the current concept unit.",
      409
    );
  }

  if (session.current_phase === "initial_item_administration") {
    const existing = await prisma.conceptUnitSession.findUnique({ where: {
      assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id, concept_unit_db_id: session.current_concept_unit.id
      }
    } });
    if (existing?.initial_started_at) return getStudentSessionState(input);
  }

  if (session.current_concept_unit.status !== "published") {
    throw new StudentAssessmentServiceError(
      "assessment_has_no_valid_published_concept_unit",
      "The current concept unit is not published.",
      409
    );
  }

  const includedItems = await prisma.item.findMany({
    where: {
      concept_unit_db_id: session.current_concept_unit.id,
      status: "published",
      included_in_published_set: true
    },
    orderBy: [{ item_order: "asc" }, { created_at: "asc" }]
  });

  if (
    includedItems.length < INCLUDED_ITEM_RANGE.min ||
    includedItems.length > INCLUDED_ITEM_RANGE.max
  ) {
    throw new StudentAssessmentServiceError(
      "assessment_has_no_valid_published_concept_unit",
      "The current concept unit does not have a valid included item count.",
      409
    );
  }

  if (
    session.current_phase !== "concept_unit_intro" &&
    session.current_phase !== "session_started" &&
    session.current_phase !== "initial_item_administration"
  ) {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action",
      "Concept unit initial administration cannot start from the current phase.",
      409,
      { current_phase: session.current_phase }
    );
  }

  const now = new Date();
  const conceptUnitSession = await prisma.conceptUnitSession.upsert({
    where: {
      assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id,
        concept_unit_db_id: session.current_concept_unit.id
      }
    },
    update: {
      status: "initial_in_progress",
      initial_started_at: now
    },
    create: {
      assessment_session_db_id: session.id,
      concept_unit_db_id: session.current_concept_unit.id,
      status: "initial_in_progress",
      initial_started_at: now
    }
  });

  if (session.current_phase !== "initial_item_administration") {
    await updateAssessmentSessionPhase({
      assessment_session_db_id: session.id,
      to_phase: "initial_item_administration"
    });
  } else {
    await prisma.assessmentSession.update({
      where: { id: session.id },
      data: { last_activity_at: now }
    });
  }

  await logProcessEvent({
    assessment_session_db_id: session.id,
    concept_unit_session_db_id: conceptUnitSession.id,
    item_db_id: includedItems[0]?.id,
    event_type: "item_presented",
    event_category: "initial_administration",
    event_source: "backend",
    payload: {
      item_public_id: includedItems[0]?.item_public_id,
      item_position: includedItems[0] ? 1 : null,
      initial_item_count: includedItems.length
    },
    occurred_at: now
  });
  if (includedItems[0]) {
    const firstItemMeta = { position: 1, total: includedItems.length };
    const itemPrompt = buildInitialAdminPrompt({
      kind: "answer_prompt",
      assessmentState: "AWAIT_ANSWER",
      itemPublicId: includedItems[0].item_public_id,
      itemOrder: includedItems[0].item_order,
      itemRole: "initial",
      itemPosition: firstItemMeta.position,
      initialItemTotal: firstItemMeta.total
    });
    await logInitialAgentPrompt({
      session_db_id: session.id,
      concept_unit_session_db_id: conceptUnitSession.id,
      item_db_id: includedItems[0].id,
      phase: "initial_item_administration",
      prompt_type: "item_presented",
      message_text: initialItemAgentMessage(includedItems[0], firstItemMeta),
      structured_payload: {
        item_public_id: includedItems[0].item_public_id,
        item_order: includedItems[0].item_order,
        item_position: firstItemMeta.position,
        initial_item_count: firstItemMeta.total,
        ...promptAuditPayload(itemPrompt)
      },
      occurred_at: now
    });
  }

  return getStudentSessionState(input);
}

async function getActionContext(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
}) {
  const session = await prisma.assessmentSession.findFirst({
    where: {
      session_public_id: input.session_public_id,
      user_db_id: input.student_user_db_id
    },
    include: {
      current_concept_unit: true,
      assessment: {
        select: {
          assessment_public_id: true,
          title: true,
          diagnostic_focus: true
        }
      }
    }
  });

  if (!session) {
    throw new StudentAssessmentServiceError(
      "session_not_owned",
      "We could not find this attempt. Go back to your assessments and open it again.",
      403
    );
  }

  if (session.status === "completed" || session.current_phase === "session_completed") {
    throw new StudentAssessmentServiceError(
      "assessment_already_completed",
      "This assessment attempt is already completed.",
      409
    );
  }

  if (session.status === "paused") {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action", "Resume this attempt before changing a response.", 409
    );
  }

  if (!session.current_concept_unit) {
    throw publicConflict("No current concept unit is set for this session.");
  }

  const conceptUnitSession = await prisma.conceptUnitSession.findUnique({
    where: {
      assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id,
        concept_unit_db_id: session.current_concept_unit.id
      }
    }
  });

  if (!conceptUnitSession) {
    throw new StudentAssessmentServiceError(
      "concept_unit_not_current",
      "Current concept-unit session was not found.",
      409
    );
  }

  const item = await prisma.item.findUnique({
    where: { item_public_id: input.item_public_id },
    include: {
      concept_unit: {
        select: {
          assessment_db_id: true
        }
      },
      media_assets: {
        where: { active: true },
        orderBy: [{ order_index: "asc" }, { created_at: "asc" }]
      }
    }
  });

  if (item && item.concept_unit_db_id !== session.current_concept_unit.id) {
    if (item.concept_unit.assessment_db_id === session.assessment_db_id) {
      throw new StudentAssessmentServiceError(
        "concept_no_longer_current",
        "This concept is no longer current for editing.",
        409
      );
    }
  }

  if (!item || item.concept_unit_db_id !== session.current_concept_unit.id) {
    throw new StudentAssessmentServiceError(
      "item_not_in_current_concept_unit",
      "Item is not in the current concept unit.",
      409
    );
  }

  const isTransferItem = isTransferItemCandidate(item);
  const transferPresented = isTransferItem
    ? await transferItemWasPresented({
        assessment_session_db_id: session.id,
        concept_unit_session_db_id: conceptUnitSession.id,
        item_db_id: item.id
      })
    : false;

  if (
    !isTransferItem &&
    (conceptUnitSession.initial_completed_at || conceptUnitSession.status === "initial_completed")
  ) {
    throw new StudentAssessmentServiceError(
      "initial_response_locked_after_concept_completion",
      "Initial responses are locked after concept-unit completion.",
      409
    );
  }

  if (isTransferItem) {
    if (session.current_phase !== "followup_stopped" || !transferPresented) {
      throw new StudentAssessmentServiceError(
        "invalid_phase_for_action",
        "The transfer item is not currently available.",
        409,
        { current_phase: session.current_phase }
      );
    }
  } else if (
    session.current_phase !== "initial_item_administration" &&
    session.current_phase !== "missing_evidence_repair"
  ) {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action",
      "Item responses can be changed only during initial item administration.",
      409,
      { current_phase: session.current_phase }
    );
  }

  if (!isTransferItem && (item.status !== "published" || !item.included_in_published_set)) {
    throw new StudentAssessmentServiceError(
      "item_not_included_in_published_set",
      "Item is not part of the published administration set.",
      409
    );
  }

  if (!isTransferItem) {
    const orderedItems = await prisma.item.findMany({
      where: {
        concept_unit_db_id: session.current_concept_unit.id,
        status: "published",
        included_in_published_set: true
      },
      orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
      select: { id: true }
    });
    const responses = await prisma.itemResponse.findMany({
      where: {
        concept_unit_session_db_id: conceptUnitSession.id,
        item_db_id: { in: orderedItems.map((orderedItem) => orderedItem.id) }
      },
      select: { item_db_id: true, item_submitted_at: true }
    });
    const responseByItemId = new Map(
      responses.map((response) => [response.item_db_id, response])
    );
    const existingResponse = responseByItemId.get(item.id);
    const nextIncomplete = orderedItems.find(
      (orderedItem) => !responseByItemId.get(orderedItem.id)?.item_submitted_at
    );

    if (!existingResponse && nextIncomplete?.id !== item.id) {
      throw new StudentAssessmentServiceError(
        "item_not_in_current_concept_unit",
        "The requested item is not the next allowed item.",
        409,
        { item_public_id: input.item_public_id }
      );
    }
  }

  return { session, conceptUnitSession, item, isTransferItem };
}

async function assertCurrentItemActionState(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  action: ChatNativeAssessmentAction;
}) {
  const state = await getStudentSessionState({
    student_user_db_id: input.student_user_db_id,
    session_public_id: input.session_public_id
  });

  if (state.current_item?.item_public_id !== input.item_public_id) {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action",
      "The requested item is not the current item for this assessment state.",
      409,
      {
        assessment_state: state.assessment_state,
        current_item_public_id: state.current_item?.item_public_id ?? null,
        requested_item_public_id: input.item_public_id
      }
    );
  }

  assertActionAllowedForState({
    assessment_state: state.assessment_state,
    action: input.action,
    item_public_id: input.item_public_id
  });

  return state;
}

async function getOrCreateItemResponse(input: {
  concept_unit_session_db_id: string;
  item: ItemWithMedia;
}) {
  const existing = await prisma.itemResponse.findUnique({
    where: {
      concept_unit_session_db_id_item_db_id: {
        concept_unit_session_db_id: input.concept_unit_session_db_id,
        item_db_id: input.item.id
      }
    }
  });

  if (existing) {
    return existing;
  }

  // D4 (DESIGN_ALIGNMENT_2026-10-17.md): response time starts when the item first
  // appears on the student's screen. The backend records item_presented in the
  // same response that renders the item, so its earliest occurrence is the start.
  const firstPresented = await prisma.processEvent.findFirst({
    where: {
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item.id,
      event_type: { in: ["item_presented", "transfer_item_presented"] }
    },
    orderBy: { occurred_at: "asc" },
    select: { occurred_at: true }
  });

  return prisma.itemResponse.create({
    data: {
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item.id,
      correct_option_snapshot: input.item.correct_option,
      correctness: "not_scored",
      item_started_at: firstPresented?.occurred_at ?? new Date(),
      item_version_snapshot: input.item.version,
      item_snapshot: itemSnapshot(input.item)
    }
  });
}

function itemAdministrationContext(input: {
  session: Awaited<ReturnType<typeof getActionContext>>["session"];
  item: Awaited<ReturnType<typeof getActionContext>>["item"];
  response: Pick<ItemResponse, "selected_option" | "reasoning_text" | "confidence_rating">;
  written_reasoning?: string | null;
}) {
  const conceptUnit = input.session.current_concept_unit;

  return buildAssessmentInterpretationContextForItemAdministration({
    assessment_public_id: input.session.assessment.assessment_public_id,
    assessment_title: input.session.assessment.title,
    assessment_diagnostic_focus: input.session.assessment.diagnostic_focus,
    concept_unit_public_id: conceptUnit?.concept_unit_public_id ?? null,
    concept_unit_version: conceptUnit?.version ?? null,
    concept_unit_title: conceptUnit?.title ?? null,
    concept_unit_learning_objective: conceptUnit?.learning_objective ?? null,
    concept_unit_related_description: conceptUnit?.related_concept_description ?? null,
    item_public_id: input.item.item_public_id,
    item_order: input.item.item_order,
    item_role: isTransferItemCandidate(input.item) ? "transfer" : "initial",
    item_stem: input.item.item_stem,
    options: input.item.options,
    correct_option: input.item.correct_option,
    item_version: input.item.version,
    administration_rules: input.item.administration_rules,
    distractor_rationales: input.item.distractor_rationales,
    expected_reasoning_patterns: input.item.expected_reasoning_patterns,
    possible_misconception_indicators: input.item.possible_misconception_indicators,
    llm_media_context: llmMediaContextForAssets(input.item.media_assets ?? []),
    selected_option: input.response.selected_option,
    written_reasoning: input.written_reasoning ?? input.response.reasoning_text,
    confidence: input.response.confidence_rating
  });
}

/**
 * Turns written during item administration appear in the student's chat (the item, each
 * follow-up question, the student's own actions and messages), so they are recorded as shown
 * to the student (conversation-visibility-v1). Being shown does not prove the student read them.
 * A payload that already states its visibility keeps it.
 */
function logStudentShownTurn(input: Parameters<typeof logConversationTurn>[0]) {
  const payload = input.structured_payload;
  const record =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : payload === undefined || payload === null
        ? {}
        : null;
  const statesVisibility =
    record !== null &&
    ["visibility", "visibility_status", "student_visible", "shown_to_student"].some((key) => key in record);
  return logConversationTurn({
    ...input,
    structured_payload: record && !statesVisibility ? { ...record, visibility: "student_visible" } : payload
  });
}

async function logStudentTurnAndEvent(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id: string;
  phase: AssessmentPhase;
  event_type: z.infer<typeof ProcessEventTypeSchema>;
  event_category?: string;
  message_text?: string;
  structured_payload?: unknown;
}) {
  const now = new Date();

  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: input.event_type,
    event_category: input.event_category ?? "initial_administration",
    event_source: "frontend",
    payload: input.structured_payload,
    occurred_at: now
  });
  await logStudentShownTurn({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    phase: input.phase,
    actor_type: "student",
    message_text: input.message_text,
    structured_payload: input.structured_payload,
    created_at: now
  });
}

async function logInitialAgentPrompt(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id?: string;
  phase: AssessmentPhase;
  prompt_type:
    | "item_presented"
    | "request_reasoning"
    | "request_confidence"
    | "request_tempting_option"
    | "request_tempting_reason"
    | "package_review";
  message_text: string;
  structured_payload?: Record<string, unknown>;
  event_category?: string;
  agent_name?: string;
  occurred_at?: Date;
}) {
  const now = input.occurred_at ?? new Date();
  const agentName = input.agent_name ?? INITIAL_ADMIN_AGENT_NAME;
  const payload = {
    source: agentName,
    prompt_type: input.prompt_type,
    ...(input.structured_payload ?? {})
  };

  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: "agent_message_shown",
    event_category: input.event_category ?? "initial_administration",
    event_source: "backend",
    payload,
    occurred_at: now
  });
  await logStudentShownTurn({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    phase: input.phase,
    actor_type: "agent",
    agent_name: agentName,
    message_text: input.message_text,
    structured_payload: payload,
    created_at: now
  });
}

async function logResponseQualityResult(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id?: string;
  phase: AssessmentPhase;
  stage: ResponseQualityStage;
  result: ResponseQualityResult;
  text_length: number;
  selected_option?: string | null;
  event_category: string;
  agent_name?: string;
  student_facing_message_override?: string;
  force_rejected?: boolean;
  tutor_result?: ItemAdministrationTutorResult;
}) {
  const now = new Date();
  const payload = {
    stage: input.stage,
    item_context: input.event_category,
    selected_option: input.selected_option ?? null,
    text_length: input.text_length,
    item_administration_tutor: input.tutor_result
      ? {
          tutor_version: input.tutor_result.tutor_version,
          message_classification: input.tutor_result.message_classification,
          response_quality: input.tutor_result.response_quality,
          should_advance: input.tutor_result.should_advance,
          next_expected_action: input.tutor_result.next_expected_action,
          deferred_concern_summary: input.tutor_result.deferred_concern_summary,
          safety_validated: input.tutor_result.safety_validated,
          agent_call_id: input.tutor_result.agent_call_id ?? null,
          live_status: input.tutor_result.live_status,
          item_admin_tutor_source: input.tutor_result.item_admin_tutor_source,
          tutor_mode: input.tutor_result.tutor_mode,
          provider: input.tutor_result.provider,
          model_name: input.tutor_result.model_name,
          validation_status: input.tutor_result.validation_status,
          fallback_reason: input.tutor_result.fallback_reason,
          detected_response_language: input.tutor_result.detected_response_language,
          ...itemAdministrationCollectionAuditFields(input.tutor_result)
        }
      : undefined,
    ...responseQualityAuditPayload(input.result)
  };

  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: "response_quality_checked",
    event_category: "response_quality",
    event_source: input.result.source === "llm" ? "agent" : "backend",
    payload,
    occurred_at: now
  });

  if (responseQualityIsInsufficientKnowledge(input.result)) {
    await logProcessEvent({
      assessment_session_db_id: input.session_db_id,
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      event_type: "insufficient_knowledge_marked",
      event_category: "response_quality",
      event_source: "backend",
      payload,
      occurred_at: now
    });
  }

  if (!input.force_rejected && responseQualityAllowsAdvance(input.result.output)) {
    return;
  }

  if (
    input.tutor_result?.item_admin_tutor_source === "configuration_blocked" ||
    input.tutor_result?.item_admin_tutor_source === "safe_block_after_live_failure"
  ) {
    await logProcessEvent({
      assessment_session_db_id: input.session_db_id,
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      event_type: "llm_runtime_blocked",
      event_category: "response_quality",
      event_source: "backend",
      payload,
      occurred_at: now
    });
  }

  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: "response_quality_rejected",
    event_category: "response_quality",
    event_source: "backend",
    payload,
    occurred_at: now
  });

  const quality = input.result.output.response_quality;
  const extraEvent =
    quality === "content_question" || quality === "answer_request"
      ? "content_question_deferred"
      : quality === "clarification_question"
        ? "clarification_answered"
        : quality === "edit_request"
          ? "edit_request_detected"
          : null;

  if (extraEvent) {
    await logProcessEvent({
      assessment_session_db_id: input.session_db_id,
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      event_type: extraEvent,
      event_category: "response_quality",
      event_source: "backend",
      payload,
      occurred_at: now
    });
  }

  await logStudentShownTurn({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    phase: input.phase,
    actor_type: "agent",
    agent_name: input.agent_name ?? INITIAL_ADMIN_AGENT_NAME,
    message_text:
      input.student_facing_message_override ??
      input.tutor_result?.student_facing_message ??
      input.result.output.student_facing_message,
    structured_payload: {
      source: "response_quality_gate",
      message_type: "repair_prompt",
      stage: input.stage,
      repeated_invalid_response: Boolean(input.student_facing_message_override),
      item_administration_tutor: input.tutor_result
        ? {
            tutor_version: input.tutor_result.tutor_version,
            message_classification: input.tutor_result.message_classification,
            response_quality: input.tutor_result.response_quality,
            next_expected_action: input.tutor_result.next_expected_action,
            deferred_concern_summary: input.tutor_result.deferred_concern_summary,
            agent_call_id: input.tutor_result.agent_call_id ?? null,
            live_status: input.tutor_result.live_status,
            item_admin_tutor_source: input.tutor_result.item_admin_tutor_source,
            tutor_mode: input.tutor_result.tutor_mode,
            provider: input.tutor_result.provider,
            model_name: input.tutor_result.model_name,
            validation_status: input.tutor_result.validation_status,
            fallback_reason: input.tutor_result.fallback_reason,
            detected_response_language: input.tutor_result.detected_response_language,
            ...itemAdministrationCollectionAuditFields(input.tutor_result)
          }
        : undefined
    },
    created_at: now
  });
}

async function countPriorRejectedOpenTextAttempts(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id?: string;
  stage: ResponseQualityStage;
}) {
  const events = await prisma.processEvent.findMany({
    where: {
      assessment_session_db_id: input.session_db_id,
      concept_unit_session_db_id: input.concept_unit_session_db_id,
      item_db_id: input.item_db_id,
      event_type: "response_quality_rejected",
      event_category: "response_quality",
      payload: { path: ["stage"], equals: input.stage }
    },
    select: { payload: true }
  });

  const stageEvents = events.filter((event) => recordValue(event.payload).stage === input.stage);
  return {
    rejected_count: stageEvents.length,
    neutral_clarification_count: stageEvents.filter(event => {
      const tutor = recordValue(recordValue(event.payload).item_administration_tutor);
      return ["incomplete", "continuation", "affective_expression"].includes(String(tutor.message_classification)) &&
        !["configuration_blocked", "safe_block_after_live_failure"].includes(String(tutor.item_admin_tutor_source));
    }).length
  };
}

async function logRepeatedInvalidResponse(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id?: string;
  stage: ResponseQualityStage;
  attempt_count: number;
}) {
  await logProcessEvent({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    event_type: "repeated_invalid_response",
    event_category: "response_quality",
    event_source: "backend",
    payload: {
      stage: input.stage,
      attempt_count: input.attempt_count
    }
  });
}

async function logRejectedStudentText(input: {
  session_db_id: string;
  concept_unit_session_db_id: string;
  item_db_id?: string;
  followup_round_db_id?: string;
  phase: AssessmentPhase;
  message_text: string;
  source: string;
  client_id?: string;
  response_quality?: string;
  message_classification?: string;
  deferred_concern_summary?: string | null;
  tutor_version?: string;
  item_admin_agent_call_id?: string;
  item_admin_live_status?: string;
  item_admin_tutor_source?: string;
  item_admin_tutor_mode?: string;
  item_admin_provider?: string;
  item_admin_model_name?: string | null;
  item_admin_validation_status?: string;
  item_admin_fallback_reason?: string | null;
  detected_response_language?: string;
  item_admin_collection?: Record<string, unknown>;
}) {
  await logStudentShownTurn({
    assessment_session_db_id: input.session_db_id,
    concept_unit_session_db_id: input.concept_unit_session_db_id,
    item_db_id: input.item_db_id,
    followup_round_db_id: input.followup_round_db_id,
    phase: input.phase,
    actor_type: "student",
    message_text: input.message_text,
    structured_payload: {
      source: input.source,
      client_message_id: input.client_id,
      validation_status: "response_quality_rejected",
      response_quality: input.response_quality ?? null,
      message_classification: input.message_classification ?? null,
      deferred_concern_summary: input.deferred_concern_summary ?? null,
      item_administration_tutor_version: input.tutor_version ?? null,
      item_admin_agent_call_id: input.item_admin_agent_call_id ?? null,
      item_admin_live_status: input.item_admin_live_status ?? null,
      item_admin_tutor_source: input.item_admin_tutor_source ?? null,
      item_admin_tutor_mode: input.item_admin_tutor_mode ?? null,
      item_admin_provider: input.item_admin_provider ?? null,
      item_admin_model_name: input.item_admin_model_name ?? null,
      item_admin_validation_status: input.item_admin_validation_status ?? null,
      item_admin_fallback_reason: input.item_admin_fallback_reason ?? null,
      detected_response_language: input.detected_response_language ?? null,
      ...input.item_admin_collection
    }
  });
}

export async function recordSelectedOption(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
}) {
  const data = optionActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "option",
    request_payload: data,
    run: async () => {
      await assertCurrentItemActionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        item_public_id: input.item_public_id,
        action: "record_answer"
      });
      const labels = answerOptionLabels(context.item);

      if (!labels.includes(data.selected_option)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "That option is not available for this question.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      const response = await getOrCreateItemResponse({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item: context.item
      });
      const selectedChanged =
        response.selected_option !== null && response.selected_option !== data.selected_option;

      await prisma.itemResponse.update({
        where: { id: response.id },
        data: {
          selected_option: data.selected_option,
          correctness: correctnessFor(data.selected_option, response.correct_option_snapshot),
          skipped_item: false,
          revision_count: selectedChanged ? { increment: 1 } : undefined
        }
      });
      await prisma.assessmentSession.update({
        where: { id: context.session.id },
        data: { last_activity_at: new Date() }
      });
      await logStudentTurnAndEvent({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        event_type: context.isTransferItem ? "transfer_answer_selected" : "option_selected",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        structured_payload: {
          source: context.isTransferItem ? "transfer_answer" : "initial_answer",
          item_public_id: context.item.item_public_id,
          selected_option: data.selected_option,
          revised: selectedChanged,
          item_context: context.isTransferItem ? "transfer" : "initial"
        }
      });
      if (data.selected_option === IDK_OPTION_LABEL) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "idk_selected",
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            selected_option: data.selected_option,
            item_context: context.isTransferItem ? "transfer" : "initial",
            interpretation: "explicit_uncertainty"
          }
        });
      }
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "option_clicked",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "frontend",
        payload: {
          item_public_id: context.item.item_public_id,
          selected_option: data.selected_option,
          revised: selectedChanged,
          item_context: context.isTransferItem ? "transfer" : "initial"
        }
      });
      if (selectedChanged) {
        await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "answer_changed",
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            selected_option: data.selected_option,
            item_context: context.isTransferItem ? "transfer" : "initial"
          }
        });
      }
      const reasoningPrompt = buildInitialAdminPrompt({
        kind: "reasoning_prompt",
        assessmentState: "AWAIT_REASON",
        itemPublicId: context.item.item_public_id,
        itemOrder: context.item.item_order,
        itemRole: context.isTransferItem ? "transfer" : "initial",
        selectedOption: data.selected_option
      });
      await logInitialAgentPrompt({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        prompt_type: "request_reasoning",
        message_text: reasoningPrompt.prompt_text,
        structured_payload: {
          item_public_id: context.item.item_public_id,
          selected_option: data.selected_option,
          item_context: context.isTransferItem ? "transfer" : "initial",
          ...promptAuditPayload(reasoningPrompt)
        },
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME
      });

      return {
        action_status: "saved",
        state: await getStudentSessionState({
          student_user_db_id: input.student_user_db_id,
          session_public_id: input.session_public_id
        })
      };
    }
  });
}

export async function recordReasoning(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
  execution_mode?: FormativeExecutionMode;
}) {
  const data = reasoningActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "reasoning",
    request_payload: data,
    run: async () => {
      await assertCurrentItemActionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        item_public_id: input.item_public_id,
        action: "record_reasoning"
      });
      const response = await getOrCreateItemResponse({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item: context.item
      });
      const qualityStage: ResponseQualityStage = context.isTransferItem
        ? "transfer_item_reasoning"
        : "initial_item_reasoning";
      const { rejected_count: priorRejectedAttempts, neutral_clarification_count: priorClarifications } = await countPriorRejectedOpenTextAttempts({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        stage: qualityStage
      });
      const reasoningText = data.reasoning_text;
      const contextInitialItems = context.isTransferItem
        ? []
        : await prisma.item.findMany({
            where: {
              concept_unit_db_id: context.item.concept_unit_db_id,
              status: "published",
              included_in_published_set: true
            },
            orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
            select: { id: true }
          });
      const contextInitialItemMeta = context.isTransferItem
        ? null
        : initialItemMeta(context.item, contextInitialItems);
      const tutorResult = await runItemAdministrationTutor({
        state_packet: {
          assessment_state: context.isTransferItem ? "TRANSFER_ITEM" : "AWAIT_REASON",
          item_public_id: context.item.item_public_id,
          item_order: context.item.item_order,
          initial_item_position: contextInitialItemMeta?.position ?? null,
          initial_item_count: contextInitialItemMeta?.total ?? null,
          item_role: context.isTransferItem ? "transfer" : "initial",
          required_evidence_type: "reasoning",
          selected_option: response.selected_option,
          latest_student_message: reasoningText,
          correctness_feedback_prohibited: true,
          prior_uncertainty: response.skipped_reasoning || response.selected_option === IDK_OPTION_LABEL,
          prior_neutral_clarification_count: priorClarifications,
          prior_neutral_prompt_count: priorRejectedAttempts,
          assessment_interpretation_context: itemAdministrationContext({
            session: context.session,
            item: context.item,
            response,
            written_reasoning: reasoningText
          })
        },
        stage: qualityStage,
        text: reasoningText,
        item_stem: context.item.item_stem,
        item_options: context.item.options,
        audit_context: {
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          agent_invocation_key: itemAdminTutorInvocationKey({
            session_db_id: context.session.id,
            item_db_id: context.item.id,
            stage: qualityStage,
            client_action_id: data.client_action_id,
            text: reasoningText
          })
        },
        execution_mode: input.execution_mode
      });
      const qualityResult = tutorResult.response_quality_result;

      if (!tutorResult.should_advance) {
        const repeatedAttemptCount = priorRejectedAttempts + 1;
        await logRejectedStudentText({
          session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          phase: context.session.current_phase,
          message_text: data.reasoning_text,
          source: context.isTransferItem
            ? "transfer_reasoning_quality_rejected"
            : "initial_reasoning_quality_rejected",
          client_id: data.client_action_id,
          response_quality: qualityResult.output.response_quality,
          message_classification: tutorResult.message_classification,
          deferred_concern_summary: tutorResult.deferred_concern_summary,
          tutor_version: tutorResult.tutor_version,
          item_admin_agent_call_id: tutorResult.agent_call_id,
          item_admin_live_status: tutorResult.live_status,
          item_admin_tutor_source: tutorResult.item_admin_tutor_source,
          item_admin_tutor_mode: tutorResult.tutor_mode,
          item_admin_provider: tutorResult.provider,
          item_admin_model_name: tutorResult.model_name,
          item_admin_validation_status: tutorResult.validation_status,
          item_admin_fallback_reason: tutorResult.fallback_reason,
          detected_response_language: tutorResult.detected_response_language,
          item_admin_collection: itemAdministrationCollectionAuditFields(tutorResult)
        });
        await logResponseQualityResult({
          session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          phase: context.session.current_phase,
          stage: context.isTransferItem ? "transfer_item_reasoning" : "initial_item_reasoning",
          result: qualityResult,
          text_length: data.reasoning_text.trim().length,
          selected_option: response.selected_option,
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME,
          force_rejected: true,
          tutor_result: tutorResult,
          student_facing_message_override: repeatedInvalidOverride({
            attempt_count: repeatedAttemptCount,
            tutor_result: tutorResult
          })
        });
        if (repeatedAttemptCount >= 2) {
          await logRepeatedInvalidResponse({
            session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            stage: qualityStage,
            attempt_count: repeatedAttemptCount
          });
        }
        const result = {
          action_status: "response_quality_rejected",
          state: await getStudentSessionState({
            student_user_db_id: input.student_user_db_id,
            session_public_id: input.session_public_id
          })
        };
        assertStudentPayloadIsSafe(result);
        return result;
      }

      await logResponseQualityResult({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        stage: context.isTransferItem ? "transfer_item_reasoning" : "initial_item_reasoning",
        result: qualityResult,
        text_length: reasoningText.trim().length,
        selected_option: response.selected_option,
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME,
        tutor_result: tutorResult
      });
      const hadReasoning = Boolean(response.reasoning_text && response.reasoning_text.trim());
      const reasoningChanged = response.reasoning_text !== null && response.reasoning_text !== reasoningText;

      await prisma.itemResponse.update({
        where: { id: response.id },
        data: {
          reasoning_text: reasoningText,
          skipped_reasoning: false,
          revision_count: reasoningChanged ? { increment: 1 } : undefined
        }
      });
      await prisma.assessmentSession.update({
        where: { id: context.session.id },
        data: { last_activity_at: new Date() }
      });
      await logStudentTurnAndEvent({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        event_type: context.isTransferItem
          ? "transfer_reasoning_submitted"
          : hadReasoning
            ? "reasoning_revised"
            : "reasoning_entered",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        message_text: reasoningText,
        structured_payload: {
          source: context.isTransferItem ? "transfer_reasoning" : "initial_reasoning",
          item_public_id: context.item.item_public_id,
          revised: hadReasoning,
          item_context: context.isTransferItem ? "transfer" : "initial",
          response_quality: qualityResult.output.response_quality,
          message_classification: tutorResult.message_classification,
          deferred_concern_summary: tutorResult.deferred_concern_summary,
          item_administration_tutor_version: tutorResult.tutor_version,
          item_admin_agent_call_id: tutorResult.agent_call_id ?? null,
          item_admin_live_status: tutorResult.live_status,
          item_admin_tutor_source: tutorResult.item_admin_tutor_source,
          item_admin_tutor_mode: tutorResult.tutor_mode,
          item_admin_provider: tutorResult.provider,
          item_admin_model_name: tutorResult.model_name,
          item_admin_validation_status: tutorResult.validation_status,
          item_admin_fallback_reason: tutorResult.fallback_reason,
          detected_response_language: tutorResult.detected_response_language,
          ...itemAdministrationCollectionAuditFields(tutorResult)
        }
      });
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "reasoning_submitted",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "frontend",
        payload: {
          item_public_id: context.item.item_public_id,
          revised: hadReasoning,
          reasoning_length: reasoningText.trim().length,
          item_context: context.isTransferItem ? "transfer" : "initial",
          response_quality: qualityResult.output.response_quality,
          message_classification: tutorResult.message_classification,
          deferred_concern_summary: tutorResult.deferred_concern_summary,
          item_administration_tutor_version: tutorResult.tutor_version,
          item_admin_agent_call_id: tutorResult.agent_call_id ?? null,
          item_admin_live_status: tutorResult.live_status,
          item_admin_tutor_source: tutorResult.item_admin_tutor_source,
          item_admin_tutor_mode: tutorResult.tutor_mode,
          item_admin_provider: tutorResult.provider,
          item_admin_model_name: tutorResult.model_name,
          item_admin_validation_status: tutorResult.validation_status,
          item_admin_fallback_reason: tutorResult.fallback_reason,
          detected_response_language: tutorResult.detected_response_language,
          ...itemAdministrationCollectionAuditFields(tutorResult)
        }
      });
      const confidencePrompt = buildInitialAdminPrompt({
        kind: "confidence_prompt",
        assessmentState: "AWAIT_CONFIDENCE",
        itemPublicId: context.item.item_public_id,
        itemOrder: context.item.item_order,
        itemRole: context.isTransferItem ? "transfer" : "initial",
        selectedOption: response.selected_option,
        latestStudentResponse: reasoningText,
        indicatedUnknown:
          tutorResult.message_classification === "insufficient_knowledge" ||
          responseQualityIsInsufficientKnowledge(qualityResult) ||
          studentIndicatedReasoningUncertainty(reasoningText)
      });
      await logInitialAgentPrompt({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        prompt_type: "request_confidence",
        message_text: confidencePrompt.prompt_text,
        structured_payload: {
          item_public_id: context.item.item_public_id,
          item_context: context.isTransferItem ? "transfer" : "initial",
          ...promptAuditPayload(confidencePrompt)
        },
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME
      });

      return {
        action_status: "saved",
        state: await getStudentSessionState({
          student_user_db_id: input.student_user_db_id,
          session_public_id: input.session_public_id
        })
      };
    }
  });
}

export async function recordConfidence(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
}) {
  const data = confidenceActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "confidence",
    request_payload: data,
    run: async () => {
      await assertCurrentItemActionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        item_public_id: input.item_public_id,
        action: "record_confidence"
      });
      const response = await getOrCreateItemResponse({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item: context.item
      });
      const confidenceChanged =
        response.confidence_rating !== null &&
        response.confidence_rating !== data.confidence_rating;

      await prisma.itemResponse.update({
        where: { id: response.id },
        data: {
          confidence_rating: data.confidence_rating,
          skipped_confidence: false,
          revision_count: confidenceChanged ? { increment: 1 } : undefined
        }
      });
      await prisma.assessmentSession.update({
        where: { id: context.session.id },
        data: { last_activity_at: new Date() }
      });
      await logStudentTurnAndEvent({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        event_type: "confidence_selected",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        structured_payload: {
          source: context.isTransferItem ? "transfer_confidence" : "initial_confidence",
          item_public_id: context.item.item_public_id,
          confidence_rating: data.confidence_rating,
          revised: confidenceChanged,
          item_context: context.isTransferItem ? "transfer" : "initial"
        }
      });
      if (context.isTransferItem) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "transfer_confidence_clicked",
          event_category: "transfer_item",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            confidence_rating: data.confidence_rating,
            revised: confidenceChanged,
            item_context: "transfer"
          }
        });
      }
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "confidence_clicked",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "frontend",
        payload: {
          item_public_id: context.item.item_public_id,
          confidence_rating: data.confidence_rating,
          revised: confidenceChanged,
          item_context: context.isTransferItem ? "transfer" : "initial"
        }
      });
      const temptingPrompt = buildInitialAdminPrompt({
        kind: "tempting_option_prompt",
        assessmentState: "AWAIT_TEMPTING_OPTION",
        itemPublicId: context.item.item_public_id,
        itemOrder: context.item.item_order,
        itemRole: context.isTransferItem ? "transfer" : "initial",
        selectedOption: response.selected_option
      });
      await logInitialAgentPrompt({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        prompt_type: "request_tempting_option",
        message_text: temptingPrompt.prompt_text,
        structured_payload: {
          item_public_id: context.item.item_public_id,
          item_context: context.isTransferItem ? "transfer" : "initial",
          ...promptAuditPayload(temptingPrompt)
        },
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME
      });

      return {
        action_status: "saved",
        state: await getStudentSessionState({
          student_user_db_id: input.student_user_db_id,
          session_public_id: input.session_public_id
        })
      };
    }
  });
}

async function advanceAfterTemptingEvidence(input: {
  student_user_db_id: string;
  session_public_id: string;
  execution_mode?: FormativeExecutionMode;
}, context: Awaited<ReturnType<typeof getActionContext>>, state: Awaited<ReturnType<typeof getStudentSessionState>>,
response: ItemResponse, data: { client_action_id?: string }, itemComplete: boolean, temptingOption: string | null) {
  const now = new Date();
  if (itemComplete) {
    const completed = await prisma.$transaction(async (tx) => {
      const saved = await tx.itemResponse.updateMany({
        where: { id: response.id, item_submitted_at: null },
        data: {
          item_submitted_at: now,
          item_response_time_ms: response.item_started_at
            ? Math.max(0, now.getTime() - response.item_started_at.getTime())
            : undefined,
          client_submission_id: data.client_action_id ?? response.client_submission_id
        }
      });
      if (saved.count === 0) return false;
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: context.isTransferItem ? "transfer_item_completed" : "item_completed",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "backend",
        payload: {
          item_public_id: context.item.item_public_id,
          item_context: context.isTransferItem ? "transfer" : "initial",
          item_position: context.isTransferItem ? null : state.current_item?.initial_item_position ?? null,
          initial_item_count: context.isTransferItem ? null : state.progress.initial_item_count,
          completed_initial_item_count: context.isTransferItem
            ? null
            : Math.min(state.progress.completed_initial_item_count + 1, state.progress.initial_item_count)
        },
        occurred_at: now
      }, tx);
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "item_submitted",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "backend",
        payload: {
          item_public_id: context.item.item_public_id,
          item_context: context.isTransferItem ? "transfer" : "initial",
          item_position: context.isTransferItem ? null : state.current_item?.initial_item_position ?? null,
          initial_item_count: context.isTransferItem ? null : state.progress.initial_item_count,
          completed_initial_item_count: context.isTransferItem
            ? null
            : Math.min(state.progress.completed_initial_item_count + 1, state.progress.initial_item_count)
        },
        occurred_at: now
      }, tx);
      if (
        context.isTransferItem &&
        response.selected_option === response.correct_option_snapshot
      ) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "assessment_completion_summary_shown",
          event_category: "assessment_completion",
          event_source: "backend",
          payload: {
            reason: "transfer_item_completed",
            item_public_id: context.item.item_public_id
          },
          occurred_at: now
        }, tx);
      }
      return true;
    });
    if (!completed) return getStudentSessionState(input);
  }

  await prisma.assessmentSession.update({
    where: { id: context.session.id },
    data: { last_activity_at: now }
  });

  if (context.isTransferItem && itemComplete) {
    if (response.selected_option !== response.correct_option_snapshot) {
      await reopenFormativeEpisodeAfterTransferFailure({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        transfer_item_public_id: context.item.item_public_id,
        client_operation_id:
          data.client_action_id ?? `transfer_failure_${response.id}`
      });
    } else {
      await logStudentShownTurn({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: "followup_stopped",
        actor_type: "agent",
        agent_name: TRANSFER_ITEM_AGENT_NAME,
        message_text: TRANSFER_COMPLETION_MESSAGE,
        structured_payload: {
          source: TRANSFER_ITEM_AGENT_NAME,
          message_type: "transfer_item_completion",
          item_public_id: context.item.item_public_id
        },
        created_at: now
      });
      await prisma.conceptUnitSession.update({
        where: { id: context.conceptUnitSession.id },
        data: { status: "completed" }
      });
      await updateAssessmentSessionPhase({
        assessment_session_db_id: context.session.id,
        to_phase: "between_concept_units",
        reason: "chat_native_transfer_item_completed"
      });
      await updateAssessmentSessionPhase({
        assessment_session_db_id: context.session.id,
        to_phase: "session_completed",
        reason: "chat_native_phase7_transfer_completion"
      });
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "session_completed",
        event_category: "session",
        event_source: "backend",
        payload: {
          reason: "transfer_item_completed",
          item_public_id: context.item.item_public_id
        },
        occurred_at: now
      });
    }
  }

  const nextState = await getStudentSessionState({
    student_user_db_id: input.student_user_db_id,
    session_public_id: input.session_public_id,
    execution_mode: input.execution_mode
  });

  if (!context.isTransferItem && itemComplete && nextState.current_item) {
    const nextItem = await prisma.item.findUnique({
      where: { item_public_id: nextState.current_item.item_public_id },
      select: {
        id: true,
        item_public_id: true,
        item_order: true,
        item_stem: true,
        options: true
      }
    });

    if (nextItem) {
      const nextItemMeta = {
        position: nextState.current_item.initial_item_position ?? nextItem.item_order,
        total: nextState.current_item.initial_item_total ?? nextState.progress.initial_item_count
      };
      const nextItemPrompt = buildInitialAdminPrompt({
        kind: "answer_prompt",
        assessmentState: "AWAIT_ANSWER",
        itemPublicId: nextItem.item_public_id,
        itemOrder: nextItem.item_order,
        itemRole: "initial",
        itemPosition: nextItemMeta.position,
        initialItemTotal: nextItemMeta.total
      });
      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: nextItem.id,
        event_type: "item_presented",
        event_category: "initial_administration",
        event_source: "backend",
        payload: {
          item_public_id: nextItem.item_public_id,
          item_position: nextItemMeta.position,
          initial_item_count: nextItemMeta.total
        }
      });
      await logInitialAgentPrompt({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: nextItem.id,
        phase: context.session.current_phase,
        prompt_type: "item_presented",
        message_text: initialItemAgentMessage(nextItem, nextItemMeta),
        structured_payload: {
          item_public_id: nextItem.item_public_id,
          item_order: nextItem.item_order,
          item_position: nextItemMeta.position,
          initial_item_count: nextItemMeta.total,
          ...promptAuditPayload(nextItemPrompt)
        }
      });
    }
  } else if (!itemComplete && nextState.assessment_state === "AWAIT_TEMPTING_REASON") {
    const temptingReasonPrompt = buildInitialAdminPrompt({
      kind: "tempting_reason_prompt",
      assessmentState: "AWAIT_TEMPTING_REASON",
      itemPublicId: context.item.item_public_id,
      itemOrder: context.item.item_order,
      itemRole: context.isTransferItem ? "transfer" : "initial",
      selectedOption: temptingOption
    });
    await logInitialAgentPrompt({
      session_db_id: context.session.id,
      concept_unit_session_db_id: context.conceptUnitSession.id,
      item_db_id: context.item.id,
      phase: context.session.current_phase,
      prompt_type: "request_tempting_reason",
      message_text: temptingReasonPrompt.prompt_text,
      structured_payload: {
        item_public_id: context.item.item_public_id,
        tempting_option: temptingOption,
        item_context: context.isTransferItem ? "transfer" : "initial",
        ...promptAuditPayload(temptingReasonPrompt)
      },
      event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
      agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME
    });
  } else if (!context.isTransferItem && itemComplete && nextState.assessment_state === "PACKAGE_REVIEW") {
    const reviewPrompt = packageReviewPrompt(nextState.progress.initial_item_count);
    await logProcessEvent({
      assessment_session_db_id: context.session.id,
      concept_unit_session_db_id: context.conceptUnitSession.id,
      event_type: "package_review_opened",
      event_category: "initial_administration",
      event_source: "backend",
      payload: {
        concept_unit_public_id: nextState.current_concept_unit?.concept_unit_public_id ?? null,
        completed_initial_item_count: nextState.progress.completed_initial_item_count,
        initial_item_count: nextState.progress.initial_item_count
      }
    });
    await logInitialAgentPrompt({
      session_db_id: context.session.id,
      concept_unit_session_db_id: context.conceptUnitSession.id,
      phase: context.session.current_phase,
      prompt_type: "package_review",
      message_text: reviewPrompt.prompt_text,
      structured_payload: {
        concept_unit_public_id: nextState.current_concept_unit?.concept_unit_public_id ?? null,
        completed_initial_item_count: nextState.progress.completed_initial_item_count,
        initial_item_count: nextState.progress.initial_item_count,
        ...promptAuditPayload(reviewPrompt)
      }
    });
  }

  return nextState;
}

export async function recordTemptingOption(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
  execution_mode?: FormativeExecutionMode;
}) {
  const data = temptingOptionActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "tempting_option",
    request_payload: data,
    run: async () => {
      const state = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        execution_mode: input.execution_mode
      });
      const action =
        state.assessment_state === "AWAIT_TEMPTING_REASON"
          ? "record_tempting_reason"
          : "record_tempting_option";

      if (state.current_item?.item_public_id !== input.item_public_id) {
        throw new StudentAssessmentServiceError(
          "invalid_phase_for_action",
          "The requested item is not the current item for this assessment state.",
          409,
          {
            assessment_state: state.assessment_state,
            current_item_public_id: state.current_item?.item_public_id ?? null,
            requested_item_public_id: input.item_public_id
          }
        );
      }
      assertActionAllowedForState({
        assessment_state: state.assessment_state,
        action,
        item_public_id: input.item_public_id
      });

      const previousEvidence = await getLatestTemptingOptionEvidence({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id
      });
      const response = await getOrCreateItemResponse({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item: context.item
      });
      const selectedAnswer = normalizedOptionLabel(response.selected_option);
      const labels = validTemptingOptionLabels(context.item, selectedAnswer);
      const noTemptingOption = data.no_tempting_option === true;
      const temptingOption = noTemptingOption
        ? null
        : normalizedOptionLabel(data.tempting_option) || previousEvidence?.tempting_option || null;
      const initialTemptingOptionReason = noTemptingOption
        ? null
        : data.tempting_option_reason?.trim() || null;
      const qualityStage: ResponseQualityStage = context.isTransferItem
        ? "transfer_tempting_reason"
        : "initial_tempting_reason";
      const { rejected_count: priorRejectedAttempts, neutral_clarification_count: priorClarifications } = await countPriorRejectedOpenTextAttempts({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        stage: qualityStage
      });
      const temptingOptionReason = initialTemptingOptionReason;

      if (!noTemptingOption && !temptingOption) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "Choose the option that tempted you, or choose No.",
          400
        );
      }

      if (temptingOption && selectedAnswer && temptingOption === selectedAnswer) {
        await logSameOptionTemptingRejected({
          session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          phase: context.session.current_phase,
          item_public_id: context.item.item_public_id,
          selected_option: selectedAnswer,
          attempted_tempting_option: temptingOption,
          item_context: context.isTransferItem ? "transfer" : "initial"
        });
        const result = {
          action_status: "same_option_tempting_rejected",
          state: await getStudentSessionState({
            student_user_db_id: input.student_user_db_id,
            session_public_id: input.session_public_id,
            execution_mode: input.execution_mode
          })
        };
        assertStudentPayloadIsSafe(result);
        return result;
      }

      if (temptingOption && !labels.includes(temptingOption)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "Choose an option other than your answer, or choose No.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      if (state.assessment_state === "AWAIT_TEMPTING_REASON" && !noTemptingOption && !temptingOptionReason) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "Write a few words about what made that option tempting.",
          400
        );
      }

      let temptingReasonTutorResult: ItemAdministrationTutorResult | null = null;

      if (temptingOptionReason) {
        const tutorResult = await runItemAdministrationTutor({
          state_packet: {
            assessment_state: state.assessment_state,
            item_public_id: context.item.item_public_id,
            item_order: context.item.item_order,
            initial_item_position: context.isTransferItem ? null : state.current_item?.initial_item_position ?? null,
            initial_item_count: context.isTransferItem ? null : state.progress.initial_item_count,
            item_role: context.isTransferItem ? "transfer" : "initial",
            required_evidence_type: "tempting_reason",
            selected_option: temptingOption,
            latest_student_message: temptingOptionReason,
            correctness_feedback_prohibited: true,
            prior_uncertainty: false,
            prior_neutral_clarification_count: priorClarifications,
            prior_neutral_prompt_count: priorRejectedAttempts,
            assessment_interpretation_context: itemAdministrationContext({
              session: context.session,
              item: context.item,
              response,
              written_reasoning: temptingOptionReason
            })
          },
          stage: qualityStage,
          text: temptingOptionReason,
          item_stem: context.item.item_stem,
          item_options: context.item.options,
          audit_context: {
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            agent_invocation_key: itemAdminTutorInvocationKey({
              session_db_id: context.session.id,
              item_db_id: context.item.id,
              stage: qualityStage,
              client_action_id: data.client_action_id,
              text: temptingOptionReason
            })
          },
          execution_mode: input.execution_mode
        });
        temptingReasonTutorResult = tutorResult;
        const qualityResult = tutorResult.response_quality_result;

        if (!tutorResult.should_advance) {
          const repeatedAttemptCount = priorRejectedAttempts + 1;
          await logRejectedStudentText({
            session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            phase: context.session.current_phase,
            message_text: temptingOptionReason,
            source: context.isTransferItem
              ? "transfer_tempting_reason_quality_rejected"
              : "initial_tempting_reason_quality_rejected",
            client_id: data.client_action_id,
            response_quality: qualityResult.output.response_quality,
            message_classification: tutorResult.message_classification,
            deferred_concern_summary: tutorResult.deferred_concern_summary,
            tutor_version: tutorResult.tutor_version,
            item_admin_agent_call_id: tutorResult.agent_call_id,
            item_admin_live_status: tutorResult.live_status,
            item_admin_tutor_source: tutorResult.item_admin_tutor_source,
            item_admin_tutor_mode: tutorResult.tutor_mode,
            item_admin_provider: tutorResult.provider,
            item_admin_model_name: tutorResult.model_name,
            item_admin_validation_status: tutorResult.validation_status,
            item_admin_fallback_reason: tutorResult.fallback_reason,
            detected_response_language: tutorResult.detected_response_language,
            item_admin_collection: itemAdministrationCollectionAuditFields(tutorResult)
          });
          await logResponseQualityResult({
            session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            phase: context.session.current_phase,
            stage: context.isTransferItem ? "transfer_tempting_reason" : "initial_tempting_reason",
            result: qualityResult,
            text_length: temptingOptionReason.length,
            selected_option: temptingOption,
            event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
            agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME,
            force_rejected: true,
            tutor_result: tutorResult,
            student_facing_message_override: repeatedInvalidOverride({
              attempt_count: repeatedAttemptCount,
              tutor_result: tutorResult
            })
          });
          if (repeatedAttemptCount >= 2) {
            await logRepeatedInvalidResponse({
              session_db_id: context.session.id,
              concept_unit_session_db_id: context.conceptUnitSession.id,
              item_db_id: context.item.id,
              stage: qualityStage,
              attempt_count: repeatedAttemptCount
            });
          }
          const result = {
            action_status: "response_quality_rejected",
            state: await getStudentSessionState({
              student_user_db_id: input.student_user_db_id,
              session_public_id: input.session_public_id,
              execution_mode: input.execution_mode
            })
          };
          assertStudentPayloadIsSafe(result);
          return result;
        }

        await logResponseQualityResult({
          session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          phase: context.session.current_phase,
          stage: context.isTransferItem ? "transfer_tempting_reason" : "initial_tempting_reason",
          result: qualityResult,
          text_length: temptingOptionReason.length,
          selected_option: temptingOption,
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          agent_name: context.isTransferItem ? TRANSFER_ITEM_AGENT_NAME : INITIAL_ADMIN_AGENT_NAME,
          tutor_result: tutorResult
        });
      }

      const structuredPayload = {
        source: context.isTransferItem ? "transfer_tempting_option" : "initial_tempting_option",
        item_public_id: context.item.item_public_id,
        no_tempting_option: noTemptingOption,
        tempting_option: temptingOption,
        tempting_option_reason: temptingOptionReason,
        item_context: context.isTransferItem ? "transfer" : "initial",
        response_quality: temptingReasonTutorResult?.response_quality_result.output.response_quality ?? null,
        message_classification: temptingReasonTutorResult?.message_classification ?? null,
        deferred_concern_summary: temptingReasonTutorResult?.deferred_concern_summary ?? null,
        item_administration_tutor_version: temptingReasonTutorResult?.tutor_version ?? null,
        item_admin_agent_call_id: temptingReasonTutorResult?.agent_call_id ?? null,
        item_admin_live_status: temptingReasonTutorResult?.live_status ?? null,
        item_admin_tutor_source: temptingReasonTutorResult?.item_admin_tutor_source ?? null,
        item_admin_tutor_mode: temptingReasonTutorResult?.tutor_mode ?? null,
        item_admin_provider: temptingReasonTutorResult?.provider ?? null,
        item_admin_model_name: temptingReasonTutorResult?.model_name ?? null,
        item_admin_validation_status: temptingReasonTutorResult?.validation_status ?? null,
        item_admin_fallback_reason: temptingReasonTutorResult?.fallback_reason ?? null,
        detected_response_language: temptingReasonTutorResult?.detected_response_language ?? null,
        ...(temptingReasonTutorResult ? itemAdministrationCollectionAuditFields(temptingReasonTutorResult) : {}),
        ...(context.isTransferItem && data.client_action_id
          ? { client_operation_id: data.client_action_id }
          : {})
      };
      const messageText = noTemptingOption
        ? "No other option was tempting."
        : temptingOptionReason
          ? `Option ${temptingOption} was tempting.\n${temptingOptionReason}`
          : `Option ${temptingOption} was tempting.`;

      await logStudentTurnAndEvent({
        session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        event_type: context.isTransferItem
          ? "transfer_tempting_option_submitted"
          : "tempting_option_submitted",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        message_text: messageText,
        structured_payload: structuredPayload
      });
      if (temptingOptionReason) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: context.isTransferItem
            ? "transfer_tempting_option_reason_submitted"
            : "tempting_option_reason_submitted",
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            tempting_option: temptingOption,
            tempting_option_reason_length: temptingOptionReason.length,
            item_context: context.isTransferItem ? "transfer" : "initial",
            response_quality: temptingReasonTutorResult?.response_quality_result.output.response_quality ?? null,
            message_classification: temptingReasonTutorResult?.message_classification ?? null,
            deferred_concern_summary: temptingReasonTutorResult?.deferred_concern_summary ?? null,
            item_administration_tutor_version: temptingReasonTutorResult?.tutor_version ?? null,
            item_admin_agent_call_id: temptingReasonTutorResult?.agent_call_id ?? null,
            item_admin_live_status: temptingReasonTutorResult?.live_status ?? null,
            item_admin_tutor_source: temptingReasonTutorResult?.item_admin_tutor_source ?? null,
            item_admin_tutor_mode: temptingReasonTutorResult?.tutor_mode ?? null,
            item_admin_provider: temptingReasonTutorResult?.provider ?? null,
            item_admin_model_name: temptingReasonTutorResult?.model_name ?? null,
            item_admin_validation_status: temptingReasonTutorResult?.validation_status ?? null,
            item_admin_fallback_reason: temptingReasonTutorResult?.fallback_reason ?? null,
            detected_response_language: temptingReasonTutorResult?.detected_response_language ?? null,
            ...(temptingReasonTutorResult ? itemAdministrationCollectionAuditFields(temptingReasonTutorResult) : {})
          }
        });
      }

      const itemComplete = noTemptingOption || Boolean(temptingOptionReason);
      const nextState = await advanceAfterTemptingEvidence(
        input, context, state, response, data, itemComplete, temptingOption
      );
      const result = {
        action_status: itemComplete ? "item_completed" : "tempting_option_saved",
        state: nextState
      };
      assertStudentPayloadIsSafe(result);
      return result;
    }
  });
}

export async function updatePackageReviewItemResponse(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
}) {
  const data = packageReviewEditActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "package_review_edit",
    request_payload: data,
    run: async () => {
      const state = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      });

      if (state.assessment_state !== "PACKAGE_REVIEW") {
        throw new StudentAssessmentServiceError(
          "invalid_phase_for_action",
          "Responses can be edited only during package review.",
          409,
          { assessment_state: state.assessment_state }
        );
      }

      if (context.isTransferItem || !context.item.included_in_published_set) {
        throw new StudentAssessmentServiceError(
          "item_not_included_in_published_set",
          "Only initial package responses can be edited here.",
          409
        );
      }

      const answerLabels = answerOptionLabels(context.item);
      const noTemptingOption = data.no_tempting_option === true;
      const selectedOption = normalizedOptionLabel(data.selected_option) ?? data.selected_option;
      const labels = validTemptingOptionLabels(context.item, selectedOption);
      const temptingOption = noTemptingOption ? null : normalizedOptionLabel(data.tempting_option) || null;
      const temptingOptionReason = noTemptingOption
        ? null
        : data.tempting_option_reason?.trim() || null;

      if (!answerLabels.includes(selectedOption)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "That option is not available for this question.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      if (!noTemptingOption && !temptingOption) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "Choose the option that tempted you, or choose No.",
          400
        );
      }

      if (temptingOption && !labels.includes(temptingOption)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "Choose an option other than your answer, or choose No.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      if (!noTemptingOption && !temptingOptionReason) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "Write a few words about what made that option tempting.",
          400
        );
      }

      const response = await prisma.itemResponse.findUnique({
        where: {
          concept_unit_session_db_id_item_db_id: {
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id
          }
        }
      });

      if (!response?.item_submitted_at) {
        throw new StudentAssessmentServiceError(
          "invalid_phase_for_action",
          "Only completed initial responses can be edited during package review.",
          409
        );
      }

      const previousTemptingEvidence = await getLatestTemptingOptionEvidence({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id
      });
      const changedFields: string[] = [];
      const reasoningText = data.reasoning_text.trim();

      if (response.selected_option !== selectedOption) {
        changedFields.push("answer");
      }

      if ((response.reasoning_text ?? "") !== reasoningText) {
        changedFields.push("reasoning");
      }

      if (response.confidence_rating !== data.confidence_rating) {
        changedFields.push("confidence");
      }

      if (
        (previousTemptingEvidence?.no_tempting_option ?? false) !== noTemptingOption ||
        (previousTemptingEvidence?.tempting_option ?? null) !== temptingOption ||
        (previousTemptingEvidence?.tempting_option_reason ?? null) !== temptingOptionReason
      ) {
        changedFields.push("tempting_option");
      }

      const now = new Date();
      const structuredPayload = {
        source: "package_review_tempting_option",
        revision_phase: "before_feedback_review",
        previous_response: { selected_option: response.selected_option, reasoning_text: response.reasoning_text, confidence_rating: response.confidence_rating,
          no_tempting_option: previousTemptingEvidence?.no_tempting_option ?? null,
          tempting_option: previousTemptingEvidence?.tempting_option ?? null, tempting_option_reason: previousTemptingEvidence?.tempting_option_reason ?? null },
        reasoning_text: reasoningText,
        item_public_id: context.item.item_public_id,
        selected_option: selectedOption,
        reasoning_length: reasoningText.length,
        confidence_rating: data.confidence_rating,
        no_tempting_option: noTemptingOption,
        tempting_option: temptingOption,
        tempting_option_reason: temptingOptionReason,
        changed_fields: changedFields
      };

      // F-A3 (audit F12): serialize the edit with sealing. The session row lock is the
      // same one submitInitialConceptUnitForPreparation takes while it seals the
      // package, so an edit cannot land after the sealed snapshot. The updated_at
      // precondition refuses the second of two simultaneous saves. It does not detect
      // an old tab saving later: the client sends no version yet (follow-up F-A3a).
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${context.session.id}::uuid FOR UPDATE`;
        const sealed = await tx.responsePackage.findFirst({
          where: {
            concept_unit_session_db_id: context.conceptUnitSession.id,
            package_type: "initial_concept_unit_response_package"
          },
          select: { id: true }
        });
        if (sealed) {
          throw publicConflict("These responses were already submitted. Refresh to see the current state.");
        }
        // Precondition on the student's own answer fields, not updated_at: other
        // writes to the row (for example the correctness-display acknowledgement)
        // must not make a legitimate edit look like a conflicting save.
        const precondition = await tx.itemResponse.updateMany({
          where: {
            id: response.id,
            revision_count: response.revision_count,
            selected_option: response.selected_option,
            reasoning_text: response.reasoning_text,
            confidence_rating: response.confidence_rating
          },
          data: { updated_at: now }
        });
        if (precondition.count !== 1) {
          throw publicConflict("This response was just changed by another save. Refresh and try again.");
        }
        await tx.itemResponse.update({
        where: { id: response.id },
        data: {
          selected_option: selectedOption,
          correctness: correctnessFor(selectedOption, response.correct_option_snapshot),
          reasoning_text: reasoningText,
          confidence_rating: data.confidence_rating,
          skipped_item: false,
          skipped_reasoning: false,
          skipped_confidence: false,
          revision_count: changedFields.length > 0 ? { increment: 1 } : undefined,
          client_submission_id: data.client_action_id ?? response.client_submission_id
        }
      });
      });
      await prisma.assessmentSession.update({
        where: { id: context.session.id },
        data: { last_activity_at: now }
      });
      await logStudentShownTurn({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        phase: context.session.current_phase,
        actor_type: "student",
        message_text: studentResponseEditMessage({
          item_order: context.item.item_order,
          changed_fields: changedFields,
          selected_option: selectedOption,
          reasoning_text: reasoningText,
          confidence_rating: data.confidence_rating,
          no_tempting_option: noTemptingOption,
          tempting_option: temptingOption,
          tempting_option_reason: temptingOptionReason
        }),
        structured_payload: structuredPayload,
        created_at: now
      });

      if (changedFields.includes("answer")) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "answer_changed",
          event_category: "package_review",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            selected_option: data.selected_option
          },
          occurred_at: now
        });
      }

      if (changedFields.includes("reasoning")) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "reasoning_revised",
          event_category: "package_review",
          event_source: "frontend",
          payload: {
            item_public_id: context.item.item_public_id,
            reasoning_length: reasoningText.length
          },
          occurred_at: now
        });
      }

      if (changedFields.includes("confidence")) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "confidence_changed",
          event_category: "package_review",
          event_source: "frontend",
          payload: structuredPayload,
          occurred_at: now
        });
      }

      if (changedFields.includes("tempting_option")) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "tempting_option_changed",
          event_category: "package_review",
          event_source: "frontend",
          payload: structuredPayload,
          occurred_at: now
        });

        if (temptingOptionReason) {
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            event_type: "tempting_option_reason_submitted",
            event_category: "package_review",
            event_source: "frontend",
            payload: {
              item_public_id: context.item.item_public_id,
              tempting_option: temptingOption,
              tempting_option_reason_length: temptingOptionReason.length
            },
            occurred_at: now
          });
        }
      }

      const nextState = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      });
      const result = {
        edit_status: changedFields.length > 0 ? "updated" : "unchanged",
        changed_fields: changedFields,
        state: nextState
      };

      assertStudentPayloadIsSafe(result);
      return result;
    }
  });
}

export async function updateInFlowItemResponse(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
}) {
  const data = inFlowEditActionSchema.parse(input.data);
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "in_flow_response_edit",
    request_payload: data,
    run: async () => {
      const state = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      });

      if (state.assessment_state === "PACKAGE_REVIEW" || state.assessment_state === "PACKAGE_ANALYSIS") {
        throw new StudentAssessmentServiceError(
          "invalid_phase_for_action",
          "Use package review to edit completed package responses.",
          409,
          { assessment_state: state.assessment_state }
        );
      }

      if (state.current_item?.item_public_id !== input.item_public_id) {
        throw new StudentAssessmentServiceError(
          "invalid_phase_for_action", "Only the current item can be edited here. Review earlier answers at the end of the question set.", 409
        );
      }

      const response = await prisma.itemResponse.findUnique({
        where: {
          concept_unit_session_db_id_item_db_id: {
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id
          }
        }
      });

      if (!response) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "There is no submitted response to edit yet.",
          400
        );
      }

      const answerLabels = answerOptionLabels(context.item);
      const previousTemptingEvidence = await getLatestTemptingOptionEvidence({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id
      });
      const changedFields: string[] = [];
      const nextSelectedOption = normalizedOptionLabel(data.selected_option) ?? response.selected_option;
      const temptingLabels = validTemptingOptionLabels(context.item, nextSelectedOption);
      const nextReasoning =
        data.reasoning_text !== undefined ? data.reasoning_text.trim() : response.reasoning_text;
      const nextConfidence = data.confidence_rating ?? response.confidence_rating;
      const nextNoTemptingOption =
        data.no_tempting_option !== undefined
          ? data.no_tempting_option
          : (previousTemptingEvidence?.no_tempting_option ?? false);
      let nextTemptingOption = nextNoTemptingOption
        ? null
        : data.tempting_option !== undefined
          ? normalizedOptionLabel(data.tempting_option)
          : previousTemptingEvidence?.tempting_option ?? null;
      let nextTemptingReason = nextNoTemptingOption
        ? null
        : data.tempting_option_reason !== undefined
          ? data.tempting_option_reason?.trim() || null
          : previousTemptingEvidence?.tempting_option_reason ?? null;

      // An answer can legitimately become the former alternative. Preserve the old
      // turn, but ask for fresh tempting evidence instead of rejecting the answer.
      const resetTemptingEvidence = nextSelectedOption !== response.selected_option &&
        nextTemptingOption === nextSelectedOption && data.tempting_option === undefined;
      if (resetTemptingEvidence) {
        nextTemptingOption = null;
        nextTemptingReason = null;
      } else if (nextTemptingOption !== previousTemptingEvidence?.tempting_option &&
          data.tempting_option_reason === undefined) {
        nextTemptingReason = null;
      }

      if (nextSelectedOption && !answerLabels.includes(nextSelectedOption)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "That option is not available for this question.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      if (nextTemptingOption && !temptingLabels.includes(nextTemptingOption)) {
        throw new StudentAssessmentServiceError(
          "invalid_option",
          "Choose an option other than your answer, or choose No.",
          400,
          { item_public_id: context.item.item_public_id }
        );
      }

      if (data.selected_option !== undefined && data.selected_option !== response.selected_option) {
        changedFields.push("answer");
      }

      if (data.reasoning_text !== undefined && (response.reasoning_text ?? "") !== nextReasoning) {
        changedFields.push("reasoning");
      }

      if (data.confidence_rating !== undefined && data.confidence_rating !== response.confidence_rating) {
        changedFields.push("confidence");
      }

      if (
        resetTemptingEvidence || data.no_tempting_option !== undefined ||
        data.tempting_option !== undefined ||
        data.tempting_option_reason !== undefined
      ) {
        if (
          (previousTemptingEvidence?.no_tempting_option ?? false) !== nextNoTemptingOption ||
          (previousTemptingEvidence?.tempting_option ?? null) !== nextTemptingOption ||
          (previousTemptingEvidence?.tempting_option_reason ?? null) !== nextTemptingReason
        ) {
          changedFields.push("tempting_option");
        }
      }

      const now = new Date();
      const structuredPayload = {
        source: "student_response_in_flow_edit",
        revision_phase: context.isTransferItem ? "transfer" : "before_initial_submission",
        previous_response: { selected_option: response.selected_option, reasoning_text: response.reasoning_text, confidence_rating: response.confidence_rating,
          no_tempting_option: previousTemptingEvidence?.no_tempting_option ?? null,
          tempting_option: previousTemptingEvidence?.tempting_option ?? null, tempting_option_reason: previousTemptingEvidence?.tempting_option_reason ?? null },
        reasoning_text: nextReasoning,
        item_public_id: context.item.item_public_id,
        item_context: context.isTransferItem ? "transfer" : "initial",
        changed_fields: changedFields,
        selected_option: nextSelectedOption,
        reasoning_length: nextReasoning?.length ?? 0,
        confidence_rating: nextConfidence,
        no_tempting_option: nextNoTemptingOption,
        tempting_option: nextTemptingOption,
        tempting_option_reason: nextTemptingReason,
        tempting_evidence_reset_reason: resetTemptingEvidence ? "answer_changed_to_tempting_option" : null
      };

      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item_db_id: context.item.id,
        event_type: "student_response_edit_started",
        event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
        event_source: "frontend",
        payload: {
          item_public_id: context.item.item_public_id,
          requested_fields: Object.keys(data).filter((key) => !["client_action_id", "response_observation"].includes(key))
        },
        occurred_at: now
      });

      if (changedFields.length > 0) {
        // F-A3 (audit F12): same serialization as package-review edits. Initial items
        // cannot change after the package is sealed, and the second of two simultaneous
        // saves is refused (an old tab saving later is follow-up F-A3a).
        await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${context.session.id}::uuid FOR UPDATE`;
        if (!context.isTransferItem) {
          const sealed = await tx.responsePackage.findFirst({
            where: {
              concept_unit_session_db_id: context.conceptUnitSession.id,
              package_type: "initial_concept_unit_response_package"
            },
            select: { id: true }
          });
          if (sealed) {
            throw publicConflict("These responses were already submitted. Refresh to see the current state.");
          }
        }
        // Precondition on the student's own answer fields, not updated_at: other
        // writes to the row (for example the correctness-display acknowledgement)
        // must not make a legitimate edit look like a conflicting save.
        const precondition = await tx.itemResponse.updateMany({
          where: {
            id: response.id,
            revision_count: response.revision_count,
            selected_option: response.selected_option,
            reasoning_text: response.reasoning_text,
            confidence_rating: response.confidence_rating
          },
          data: { updated_at: now }
        });
        if (precondition.count !== 1) {
          throw publicConflict("This response was just changed by another save. Refresh and try again.");
        }
        await tx.itemResponse.update({
          where: { id: response.id },
          data: {
            selected_option: nextSelectedOption,
            correctness: correctnessFor(nextSelectedOption, response.correct_option_snapshot),
            reasoning_text: nextReasoning,
            confidence_rating: nextConfidence,
            skipped_item: false,
            skipped_reasoning: nextReasoning ? false : response.skipped_reasoning,
            skipped_confidence: nextConfidence ? false : response.skipped_confidence,
            revision_count: { increment: 1 },
            client_submission_id: data.client_action_id ?? response.client_submission_id
          }
        });
        });
        await prisma.assessmentSession.update({
          where: { id: context.session.id },
          data: { last_activity_at: now }
        });
        await logStudentShownTurn({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          phase: context.session.current_phase,
          actor_type: "student",
          message_text: studentResponseEditMessage({
            item_order: context.item.item_order,
            changed_fields: changedFields,
            selected_option: nextSelectedOption,
            reasoning_text: nextReasoning,
            confidence_rating: nextConfidence,
            no_tempting_option: nextNoTemptingOption,
            tempting_option: nextTemptingOption,
            tempting_option_reason: nextTemptingReason
          }),
          structured_payload: structuredPayload,
          created_at: now
        });
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "student_response_edit_submitted",
          event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
          event_source: "frontend",
          payload: structuredPayload,
          occurred_at: now
        });

        if (changedFields.includes("answer")) {
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            event_type: "answer_changed",
            event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
            event_source: "frontend",
            payload: structuredPayload,
            occurred_at: now
          });
          if (nextSelectedOption === IDK_OPTION_LABEL) {
            await logProcessEvent({
              assessment_session_db_id: context.session.id,
              concept_unit_session_db_id: context.conceptUnitSession.id,
              item_db_id: context.item.id,
              event_type: "idk_selected",
              event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
              event_source: "frontend",
              payload: { ...structuredPayload, interpretation: "explicit_uncertainty" },
              occurred_at: now
            });
          }
        }

        if (changedFields.includes("reasoning")) {
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            event_type: "reasoning_edited",
            event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
            event_source: "frontend",
            payload: structuredPayload,
            occurred_at: now
          });
        }

        if (changedFields.includes("confidence")) {
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            event_type: "confidence_changed",
            event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
            event_source: "frontend",
            payload: structuredPayload,
            occurred_at: now
          });
        }

        if (changedFields.includes("tempting_option")) {
          await logStudentShownTurn({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            phase: context.session.current_phase,
            actor_type: "student",
            message_text: resetTemptingEvidence
              ? "I changed my answer."
              : nextNoTemptingOption
              ? "No other option was tempting."
              : nextTemptingReason
                ? `Option ${nextTemptingOption} was tempting because ${/[.!?]$/.test(nextTemptingReason.trim()) ? nextTemptingReason.trim() : `${nextTemptingReason.trim()}.`}`
                : `Option ${nextTemptingOption} was tempting.`,
            structured_payload: {
              source: context.isTransferItem ? "transfer_tempting_option" : "initial_tempting_option",
              item_public_id: context.item.item_public_id,
              no_tempting_option: nextNoTemptingOption,
              tempting_option: nextTemptingOption,
              tempting_option_reason: nextTemptingReason,
              tempting_evidence_reset_reason: resetTemptingEvidence ? "answer_changed_to_tempting_option" : null,
              item_context: context.isTransferItem ? "transfer" : "initial"
            },
            created_at: now
          });
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: context.item.id,
            event_type: "tempting_option_changed",
            event_category: context.isTransferItem ? "transfer_item" : "initial_administration",
            event_source: "frontend",
            payload: structuredPayload,
            occurred_at: now
          });
        }
      }

      let nextState = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      });
      if (nextState.assessment_state === "ITEM_COMPLETE" &&
          nextState.current_item?.item_public_id === input.item_public_id) {
        const editedResponse = await prisma.itemResponse.findUniqueOrThrow({ where: { id: response.id } });
        nextState = await advanceAfterTemptingEvidence(
          input, context, nextState, editedResponse, data, true, nextTemptingOption
        );
      }
      const result = {
        edit_status: changedFields.length > 0 ? "updated" : "unchanged",
        changed_fields: changedFields,
        state: nextState
      };
      assertStudentPayloadIsSafe(result);
      return result;
    }
  });
}

export async function submitItemResponse(input: {
  student_user_db_id: string;
  session_public_id: string;
  item_public_id: string;
  data: unknown;
}) {
  const data = submitActionSchema.parse(input.data);
  // D5 (DESIGN_ALIGNMENT_2026-10-17.md): skipping is not part of the design. Students
  // answer "E - I don't know yet", give a brief or uncertain reason, always choose a
  // confidence level, and may answer "No" to the alternative prompt. The legacy skip
  // flags are rejected so a crafted request cannot erase a recorded answer.
  if (data.skip_item || data.skip_reasoning || data.skip_confidence || data.confirm_skip) {
    throw new StudentAssessmentServiceError(
      "invalid_phase_for_action",
      "Skipping is not available. Choose \"I don't know yet\" or give your best current answer instead.",
      400,
      { reason: "skipping_not_supported" }
    );
  }
  const context = await getActionContext(input);

  return withActionIdempotency({
    assessment_session_db_id: context.session.id,
    research_context: { item_db_id: context.item.id, concept_unit_session_db_id: context.conceptUnitSession.id, phase: context.session.current_phase },
    client_action_id: data.client_action_id,
    action_type: "submit",
    request_payload: data,
    run: async () => {
      const readyState = await assertCurrentItemActionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id,
        item_public_id: input.item_public_id,
        action: "complete_item"
      });
      const response = await getOrCreateItemResponse({
        concept_unit_session_db_id: context.conceptUnitSession.id,
        item: context.item
      });
      const skipItem = data.skip_item;
      if (readyState.assessment_state === "ITEM_COMPLETE" &&
          !data.skip_item && !data.skip_reasoning && !data.skip_confidence && !data.confirm_skip) {
        const evidence = await getLatestTemptingOptionEvidence({
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id
        });
        if (responseMissingFields(response).length === 0 &&
            (evidence?.no_tempting_option || (evidence?.tempting_option && evidence.tempting_option_reason))) {
          return { submission_status: "submitted", state: await advanceAfterTemptingEvidence(
            input, context, readyState, response, data, true, evidence.tempting_option
          ) };
        }
      }
      const tentative = {
        ...response,
        skipped_item: skipItem || response.skipped_item,
        skipped_reasoning: data.skip_reasoning || skipItem || response.skipped_reasoning,
        skipped_confidence: data.skip_confidence || skipItem || response.skipped_confidence,
        selected_option: skipItem ? null : response.selected_option,
        reasoning_text: response.reasoning_text,
        confidence_rating: response.confidence_rating
      };
      const missingFields = responseMissingFields(tentative);
      const hasExplicitSkip = data.skip_item || data.skip_reasoning || data.skip_confidence;

      if (missingFields.length > 0 && !data.confirm_skip && hasExplicitSkip && !skipItem) {
        await prisma.itemResponse.update({
          where: { id: response.id },
          data: {
            skipped_reasoning: tentative.skipped_reasoning,
            skipped_confidence: tentative.skipped_confidence,
            skipped_item: false
          }
        });
        await prisma.assessmentSession.update({
          where: { id: context.session.id },
          data: { last_activity_at: new Date() }
        });
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "missing_evidence_skipped",
          event_category: "initial_administration",
          event_source: "backend",
          payload: {
            item_public_id: context.item.item_public_id,
            skipped_reasoning: data.skip_reasoning,
            skipped_confidence: data.skip_confidence,
            remaining_missing_fields: missingFields
          }
        });

        const result = {
          submission_status: "skip_saved",
          missing_fields: missingFields,
          state: await getStudentSessionState({
            student_user_db_id: input.student_user_db_id,
            session_public_id: input.session_public_id
          })
        };
        assertStudentPayloadIsSafe(result);
        return result;
      }

      if (missingFields.length > 0 && !data.confirm_skip && !hasExplicitSkip) {
        await prisma.itemResponse.update({
          where: { id: response.id },
          data: { missing_evidence_repair_offered: true }
        });
        await updateAssessmentSessionPhase({
          assessment_session_db_id: context.session.id,
          to_phase: "missing_evidence_repair",
          payload: {
            item_public_id: context.item.item_public_id,
            missing_fields: missingFields
          }
        });
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "missing_evidence_detected",
          event_category: "initial_administration",
          event_source: "backend",
          payload: { item_public_id: context.item.item_public_id, missing_fields: missingFields }
        });
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "missing_evidence_repair_prompted",
          event_category: "initial_administration",
          event_source: "backend",
          payload: { item_public_id: context.item.item_public_id, missing_fields: missingFields }
        });

        const result = {
          submission_status: "missing_evidence_repair_required",
          missing_fields: missingFields,
          state: await getStudentSessionState({
            student_user_db_id: input.student_user_db_id,
            session_public_id: input.session_public_id
          })
        };
        assertStudentPayloadIsSafe(result);
        return result;
      }

      const finalSkippedItem = skipItem || (missingFields.includes("answer") && data.confirm_skip);
      const finalSkippedReasoning =
        finalSkippedItem || data.skip_reasoning || (missingFields.includes("reasoning") && data.confirm_skip);
      const finalSkippedConfidence =
        finalSkippedItem || data.skip_confidence || (missingFields.includes("confidence") && data.confirm_skip);
      const selectedOption = finalSkippedItem ? null : response.selected_option;
      const now = new Date();

      await prisma.itemResponse.update({
        where: { id: response.id },
        data: {
          selected_option: selectedOption,
          correctness: correctnessFor(selectedOption, response.correct_option_snapshot),
          skipped_item: finalSkippedItem,
          skipped_reasoning: finalSkippedReasoning,
          skipped_confidence: finalSkippedConfidence,
          item_submitted_at: now,
          item_response_time_ms: response.item_started_at
            ? Math.max(0, now.getTime() - response.item_started_at.getTime())
            : undefined,
          client_submission_id: data.client_action_id ?? response.client_submission_id
        }
      });
      await prisma.assessmentSession.update({
        where: { id: context.session.id },
        data: { last_activity_at: now }
      });

      if (missingFields.length > 0 || hasExplicitSkip) {
        await logProcessEvent({
          assessment_session_db_id: context.session.id,
          concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "missing_evidence_skipped",
          event_category: "initial_administration",
          event_source: "backend",
          payload: {
            item_public_id: context.item.item_public_id,
            missing_fields: missingFields,
            skipped_item: finalSkippedItem,
            skipped_reasoning: finalSkippedReasoning,
            skipped_confidence: finalSkippedConfidence
          },
          occurred_at: now
        });
      }

      if (context.session.current_phase === "missing_evidence_repair") {
        await updateAssessmentSessionPhase({
          assessment_session_db_id: context.session.id,
          to_phase: "initial_item_administration"
        });
      }

      await logProcessEvent({
        assessment_session_db_id: context.session.id,
        concept_unit_session_db_id: context.conceptUnitSession.id,
          item_db_id: context.item.id,
          event_type: "item_submitted",
          event_category: "initial_administration",
          event_source: "backend",
          payload: {
            item_public_id: context.item.item_public_id
          },
          occurred_at: now
        });

      const state = await getStudentSessionState({
        student_user_db_id: input.student_user_db_id,
        session_public_id: input.session_public_id
      });

      if (state.current_item) {
        const nextItem = await prisma.item.findUnique({
          where: { item_public_id: state.current_item.item_public_id },
          select: { id: true, item_public_id: true }
        });

        if (nextItem) {
          await logProcessEvent({
            assessment_session_db_id: context.session.id,
            concept_unit_session_db_id: context.conceptUnitSession.id,
            item_db_id: nextItem.id,
            event_type: "item_presented",
            event_category: "initial_administration",
            event_source: "backend",
            payload: {
              item_public_id: nextItem.item_public_id,
              item_position: state.current_item.initial_item_position,
              initial_item_count: state.progress.initial_item_count
            }
          });
        }
      }

      const result = {
        submission_status: "submitted",
        state
      };
      assertStudentPayloadIsSafe(result);
      return result;
    }
  });
}

export async function submitInitialConceptUnitForPreparation(input: {
  student_user_db_id: string;
  session_public_id: string;
  concept_unit_public_id: string;
  execution_mode?: FormativeExecutionMode;
}) {
  const owned = await getOwnedSession(input);
  // The sealed evidence and its durable work item commit together. No provider runs in this transaction.
  const job = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${owned.id}::uuid FOR UPDATE`;
    await assertActiveStudentAccount(input.student_user_db_id, tx);
    const session = await tx.assessmentSession.findUniqueOrThrow({
      where: { id: owned.id }, include: { current_concept_unit: true }
    });
    if (resolveCanonicalAttemptLifecycle(session).terminal || session.status !== "active" || session.automation_paused_at) {
      throw publicConflict("This attempt is not active. Refresh to see its current state.");
    }
    if (session.current_concept_unit?.concept_unit_public_id !== input.concept_unit_public_id) {
      throw new StudentAssessmentServiceError("concept_unit_not_current", "The requested topic is not current.", 409);
    }
    const unit = await tx.conceptUnitSession.findUniqueOrThrow({
      where: { assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id, concept_unit_db_id: session.current_concept_unit.id
      } }
    });
    const continuedWithoutFeedback = await tx.processEvent.findFirst({ where: {
      assessment_session_db_id: session.id, concept_unit_session_db_id: unit.id,
      event_type: "initial_feedback_skipped", event_source: "backend"
    }, select: { id: true } });
    if (continuedWithoutFeedback) throw publicConflict("You already continued without feedback for this topic.");
    const items = await tx.item.findMany({
      where: { concept_unit_db_id: unit.concept_unit_db_id, status: "published", included_in_published_set: true },
      select: { id: true, item_public_id: true }
    });
    const responses = await tx.itemResponse.findMany({
      where: { concept_unit_session_db_id: unit.id, item_submitted_at: { not: null } },
      select: { item_db_id: true }
    });
    const submitted = new Set(responses.map((response) => response.item_db_id));
    const incomplete = items.filter((item) => !submitted.has(item.id));
    if (!items.length || incomplete.length) {
      throw new StudentAssessmentServiceError("missing_evidence_confirmation_required",
        "Please answer every question before you finish the review.", 409,
        { incomplete_item_public_ids: incomplete.map((item) => item.item_public_id) });
    }
    const now = new Date();
    if (!unit.initial_completed_at) {
      if (!["initial_item_administration", "missing_evidence_repair", "initial_concept_unit_completed"].includes(session.current_phase)) {
        throw publicConflict("This attempt cannot be submitted yet. Please answer every question first.");
      }
      await tx.conceptUnitSession.update({ where: { id: unit.id }, data: { status: "initial_completed", initial_completed_at: now } });
      if (session.current_phase === "missing_evidence_repair") {
        await updateAssessmentSessionPhase({ assessment_session_db_id: session.id, to_phase: "initial_item_administration" }, tx);
      }
      await updateAssessmentSessionPhase({ assessment_session_db_id: session.id, to_phase: "initial_concept_unit_completed" }, tx);
      await logProcessEvent({
        assessment_session_db_id: session.id, concept_unit_session_db_id: unit.id,
        event_type: "package_submitted", event_category: "initial_administration", event_source: "backend",
        payload: { concept_unit_public_id: input.concept_unit_public_id }, occurred_at: now
      }, tx);
      await updateAssessmentSessionPhase({ assessment_session_db_id: session.id, to_phase: "profiling_pending" }, tx);
    }
    await markInitialAnswerExplanationsRevealed({
      concept_unit_session_db_id: unit.id, item_db_ids: items.map((item) => item.id), revealed_at: now
    }, tx);
    const { responsePackage } = await getOrCreateInitialResponsePackage(unit.id, tx);
    const queued = await enqueueWorkflowJob({
      job_type: "prepare_initial_conversation", assessment_session_db_id: session.id,
      concept_unit_session_db_id: unit.id, idempotency_key: `initial-preparation:${unit.id}`,
      payload: {
        session_public_id: session.session_public_id, concept_unit_public_id: input.concept_unit_public_id,
        response_package_id: responsePackage.id, response_package_hash: hashValue(responsePackage.payload),
        execution_mode: input.execution_mode ?? "production"
      }
    }, tx);
    if (queued.job.status !== "failed") return queued.job;
    if (queued.job.last_error_category === "preparation_source_conflict") {
      throw publicConflict("We could not prepare your feedback, and your instructor needs to check it. Your saved answers have not changed.");
    }
    // Only an explicit student retry reopens an exhausted job; retain its attempt history.
    const retried = await tx.workflowJob.update({ where: { id: queued.job.id }, data: {
      status: "pending", max_attempts: queued.job.attempt_count + 3, run_after: now,
      completed_at: null, last_error_category: null, last_error_message: null
    } });
    await logProcessEvent({
      assessment_session_db_id: session.id, concept_unit_session_db_id: unit.id,
      event_type: "workflow_job_retry_scheduled", event_category: "workflow", event_source: "backend",
      payload: { job_public_id: retried.job_public_id, reason: "student_requested_preparation_retry", attempt_count: retried.attempt_count },
      occurred_at: now
    }, tx);
    return retried;
  }, { timeout: 30_000 });
  return {
    completion_status: job.status === "completed" ? "already_completed" : "accepted",
    state: await getStudentSessionState(input)
  };
}

export async function completeInitialConceptUnitAdministration(input: {
  student_user_db_id: string;
  session_public_id: string;
  concept_unit_public_id: string;
  execution_mode?: FormativeExecutionMode;
  assert_preparation_active?: () => Promise<void>;
  /** See prepareInitialInterpretationV8: set by the preparation job while it has attempts left. */
  defer_transient_interpretation_failures?: boolean | (() => boolean);
}) {
  await input.assert_preparation_active?.();
  const owned = await getOwnedSession(input);
  const session = await prisma.assessmentSession.findUniqueOrThrow({
    where: { id: owned.id },
    include: { current_concept_unit: true }
  });

  if (!session.current_concept_unit) {
    throw publicConflict("No current concept unit is set for this session.");
  }

  if (session.current_concept_unit.concept_unit_public_id !== input.concept_unit_public_id) {
    throw new StudentAssessmentServiceError(
      "concept_unit_not_current",
      "The requested concept unit is not the current concept unit.",
      409
    );
  }

  const conceptUnitSession = await prisma.conceptUnitSession.findUnique({
    where: {
      assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id,
        concept_unit_db_id: session.current_concept_unit.id
      }
    }
  });

  if (!conceptUnitSession) {
    throw new StudentAssessmentServiceError(
      "concept_unit_not_current",
      "Current concept-unit session was not found.",
      409
    );
  }

  const replayingCompletedPackage = session.current_phase === "profiling_pending" || Boolean(conceptUnitSession.initial_completed_at);

  const items = await prisma.item.findMany({
    where: {
      concept_unit_db_id: session.current_concept_unit.id,
      status: "published",
      included_in_published_set: true
    },
    orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
    include: {
      media_assets: {
        where: { active: true },
        orderBy: [{ order_index: "asc" }, { created_at: "asc" }]
      }
    }
  });
  const responses = await prisma.itemResponse.findMany({
    where: {
      concept_unit_session_db_id: conceptUnitSession.id,
      item_db_id: { in: items.map((item) => item.id) }
    },
    select: { item_db_id: true, item_submitted_at: true }
  });
  const submittedIds = new Set(
    responses.filter((response) => response.item_submitted_at).map((response) => response.item_db_id)
  );
  const incomplete = items
    .filter((item) => !submittedIds.has(item.id))
    .map((item) => item.item_public_id);

  if (incomplete.length > 0) {
    throw new StudentAssessmentServiceError(
      "missing_evidence_confirmation_required",
      "Every included item needs a submitted response or explicit skip before concept-unit completion.",
      409,
      { incomplete_item_public_ids: incomplete }
    );
  }

  if (!replayingCompletedPackage) {
    const currentState = await getStudentSessionState(input);
    assertActionAllowedForState({
      assessment_state: currentState.assessment_state,
      action: "submit_package"
    });

    const now = new Date();
    await prisma.conceptUnitSession.update({
      where: { id: conceptUnitSession.id },
      data: {
        status: "initial_completed",
        initial_completed_at: now
      }
    });

    if (session.current_phase === "missing_evidence_repair") {
      await updateAssessmentSessionPhase({
        assessment_session_db_id: session.id,
        to_phase: "initial_item_administration"
      });
    }

    await updateAssessmentSessionPhase({
      assessment_session_db_id: session.id,
      to_phase: "initial_concept_unit_completed"
    });
    await logProcessEvent({
      assessment_session_db_id: session.id,
      concept_unit_session_db_id: conceptUnitSession.id,
      event_type: "package_submitted",
      event_category: "initial_administration",
      event_source: "backend",
      payload: {
        concept_unit_public_id: session.current_concept_unit.concept_unit_public_id
      },
      occurred_at: now
    });
    await updateAssessmentSessionPhase({
      assessment_session_db_id: session.id,
      to_phase: "profiling_pending"
    });
  }

  await markInitialAnswerExplanationsRevealed({
    concept_unit_session_db_id: conceptUnitSession.id,
    item_db_ids: items.map((item) => item.id),
    revealed_at: new Date()
  });

  // F-A3 (audit F12): seal under the session row lock that response edits take, so a
  // late edit either commits before the snapshot or is refused after it.
  const { status: responsePackageStatus, responsePackage } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
    return getOrCreateInitialResponsePackage(conceptUnitSession.id, tx);
  }, { timeout: 30_000 });
  const identity = packageCompletionIdentity({
    session_public_id: session.session_public_id,
    concept_unit_public_id: session.current_concept_unit.concept_unit_public_id,
    response_package_id: responsePackage.id,
    response_package_payload: responsePackage.payload
  });
  const operation = await findOrCreatePackageCompletionOperation({
    assessment_session_db_id: session.id,
    identity
  });
  const replayedCompletedOperation = isCompletedPackageOperationPayload(operation.record.response_payload);

  await logPackageOperationEventOnce({
    assessment_session_db_id: session.id,
    concept_unit_session_db_id: conceptUnitSession.id,
    event_type: "package_completion_operation_started",
    payload: {
      operation_public_id: identity.operation_public_id,
      operation_version: PACKAGE_COMPLETION_OPERATION_VERSION,
      idempotency_hash: identity.idempotency_hash,
      response_package_hash: identity.response_package_hash,
      already_seen: operation.already_seen,
      replayed_completed_operation: replayedCompletedOperation,
      initial_expected_state: session.current_phase
    }
  });

  let recovery = {
    recovered_stages: [] as string[],
    recovered_from_partial_success: false
  };

  if (!replayedCompletedOperation || input.assert_preparation_active) {
    // Interpretation v8 (docs/AI_MODULE_REDESIGN_2026-10-19.md): one profiling call, then
    // the conversation and its opening. It replaces the profile-integration and planning
    // calls and the second profiling call made at the opening.
    await prepareInitialInterpretationV8({
      concept_unit_session_db_id: conceptUnitSession.id,
      response_package_id: responsePackage.id,
      execution_mode: input.execution_mode,
      assert_preparation_active: input.assert_preparation_active,
      defer_transient_failures: input.defer_transient_interpretation_failures
    });
  }

  await input.assert_preparation_active?.();
  recovery = await reconcilePackageCompletionState({
    concept_unit_session_db_id: conceptUnitSession.id,
    reason: replayedCompletedOperation
      ? "completed_operation_replayed"
      : "package_completion_response",
    operation_public_id: identity.operation_public_id
  });

  const state = await getStudentSessionState(input);
  const outcome = await buildPackageCompletionOutcome({
    session_public_id: session.session_public_id,
    concept_unit_session_db_id: conceptUnitSession.id,
    response_package_status: responsePackageStatus,
    identity,
    already_completed: replayingCompletedPackage || operation.already_seen || replayedCompletedOperation,
    recovery_action: recovery.recovered_from_partial_success
      ? "reconciled"
      : replayedCompletedOperation
        ? "replayed_existing"
        : "completed",
    recovery_metadata: recovery,
    state
  });

  await persistPackageCompletionOutcome({
    assessment_session_db_id: session.id,
    identity,
    outcome
  });
  await logPackageOperationEventOnce({
    assessment_session_db_id: session.id,
    concept_unit_session_db_id: conceptUnitSession.id,
    event_type: "package_completion_operation_completed",
    payload: {
      operation_public_id: outcome.operation_public_id,
      operation_version: PACKAGE_COMPLETION_OPERATION_VERSION,
      final_canonical_state: outcome.canonical_runtime_state,
      workflow_stage: outcome.operation_audit.workflow_stage,
      recovery_status: outcome.operation_audit.recovery_status,
      already_completed: outcome.already_completed,
      safe_warnings: outcome.safe_warnings
    }
  });

  return {
    completion_status: outcome.already_completed ? "already_completed" : "completed",
    next_step:
      outcome.canonical_runtime_state ===
      FORMATIVE_CONVERSATION_CANONICAL_RUNTIME_STATE
        ? "formative_conversation"
        : "formative_activity",
    outcome,
    state
  };
}

export async function submitFormativeActivityResponse(input: {
  student_user_db_id: string;
  session_public_id: string;
  message: string;
  client_message_id: string;
}) {
  const result = await submitChatNativeFormativeActivityResponse(input) as {
    message_status: string;
    targeted_feedback_available: boolean;
  };
  const state = await getStudentSessionState({
    student_user_db_id: input.student_user_db_id,
    session_public_id: input.session_public_id
  });

  const response = {
    ...result,
    state
  };

  assertStudentPayloadIsSafe(response);
  return response;
}

export async function submitRevisionResponse(input: {
  student_user_db_id: string;
  session_public_id: string;
  message: string;
  client_message_id: string;
}) {
  const result = await submitChatNativeRevisionResponse(input) as {
    revision_status: string;
    next_choice_available: boolean;
  };
  const state = await getStudentSessionState({
    student_user_db_id: input.student_user_db_id,
    session_public_id: input.session_public_id
  });
  const response = {
    ...result,
    state
  };

  assertStudentPayloadIsSafe(response);
  return response;
}

export async function submitNextChoice(input: {
  student_user_db_id: string;
  session_public_id: string;
  choice: "move_next" | "try_another";
  client_action_id: string;
}) {
  const result = await submitChatNativeNextChoice(input) as {
    choice_status: string;
    message?: string;
  };
  const state = await getStudentSessionState({
    student_user_db_id: input.student_user_db_id,
    session_public_id: input.session_public_id
  });
  const response = {
    ...result,
    state
  };

  assertStudentPayloadIsSafe(response);
  return response;
}

export async function ingestFrontendProcessEvents(input: {
  student_user_db_id: string;
  session_public_id: string;
  data: unknown;
}) {
  const validation = frontendEventsInputSchema.safeParse(input.data);

  if (!validation.success) {
    throw new StudentAssessmentServiceError(
      "validation_failed",
      "Frontend process event validation failed.",
      400,
      { issues: validation.error.issues }
    );
  }

  const parsed = validation.data;
  const events = "events" in parsed ? parsed.events : [parsed];
  const owned = await getOwnedSession(input);
  return prisma.$transaction(async (tx) => {
    // Serialize acknowledgement deduplication and keep each batch atomic. This stays a row
    // lock (not an advisory lock): sealing the initial response package takes the same lock
    // and copies process-event counts into the sealed package (createResponsePackage), and
    // feedback release takes it before display acknowledgements update item_responses, so a
    // batch must commit wholly before or after those transactions.
    await tx.$queryRaw(Prisma.sql`SELECT id FROM assessment_sessions WHERE id = ${owned.id}::uuid FOR UPDATE`);
    const session = await tx.assessmentSession.findUniqueOrThrow({
      where: { id: owned.id },
      select: {
        id: true,
        assessment_db_id: true,
        current_concept_unit_db_id: true
      }
    });
    const created = [];
    // Within one batch the same question and topic are looked up once. Only rows that were
    // found are remembered; a missing row rejects the whole batch, exactly as before.
    const itemLookups = new Map<string, { id: string; concept_unit_db_id: string }>();
    const conceptUnitSessionLookups = new Map<string, { id: string }>();

    for (const event of events) {
      if (event.event_type === "response_stage_observation") {
        const observation = ResponseObservationPayloadSchema.safeParse(event.payload);
        if (!event.client_event_id || !event.browser_tab_id || !event.item_public_id || !event.client_occurred_at || !observation.success) {
          throw new StudentAssessmentServiceError("validation_failed", "Response-stage observation metadata is invalid.", 400);
        }
      }
      if (event.client_event_id) {
        const existing = await tx.processEvent.findFirst({
          where: {
            assessment_session_db_id: session.id,
            event_source: "frontend",
            payload: { path: ["client_event_id"], equals: event.client_event_id }
          },
          select: { id: true }
        });
        if (existing) continue;
      }
      const itemLookupKey = JSON.stringify([event.item_public_id ?? null, event.concept_unit_public_id ?? null]);
      let item = event.item_public_id ? itemLookups.get(itemLookupKey) ?? null : null;
      if (event.item_public_id && !item) {
        item = await tx.item.findFirst({
          where: {
            item_public_id: event.item_public_id,
            concept_unit: {
              assessment_db_id: session.assessment_db_id,
              concept_unit_public_id: event.concept_unit_public_id
            }
          },
          select: { id: true, concept_unit_db_id: true }
        });
        if (item) itemLookups.set(itemLookupKey, item);
      }
      if (event.item_public_id && !item) {
        throw new StudentAssessmentServiceError("validation_failed", "The process event item does not belong to this assessment context.", 400);
      }
      const conceptUnitDbId = item?.concept_unit_db_id ?? session.current_concept_unit_db_id;
      const conceptUnitSessionLookupKey = event.concept_unit_public_id
        ? `public:${event.concept_unit_public_id}`
        : `db:${conceptUnitDbId ?? ""}`;
      let eventConceptUnitSession = event.concept_unit_public_id || conceptUnitDbId
        ? conceptUnitSessionLookups.get(conceptUnitSessionLookupKey) ?? null
        : null;
      if ((event.concept_unit_public_id || conceptUnitDbId) && !eventConceptUnitSession) {
        eventConceptUnitSession = await tx.conceptUnitSession.findFirst({
          where: {
            assessment_session_db_id: session.id,
            ...(event.concept_unit_public_id
              ? { concept_unit: { concept_unit_public_id: event.concept_unit_public_id } }
              : { concept_unit_db_id: conceptUnitDbId! })
          },
          select: { id: true }
        });
        if (eventConceptUnitSession) conceptUnitSessionLookups.set(conceptUnitSessionLookupKey, eventConceptUnitSession);
      }
      if ((event.concept_unit_public_id || event.item_public_id) && !eventConceptUnitSession) {
        throw new StudentAssessmentServiceError("validation_failed", "The process event topic has not been administered in this session.", 400);
      }
      const serverReceivedAt = new Date();
      const clockSource = event.client_occurred_at ? "frontend_client" : "server_received";
      const payload = {
        ...(event.payload ?? {}),
        client_event_id: event.client_event_id,
        browser_tab_id: event.browser_tab_id,
        client_occurred_at: event.client_occurred_at?.toISOString(),
        server_received_at: serverReceivedAt.toISOString(),
        clock_source: clockSource,
        timing_contract_version: event.event_type === "response_stage_observation" ? "timing-contract-v4" : TIMING_CONTRACT_VERSION,
        timing_source_version: event.event_type === "response_stage_observation" ? RESPONSE_OBSERVATION_VERSION : TIMING_SOURCE_VERSION,
        timing_quality_status: event.client_occurred_at ? "client_timestamp_recorded" : "client_timestamp_missing"
      };
      const payloadBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");

      if (payloadBytes > MAX_EVENT_PAYLOAD_BYTES) {
        throw new StudentAssessmentServiceError(
          "validation_failed",
          "Process event payload is too large.",
          400
        );
      }

      if (displayAcknowledgementEventTypes.has(event.event_type)) {
        const payloadRecord = payload as Record<string, unknown>;
        const displayEventContractVersion =
          typeof payloadRecord.display_event_contract_version === "string"
            ? payloadRecord.display_event_contract_version
            : null;
        const contentId =
          typeof payloadRecord.content_id === "string" && payloadRecord.content_id.trim()
            ? payloadRecord.content_id.trim()
            : null;

        if (![DISPLAY_EVENT_CONTRACT_VERSION, FEEDBACK_DISPLAY_VERSION].includes(displayEventContractVersion ?? "") || !contentId) {
          throw new StudentAssessmentServiceError(
            "validation_failed",
            "Display acknowledgement metadata is incomplete.",
            400
          );
        }

        if (event.event_type === "formative_feedback_shown" && displayEventContractVersion !== FEEDBACK_DISPLAY_VERSION) {
          throw new StudentAssessmentServiceError("validation_failed", "Tutor display observations require the current contract.", 400);
        }
        if (displayEventContractVersion === FEEDBACK_DISPLAY_VERSION) {
          if (!event.client_event_id || !event.browser_tab_id || !event.client_occurred_at ||
              !event.concept_unit_public_id || !eventConceptUnitSession ||
              payloadRecord.observation_method !== "partial_viewport_500ms" || payloadRecord.minimum_visible_ms !== 500) {
            throw new StudentAssessmentServiceError("validation_failed", "Feedback display context is incomplete.", 400);
          }
          let content: string;
          if (event.event_type === "formative_feedback_shown") {
            const sequence = payloadRecord.source_turn_sequence_index;
            if (!Number.isSafeInteger(sequence) || Number(sequence) <= 0 || event.item_public_id) {
              throw new StudentAssessmentServiceError("validation_failed", "Invalid tutor display reference.", 400);
            }
            const turn = await tx.conversationTurn.findFirst({ where: {
              assessment_session_db_id: session.id, concept_unit_session_db_id: eventConceptUnitSession.id,
              sequence_index: Number(sequence), actor_type: "agent", message_text: { not: null },
              formative_conversation_session: { conversation_public_id: String(payloadRecord.conversation_public_id ?? "") }
            }, select: { id: true } });
            if (!turn || studentTurnId(turn.id) !== payloadRecord.turn_id || payloadRecord.content_kind !== "formative_tutor_message") {
              throw new StudentAssessmentServiceError("validation_failed", "Tutor display reference does not belong to this conversation.", 400);
            }
            content = `turn:${payloadRecord.turn_id}`;
          } else if (event.event_type === "item_correctness_status_shown" || event.event_type === "package_results_shown") {
            const itemDisplay = event.event_type === "item_correctness_status_shown";
            if ((itemDisplay ? !item : Boolean(item)) || payloadRecord.content_kind !== (itemDisplay ? "item_feedback" : "package_summary")) {
              throw new StudentAssessmentServiceError("validation_failed", "Feedback display kind is invalid.", 400);
            }
            const released = await tx.itemResponse.findFirst({ where: {
              concept_unit_session_db_id: eventConceptUnitSession.id,
              ...(itemDisplay ? { item_db_id: item!.id } : {}),
              answer_explanation_revealed: true, item_submitted_at: { not: null }
            }, select: { id: true } });
            if (!released) throw new StudentAssessmentServiceError("validation_failed", "Feedback is not released for this context.", 400);
            content = itemDisplay ? `item:${event.item_public_id}` : "initial-results";
          } else {
            throw new StudentAssessmentServiceError("validation_failed", "Unsupported current display observation.", 400);
          }
          if (contentId !== feedbackContentId(input.session_public_id, event.concept_unit_public_id, content)) {
            throw new StudentAssessmentServiceError("validation_failed", "Feedback content identity is invalid.", 400);
          }
        }

        const existingAcknowledgement = await tx.processEvent.findFirst({
          where: {
            assessment_session_db_id: session.id,
            event_type: event.event_type,
            event_source: "frontend",
            payload: {
              path: ["content_id"],
              equals: contentId
            }
          },
          select: { id: true }
        });

        if (existingAcknowledgement) {
          continue;
        }

        if (eventConceptUnitSession && (
          (event.event_type === "package_results_shown" && displayEventContractVersion === DISPLAY_EVENT_CONTRACT_VERSION) ||
          (event.event_type === "item_correctness_status_shown" && displayEventContractVersion === FEEDBACK_DISPLAY_VERSION && item)
        )) {
          await tx.itemResponse.updateMany({
            where: {
              concept_unit_session_db_id: eventConceptUnitSession.id,
              ...(displayEventContractVersion === FEEDBACK_DISPLAY_VERSION ? { item_db_id: item!.id } : {}),
              answer_explanation_revealed: true,
              student_display_acknowledged_at: null
            },
            data: {
              student_display_acknowledged_at: new Date()
            }
          });
        }
      }

      created.push(
        await logProcessEvent({
          assessment_session_db_id: session.id,
          concept_unit_session_db_id: eventConceptUnitSession?.id,
          item_db_id: item?.id,
          event_type: event.event_type,
          event_category: event.event_category,
          event_source: "frontend",
          visibility_duration_ms: event.visibility_duration_ms,
          pause_duration_ms: event.pause_duration_ms,
          payload,
          occurred_at: event.client_occurred_at ?? serverReceivedAt
        }, tx)
      );
    }

    return {
      accepted_event_count: created.length
    };
  });
}

export async function exitStudentAssessmentSession(input: {
  student_user_db_id: string;
  session_public_id: string;
}) {
  const owned = await getOwnedSession(input);
  const session = await prisma.assessmentSession.findUniqueOrThrow({
    where: { id: owned.id },
    select: {
      id: true,
      session_public_id: true,
      attempt_number: true,
      current_phase: true,
      current_concept_unit_db_id: true,
      status: true,
      completed_at: true,
      resume_phase: true,
      resume_context: true,
      updated_at: true
    }
  });

  const lifecycle = resolveCanonicalAttemptLifecycle(session);
  if (lifecycle.terminal) {
    const commandResult = await prisma.$transaction((tx) =>
      createCommittedLifecycleOperation(tx, {
        command_type: "pause_attempt",
        actor_type: "student",
        target_session_public_id: session.session_public_id,
        prior_lifecycle: lifecycle,
        resulting_lifecycle: lifecycle,
        resulting_session_public_id: session.session_public_id,
        resulting_attempt_number: session.attempt_number,
        assessment_session_db_id: session.id,
        mutation_committed: false,
        already_satisfied: true,
        recovered: true,
        canonical_destination: "assessment_list",
        safe_response_code:
          lifecycle.terminal_status === "completed" ? "already_completed" : "already_ended"
      })
    );

    return {
      exit_status:
        lifecycle.terminal_status === "completed" ? "already_completed" : "already_ended",
      can_resume: false,
      terminal_status: lifecycle.terminal_status,
      command_result: commandResult
    };
  }

  if (lifecycle.canonical_status === "paused") {
    const commandResult = await prisma.$transaction((tx) =>
      createCommittedLifecycleOperation(tx, {
        command_type: "pause_attempt",
        actor_type: "student",
        target_session_public_id: session.session_public_id,
        prior_lifecycle: lifecycle,
        resulting_lifecycle: lifecycle,
        resulting_session_public_id: session.session_public_id,
        resulting_attempt_number: session.attempt_number,
        assessment_session_db_id: session.id,
        mutation_committed: false,
        already_satisfied: true,
        recovered: true,
        canonical_destination: "session",
        safe_response_code: "already_paused"
      })
    );

    return {
      exit_status: "already_paused",
      can_resume: true,
      lifecycle_version: lifecycle.lifecycle_version,
      command_result: commandResult
    };
  }

  // An attempt held for review or in an inconsistent state cannot be paused, but the
  // student can always leave the page: nothing changes and they return to the list.
  if (!lifecycle.can_pause && (lifecycle.canonical_status === "needs_review" || lifecycle.canonical_status === "inconsistent")) {
    return {
      exit_status: "left_without_pause",
      can_resume: lifecycle.can_resume,
      lifecycle_version: lifecycle.lifecycle_version,
      command_result: null
    };
  }

  if (!lifecycle.can_pause) {
    throw new StudentAssessmentServiceError(
      lifecycle.blocking_reason === "attempt_needs_review"
        ? "attempt_needs_review"
        : lifecycle.blocking_reason === "attempt_state_inconsistent"
          ? "attempt_state_inconsistent"
          : "attempt_not_pauseable",
      "This attempt cannot be paused in its current state.",
      409,
      {
        canonical_status: lifecycle.canonical_status,
        consistency_issues: lifecycle.consistency_issues,
        lifecycle_version: lifecycle.lifecycle_version
      }
    );
  }

  const stateBeforeExit = await getStudentSessionState(input);
  const now = new Date();
  const commandResult = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${owned.id}::uuid FOR UPDATE`;
    const session = await tx.assessmentSession.findUniqueOrThrow({ where: { id: owned.id } });
    const lifecycle = resolveCanonicalAttemptLifecycle(session);
    if (lifecycle.terminal || lifecycle.canonical_status === "paused") {
      return createCommittedLifecycleOperation(tx, {
        command_type: "pause_attempt", actor_type: "student",
        target_session_public_id: session.session_public_id, prior_lifecycle: lifecycle,
        resulting_lifecycle: lifecycle, resulting_session_public_id: session.session_public_id,
        resulting_attempt_number: session.attempt_number, assessment_session_db_id: session.id,
        mutation_committed: false, already_satisfied: true, recovered: true,
        canonical_destination: "assessment_list",
        safe_response_code: lifecycle.terminal ? "already_ended" : "already_paused"
      });
    }
    if (!lifecycle.can_pause) {
      throw new StudentAssessmentServiceError("attempt_not_pauseable", "This attempt is no longer available to pause.", 409);
    }
    const updated = await tx.assessmentSession.update({
      where: { id: session.id },
      data: {
        status: "paused",
        resume_phase: session.current_phase,
        resume_context: toPrismaJson({
          next_step: stateBeforeExit.next_step,
          current_concept_unit_public_id:
            stateBeforeExit.current_concept_unit?.concept_unit_public_id ?? null,
          current_item_public_id: stateBeforeExit.current_item?.item_public_id ?? null
        })
      },
      select: {
        id: true,
        session_public_id: true,
        status: true,
        current_phase: true,
        resume_phase: true,
        resume_context: true,
        completed_at: true,
        attempt_number: true,
        updated_at: true
      }
    });
    await txLogProcessEvent(tx, {
      assessment_session_db_id: session.id,
      event_type: "attempt_paused",
      event_category: "attempt_lifecycle",
      event_source: "backend",
      payload: {
        reason: "student_requested_pause",
        preserved_phase: session.current_phase,
        next_step: stateBeforeExit.next_step,
        current_concept_unit_public_id: stateBeforeExit.current_concept_unit?.concept_unit_public_id ?? null,
        current_item_public_id: stateBeforeExit.current_item?.item_public_id ?? null,
        operation_identity: stableHash({
          command: "pause_attempt",
          actor: input.student_user_db_id,
          session_public_id: input.session_public_id,
          lifecycle_version: lifecycle.lifecycle_version
        })
      },
      occurred_at: now
    });
    await txLogProcessEvent(tx, {
      assessment_session_db_id: session.id,
      event_type: "session_paused",
      event_category: "session",
      event_source: "backend",
      payload: {
        reason: "student_requested_pause",
        preserved_phase: session.current_phase,
        operation_identity: stableHash({
          command: "pause_attempt",
          actor: input.student_user_db_id,
          session_public_id: input.session_public_id,
          lifecycle_version: lifecycle.lifecycle_version
        })
      },
      occurred_at: now
    });

    return createCommittedLifecycleOperation(tx, {
      command_type: "pause_attempt",
      actor_type: "student",
      target_session_public_id: session.session_public_id,
      prior_lifecycle: lifecycle,
      resulting_lifecycle: resolveCanonicalAttemptLifecycle(updated),
      resulting_session_public_id: updated.session_public_id,
      resulting_attempt_number: updated.attempt_number,
      assessment_session_db_id: updated.id,
      mutation_committed: true,
      already_satisfied: false,
      recovered: false,
      canonical_destination: "assessment_list",
      safe_response_code: "paused"
    });
  });

  return {
    exit_status: commandResult.safe_response_code,
    can_resume: commandResult.canonical_status === "paused",
    lifecycle_version: lifecycle.lifecycle_version,
    command_result: commandResult
  };
}

export async function endStudentAssessmentAttempt(input: {
  student_user_db_id: string;
  session_public_id: string;
  reason?: string | null;
}) {
  const owned = await getOwnedSession(input);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM assessment_sessions WHERE id = ${owned.id}::uuid FOR UPDATE`;
    const session = await tx.assessmentSession.findUniqueOrThrow({
      where: { id: owned.id },
      select: {
        id: true,
        session_public_id: true,
        attempt_number: true,
        current_concept_unit_db_id: true,
        needs_review_reason: true,
        current_phase: true,
        status: true,
        completed_at: true,
        resume_phase: true,
        resume_context: true,
        updated_at: true
      }
    });

    const lifecycle = resolveCanonicalAttemptLifecycle(session);
    if (lifecycle.canonical_status === "completed") {
      const existingRecoveryEventCount = await tx.processEvent.count({
        where: {
          assessment_session_db_id: session.id,
          event_type: "attempt_end_recovered"
        }
      });

      if (existingRecoveryEventCount === 0) {
        await txLogProcessEvent(tx, {
          assessment_session_db_id: session.id,
          event_type: "attempt_end_recovered",
          event_category: "attempt_lifecycle",
          event_source: "backend",
          payload: {
            recovery: "already_completed",
            lifecycle_version: lifecycle.lifecycle_version,
            operation_identity: stableHash({
              command: "end_attempt",
              actor: input.student_user_db_id,
              session_public_id: input.session_public_id,
              lifecycle_version: lifecycle.lifecycle_version
            })
          },
          occurred_at: new Date()
        });
      }

      const commandResult = await createCommittedLifecycleOperation(tx, {
        command_type: "end_attempt",
        actor_type: "student",
        target_session_public_id: session.session_public_id,
        prior_lifecycle: lifecycle,
        resulting_lifecycle: lifecycle,
        resulting_session_public_id: session.session_public_id,
        resulting_attempt_number: session.attempt_number,
        assessment_session_db_id: session.id,
        mutation_committed: false,
        already_satisfied: true,
        recovered: true,
        canonical_destination: "assessment_list",
        safe_response_code: "already_completed"
      });

      return {
        end_status: "already_completed",
        can_resume: false,
        terminal_status: "completed",
        lifecycle_version: lifecycle.lifecycle_version,
        command_result: commandResult
      };
    }

    if (lifecycle.canonical_status === "ended_by_student") {
      const existingRecoveryEventCount = await tx.processEvent.count({
        where: {
          assessment_session_db_id: session.id,
          event_type: "attempt_end_recovered"
        }
      });

      if (existingRecoveryEventCount === 0) {
        await txLogProcessEvent(tx, {
          assessment_session_db_id: session.id,
          event_type: "attempt_end_recovered",
          event_category: "attempt_lifecycle",
          event_source: "backend",
          payload: {
            recovery: "already_ended",
            lifecycle_version: lifecycle.lifecycle_version,
            operation_identity: stableHash({
              command: "end_attempt",
              actor: input.student_user_db_id,
              session_public_id: input.session_public_id,
              lifecycle_version: lifecycle.lifecycle_version
            })
          },
          occurred_at: new Date()
        });
      }

      const commandResult = await createCommittedLifecycleOperation(tx, {
        command_type: "end_attempt",
        actor_type: "student",
        target_session_public_id: session.session_public_id,
        prior_lifecycle: lifecycle,
        resulting_lifecycle: lifecycle,
        resulting_session_public_id: session.session_public_id,
        resulting_attempt_number: session.attempt_number,
        assessment_session_db_id: session.id,
        mutation_committed: false,
        already_satisfied: true,
        recovered: true,
        canonical_destination: "assessment_list",
        safe_response_code: "already_ended"
      });

      return {
        end_status: "already_ended",
        can_resume: false,
        terminal_status: "ended_by_student",
        lifecycle_version: lifecycle.lifecycle_version,
        command_result: commandResult
      };
    }

    if (!lifecycle.can_end) {
      throw new StudentAssessmentServiceError(
        lifecycle.blocking_reason === "attempt_needs_review"
          ? "attempt_needs_review"
          : lifecycle.blocking_reason === "attempt_state_inconsistent"
            ? "attempt_state_inconsistent"
            : "attempt_not_endable",
        "This attempt cannot be ended in its current state.",
        409,
        {
          canonical_status: lifecycle.canonical_status,
          consistency_issues: lifecycle.consistency_issues,
          lifecycle_version: lifecycle.lifecycle_version
        }
      );
    }

    const now = new Date();
    // Resolve the technical reason from persisted work, never a client claim.
    const failedPreparation = await tx.workflowJob.findFirst({ where: {
      assessment_session_db_id: session.id, job_type: "prepare_initial_conversation", status: "failed",
      concept_unit_session: { concept_unit_db_id: session.current_concept_unit_db_id ?? "00000000-0000-0000-0000-000000000000" }
    }, select: { job_public_id: true, concept_unit_session_db_id: true, last_error_category: true } });
    const reason = failedPreparation ? "initial_feedback_unavailable" : input.reason?.trim() || "student_requested_end";
    if (failedPreparation?.concept_unit_session_db_id) {
      await tx.conceptUnitSession.update({ where: { id: failedPreparation.concept_unit_session_db_id },
        data: { followup_status: "incomplete" } });
      await tx.assessmentSession.update({ where: { id: session.id }, data: { needs_review: true,
        needs_review_reason: [session.needs_review_reason,
          "Initial AI feedback unavailable; student ended the attempt with learning support incomplete."].filter(Boolean).join("\n") } });
      await txLogProcessEvent(tx, { assessment_session_db_id: session.id,
        concept_unit_session_db_id: failedPreparation.concept_unit_session_db_id,
        event_type: "initial_feedback_terminated", event_category: "workflow", event_source: "backend",
        payload: { policy_version: "initial-feedback-failure-termination-v1", job_public_id: failedPreparation.job_public_id,
          failure_reason: failedPreparation.last_error_category, actor_type: "student", destination: "end_attempt",
          learning_support_completed: false, from_phase: session.current_phase, to_phase: "student_exited" }, occurred_at: now });
    }

    await txLogProcessEvent(tx, {
      assessment_session_db_id: session.id,
      event_type: "attempt_end_requested",
      event_category: "attempt_lifecycle",
      event_source: "backend",
      payload: {
        requested_by: "student",
        prior_status: session.status,
        prior_phase: session.current_phase,
        reason,
        operation_identity: stableHash({
          command: "end_attempt",
          actor: input.student_user_db_id,
          session_public_id: input.session_public_id,
          lifecycle_version: lifecycle.lifecycle_version
        })
      },
      occurred_at: now
    });

    const updated = await tx.assessmentSession.update({
      where: { id: session.id },
      data: {
        status: "student_exited",
        current_phase: "student_exited",
        resume_phase: null,
        resume_context: Prisma.JsonNull,
        last_activity_at: now
      },
      select: {
        id: true,
        session_public_id: true,
        status: true,
        current_phase: true,
        resume_phase: true,
        resume_context: true,
        completed_at: true,
        attempt_number: true,
        updated_at: true
      }
    });

    const conversations = await tx.formativeConversationSession.findMany({
      where: { assessment_session_db_id: session.id, status: { in: ["active", "paused"] } },
      select: { id: true, conversation_public_id: true }
    });
    for (const conversation of conversations) {
      await tx.formativeConversationSession.update({
        where: { id: conversation.id },
        data: {
          status: "ended", ended_at: now, paused_at: null,
          lifecycle_reason: "student_ended_attempt", last_activity_at: now,
          concurrency_version: { increment: 1 }
        }
      });
      await recordFormativeConversationLifecycleEvent({
        conversation_public_id: conversation.conversation_public_id,
        client_event_id: `attempt-ended:${session.session_public_id}`,
        event_type: "conversation_ended", event_source: "backend",
        observed_interval_duration_ms: null, client_instance_id: null, occurred_at: now
      }, tx);
    }

    await tx.workflowJob.updateMany({
      where: { assessment_session_db_id: session.id, job_type: "prepare_initial_conversation", status: { in: ["pending", "running", "retryable"] } },
      data: { status: "cancelled", locked_at: null, locked_by: null, completed_at: now }
    });

    await txLogProcessEvent(tx, {
      assessment_session_db_id: session.id,
      event_type: "attempt_ended_by_student",
      event_category: "attempt_lifecycle",
      event_source: "backend",
      payload: {
        prior_status: session.status,
        prior_phase: session.current_phase,
        terminal_status: "ended_by_student",
        reason,
        operation_identity: stableHash({
          command: "end_attempt",
          actor: input.student_user_db_id,
          session_public_id: input.session_public_id,
          lifecycle_version: lifecycle.lifecycle_version
        })
      },
      occurred_at: now
    });
    await txLogProcessEvent(tx, {
      assessment_session_db_id: session.id,
      event_type: "session_exited",
      event_category: "session",
      event_source: "backend",
      payload: {
        reason,
        terminal_status: "ended_by_student",
        operation_identity: stableHash({
          command: "end_attempt",
          actor: input.student_user_db_id,
          session_public_id: input.session_public_id,
          lifecycle_version: lifecycle.lifecycle_version
        })
      },
      occurred_at: now
    });

    const commandResult = await createCommittedLifecycleOperation(tx, {
      command_type: "end_attempt",
      actor_type: "student",
      target_session_public_id: session.session_public_id,
      prior_lifecycle: lifecycle,
      resulting_lifecycle: resolveCanonicalAttemptLifecycle(updated),
      resulting_session_public_id: updated.session_public_id,
      resulting_attempt_number: updated.attempt_number,
      assessment_session_db_id: updated.id,
      mutation_committed: true,
      already_satisfied: false,
      recovered: false,
      canonical_destination: "assessment_list",
      safe_response_code: "ended_by_student"
    });

    return {
      end_status: "ended_by_student",
      can_resume: false,
      terminal_status: "ended_by_student",
      lifecycle_version: updated.updated_at.toISOString(),
      command_result: commandResult
    };
  }, { maxWait: 5_000, timeout: 20_000 });
}

export async function getStudentReviewResponses(input: {
  student_user_db_id: string;
  session_public_id: string;
}) {
  const owned = await getOwnedSession(input);
  const session = await prisma.assessmentSession.findUniqueOrThrow({
    where: { id: owned.id },
    include: {
      current_concept_unit: true
    }
  });

  if (!session.current_concept_unit) {
    throw publicConflict("No current concept unit is set for this session.");
  }

  const conceptUnitSession = await prisma.conceptUnitSession.findUnique({
    where: {
      assessment_session_db_id_concept_unit_db_id: {
        assessment_session_db_id: session.id,
        concept_unit_db_id: session.current_concept_unit.id
      }
    },
    include: {
      item_responses: true
    }
  });

  const items = await prisma.item.findMany({
    where: {
      concept_unit_db_id: session.current_concept_unit.id,
      status: "published",
      included_in_published_set: true
    },
    orderBy: [{ item_order: "asc" }, { created_at: "asc" }],
    include: {
      media_assets: {
        where: { active: true },
        orderBy: [{ order_index: "asc" }, { created_at: "asc" }]
      }
    }
  });
  const responsesByItemId = new Map(
    (conceptUnitSession?.item_responses ?? []).map((response) => [response.item_db_id, response])
  );
  const locked =
    isTerminalAssessmentSession(session) ||
    Boolean(conceptUnitSession?.initial_completed_at) ||
    session.current_phase === "initial_concept_unit_completed" ||
    session.current_phase === "profiling_pending" ||
    session.current_phase === "profiling_completed" ||
    session.current_phase === "planning_pending" ||
    session.current_phase === "planning_completed" ||
    session.current_phase === "followup_active" ||
    session.current_phase === "followup_profile_update_pending" ||
    session.current_phase === "followup_planning_update_pending" ||
    session.current_phase === "followup_stopped" ||
    session.current_phase === "session_completed";
  const currentState = await getStudentSessionState(input);
  const reviewItems = await Promise.all(
    items.map(async (item) => {
      const response = responsesByItemId.get(item.id) ?? null;
      const temptingOptionEvidence = conceptUnitSession
        ? await getLatestTemptingOptionEvidence({
            concept_unit_session_db_id: conceptUnitSession.id,
            item_db_id: item.id
          })
        : null;

      return {
        ...serializeStudentSafeItem(item, response, null, initialItemMeta(item, items)),
        missing_fields: responseMissingFields(response),
        can_edit: !locked,
        is_current: currentState.current_item?.item_public_id === item.item_public_id,
        no_tempting_option: temptingOptionEvidence?.no_tempting_option ?? false,
        tempting_option: temptingOptionEvidence?.tempting_option ?? null,
        tempting_option_reason: temptingOptionEvidence?.tempting_option_reason ?? null
      };
    })
  );
  const result = {
    session_public_id: session.session_public_id,
    locked,
    current_concept_unit: serializeStudentConceptUnit(session.current_concept_unit),
    items: reviewItems
  };

  assertStudentPayloadIsSafe(result);
  return result;
}

function studentTranscriptMessage(input: {
  actor_type?: string;
  message_text: string | null;
  structured_payload: unknown;
  current_response?: {
    selected_option: string | null;
    reasoning_text: string | null;
    confidence_rating: string | null;
  } | null;
}) {
  const sanitizeVisibleText = (value: string) =>
    value
      .replace(/\bItem\s+(?:item|sess|asmt|usr|run|td|olcr|evr|review|cu|pkg)_[a-z0-9][a-z0-9_-]*\b/giu, "this item")
      .replace(/\b(?:item|sess|asmt|usr|run|td|olcr|evr|review|cu|pkg)_[a-z0-9][a-z0-9_-]*\b/giu, "this item")
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/giu, "this record");
  const editedFallback = studentTranscriptEditFallbackMessage(input);
  if (editedFallback) {
    return sanitizeVisibleText(editedFallback);
  }

  if (input.message_text) {
    return sanitizeVisibleText(input.message_text);
  }

  if (!input.structured_payload || typeof input.structured_payload !== "object") {
    return "Response saved.";
  }

  const payload = input.structured_payload as Record<string, unknown>;

  if (typeof payload.selected_option === "string") {
    if (payload.selected_option === IDK_OPTION_LABEL) {
      return "I don't know yet.";
    }

    return `Selected option ${payload.selected_option}.`;
  }

  if (typeof payload.confidence_rating === "string") {
    return `Selected ${payload.confidence_rating} confidence.`;
  }

  return "Response saved.";
}

function studentTranscriptInteractionType(input: {
  actor_type?: string;
  phase?: string;
  message_text: string | null;
  structured_payload: unknown;
}) {
  const source = conversationPayloadSource(input.structured_payload);
  const messageType = conversationPayloadMessageType(input.structured_payload);
  const promptType = conversationPayloadPromptType(input.structured_payload);

  if (messageType === "topic_dialogue_student") {
    return "topic_dialogue_student";
  }

  if (messageType === "topic_dialogue_tutor") {
    return "topic_dialogue_tutor";
  }

  if (messageType === "package_feedback") {
    return "package_feedback";
  }

  if (messageType === "next_interaction") {
    return "formative_activity";
  }

  if (input.phase === "planning_completed") {
    return input.actor_type === "agent" ? "formative_activity" : "formative_activity_response";
  }

  if (input.phase === "followup_active" && source === "chat_native_targeted_feedback") {
    return conversationPromptRequiresStudentResponse(input.structured_payload)
      ? "revision_prompt"
      : "targeted_feedback";
  }

  if (input.phase === "followup_active" && source === "chat_native_revision") {
    return "revision_response";
  }

  if (source === INITIAL_ADMIN_AGENT_NAME || source === TRANSFER_ITEM_AGENT_NAME) {
    if (source === TRANSFER_ITEM_AGENT_NAME && messageType === "transfer_item_completion") {
      return "transfer_item_completed";
    }

    if (promptType === "item_presented") {
      return source === TRANSFER_ITEM_AGENT_NAME ? "transfer_item" : "present_item";
    }

    if (promptType === "request_reasoning") {
      return source === TRANSFER_ITEM_AGENT_NAME ? "transfer_request_reasoning" : "request_reasoning";
    }

    if (promptType === "request_confidence") {
      return source === TRANSFER_ITEM_AGENT_NAME ? "transfer_request_confidence" : "request_confidence";
    }

    if (promptType === "request_tempting_option") {
      return source === TRANSFER_ITEM_AGENT_NAME ? "transfer_request_tempting_option" : "request_tempting_option";
    }

    if (promptType === "request_tempting_reason") {
      return source === TRANSFER_ITEM_AGENT_NAME ? "transfer_request_tempting_reason" : "request_tempting_reason";
    }

    if (promptType === "package_review") {
      return "package_review";
    }
  }

  if (source === "transfer_answer") {
    return "transfer_option_selected";
  }

  if (source === "transfer_reasoning") {
    return "transfer_reasoning";
  }

  if (source === "transfer_confidence") {
    return "transfer_confidence_selected";
  }

  if (source === "transfer_tempting_option") {
    return "transfer_tempting_option";
  }

  if (input.phase === "followup_stopped" && source === "chat_native_next_choice") {
    return input.actor_type === "agent" ? "next_choice_placeholder" : "next_choice_selected";
  }

  if (input.phase === "followup_active" || input.phase === "followup_stopped") {
    return input.actor_type === "agent" ? "followup_assistant" : "followup_student";
  }

  if (input.actor_type && input.actor_type !== "student") {
    return "agent_message";
  }

  if (input.message_text) {
    return "reasoning";
  }

  if (!input.structured_payload || typeof input.structured_payload !== "object") {
    return "status";
  }

  const payload = input.structured_payload as Record<string, unknown>;

  if (typeof payload.selected_option === "string") {
    return "option_selected";
  }

  if (typeof payload.confidence_rating === "string") {
    return "confidence_selected";
  }

  return "status";
}

export async function getStudentSafeTranscript(input: {
  student_user_db_id: string;
  session_public_id: string;
}) {
  const owned = await getOwnedSession(input);
  const [turns, formativeConversations] = await Promise.all([
    prisma.conversationTurn.findMany({
      where: {
        assessment_session_db_id: owned.id,
        OR: [
          { actor_type: "student" },
          {
            actor_type: "agent",
            phase: {
              in: ["followup_active", "followup_stopped"]
            }
          },
          { agent_name: "response_collection_agent" },
          { agent_name: "deterministic_response_collection_fallback" },
          { agent_name: INITIAL_ADMIN_AGENT_NAME },
          { agent_name: "chat_native_formative_activity" },
          { agent_name: FORMATIVE_ACTIVITY_AGENT_NAME },
          { agent_name: "student_communication_agent" },
          { agent_name: "topic_dialogue_agent" },
          {
            actor_type: "student",
            phase: "planning_completed"
          }
        ]
      },
      orderBy: [{ sequence_index: "asc" }],
      select: {
        id: true,
        concept_unit_session_db_id: true,
        item_db_id: true,
        actor_type: true,
        phase: true,
        message_text: true,
        structured_payload: true,
        created_at: true,
        item: {
          select: {
            item_public_id: true
          }
        },
        followup_round: {
          select: {
            round_index: true
          }
        }
      }
    }),
    prisma.formativeConversationSession.findMany({
      where: { assessment_session_db_id: owned.id },
      select: { concept_unit_session_db_id: true }
    })
  ]);
  const formativeConversationConceptUnitSessionIds = new Set(
    formativeConversations.map(
      (conversation) => conversation.concept_unit_session_db_id
    )
  );
  const responseLookupKeys = [
    ...new Set(
      turns
        .filter((turn) => turn.concept_unit_session_db_id && turn.item_db_id)
        .map((turn) => `${turn.concept_unit_session_db_id}:${turn.item_db_id}`)
    )
  ];
  const itemResponses = responseLookupKeys.length > 0
    ? await prisma.itemResponse.findMany({
        where: {
          OR: responseLookupKeys.map((key) => {
            const [conceptUnitSessionDbId, itemDbId] = key.split(":");
            return {
              concept_unit_session_db_id: conceptUnitSessionDbId,
              item_db_id: itemDbId
            };
          })
        },
        select: {
          concept_unit_session_db_id: true,
          item_db_id: true,
          selected_option: true,
          reasoning_text: true,
          confidence_rating: true
        }
      })
    : [];
  const responseByTurnKey = new Map(
    itemResponses.map((response) => [
      `${response.concept_unit_session_db_id}:${response.item_db_id}`,
      response
    ])
  );
  const visibleActivityAttempts = new Set<string>();
  const visibleTurns = turns.filter((turn) => {
    const payload = turn.structured_payload && typeof turn.structured_payload === "object" &&
      !Array.isArray(turn.structured_payload)
      ? turn.structured_payload as Record<string, unknown>
      : {};
    const messageType = conversationPayloadMessageType(payload);

    if (
      conversationVisibility(payload, Boolean(turn.concept_unit_session_db_id &&
        formativeConversationConceptUnitSessionIds.has(
          turn.concept_unit_session_db_id
        ))) === "internal_only"
    ) {
      return false;
    }

    if (messageType === "formative_activity_prompt") {
      const activityAttemptPublicId =
        typeof payload.activity_attempt_public_id === "string"
          ? payload.activity_attempt_public_id
          : null;
      if (activityAttemptPublicId) {
        if (visibleActivityAttempts.has(activityAttemptPublicId)) {
          return false;
        }
        visibleActivityAttempts.add(activityAttemptPublicId);
      }
    }

    return true;
  });
  const result = {
    session_public_id: input.session_public_id,
    transcript: visibleTurns.map((turn) => {
      const responseKey = turn.concept_unit_session_db_id && turn.item_db_id
        ? `${turn.concept_unit_session_db_id}:${turn.item_db_id}`
        : null;
      const currentResponse = responseKey ? responseByTurnKey.get(responseKey) ?? null : null;

      return {
        turn_id: studentTurnId(turn.id),
        actor: turn.actor_type === "student" ? "student" : "assistant",
        message_text: studentTranscriptMessage({
          ...turn,
          current_response: currentResponse
        }),
        created_at: turn.created_at.toISOString(),
        interaction_type: studentTranscriptInteractionType(turn),
        phase: turn.phase,
        followup_round_index: turn.followup_round?.round_index ?? null,
        item_public_id: turn.item?.item_public_id ?? null
      };
    })
  };

  assertStudentPayloadIsSafe(result);
  return result;
}
