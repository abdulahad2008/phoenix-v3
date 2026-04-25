export interface ConvListItem {
  id: string
  externalUserId: string
  channel: string
  status: string
  owner_type: string
  created_at: string
  updated_at: string
  attentionScore?: number
  trustLevel?: number
  lastMessage?: string
  intent?: string
  windowHoursRemaining?: number
}
