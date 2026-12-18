import type { AuthEmployee } from "../../store/Slice/auth";
import type { SectorReportFilters } from "../../store/Slice/moDailyTransactionSlice";
import { getLocalTodayYYYYMMDD } from "./date";

/** Access levels for report data scope. */
export const AccessLevel = {
  /** EXECUTIVE: see reports in every department under their field */
  FIELD_ONLY: "FIELD_ONLY",
  /** REGIONAL_DIRECTOR: see all reports in their department */
  DEPARTMENT_ONLY: "DEPARTMENT_ONLY",
  /** DISTRICT_MANAGER: see reports in their division only */
  DIVISION_ONLY: "DIVISION_ONLY",
  /** No supported MO group */
  OWN_ONLY: "OWN_ONLY",
} as const;

export type AccessLevel = (typeof AccessLevel)[keyof typeof AccessLevel];

/** Display scope supplied by the backend's current RBAC mapping. */
export function getEmployeeAccessLevel(
  employee: AuthEmployee | null,
): AccessLevel {
  const scope = employee?.mo_view_scope;
  if (scope === AccessLevel.FIELD_ONLY || scope === AccessLevel.DEPARTMENT_ONLY || scope === AccessLevel.DIVISION_ONLY) return scope;
  return AccessLevel.OWN_ONLY;
}

/** Director approval uses the resolved RBAC group. */
export function canApprove(employee: AuthEmployee | null): boolean {
  return employee?.rbac_group_key === "REGIONAL_DIRECTOR";
}

export function canSeeDepartmentGroup(
  employee: AuthEmployee | null,
): boolean {
  const level = getEmployeeAccessLevel(employee);
  return (
    level === AccessLevel.FIELD_ONLY ||
    level === AccessLevel.DEPARTMENT_ONLY
  );
}

export function canSeeFieldGroup(
  employee: AuthEmployee | null,
): boolean {
  return getEmployeeAccessLevel(employee) === AccessLevel.FIELD_ONLY;
}

export function canOpenMo(employee: AuthEmployee | null): boolean {
  return getEmployeeAccessLevel(employee) !== AccessLevel.OWN_ONLY;
}

export function canManageReports(employee: AuthEmployee | null): boolean {
  return canApprove(employee);
}

/**
 * Whether this employee can only view MO reports.
 */
export function isReadOnly(employee: AuthEmployee | null): boolean {
  const level = getEmployeeAccessLevel(employee);
  return level === AccessLevel.FIELD_ONLY || level === AccessLevel.OWN_ONLY;
}

export function canAccessMoDashboard(employee: AuthEmployee | null): boolean {
  if (!employee) return false;
  const level = getEmployeeAccessLevel(employee);
  return level === AccessLevel.DEPARTMENT_ONLY || level === AccessLevel.DIVISION_ONLY;
}

/**
 * Get division scoping filter based on employee role.
 * Director (position 1 or 5) sees all divisions — returns empty filter.
 * Everyone else sees only their own division.
 * If the employee has no division_id, returns -1 to ensure no results.
 */
export function getDivisionScope(employee: AuthEmployee | null): {
  division_id?: number;
} {
  if (!employee) return {};
  const level = getEmployeeAccessLevel(employee);
  if (
    level === AccessLevel.FIELD_ONLY ||
    level === AccessLevel.DEPARTMENT_ONLY
  ) {
    return {};
  }
  if (employee.division_id != null) {
    return { division_id: employee.division_id };
  }
  // No division assigned — return invalid ID so API returns nothing
  return { division_id: -1 };
}

/**
 * Build fetch filters based on employee's position and data.
 *
 * @param employee - The authenticated employee object
 * @param dateRange - Optional start/end date overrides (defaults to today)
 * @returns Filters to pass to fetchReports
 */
export function buildReportFilters(
  employee: AuthEmployee | null,
  dateRange?: { start_date?: string; end_date?: string },
): SectorReportFilters {
  if (!employee) return {};

  const dates = {
    start_date: dateRange?.start_date ?? getLocalTodayYYYYMMDD(),
    end_date: dateRange?.end_date ?? getLocalTodayYYYYMMDD(),
  };

  const level = getEmployeeAccessLevel(employee);

  switch (level) {
    case AccessLevel.FIELD_ONLY:
      return {
        ...dates,
        field_id: employee.field_id ?? -1,
      };

    case AccessLevel.DEPARTMENT_ONLY:
      return { ...dates, department_id: employee.department_id ?? -1 };

    case AccessLevel.DIVISION_ONLY:
      // See only their division's reports.
      return {
        ...dates,
        department_id: employee.department_id ?? -1,
        division_id: employee.division_id != null ? employee.division_id : -1,
      };

    case AccessLevel.OWN_ONLY:
      // See only their division's reports.
      return {
        ...dates,
        department_id: employee.department_id ?? -1,
        division_id: employee.division_id != null ? employee.division_id : -1,
      };

    default:
      return dates;
  }
}
