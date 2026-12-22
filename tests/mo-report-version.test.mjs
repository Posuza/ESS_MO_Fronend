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

/* Test the actual frontend API service with a synthetic transport, not a live API. */
import { readFileSync } from "node:fs";
import ts from "typescript";

const dataModule = (source) => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const compile = (file) => ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const versionModule = dataModule(compile("../src/utils/mo/reportVersion.ts"));
const configModule = dataModule('export const API_URL = "http://isolated.invalid"; export const API_CONFIG = {headers: {}, getAuthHeader: () => ({})};');
const serviceSource = compile("../src/services/moReporTransaction.Service.ts")
  .replaceAll('"../config/api.config"', JSON.stringify(configModule))
  .replaceAll('"../utils/mo/reportVersion"', JSON.stringify(versionModule));
const { sectorReportService, HttpError, isMoWorkflowBusyError } = await import(dataModule(serviceSource));

test("actual service sends viewed version, reads next version and preserves 409", async (t) => {
  const calls = [];
  const responses = [
    [200, { mo_daily_transaction_id: 101, version: 4 }],
    [200, { mo_daily_transaction_id: 101, version: 5 }],
    [409, { detail: "Report changed; reload before retrying" }],
    [200, { message: "deleted" }],
  ];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    const [status, body] = responses.shift();
    return new Response(JSON.stringify(body), { status });
  });
  const original = await sectorReportService.getById(101);
  assert.equal(original.version, 4);
  const saved = await sectorReportService.update(101, { version: original.version, dept_guard_post_count: 8 });
  assert.equal(saved.version, 5);
  assert.deepEqual(JSON.parse(calls[1].options.body), { version: 4, dept_guard_post_count: 8 });
  await assert.rejects(() => sectorReportService.update(101, { version: original.version, approved_status: "APPROVED" }),
    (err) => err instanceof HttpError && isMoWorkflowBusyError(err) && err.status === 409);
  assert.equal(JSON.parse(calls[2].options.body).version, 4);
  await sectorReportService.delete(101, saved.version);
  assert.equal(calls[3].url, "http://isolated.invalid/mo-daily-transactions/101?version=5");
  await assert.rejects(() => sectorReportService.update(101, { dept_guard_post_count: 9 }), /missing report version/);
  assert.equal(calls.length, 4);
});
