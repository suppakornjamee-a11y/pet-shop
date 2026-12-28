import { BranchFilter } from "@/components/branch-filter";
import type { BranchScope } from "@/lib/branch";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";

export function BranchPageFilter({ scope }: { scope: BranchScope }) {
  if (!MULTI_BRANCH_ENABLED || !scope.isManager) return null;
  return (
    <div className="mb-4 flex justify-end">
      <BranchFilter
        branches={scope.branches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          nameEn: b.nameEn,
        }))}
        value={scope.filterValue}
      />
    </div>
  );
}
