const brandApprovedCounts = new Map<string, number>();

export function getApprovedCount(brandId: string): number {
  return brandApprovedCounts.get(brandId) ?? 0;
}

export function incrementApproved(brandId: string): number {
  const current = getApprovedCount(brandId);
  brandApprovedCounts.set(brandId, current + 1);
  return current + 1;
}

export function setApprovedCount(brandId: string, count: number): void {
  brandApprovedCounts.set(brandId, count);
}

export function resetStore(): void {
  brandApprovedCounts.clear();
}
