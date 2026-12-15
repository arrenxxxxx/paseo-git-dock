import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
const load = createRequire(process.cwd() + "/package.json");
const React = load("react"),
  { act, create } = load("react-test-renderer");
const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const h = React.createElement;
const code = buildSync({
  entryPoints: ["index.client.tsx"],
  bundle: true,
  platform: "node",
  packages: "external",
  jsx: "automatic",
  write: false,
}).outputFiles[0].text;
const main = "1".repeat(40),
  topic = "2".repeat(40);
function fixture(patchText = "index 1234567..abcdef0 100644\n@@ -1 +1 @@\n-before\n+after\n") {
  let locale = "zh-CN";
  const listeners = new Set<() => void>();
  const i18n = load("./node_modules/@getpaseo/plugin/dist/client/translations.js");
  const runtime = new i18n.PluginTranslationRuntime({
    getLocale: () => locale,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  });
  const language = (next: string) => {
    locale = next;
    for (const fn of listeners) fn();
  };
  const subscribers = new Set<() => void>();
  let saved: any;
  const calls: any[] = [];
  const targets: any[] = [];
  const panels: Record<string, any> = {};
  const wire = (contract: any) => async (q: any) => {
    calls.push([contract.name, q]);
    switch (contract.name) {
      case "desk.scan":
        return ["alpha", "beta"].map((repo) => ({
          repo,
          name: repo,
          files: [
            { path: "src/index.ts", status: " M" },
            { path: "core/src/main/java/example/Dao.java", status: "??" },
            { path: "src/partial.ts", status: "MM" },
          ],
          current: "main",
          head: main,
          tracking: "",
          error: "",
          index: "",
        }));
      case "desk.refs":
        return {
          branches: [{ name: "topic", ref: "refs/heads/topic", hash: topic, upstream: "" }],
          stashes: [],
        };
      case "desk.changed":
        return [{ path: "src/index.ts", status: "M" }];
      case "desk.patch":
        return { text: patchText, version: main };
      case "desk.run":
        return "ok";
      case "desk.log":
        return "* \x1f" + topic + "\x1f2026-01-02\x1fTester\x1ftopic\x1fTest commit";
      default:
        throw Error(contract.name);
    }
  };
  const mock: Record<string, unknown> = {
    "react-native": {
      Text: "Text",
      Pressable: "Pressable",
      View: "View",
      TextInput: "TextInput",
      Platform: { OS: "web" },
      Modal: "Modal",
      useWindowDimensions: () => ({ width: 800, height: 600 }),
    },
    "@getpaseo/plugin/client": {
      useRpc: wire,
      useSettings: (doc: any) => {
        saved ??= { values: doc.schema.parse({}), revision: "0" };
        const state = React.useSyncExternalStore(
          (notify: () => void) => {
            subscribers.add(notify);
            return () => subscribers.delete(notify);
          },
          () => saved,
        );
        return {
          ...state,
          status: "ready",
          save: async (values: any, revision: string) => {
            assert.equal(revision, saved.revision);
            saved = { values: doc.schema.parse(values), revision: String(Number(revision) + 1) };
            for (const notify of subscribers) notify();
            return true;
          },
        };
      },
      useActionScope: () => null,
      useActionHandler: () => {},
    defineTranslations: i18n.defineTranslations,
      useTranslation: (m: any) => {
        const current = React.useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
        return { locale: current, t: (key: string) => runtime.t(m, key) };
      },
      useWorkspaceLayout: () => ({ open: (target: any) => targets.push(target) }),
      useTabState: () => [{ repo: "" }, () => {}],
    },
    "@getpaseo/plugin/client/ui": {
      Icon: "Icon",
      useToast: () => ({ error: assert.fail }),
      ScrollView: "ScrollView",
      FlatList: ({ data, renderItem }: any) =>
        h("List", {}, ...data.map((item: any, index: number) => renderItem({ item, index }))),
    },
  };
  const m = { exports: {} as any };
  // Paseo rejects the entire client contribution if an action or scope ID is invalid.
  const bareId = /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)*$/;
  const registered = new Set<string>();
  new Function("module", "exports", "require", code)(m, m.exports, (s: string) => mock[s] ?? load(s));
  m.exports.default({
    addWorkspacePanel: (p: any) => {
      panels[p.id] = p;
    },
    addCommandCenterItem: () => {},
    addAction: ({ id }: { id: string }) => {
      assert.match(id, bareId);
      registered.add(id);
    },
    addKeybinding: ({ action, when }: { action: string; when: { scope: string } }) => {
      assert(registered.has(action));
      assert.match(when.scope, bareId);
    },
  });
  return { Desk: panels.desk.Component, calls, targets, panels, language };
}
for (const compact of [false, true])
  test("panel interaction " + (compact ? "compact dark" : "wide light"), async () => {
    const { Desk, calls, targets, panels } = fixture();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    let ui: any;
    const tick = async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
    };
    const label = (x: any): string => (typeof x === "string" ? x : (x.children?.map(label).join("") ?? ""));
    const click = async (s: string) => {
      const btn = ui.root
        .findAllByType("Pressable")
        .find((x: any) => label(x).includes(s) && !x.props.disabled);
      assert(btn, "Missing " + s);
      await act(async () => btn.props.onPress());
      await tick();
    };
    try {
      await act(async () => {
        ui = create(
          h(
            QueryClientProvider,
            { client },
            h(Desk, {
              workspaceId: "w",
              theme: {
                colors: { foreground: compact ? "white" : "black", surface0: compact ? "black" : "white" },
              },
              layout: { compact },
              tab: {},
            }),
          ),
        );
      });
      await tick();
      await tick();
      await click("alpha");
      await click("beta");
      assert(!label(ui.root).includes("??"));
      assert(label(ui.root).includes("core/src/main/java/example"));
      const icons = ui.root.findAllByType("Icon").map((i: any) => i.props.name);
      for (const name of ["FolderOpen", "Coffee", "Minus", "Plus"]) assert(icons.includes(name), name);
      const sides = ui.root.findAllByType("Pressable").filter((el: any) => label(el) === "partial.ts");
      assert.equal(sides.length, 2);
      for (const i of [0, 1]) {
        const side = ui.root.findAllByType("Pressable").filter((el: any) => label(el) === "partial.ts")[i];
        await act(async () => side.props.onPress());
        await tick();
        if (compact) await click("返回");
      }
      assert.deepEqual(
        calls
          .filter(([method, q]) => method === "desk.patch" && q.path === "src/partial.ts")
          .map(([, q]) => q.staged),
        [true, false],
      );
      const rightClick = async (name: string, n = 0) => {
        const row = ui.root
          .findAllByType("View")
          .filter((v: any) => v.props.onContextMenu && label(v).includes(name))[n];
        let prevented = false,
          stopped = false;
        await act(async () =>
          row.props.onContextMenu({
            clientX: 790,
            clientY: 590,
            preventDefault() {
              prevented = true;
            },
            stopPropagation() {
              stopped = true;
            },
          }),
        );
        assert(prevented && stopped);
        return ui.root.findByType("Modal");
      };
      const openMenuDiff = async () => {
        const count = targets.length;
        await act(async () => ui.root.findByProps({ accessibilityLabel: "查看差异" }).props.onPress());
        assert.equal(targets.length, count + 1);
        assert.equal(ui.root.findAllByType("Modal").length, 0);
        const { panelId, params } = targets.at(-1);
        assert.equal(panelId, "file-diff");
        const panel = panels[panelId];
        return panel.params.parse(params);
      };
      assert.match(label(await rightClick("partial.ts")), /取消暂存/);
      const first = await openMenuDiff();
      assert.equal(first.side, "staged");
      assert.match(label(await rightClick("partial.ts", 1)), /查看差异暂存/);
      const second = await openMenuDiff();
      assert.equal(second.side, "working");
      assert.notEqual(panels["file-diff"].identity(first), panels["file-diff"].identity(second));
      await click("比较");
      await click("main  1111111");
      await click("topic");
      const readonly = label(await rightClick("index.ts"));
      assert.match(readonly, /查看差异复制仓库相对路径/);
      assert.doesNotMatch(readonly, /暂存|加入 Git/);
      const compared = await openMenuDiff();
      assert.deepEqual(compared, { repo: "beta", path: "src/index.ts", side: "tips", from: topic, to: main });
      const titles: string[] = [];
      const tab = { setTitle: (title: string) => titles.push(title) };
      const renderDiff = (revision: number) =>
        h(
          QueryClientProvider,
          { client },
          h(panels["file-diff"].Component, {
            params: compared,
            workspaceId: "w",
            tab,
            layout: { compact },
            theme: { colors: {} },
            revision,
          }),
        );
      let diffUi: any;
      await act(async () => {
        diffUi = create(renderDiff(1));
      });
      await tick();
      assert.match(label(diffUi.root), /after/);
      assert.deepEqual(titles, ["Diff · index.ts"]);
      await rightClick("index.ts");
      assert.deepEqual(await openMenuDiff(), compared);
      await act(async () => diffUi.update(renderDiff(2)));
      await tick();
      assert.equal(calls.filter(([m, q]) => m === "desk.patch" && q.range?.mode === "compare").length, 2);
      await act(async () => diffUi.unmount());
      await click("index.ts");
      assert.match(label(ui.root), /after/);
      assert(
        calls.some(
          ([method, q]) =>
            method === "desk.patch" && q.repo === "beta" && q.range?.left === topic && q.range.right === main,
        ),
      );
      await click("日志");
      await click("Test commit");
      await click("index.ts");
      assert(calls.some(([method, q]) => method === "desk.patch" && q.range?.mode === "commit"));
      await click("变更");
      await click("index.ts");
      await click("回滚");
      await click("取消");
      assert(!calls.some(([m]) => m === "desk.run"));
      if (compact) await click("返回");
      const menu = await rightClick("Dao.java");
      assert.match(label(menu), /加入 Git 管理/);
      await act(async () => menu.findByProps({ accessibilityLabel: "加入 Git 管理" }).props.onPress());
      await tick();
      const writes = calls.filter(([method]) => method === "desk.run");
      assert.equal(writes.length, 1);
      assert.equal(writes[0][1].repo, "beta");
      assert.deepEqual(writes[0][1].op, { kind: "stage", paths: ["core/src/main/java/example/Dao.java"] });
    } finally {
      await act(async () => ui?.unmount());
      client.clear();
    }
  });

