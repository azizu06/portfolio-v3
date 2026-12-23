#!/usr/bin/env -S node --experimental-strip-types --no-warnings
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { chromium } from "playwright";
import { openSourceTools, projects } from "../src/data/projects.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function resolveBundledChromium() {
  const explicit = process.env.VERIFY_CHROMIUM_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;
  const native = chromium.executablePath();
  if (native && fs.existsSync(native)) return native;

  const cacheRoots = [
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ];
  const candidates = [];
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      if (!/^chromium(?:_headless_shell)?-\d+$/.test(entry)) continue;
      const base = path.join(root, entry);
      const relPaths = [
        "chrome-headless-shell-mac-arm64/chrome-headless-shell",
        "chrome-headless-shell-mac-x64/chrome-headless-shell",
        "chrome-headless-shell-linux/chrome-headless-shell",
        "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        "chrome-linux/chrome",
      ];
      for (const rel of relPaths) {
        const full = path.join(base, rel);
        if (fs.existsSync(full)) {
          const rev = Number(entry.split("-").pop() ?? 0);
          candidates.push({ rev, isHeadlessShell: entry.includes("headless_shell"), full });
        }
      }
    }
  }
  candidates.sort((a, b) => Number(b.isHeadlessShell) - Number(a.isHeadlessShell) || b.rev - a.rev);
  return candidates[0]?.full ?? native;
}

function parseArgs(argv) {
  const opts = {
    url: null,
    outDir: path.join(repoRoot, "test-results", "verify-projects"),
    doctor: false,
    port: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--doctor") {
      opts.doctor = true;
    } else if (arg === "--url" && argv[i + 1]) {
      opts.url = argv[++i];
    } else if (arg === "--out" && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
    } else if (arg === "--port" && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node --experimental-strip-types --no-warnings scripts/verify-projects.mjs [--doctor] [--url http://127.0.0.1:PORT] [--out DIR] [--port PORT]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForRoute(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "server did not respond";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const html = await res.text();
        if (html.includes("Projects")) {
          return { status: res.status, bytes: html.length };
        }
        lastError = `HTTP ${res.status} missing Projects heading`;
      } else {
        lastError = `HTTP ${res.status}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError}`);
}

function expectedDemoMeta(project) {
  const href =
    project.liveHref ??
    project.demoVideoHref ??
    project.devpostHref ??
    project.githubHref ??
    null;
  const label = project.liveHref
    ? "Live demo"
    : project.demoVideoHref
      ? "Demo video"
      : project.devpostHref
        ? "Devpost"
        : "GitHub";
  return { href, label };
}

function checkLocalAssets() {
  const missing = [];
  let checked = 0;
  for (const project of projects) {
    for (const rel of [project.image, project.previewVideo]) {
      if (!rel || !rel.startsWith("/")) continue;
      checked++;
      const abs = path.join(repoRoot, "public", rel.slice(1));
      if (!fs.existsSync(abs)) {
        missing.push({ project: project.title, asset: rel });
      }
    }
  }
  assert.equal(
    missing.length,
    0,
    `Missing public assets referenced by src/data/projects.ts: ${JSON.stringify(missing)}`,
  );
  return { checked, missing: 0 };
}

async function runDoctor(opts) {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const nextBuildId = path.join(repoRoot, ".next", "BUILD_ID");
  const chromiumPath = resolveBundledChromium();
  const checks = {
    nodeVersion: process.versions.node,
    node24Preferred: nodeMajor === 24,
    playwrightChromiumPath: chromiumPath,
    playwrightChromiumExists: Boolean(chromiumPath && fs.existsSync(chromiumPath)),
    nextBuildExists: fs.existsSync(nextBuildId),
    nextBuildId: fs.existsSync(nextBuildId)
      ? fs.readFileSync(nextBuildId, "utf8").trim()
      : null,
    projectsCount: projects.length,
    openSourceToolsCount: openSourceTools.length,
  };
  checkLocalAssets();
  if (opts.url) {
    const target = `${opts.url.replace(/\/$/, "")}/projects`;
    checks.liveEndpoint = await waitForRoute(target, 5000);
  }
  assert.ok(
    checks.playwrightChromiumExists,
    `Playwright Chromium missing at ${chromiumPath}`,
  );
  if (!opts.url) {
    assert.ok(
      checks.nextBuildExists,
      "Missing .next/BUILD_ID. Run `npm run build` before starting local verification.",
    );
  }
  console.log(JSON.stringify({ status: "PASS", doctor: checks }, null, 2));
}

function startLocalServer(port) {
  const nextBin = path.join(repoRoot, "node_modules", ".bin", "next");
  assert.ok(
    fs.existsSync(nextBin),
    "Missing node_modules/.bin/next. Run `npm ci && npm run build` first.",
  );
  assert.ok(
    fs.existsSync(path.join(repoRoot, ".next", "BUILD_ID")),
    "Missing .next/BUILD_ID. Run `npm run build` before running verify-projects.mjs.",
  );
  const logs = [];
  const child = spawn(nextBin, ["start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: repoRoot,
    env: { ...process.env, NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => logs.push(chunk.toString("utf8")));
  child.stderr.on("data", (chunk) => logs.push(chunk.toString("utf8")));
  return {
    child,
    logs,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null || child.killed) {
          resolve();
          return;
        }
        const timer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {}
          resolve();
        }, 5000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
        try {
          child.kill("SIGTERM");
        } catch {
          clearTimeout(timer);
          resolve();
        }
      }),
  };
}

