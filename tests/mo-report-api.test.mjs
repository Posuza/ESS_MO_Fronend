import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
const dataModule = (source) => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const configModule = dataModule('export const API_URL = "http://isolated.invalid"; export const API_CONFIG = {headers: {}, getAuthHeader: () => ({})};');
const serviceSource = ts.transpileModule(readFileSync(new URL("../src/services/moReporTransaction.Service.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText.replaceAll('"../config/api.config"', JSON.stringify(configModule));
const { sectorReportService, isMoWorkflowBusyError } = await import(dataModule(serviceSource));
test("legacy report CRUD uses the existing API without schema version fields", async (t) => {
  const calls = [];
  const responses = [
    [200, { mo_daily_transaction_id: 101, department_id: 4 }],
    [200, { mo_daily_transaction_id: 101, department_id: 4 }],
    [409, { detail: "Another request for this report is being processed" }],
    [200, { message: "deleted" }],
  ];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({url, options});
    const [status, body] = responses.shift();
    return new Response(JSON.stringify(body), {status});
  });
  const original = await sectorReportService.getById(101);
  assert.equal(original.id, 101);
  assert.equal(original.version, undefined);
  await sectorReportService.update(101, { dept_guard_post_count: 8 });
  assert.deepEqual(JSON.parse(calls[1].options.body), { dept_guard_post_count: 8 });
  await assert.rejects(() => sectorReportService.update(101, { approved_status: "APPROVED" }), isMoWorkflowBusyError);
  await sectorReportService.delete(101);
  assert.equal(calls[3].url, "http://isolated.invalid/mo-daily-transactions/101");
});
