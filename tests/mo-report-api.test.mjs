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

test("simultaneous identical report reads share only the pending request", async (t) => {
  const calls = [];
  const pending = [];
  t.mock.method(globalThis, "fetch", (url) => {
    calls.push(url);
    return new Promise((resolve) => pending.push(resolve));
  });
  const filters = {department_id: 4, start_date: "2026-12-22", end_date: "2026-12-22"};
  const a = sectorReportService.getAll(filters);
  const b = sectorReportService.getAll({...filters});
  const other = sectorReportService.getAll({...filters, department_id: 5});
  assert.equal(calls.length, 2);
  pending.shift()(new Response("[]"));
  pending.shift()(new Response("[]"));
  await Promise.all([a,b,other]);
  const retry = sectorReportService.getAll(filters);
  assert.equal(calls.length, 3, "a completed request must not be cached");
  pending.shift()(new Response(JSON.stringify({detail:"unavailable"}), {status:503}));
  await assert.rejects(retry, /unavailable/);
  const detailA = sectorReportService.getById(101);
  const detailB = sectorReportService.getById(101);
  assert.equal(calls.length, 4);
  pending.shift()(new Response(JSON.stringify({mo_daily_transaction_id:101})));
  assert.equal((await detailA).id, 101);
  assert.equal((await detailB).id, 101);
  const again = sectorReportService.getAll(filters);
  assert.equal(calls.length, 5, "failure must release the in-flight entry");
  pending.shift()(new Response("[]"));
  await again;
});