async function verifyCardParityAndLayout(page, label) {
  const origin = new URL(page.url()).origin;
  const result = await page.evaluate(() => {
    const h1 = document.querySelector("h1")?.textContent?.trim() ?? "";
    const overflowPx =
      document.documentElement.scrollWidth - window.innerWidth;
    const projectCards = Array.from(
      document.querySelectorAll('[data-slot="card"]'),
    ).filter((card) => !card.closest('section[aria-labelledby="open-source-tools-heading"]'));

    const cards = projectCards.map((card) => {
      const title = card.querySelector("h2")?.textContent?.trim() ?? "";
      const hasWinnerBadge = Array.from(card.querySelectorAll("div")).some(
        (el) => el.textContent?.trim() === "Winner",
      );
      const buttons = Array.from(card.querySelectorAll("button")).map((b) =>
        b.textContent?.trim(),
      );
      const links = Array.from(card.querySelectorAll("a")).map((a) => ({
        text: a.textContent?.trim() ?? "",
        href: a.getAttribute("href") ?? "",
      }));
      const text = card.textContent ?? "";
      const images = Array.from(card.querySelectorAll("img")).map((img) => ({
        src: img.getAttribute("src") ?? "",
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
      return { title, hasWinnerBadge, buttons, links, text, images };
    });

    const ossSection = document.querySelector(
      'section[aria-labelledby="open-source-tools-heading"]',
    );
    const ossItems = ossSection
      ? Array.from(ossSection.querySelectorAll("li")).map((li) => {
          const link = li.querySelector("a");
          return {
            text: link?.textContent?.trim() ?? "",
            href: link?.getAttribute("href") ?? "",
            fullText: li.textContent ?? "",
          };
        })
      : [];

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    return { h1, overflowPx, cards, ossItems, reducedMotion };
  });

  assert.match(result.h1, /Projects/, `${label}: missing Projects h1`);
  assert.ok(
    result.overflowPx <= 1,
    `${label}: horizontal overflow detected (${result.overflowPx}px)`,
  );
  assert.equal(
    result.cards.length,
    projects.length,
    `${label}: expected ${projects.length} project cards, found ${result.cards.length}`,
  );

  for (let i = 0; i < projects.length; i++) {
    const expected = projects[i];
    const actual = result.cards[i];
    assert.equal(
      actual.title,
      expected.title,
      `${label}: card #${i + 1} title mismatch`,
    );
    assert.ok(
      actual.text.includes(expected.date),
      `${label}: ${expected.title} missing date "${expected.date}"`,
    );
    assert.ok(
      actual.text.includes(expected.description),
      `${label}: ${expected.title} missing description`,
    );
    assert.equal(
      actual.hasWinnerBadge,
      Boolean(expected.award),
      `${label}: ${expected.title} Winner badge mismatch`,
    );
    assert.ok(
      actual.buttons.some((b) => b.includes("View details")),
      `${label}: ${expected.title} missing View details button`,
    );
    const demo = expectedDemoMeta(expected);
    if (demo.href) {
      const matched = actual.links.find((l) => l.href === demo.href);
      assert.ok(
        matched,
        `${label}: ${expected.title} missing link ${demo.href}`,
      );
      assert.ok(
        matched.text.includes(demo.label),
        `${label}: ${expected.title} expected label "${demo.label}", got "${matched.text}"`,
      );
    }
    for (const img of actual.images) {
      assert.ok(
        img.complete && img.naturalWidth > 0,
        `${label}: ${expected.title} image failed to load (${img.src})`,
      );
    }
  }

  assert.equal(
    result.ossItems.length,
    openSourceTools.length,
    `${label}: expected ${openSourceTools.length} open-source tools, found ${result.ossItems.length}`,
  );
  for (let i = 0; i < openSourceTools.length; i++) {
    const expected = openSourceTools[i];
    const actual = result.ossItems[i];
    assert.equal(actual.text, `azizu06/${expected.name}`);
    assert.equal(actual.href, expected.href);
    assert.ok(actual.fullText.includes(expected.stars));
    assert.ok(actual.fullText.includes(expected.forks));
  }

  return {
    origin,
    overflowPx: result.overflowPx,
    renderedProjects: result.cards.length,
    renderedOpenSourceTools: result.ossItems.length,
    reducedMotion: result.reducedMotion,
  };
}

async function stubLocalVercelTelemetry(page, baseUrl) {
  const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(baseUrl);
  let stubbed = 0;
  if (isLoopback) {
    await page.route("**/_vercel/{insights,speed-insights}/**", (route) => {
      stubbed++;
      return route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "/* local-only stub for Vercel edge telemetry */",
      });
    });
  }
  return () => stubbed;
}

async function runVerification(opts) {
  fs.mkdirSync(opts.outDir, { recursive: true });
  const assetCheck = checkLocalAssets();

  let serverHandle = null;
  let baseUrl = opts.url ? opts.url.replace(/\/$/, "") : null;
  if (!baseUrl) {
    const port = opts.port || (await getFreePort());
    serverHandle = startLocalServer(port);
    baseUrl = `http://127.0.0.1:${port}`;
  }

  const projectsUrl = `${baseUrl}/projects`;
  const report = {
    verifiedAt: new Date().toISOString(),
    route: "/projects",
    baseUrl,
    nodeVersion: process.versions.node,
    sourceData: {
      projects: projects.length,
      openSourceTools: openSourceTools.length,
      localAssetsChecked: assetCheck.checked,
    },
    checks: {},
    screenshots: {},
    status: "FAIL",
  };

  let browser = null;
  try {
    const ready = await waitForRoute(projectsUrl);
    report.checks.serverReady = { pass: true, ...ready };

    const executablePath = resolveBundledChromium();
    browser = await chromium.launch({ headless: true, executablePath });

    // 1. Desktop (1440x900) render, data parity, images, zero console/page errors
    {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const failedSameOrigin = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (res) => {
        if (res.url().startsWith(baseUrl) && res.status() >= 400) {
          failedSameOrigin.push({ url: res.url(), status: res.status() });
        }
      });

      const getStubbedTelemetry = await stubLocalVercelTelemetry(page, baseUrl);
      await page.goto(projectsUrl, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: projects[0].title, level: 2 }).waitFor();
      // Scroll through page so lazy images load before asserting naturalWidth
      await page.evaluate(async () => {
        for (let y = 0; y <= document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 80));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(300);

      const parity = await verifyCardParityAndLayout(page, "desktop-1440");
      assert.deepEqual(pageErrors, [], `Desktop pageerrors: ${JSON.stringify(pageErrors)}`);
      assert.deepEqual(consoleErrors, [], `Desktop console.error: ${JSON.stringify(consoleErrors)}`);
      assert.deepEqual(
        failedSameOrigin,
        [],
        `Desktop failed same-origin requests: ${JSON.stringify(failedSameOrigin)}`,
      );

      const desktopShot = path.join(opts.outDir, "desktop-1440.png");
      await page.screenshot({ path: desktopShot, fullPage: true });
      report.screenshots.desktop = desktopShot;
      report.checks.desktop = {
        pass: true,
        ...parity,
        consoleErrors: 0,
        pageErrors: 0,
        failedSameOrigin: 0,
        stubbedLocalVercelTelemetry: getStubbedTelemetry(),
      };

      // 2. Keyboard focus + Details dialog open/close
      await page.keyboard.press("Tab");
      const firstTabbedTag = await page.evaluate(
        () => document.activeElement?.tagName ?? "",
      );
      assert.ok(
        ["A", "BUTTON"].includes(firstTabbedTag),
        `Keyboard Tab did not focus an interactive control (activeElement=${firstTabbedTag})`,
      );

      const firstDetailsBtn = page
        .getByRole("button", { name: "View details" })
        .first();
      await firstDetailsBtn.focus();
      const focusedText = await page.evaluate(
        () => document.activeElement?.textContent?.trim() ?? "",
      );
      assert.ok(
        focusedText.includes("View details"),
        `Expected focus on View details button, got "${focusedText}"`,
      );
      await page.keyboard.press("Enter");

      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ state: "visible" });
      const dialogText = await dialog.textContent();
      assert.ok(dialogText?.includes(projects[0].title));
      assert.ok(dialogText?.includes(projects[0].details ?? projects[0].description));
      for (const tech of projects[0].technologies) {
        assert.ok(
          dialogText?.includes(tech),
          `Dialog missing technology "${tech}" for ${projects[0].title}`,
        );
      }
      const dialogHrefs = await dialog
        .locator("a")
        .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
      if (projects[0].githubHref) {
        assert.ok(
          dialogHrefs.includes(projects[0].githubHref),
          `Dialog missing githubHref ${projects[0].githubHref}`,
        );
      }
      const firstDemo = expectedDemoMeta(projects[0]);
      if (firstDemo.href) {
        assert.ok(
          dialogHrefs.includes(firstDemo.href),
          `Dialog missing demoHref ${firstDemo.href}`,
        );
      }

      const dialogShot = path.join(opts.outDir, "dialog-open.png");
      await page.screenshot({ path: dialogShot });
      report.screenshots.dialog = dialogShot;

      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.deepEqual(pageErrors, [], `Dialog pageerrors: ${JSON.stringify(pageErrors)}`);
      assert.deepEqual(consoleErrors, [], `Dialog console.error: ${JSON.stringify(consoleErrors)}`);

      report.checks.keyboardAndDialog = {
        pass: true,
        firstTabbedTag,
        dialogProject: projects[0].title,
        technologiesVerified: projects[0].technologies.length,
        dialogLinksVerified: dialogHrefs.length,
        closedWithEscape: true,
      };
      await context.close();
    }

    // 3. Mobile (390x844) + prefers-reduced-motion: reduce
    {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(err.message));

      const getMobileStubbedTelemetry = await stubLocalVercelTelemetry(page, baseUrl);
      await page.goto(projectsUrl, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: projects[0].title, level: 2 }).waitFor();
      await page.evaluate(async () => {
        for (let y = 0; y <= document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(250);

      const parity = await verifyCardParityAndLayout(page, "mobile-390-reduced-motion");
      assert.equal(parity.reducedMotion, true, "Reduced motion media query was not active");
      assert.deepEqual(pageErrors, [], `Mobile pageerrors: ${JSON.stringify(pageErrors)}`);
      assert.deepEqual(consoleErrors, [], `Mobile console.error: ${JSON.stringify(consoleErrors)}`);

      const mobileShot = path.join(opts.outDir, "mobile-390-reduced-motion.png");
      await page.screenshot({ path: mobileShot, fullPage: true });
      report.screenshots.mobileReducedMotion = mobileShot;
      report.checks.mobileReducedMotion = {
        pass: true,
        ...parity,
        consoleErrors: 0,
        pageErrors: 0,
        stubbedLocalVercelTelemetry: getMobileStubbedTelemetry(),
      };
      await context.close();
    }

    // 4. Safe failure case: force 503 on Rehearse preview image; page & dialog must stay usable with zero pageerror
    {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      const pageErrors = [];
      let intercepted503 = 0;
      page.on("pageerror", (err) => pageErrors.push(err.message));
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.includes("rehearse-architecture.webp")) {
          intercepted503++;
          return route.fulfill({ status: 503, body: "Injected 503 failure test" });
        }
        return route.continue();
      });

      await stubLocalVercelTelemetry(page, baseUrl);
      await page.goto(projectsUrl, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Rehearse", level: 2 }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);

      assert.ok(
        intercepted503 > 0,
        "Safe failure fixture did not intercept rehearse-architecture.webp",
      );
      const renderedTitles = await page.locator("h2").allTextContents();
      for (const project of projects) {
        assert.ok(
          renderedTitles.some((t) => t.trim() === project.title),
          `Safe failure case dropped project heading "${project.title}"`,
        );
      }
      const rehearseIndex = projects.findIndex((p) => p.title === "Rehearse");
      await page.getByRole("button", { name: "View details" }).nth(rehearseIndex).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ state: "visible" });
      assert.ok((await dialog.textContent())?.includes("Rehearse"));
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.deepEqual(
        pageErrors,
        [],
        `Safe failure case produced uncaught pageerror: ${JSON.stringify(pageErrors)}`,
      );

      report.checks.safeFailureAsset503 = {
        pass: true,
        targetAsset: "rehearse-architecture.webp",
        intercepted503Count: intercepted503,
        allProjectCardsStillRendered: projects.length,
        dialogStillFunctional: true,
        uncaughtPageErrors: 0,
      };
      await context.close();
    }

    report.status = "PASS";
  } finally {
    if (browser) {
      await browser.close();
    }
    if (serverHandle) {
      await serverHandle.stop();
    }
    const reportPath = path.join(opts.outDir, "report.json");
    fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    report.reportPath = reportPath;
  }

  console.log(
    `PASS: /projects verified (${projects.length} projects, ${openSourceTools.length} open-source tools, desktop 1440px, mobile 390px + reduced motion, keyboard dialog, 503 asset resilience). Evidence: ${report.reportPath}`,
  );
}

const opts = parseArgs(process.argv.slice(2));
if (opts.doctor) {
  await runDoctor(opts);
} else {
  await runVerification(opts);
}
