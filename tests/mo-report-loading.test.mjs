import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const reactUrl = pathToFileURL(require.resolve("react")).href;
const moduleUrl = (s) => "data:text/javascript;base64," + Buffer.from(s).toString("base64");
const stub = (s) => moduleUrl(s);
const css = stub("export default {}");
const icons = stub("export const MapPin = () => null; export const BsFillFileEarmarkPdfFill = () => null; export const LuLandmark = () => null;");
const popup = stub(`export function MoLoadingPopup() { return null; } export function ConfirmDeleteDialog() { return null; } export function InfoModel() { return null; }`);
const mockStore = stub(`import React from ${JSON.stringify(reactUrl)};
  export function useStore(selector = s => s) {
    const fixture = globalThis.__moLoadingFixture;
    const state = React.useSyncExternalStore(fixture.subscribe, fixture.getState);
    return selector(state);
  }`);
function compile(path, deps) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  let js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const map = {"react": reactUrl, "react/jsx-runtime": pathToFileURL(require.resolve("react/jsx-runtime")).href, ...deps};
  for (const [name, url] of Object.entries(map)) {
    js = js.replaceAll(JSON.stringify(name), JSON.stringify(url));
  }
  return moduleUrl(js);
}
const summary = compile("src/components/mo/DetailView/MoSummariesForm.tsx", {
  "./MoSummariesForm.module.css": css, "../../../store/store": mockStore,
});
const sector = compile("src/components/mo/DetailView/MoSectorDetailForm.tsx", {
  "./MoSummariesForm.module.css": css, "../../../store/store": mockStore,
});
const viewer = compile("src/components/mo/DetailViewer.tsx", {
  "./DetailView/MoSummariesForm": summary, "./DetailView/MoSectorDetailForm": sector,
});
const page = compile("src/pages/Mo/MoReportPage.tsx", {
  "lucide-react": icons, "react-icons/bs": icons, "react-icons/lu": icons,
  "./MoReportPage.module.css": css, "../../store/store": mockStore,
  "../../components/mo/DetailViewer": viewer,
  "../../components/mo/MoUpdateForm": stub("export default function MoUpdateForm() { return null; }"),
  "../../components/mo/popup": popup,
  "./moPersistence": stub("export const persistMoReportState = () => {}; export const readSavedMoReportState = () => null;"),
  "../../context/MoContext": stub("export const useMoContext = () => ({setMoSearchDate: () => {}});"),
  "../../utils/mo/positionAccess": stub("export const canSeeFieldGroup = () => false;"),
  "../../utils/mo/loading": stub("export const MIN_MO_LOADING_MS = 5;"),
});
const {default: MoReportPage} = await import(page);
const {MoLoadingPopup, InfoModel} = await import(popup);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test("real summary and sector views remain mounted while loading; no repeat requests", async () => {
  const listeners = new Set();
  const calls = [];
  const pending = [];
  const row = {id:101, mo_daily_transaction_id:101, department_id:4, department_name:"Test department", division_id:1, division_name:"Test division", approved_status:"APPROVED", created_at:"2026-12-22T09:00:00", disciplines:[], projects:[]};
  let state;
  const set = (patch) => { state = {...state,...patch}; for (const listener of listeners) listener(); };
  function fetch(kind, params) {
    calls.push({kind,params});
    set({isLoading:true});
    return new Promise((resolve,reject) => pending.push({
      resolve: () => { set({isLoading:false, ...(kind==="summary" ? {reports:[row]} : {currentReport:row})}); resolve(kind==="summary" ? [row] : undefined); },
      reject: () => { set({isLoading:false}); reject(new Error("test unavailable")); },
    }));
  }
  state = {
    reports:[row], currentReport:null, isLoading:false, isPdfExportLoading:false,
    authEmployee:{employee_code:"TEST", department_id:4, department_name:"Test department"},
    fetchReports: filters => fetch("summary",filters),
    fetchReportById: id => fetch("sector",id),
    deleteReport:async()=>{}, downloadMoReportPdfExport:async()=>{},
  };
  globalThis.__moLoadingFixture = {
    getState: () => state,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  };
  let root;
  async function settle() {
    for (let i=0;i<4;i++) await act(async()=>{await sleep(15);});
  }
  try {
    await act(async()=>{ root = TestRenderer.create(React.createElement(MoReportPage,{initialDeptId:4,initialDate:"2026-12-22",onCancel:()=>{}})); });
    assert.equal(calls.length,1,"summary fetch starts once");
    assert.equal(root.root.findByType(MoLoadingPopup).props.open,true);
    await act(async()=>{pending.shift().resolve();});
    await settle();
    assert.equal(calls.length,1,"loading completion must not remount summary");
    assert.equal(root.root.findByType(MoLoadingPopup).props.open,false);

    await act(async()=>{ root.root.findByType("select").props.onChange({target:{value:"101"}}); });
    assert.deepEqual(calls[1],{kind:"sector",params:101});
    await act(async()=>{pending.shift().resolve();});
    await settle();
    assert.equal(calls.length,2,"loading completion must not remount sector");
    assert.equal(root.root.findByType(MoLoadingPopup).props.open,false);

    await act(async()=>{ root.root.findByType("select").props.onChange({target:{value:""}}); });
    assert.equal(calls.length,3);
    await act(async()=>{pending.shift().reject();});
    await settle();
    assert.equal(calls.length,3,"failed requests must not start infinite retry");
    assert.equal(root.root.findByType(MoLoadingPopup).props.open,false);
    assert.ok(root.root.findAllByType(InfoModel).some(n=>n.props.open && n.props.description==="test unavailable"));
  } finally {
    if (root) await act(async()=>root.unmount());
    delete globalThis.__moLoadingFixture;
  }
});
