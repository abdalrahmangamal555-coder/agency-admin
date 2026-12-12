import {
  LayoutDashboard, Wallet, Users, CalendarDays, Target, Lightbulb,
  Image, BarChart3, UsersRound, BookOpen, Settings, type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  description: string;
}

export const NAV: NavItem[] = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, description: "Daily objectives, production status and key numbers at a glance." },
  { path: "/money", label: "Money", icon: Wallet, description: "Revenue, MRR, payments, team costs and margins." },
  { path: "/clients", label: "Clients", icon: Users, description: "Client channels, AI analysis, strategy and production pipeline." },
  { path: "/calendar", label: "Calendar", icon: CalendarDays, description: "Payment collection calendar." },
  { path: "/leads", label: "Leads", icon: Target, description: "Prospects pipeline and potential revenue." },
  { path: "/ideation", label: "Ideation", icon: Lightbulb, description: "Conversational AI workspace for video ideas." },
  { path: "/thumbnails", label: "Thumbnails", icon: Image, description: "Chat-driven thumbnail generation." },
  { path: "/analytics", label: "Analytics", icon: BarChart3, description: "Channel performance across all clients." },
  { path: "/team", label: "Team", icon: UsersRound, description: "Team allocation, cost and capacity per client." },
  { path: "/onboarding", label: "Onboarding", icon: BookOpen, description: "How to onboard a new client, plus the client agreement." },
  { path: "/settings", label: "Settings", icon: Settings, description: "Integrations, AI training and team access." },
];
