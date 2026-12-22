/** Never substitute a fresh server version for the version the user saw. */
export function requireReportVersion(version: unknown): number {
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
    throw new Error("กรุณาเปิดรายงานใหม่ก่อนดำเนินการ (missing report version)");
  }
  return version;
}

export function versionedPayload<T extends { version?: unknown }>(data: T) {
  return { ...data, version: requireReportVersion(data.version) };
}

export function versionedDeletePath(id: number, version: unknown): string {
  return `/${id}?version=${requireReportVersion(version)}`;
}
