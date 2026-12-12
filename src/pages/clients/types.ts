export interface Client {
  id: string;
  name: string;
  channelUrl: string | null;
  youtubeChannelId: string | null;
  channelThumbnail: string | null;
  channelSummary: string | null;
  offers: string | null;
  contentStrategy: string | null;
  contentStyle: string | null;
  growthOpportunities: string | null;
  strategyJson: string | null;
  recentVideos: string | null;
  channelStats: string | null;
  analyzedAt: string | null;
  analysisError: string | null;
  planType: "TEAM_ONLY" | "PERSONAL_INVOLVED" | "CUSTOM";
  customPlanLabel: string | null;
  setupFee: number;
  monthlyFee: number;
  startDate: string | null;
  status: "ACTIVE" | "CHURNED";
  discordServerId: string | null;
  googleAccountEmail: string | null;
  notes: string | null;
  currentStage?: string | null;
}
export interface Payment { id: string; clientId: string; amount: number; type: "SETUP" | "MONTHLY"; dueDate: string; paidDate: string | null; status: "PENDING" | "PAID" | "OVERDUE"; clientName?: string }
export interface TeamMember { id: string; clientId: string | null; role: string; name: string; cost: number; clientName?: string }
export interface Progress { id: string; stage: string; source: "MANUAL" | "AI_DISCORD"; notes: string | null; updatedAt: string }
