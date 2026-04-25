import type { LeadTemperature, SalesStage } from "@phoenix/contracts";

export interface LeadData {
  leadKey: string;
  igUsername: string;
  fullName: string;
  phone: string;
  sourcePostUrl: string;
  interestedProduct: string;
  quantitySignal: string;
  temperature: LeadTemperature;
  leadScore: number;
  currentStage: SalesStage;
  conversationSummary: string;
  lastObjection: string;
  messageCount: number;
  aiStoppedAt: string;
  readyForHuman: boolean;
  escalationReason: string;
  phoenixInboxUrl: string;
  createdAt: string;
  lastUpdatedAt: string;
  lastMessageAt: string;
}

export interface LeadEventData {
  timestamp: string;
  leadKey: string;
  eventType: string;
  detail: string;
  trigger: string;
}

export const LEADS_HEADERS = [
  "lead_key", "ig_username", "full_name", "phone",
  "source_post_url", "interested_product", "quantity_signal",
  "temperature", "lead_score", "current_stage",
  "conversation_summary", "last_objection", "message_count",
  "ai_stopped_at", "ready_for_human", "escalation_reason",
  "phoenix_inbox_url", "created_at", "last_updated_at", "last_message_at",
];

export const EVENTS_HEADERS = [
  "timestamp", "lead_key", "event_type", "detail", "trigger",
];

export function mapLeadToRow(lead: LeadData): (string | number | boolean)[] {
  return [
    lead.leadKey, lead.igUsername, lead.fullName, lead.phone,
    lead.sourcePostUrl, lead.interestedProduct, lead.quantitySignal,
    lead.temperature, lead.leadScore, lead.currentStage,
    lead.conversationSummary, lead.lastObjection, lead.messageCount,
    lead.aiStoppedAt, lead.readyForHuman, lead.escalationReason,
    lead.phoenixInboxUrl, lead.createdAt, lead.lastUpdatedAt, lead.lastMessageAt,
  ];
}

export function mapEventToRow(event: LeadEventData): string[] {
  return [event.timestamp, event.leadKey, event.eventType, event.detail, event.trigger];
}
