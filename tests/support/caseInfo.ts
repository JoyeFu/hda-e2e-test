export function caseInfo(
  priority: "P0" | "P1" | "P2",
  coverage: (number | "命令" | "设置")[],
  description: string,
) {
  return {
    annotation: [
      { type: "priority", description: priority },
      { type: "coverage", description: JSON.stringify(coverage) },
      { type: "description", description },
    ],
  };
}
