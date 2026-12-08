import assert from "node:assert/strict";
import { test } from "node:test";
import { runtimeInstallRoot } from "../src/runtime/client.ts";

test("the runtime installs under the agent root unless a caller or PI_RUNTIME_INSTALL_ROOT names a shared install", () => {
  assert.equal(runtimeInstallRoot("/agents/a", undefined, {}), "/agents/a/managed-runtime");
  assert.equal(runtimeInstallRoot("/agents/a", undefined, { PI_RUNTIME_INSTALL_ROOT: "/shared/managed-runtime" }), "/shared/managed-runtime");
  assert.equal(runtimeInstallRoot("/agents/a", "/explicit", { PI_RUNTIME_INSTALL_ROOT: "/shared/managed-runtime" }), "/explicit");
  assert.throws(() => runtimeInstallRoot("/agents/a", undefined, { PI_RUNTIME_INSTALL_ROOT: "relative/root" }), /must be an absolute path/);
});
