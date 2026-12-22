import assert from "node:assert/strict";
import test from "node:test";
import { requireReportVersion, versionedPayload, versionedDeletePath } from "../src/utils/mo/reportVersion.ts";

test("PATCH preserves the version loaded by the user for all actions", () => {
  for (const data of [
    { version: 5, dept_guard_post_count: 9 },
    { version: 5, workflow_status: "EDITING_DIRECTOR" },
    { version: 5, workflow_status: "WAITING_DIRECTOR" },
    { version: 5, approved_status: "APPROVED" },
    { version: 5, approved_status: "REJECTED" },
  ]) assert.deepEqual(versionedPayload(data), data);
});

test("DELETE includes the version from the displayed report", () => {
  assert.equal(versionedDeletePath(101, 5), "/101?version=5");
});

test("missing and invalid versions fail before sending a mutation", () => {
  for (const version of [undefined, null, 0, -1, 1.5, "5", NaN]) {
    assert.throws(() => requireReportVersion(version), /missing report version/);
    assert.throws(() => versionedPayload({ version }), /missing report version/);
    assert.throws(() => versionedDeletePath(101, version), /missing report version/);
  }
});
