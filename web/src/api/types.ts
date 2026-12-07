// Browser wire contracts belong to the web project; no API source dependency.
export type TicketStatus = 'open' | 'in_progress' | 'resolved'
export type TicketCategory = 'billing' | 'technical' | 'account' | 'other'
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TriageStatus = 'pending' | 'done' | 'failed'
