import assert from "node:assert/strict";
import { chromium } from "playwright";

const [url = "http://localhost:4375"] = process.argv.slice(2);
const model = "**/sci-fi-lab-cutaway.glb";
const projects = (page) => page.getByRole("link", { name: "Projects", exact: true });
const scene = (page) => page.locator("[data-lab-scene]");
const ready = (page) => page.locator('[data-lab-scene][aria-hidden="false"]').waitFor();
const retry = (page) => page.getByRole("button", { name: "Retry lab" });

async function observeLab(page) {
  await page.addInitScript(() => {
    let getLab;
    let lastRendererId = 0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject() { return ++lastRendererId; },
      onCommitFiberRoot(_, root) {
        if (root.containerInfo?.getState?.()?.gl) getLab = root.containerInfo.getState;
      },
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
    };
    window.readLab = () => getLab?.();
  });
}

async function restoresIdleContext(page) {
  await observeLab(page);
  await page.goto(url);
  await ready(page);
  await page.locator("[data-lab-loader]").waitFor({ state: "detached" });
  await page.evaluate(() => {
    const { gl, scene: labScene } = window.readLab();
    const extension = gl.getContext().getExtension("WEBGL_lose_context");
    window.contextProbe = { events: [], draws: 0, extension };
    const render = gl.render;
    gl.render = function (scene, camera) {
      render.call(this, scene, camera);
      if (scene === labScene && gl.info.render.triangles > 0) window.contextProbe.draws++;
    };
    for (const event of ["webglcontextlost", "webglcontextrestored"]) {
      gl.domElement.addEventListener(event, () => window.contextProbe.events.push(event));
    }
    extension.loseContext();
  });
  await page.waitForFunction(() => window.contextProbe.events.includes("webglcontextlost"));
  await page.evaluate(() => window.contextProbe.extension.restoreContext());
  await page.waitForFunction(() => window.contextProbe.events.includes("webglcontextrestored"));
  await page.waitForTimeout(600);
  const draws = await page.evaluate(() => window.contextProbe.draws);
  assert.ok(draws > 0, "restoring an idle WebGL context must draw without resizing");
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => window.contextProbe.draws), draws);
  console.log(`Context restore drew ${draws} frame(s), then returned to idle`);
}

async function reusesModelOnReturn(page) {
  const requests = { model: 0, transcoder: 0 };
  let unavailable = false;
  for (const [asset, key] of [[model, "model"], ["**/basis_transcoder.wasm", "transcoder"]]) {
    await page.route(asset, (route) => {
      requests[key]++;
      return unavailable ? route.fulfill({ status: 503 }) : route.continue();
    });
  }
  await observeLab(page);
  await page.goto(url);
  await ready(page);
  await page.evaluate(() => {
    const { scene } = window.readLab();
    window.disposedGeometries = 0;
    scene.traverse((object) => {
      object.geometry?.addEventListener("dispose", () => window.disposedGeometries++);
    });
  });
  await projects(page).click();
  await page.getByRole("button", { name: "Open Projects" }).click();
  await page.waitForURL("**/projects");
  unavailable = true;
  await page.goBack();
  await page.locator('[data-lab-scene][aria-hidden="false"]').or(
    page.getByText("This page couldn’t load"),
  ).first().waitFor();
  await page.waitForFunction(() => window.disposedGeometries > 0);
  assert.deepEqual(requests, { model: 1, transcoder: 1 }, "return navigation must reuse the loaded model");
  assert.equal(await scene(page).getAttribute("aria-hidden"), "false");
  console.log("Projects → back worked with GLB and WASM unavailable; one request each and geometry disposed on exit");
}

async function retriesAssetInPlace(page, asset) {
  let unavailable = true;
  let failures = 0;
  const uncaught = [];
  page.on("pageerror", (error) => uncaught.push(error.message));
  await page.route(asset, (route) => {
    if (!unavailable) return route.continue();
    failures++;
    return route.fulfill({ status: 503 });
  });
  await page.goto(url);
  await retry(page).or(page.locator('[data-lab-scene][aria-hidden="false"]')).or(
    page.getByText("This page couldn’t load"),
  ).first().waitFor();
  assert.ok(failures > 0, `fixture must serve a 503 for ${asset}`);
  assert.ok(await retry(page).isVisible(), `${asset} must offer in-place lab retry`);
  assert.equal(await scene(page).getAttribute("aria-hidden"), "true");
  assert.ok(await projects(page).isVisible());
  const secondFailure = page.waitForResponse((response) =>
    response.url().endsWith(asset.slice(3)) && response.status() === 503,
  );
  await retry(page).click();
  await secondFailure;
  await retry(page).waitFor();
  await projects(page).click();
  await page.waitForURL("**/projects");
  await page.goBack();
  await retry(page).waitFor();
  unavailable = false;
  await retry(page).click();
  await ready(page);
  assert.deepEqual(uncaught, []);
  console.log(`${asset} 503 stayed inside the lab; navigation and retry recovered`);
}

const browser = await chromium.launch({
  executablePath: process.env.LAB_TEST_CHROME,
  args: process.platform === "darwin"
    ? ["--enable-gpu", "--use-angle=metal"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  for (const scenario of [
    restoresIdleContext,
    reusesModelOnReturn,
    (page) => retriesAssetInPlace(page, model),
    (page) => retriesAssetInPlace(page, "**/basis_transcoder.wasm"),
  ]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(12000);
    try {
      await scenario(page);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    } finally {
      await page.context().close();
    }
  }
} finally {
  await browser.close();
}
