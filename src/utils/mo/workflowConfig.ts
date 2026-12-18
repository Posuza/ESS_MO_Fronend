export type WorkflowRankCode = "MANAGER" | "DIRECTOR";

export type WorkflowRankConfig = {
  groupKey: "DISTRICT_MANAGER" | "REGIONAL_DIRECTOR";
  rankLevel: number;
  rankCode: WorkflowRankCode;
  rankName: string;
};

// MO's two approval steps. Position-to-group assignments come from ESS-Location.
export const WORKFLOW_RANKS: WorkflowRankConfig[] = [
  {
    groupKey: "DISTRICT_MANAGER",
    rankLevel: 2,
    rankCode: "MANAGER",
    rankName: "ผู้จัดการ",
  },
  {
    groupKey: "REGIONAL_DIRECTOR",
    rankLevel: 1,
    rankCode: "DIRECTOR",
    rankName: "ผู้อำนวยการ",
  },
];

export function getWorkflowRankByGroupKey(
  groupKey?: string | null,
): WorkflowRankCode | null {
  return WORKFLOW_RANKS.find((item) => item.groupKey === groupKey)?.rankCode ?? null;
}

export function getWorkflowRankConfig(
  rankCode?: string | null,
): WorkflowRankConfig | null {
  const normalizedRank = String(rankCode ?? "").trim().toUpperCase();
  return WORKFLOW_RANKS.find((item) => item.rankCode === normalizedRank) ?? null;
}

export function getWorkflowRankLabel(rankCode?: string | null): string {
  return getWorkflowRankConfig(rankCode)?.rankName ?? "ผู้ใช้อื่น";
}