test("all Paseo locales use the same complete translation keys", () => {
  const english = load("./client/locales/en.json");
  for (const name of ["ar", "es", "fr", "ja", "ko", "pt-BR", "ru", "zh-CN"]) {
    const dict = load("./client/locales/" + name + ".json");
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(english).sort());
    assert(Object.values(dict).every((v) => typeof v === "string" && v.trim().length > 0));
  }
});

test("block arrows sit on one continuous band for consecutive added or removed lines", async () => {
  const { panels } = fixture("index 1234567..abcdef0 100644\n@@ -1,3 +1,4 @@\n-a\n-b\n same\n+c\n+d\n+e\n");
  const client = new QueryClient();
  let ui: any;
  try {
    await act(async () => {
      ui = create(h(QueryClientProvider, { client }, h(panels["file-diff"].Component, {
        params: { side: "working", repo: "alpha", path: "src/partial.ts" },
        workspaceId: "w",
        theme: { colors: { surface0: "#1E1F22", surface1: "#FFFFFF", foregroundMuted: "#333333" } },
        layout: { compact: false },
        tab: { setTitle() {} },
      })));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    const bands = ui.root.findAllByType("View").filter((v: any) => v.props.style?.width === 40);
    assert.deepEqual(bands.map((v: any) => v.props.style.backgroundColor),
      ["#553437", "#553437", "#1E1F22", "#294436", "#294436", "#294436"]);
    assert.deepEqual(bands.map((v: any) => v.findAllByType("Pressable").length), [2, 0, 0, 2, 0, 0]);
    const arrow = bands[3].findAllByType("Pressable")[0];
    assert.equal(arrow.props.style({}).backgroundColor, "transparent");
    assert.equal(arrow.props.style({}).height, 20);
    assert.notEqual(arrow.props.style({ hovered: true }).backgroundColor, "transparent");
  } finally {
    await act(async () => ui?.unmount());
    client.clear();
  }
});

test("block arrows in independent tabs respect the writable side and allow immediate undo", async () => {
  const { panels, calls } = fixture();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const render = (side: string) => h(QueryClientProvider, { client }, h(panels["file-diff"].Component, {
    params: { side, repo: "alpha", path: "src/partial.ts", to: topic },
    workspaceId: "w",
    theme: { colors: { foreground: "#111111", surface0: "#FFFFFF" } },
    layout: { compact: side === "working" },
    tab: { setTitle() {} },
  }));
  let ui: any;
  const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  const arrows = () => ui.root.findAllByType("Pressable")
    .filter((x: any) => x.props.accessibilityLabel?.includes("此块"));
  const last = () => calls.filter(([name]) => name === "desk.run").at(-1)?.[1].op;
  try {
    for (const [side, names] of Object.entries({
      working: ["暂存此块", "覆盖工作区此块"], staged: ["取消暂存此块"], local: ["覆盖工作区此块"],
      commit: [], stash: [], tips: [], fork: [],
    })) {
      await act(async () => { if (ui) ui.update(render(side)); else ui = create(render(side)); });
      await tick();
      assert.deepEqual(arrows().map((x: any) => x.props.accessibilityLabel), names);
      assert.equal(ui.root.findAllByType("TextInput").length, 0);
      assert(!ui.root.findAllByType("Text").some((x: any) => x.props.selectable && x.props.onPress));
      if (!names.length) continue;
      await act(async () => arrows()[0].props.onPress());
      await tick();
      assert.deepEqual(last().lines, [2, 3]);
      assert.equal(last().mode, side === "working" ? "stage" : side === "staged" ? "unstage" : "rollback");
      assert.equal(last().base, side === "local" ? topic : undefined);
      assert.equal(ui.root.findAllByType("Modal").length, 0);
      const undo = ui.root.findAllByType("Pressable").find((btn: any) =>
        btn.findAllByType("Icon").some((icon: any) => icon.props.name === "Undo2"));
      await act(async () => undo.props.onPress());
      await tick();
      assert.deepEqual(last(), { kind: "undoBlock", token: "ok" });
    }
  } finally {
    await act(async () => ui?.unmount());
    client.clear();
  }
});
