import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { defaults } from "../client/diff-colors";
import { presets } from "../client/presets";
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
function fixture(patchText = "index 1234567..abcdef0 100644\n@@ -1 +1 @@\n-before\n+after\n", base?: string) {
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
  const saved = new Map<string, any>();
  const calls: any[] = [];
  const targets: any[] = [];
  const panels: Record<string, any> = {};
  const wire = (contract: any) => async (q: any) => {
    calls.push([contract.name, q]);
    switch (contract.name) {
      case "dock.chat":
        return q.path ? { text: patchText } : {
          files: (q.source.paths ?? ["src/a.ts"]).map((path: string) => ({ path, status: "M", added: 1, deleted: 1 })),
        };
      case "dock.scan":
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
          tracking: repo === "alpha" ? "upstream/main +2 -0" : "",
          error: "",
          index: "",
        }));
      case "dock.refs":
        return {
          remotes: [{ name: "origin", url: "" }, { name: "upstream", url: "" }],
          branches: [
            { name: "main", ref: "refs/heads/main", hash: main, upstream: "" },
            { name: "topic", ref: "refs/heads/topic", hash: topic, upstream: "" },
            { name: "feature/login", ref: "refs/heads/feature/login", hash: main, upstream: "" },
            { name: "origin/feature/login", ref: "refs/remotes/origin/feature/login", hash: topic, upstream: "" },
            { name: "origin/release/v2", ref: "refs/remotes/origin/release/v2", hash: main, upstream: "" },
            { name: "v1", ref: "refs/tags/v1", hash: main, upstream: "" },
          ],
          trees: [{ branch: "topic", path: "/workspace/alpha", repo: "alpha", hash: topic }],
          stashes: [],
        };
      case "dock.changed":
        return [{ path: "src/index.ts", status: "M" }];
      case "dock.inspect":
        if (q.query.kind === "restoreVersion") return main;
        return "Test commit details";
      case "dock.patch":
        return { text: patchText, version: main, base };
      case "dock.run":
        return "ok";
      case "dock.log":
        return "\x1f" + topic + "\x1f2026-01-02 12:34:09\x1fTester\x1ftopic\x1fTest commit\n" +
          "\x1f" + main + "\x1f2026-01-01 12:34:09\x1fTester\x1fHEAD -> main, tag: v1\x1fEarlier commit";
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
      useAgent: () => "w",
      useSettings: (doc: any) => {
        if (!saved.has(doc.id)) saved.set(doc.id, { values: doc.schema.parse({}), revision: "0" });
        const state = React.useSyncExternalStore(
          (notify: () => void) => {
            subscribers.add(notify);
            return () => subscribers.delete(notify);
          },
          () => saved.get(doc.id),
        );
        return {
          ...state,
          status: "ready",
          save: async (values: any, revision: string) => {
            assert.equal(revision, saved.get(doc.id).revision);
            saved.set(doc.id, { values: doc.schema.parse(values), revision: String(Number(revision) + 1) });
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
      SettingsSwitch: "SettingsSwitch",
      SettingsCard: "SettingsCard",
      SettingsAction: "SettingsAction",
      SettingsRow: "SettingsRow",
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
    addSettingsScreen: (p: any) => { panels.settings = p; },
    addSlashCommand: (p: any) => { panels[p.name] = p; },
    addTimelineTransformer: (p: any) => { panels[p.id] = p; },
    addTimelineRenderer: (p: any) => { panels[p.kind] = p; },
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
  return { Dock: panels.dock.Component, calls, targets, panels, language, saved };
}
for (const compact of [false, true])
  test("panel interaction " + (compact ? "compact dark" : "wide light"), async () => {
    const { Dock, calls, targets, panels, language, saved } = fixture();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    let ui: any;
    let buttonY = 40;
    const tick = async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
    };
    const label = (x: any): string => (typeof x === "string" ? x : (x.children?.map(label).join("") ?? ""));
    const click = async (s: string) => {
      const btn = (ui.root.findAllByType("Modal").at(-1) ?? ui.root)
        .findAllByType("Pressable")
        .find((x: any) => (label(x).includes(s) || x.props.accessibilityLabel === s) && !x.props.disabled);
      assert(btn, "Missing " + s);
      await act(async () => btn.props.onPress());
      await tick();
    };
    const theme = {
      colors: { foreground: compact ? "white" : "black", surface0: compact ? "black" : "white" },
    };
    const editAppearance = async () => {
      const action = ui.root.findAllByType("SettingsAction").find((a: any) => a.props.label.includes("布局"));
      assert.match(action.props.label, /布局.*主题与差异配色/);
      await act(async () => action.props.onPress());
    };
    try {
      await act(async () => {
        ui = create(
          h(
            QueryClientProvider,
            { client },
            h(Dock, {
              workspaceId: "w",
              theme,
              layout: { compact },
              tab: {},
            }),
            h(panels.settings.Component, { theme }),
          ),
          { createNodeMock: () => ({ measureInWindow: (done: Function) => done(620, buttonY, 100, 32) }) },
        );
      });
      await tick();
      await tick();
      const surface = (color: string) => ui.root.findAllByType("View").some(
        (v: any) => v.props.style?.backgroundColor === color,
      );
      const mode = compact ? "dark" : "light";
      const opposite = compact ? "light" : "dark";
      assert(surface(presets.paper[mode].surface1));
      assert(label(ui.root).includes("alpha"));
      assert.equal(label(ui.root).includes("after"), !compact);
      const tracking = ui.root.findByProps({ accessibilityLabel: "upstream/main +2 -0" });
      assert.equal(label(tracking), "↑ 2↓ 0");
      await act(async () => tracking.props.onHoverIn());
      assert.match(label(tracking), /upstream\/main/);
      await act(async () => tracking.props.onHoverOut());
      assert.equal(label(tracking), "↑ 2↓ 0");
      if (!compact) {
        assert.match(label(ui.root), /\+1−1/);
        await click("统一视图");
        assert.equal(saved.get("diff-colors").values.sideBySide, false);
        assert.match(label(ui.root), /\+1−1/);
        await click("并排视图");
      }
      if (!compact) assert(surface(presets.paper.light.selected));
      const commitField = ui.root.findByProps({ placeholder: "提交说明" });
      const search = () => ui.root.findByProps({ placeholder: "搜索仓库或当前分支" });
      const floating = (node: any): boolean =>
        !!node && (node.props.style?.position === "absolute" || floating(node.parent));
      const menuAtButton = (name: string) => {
        const menu = ui.root.findByProps({ accessibilityRole: "menu" });
        assert.equal(menu.props.accessibilityLabel, name);
        assert.equal(menu.props.style.top, 76);
        assert.equal(menu.props.style.left + menu.props.style.width, 792);
        assert.equal(ui.root.findAllByType("Modal").length, 1);
      };
      const dismiss = () => act(async () => ui.root.findByType("Modal").props.onRequestClose());
      const scans = () => calls.filter(([name]) => name === "dock.scan").length;
      const beforeDepth = scans();
      const buttons = ui.root.findAllByType("Pressable").map((x: any) => x.props.accessibilityLabel ?? label(x));
      assert.equal(buttons[buttons.indexOf("alpha") + 1], "刷新");
      assert.equal(buttons[buttons.indexOf("Push") + 1], "更多");
      assert(!buttons.includes("设置"));
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "扫描深度" }).length, 0);
      await click("alpha");
      menuAtButton("选择仓库");
      const menuText = () => label(ui.root.findByProps({ accessibilityRole: "menu" }));
      assert.match(menuText(), /扫描深度1/);
      await click("扫描深度");
      menuAtButton("扫描深度");
      await click("+");
      assert.equal(scans(), beforeDepth);
      await click("应用");
      assert.deepEqual(saved.get("discovery").values.depths, { w: 2 });
      assert.equal(scans(), beforeDepth + 1);
      assert.equal(ui.root.findAllByType("Modal").length, 0);
      const editRules = () => act(async () => ui.root.findByProps({ label: "目录配色" }).props.onPress());
      await editRules();
      const green = compact ? "#273828" : "#E3F7E7";
      assert(ui.root.findByProps({ accessibilityLabel: green }).props.accessibilityState.selected);
      await click("添加规则");
      const ruleFields = () => ui.root.findByType("Modal").findAllByType("TextInput")
        .filter((input: any) => input.props.placeholder === "src/test, __tests__, *-test");
      await act(async () => ruleFields()[1].props.onChangeText("core/src, samples"));
      await click("↑");
      await click("保存");
      assert.deepEqual(saved.get("diff-colors").values.folderRules[0], { pattern: "core/src, samples", tone: "link" });
      const blue = compact ? "#1D3D3B" : "#DAF4F5";
      const coloredRows = ui.root.findAllByType("View").filter((v: any) => v.props.style?.backgroundColor === blue);
      assert.deepEqual(coloredRows.map(label).map((s: string) => s.includes("Dao.java")), [false, true]);
      await editRules();
      assert.equal(ruleFields()[0].props.value, "core/src, samples");
      const rgb = (key: string) => ui.root.findByProps({ accessibilityLabel: key + " · 1" }).props;
      const changeRGB = (key: string, value: string) => act(async () => rgb(key).onChangeText(value));
      await changeRGB("R", "256");
      const saveRule = () => ui.root.findByType("Modal").findAllByType("Pressable")
        .find((btn: any) => label(btn) === "保存");
      assert(saveRule().props.disabled);
      await changeRGB("R", "0");
      await changeRGB("G", "127");
      await changeRGB("B", "255");
      assert(surface("#007FFF"));
      await click(compact ? "浅色" : "深色");
      assert.equal(rgb("R").value, compact ? "218" : "29");
      await click("保存");
      assert.deepEqual(saved.get("diff-colors").values.folderRules[0][mode], [0, 127, 255]);
      assert(surface("#007FFF"));
      await editRules();
      assert.equal(rgb("G").value, "127");
      await click(green);
      assert.equal(rgb("G").value, compact ? "56" : "247");
      await click("重置");
      await click("保存");
      assert.equal(saved.get("diff-colors").values.folderRules.length, 1);
      const chat = ui.root.findByType("SettingsSwitch");
      assert.equal(chat.props.value, false);
      await act(async () => chat.props.onValueChange(true));
      assert.equal(saved.get("chat-diff").values.enabled, true);
      const defaultsRow = ui.root.findByType("SettingsRow");
      assert.equal(defaultsRow.props.label, "默认扫描深度");
      const changeDefault = (name: string) => act(async () => {
        const button = defaultsRow.findAllByType("Pressable").find((x: any) => label(x) === name);
        assert(!button.props.disabled);
        await button.props.onPress();
      });
      await changeDefault("−");
      await changeDefault("应用");
      assert.deepEqual(saved.get("discovery").values, { defaultDepth: 0, depths: { w: 2 } });
      assert.equal(scans(), beforeDepth + 1);
      await click("alpha");
      assert.match(menuText(), /扫描深度2/);
      await dismiss();
      await click("抓取选项");
      menuAtButton("抓取选项");
      assert.match(menuText(), /清理已失效的远程跟踪分支/);
      await click("origin");
      await click("清理已失效的远程跟踪分支");
      await dismiss();
      assert(!calls.some(([name]) => name === "dock.run"));
      await click("alpha");
      menuAtButton("选择仓库");
      assert.match(menuText(), /新建或克隆仓库/);
      assert(floating(search()));
      await act(async () => search().props.onChangeText("beta"));
      assert.equal(ui.root.findAllByProps({ placeholder: "提交说明" })[0], commitField);
      await act(async () => search().props.onKeyPress({ nativeEvent: { key: "Escape" } }));
      assert.equal(ui.root.findAllByProps({ placeholder: "搜索仓库或当前分支" }).length, 0);
      await click("alpha");
      assert.equal(search().props.value, "");
      await act(async () => ui.root.findByProps({ accessibilityLabel: "关闭弹窗" }).props.onPress());
      assert.equal(ui.root.findByProps({ placeholder: "提交说明" }), commitField);
      await click("alpha");
      await click("beta");
      assert.doesNotMatch(label(ui.root), /↑ 2|↓ 0|upstream\/main/);
      await click("更多");
      menuAtButton("更多");
      assert.doesNotMatch(menuText(), /差异配色|扫描深度|抓取选项/);
      assert.match(menuText(), /管理远程.*本地排除规则.*引用日志.*应用补丁/);
      await click("管理远程");
      assert.match(label(ui.root.findByType("Modal")), /管理远程仓库/);
      await dismiss();
      await click("更多");
      await click("本地排除规则");
      assert.equal(calls.filter(([name]) => name === "dock.inspect").at(-1)?.[1].repo, "beta");
      await dismiss();
      await click("main");
      menuAtButton("Git 分支");
      const branchMenu = () => ui.root.findByProps({ accessibilityRole: "menu" });
      const headings = () => branchMenu().findAllByType("Pressable")
        .filter((node: any) => node.props.accessibilityState?.expanded !== undefined)
        .map((node: any) => node.props.accessibilityLabel);
      assert.deepEqual(headings(), ["本地分支", "远程分支", "标签"]);
      assert(label(branchMenu()).includes("origin/feature/login"));
      await click("按前缀");
      assert.deepEqual(headings(), ["本地分支", "feature", "远程分支", "origin", "feature", "release", "标签"]);
      assert(!label(branchMenu()).includes("origin/feature"));
      await click("本地分支");
      assert.deepEqual(headings(), ["本地分支", "远程分支", "origin", "feature", "release", "标签"]);
      await click("origin");
      assert.deepEqual(headings(), ["本地分支", "远程分支", "origin", "标签"]);
      const findRef = (s: string) => act(async () => branchMenu().findByType("TextInput").props.onChangeText(s));
      await findRef("origin/feature");
      assert.deepEqual(headings(), ["远程分支", "origin", "feature"]);
      await findRef("");
      assert.deepEqual(headings(), ["本地分支", "远程分支", "origin", "标签"]);
      await click("本地分支");
      await click("login");
      menuAtButton("feature/login   ·   11111111");
      assert.doesNotMatch(menuText(), /no-ff|squash|强制删除/);
      assert.equal(branchMenu().findAllByType("TextInput").length, 0);
      await click("合并至 main");
      assert.match(menuText(), /feature\/login→ main/);
      await click("no-ff");
      await click("返回");
      await click("变基");
      assert.match(menuText(), /main→ feature\/login/);
      assert.match(menuText(), /feature\/login→ main/);
      await click("返回");
      await click("更多");
      assert.equal(branchMenu().findByType("TextInput").props.placeholder, "新的分支名");
      assert.match(menuText(), /强制删除/);
      await click("返回");
      await click("返回");
      await click("topic");
      menuAtButton("topic   ·   22222222");
      await click("返回");
      menuAtButton("Git 分支");
      await click("新建分支");
      assert.equal(ui.root.findAllByProps({ accessibilityRole: "menu" }).length, 0);
      assert.equal(ui.root.findAllByType("Modal").length, 1);
      await click("取消");
      assert(!label(ui.root).includes("??"));
      assert(label(ui.root).includes("core/src/…/example"));
      const icons = ui.root.findAllByType("Icon").map((i: any) => i.props.name);
      for (const name of ["FolderOpen", "Coffee", "Minus", "Plus"]) assert(icons.includes(name), name);
      const handles = () => ui.root.findAllByType("View").filter(
        (v: any) => v.props.accessibilityRole === "adjustable" && v.props.onResponderMove,
      );
      assert.equal(handles().length, compact ? 0 : 1);
      if (!compact) {
        const handle = () => handles()[0];
        await act(async () => handle().parent.props.onLayout({ nativeEvent: { layout: { width: 960 } } }));
        const initial = handle().props.accessibilityValue.now;
        await act(async () => handle().props.onResponderGrant({ nativeEvent: { pageX: 300 } }));
        for (const [pageX, expected] of [[400, initial + 100], [950, 590], [10, 260], [300, initial]]) {
          await act(async () => handle().props.onResponderMove({ nativeEvent: { pageX } }));
          assert.equal(handle().props.accessibilityValue.now, expected);
        }
        await act(async () => handle().props.onResponderRelease());
      }
      const sides = ui.root.findAllByType("Pressable").filter((el: any) => label(el) === "partial.ts");
      assert.equal(sides.length, 2);
      for (const i of [0, 1]) {
        const side = ui.root.findAllByType("Pressable").filter((el: any) => label(el) === "partial.ts")[i];
        await act(async () => side.props.onPress());
        await tick();
        assert.match(label(ui.root), /比较三个版本/);
        if (compact) await click("返回");
      }
      assert.deepEqual(
        calls
          .filter(([method, q]) => method === "dock.patch" && q.path === "src/partial.ts")
          .map(([, q]) => q.staged),
        [true, false],
      );
      const rightClick = async (name: string, n = 0, type = "View") => {
        const row = ui.root
          .findAllByType(type)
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
      const draft = "保持原文 · test";
      await act(async () => ui.root.findByProps({ placeholder: "提交说明" }).props.onChangeText(draft));
      const layout = async (name: string, save = true) => {
        await editAppearance();
        await click(name);
        await click(save ? "保存" : "取消");
      };
      await layout("清爽", false);
      assert.equal(saved.get("diff-colors").values.layout, "compact");
      await layout("清爽");
      assert.equal(saved.get("diff-colors").values.layout, "spacious");
      assert.equal(ui.root.findByProps({ placeholder: "提交说明" }).props.value, draft);
      assert(label(ui.root).includes("core/src/…/example"));
      await click("文件视图");
      await click("模块分组");
      assert(label(ui.root).includes("main/java/example"));
      await click("文件视图");
      await click("文件优先");
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "core/src/main/java/example" }).length, 0);
      assert(label(ui.root).includes("core/src/…/example"));
      await click("文件视图");
      await click("紧凑目录树");
      assert(ui.root.findAllByProps({ accessibilityLabel: "core/src/main/java/example" }).length);
      const checkbox = (name: string) =>
        ui.root.findByProps({ accessibilityLabel: name, accessibilityRole: "checkbox" });
      assert.equal(checkbox("取消暂存 src/partial.ts").props.accessibilityState.checked, true);
      assert.equal(checkbox("暂存 src/partial.ts").props.accessibilityState.checked, false);
      if (!compact) {
        assert(label(ui.root).includes("比较三个版本"));
        assert(surface(defaults.light.connector));
        await click("统一视图");
        assert(!surface(defaults.light.connector));
        await click("并排视图");
        assert(surface(defaults.light.connector));
      }
      await layout("紧凑");
      assert.equal(ui.root.findByProps({ placeholder: "提交说明" }).props.value, draft);
      assert(label(ui.root).includes("core/src/…/example"));
      for (const [code, word] of Object.entries({
        en: "Changes",
        fr: "Modifications",
        es: "Cambios",
        ja: "変更",
        ko: "변경 사항",
        ar: "التغييرات",
        ru: "Изменения",
        "pt-BR": "Alterações",
        "zh-CN": "变更",
      })) {
        await act(async () => language(code));
        assert(label(ui.root).includes(word), code);
        assert(ui.root.findAllByType("TextInput").some((x: any) => x.props.value === draft));
        assert(label(ui.root).includes("beta"));
      }
      await click("比较");
      assert(label(ui.root).includes("topic  2222222"));
      assert(label(ui.root).includes("main  1111111"));
      await click("main  1111111");
      menuAtButton("左侧版本");
      await click("topic");
      const readonly = label(await rightClick("index.ts"));
      assert.match(readonly, /查看差异复制仓库相对路径/);
      assert.doesNotMatch(readonly, /暂存|加入 Git/);
      const compared = await openMenuDiff();
      assert.deepEqual(compared, { repo: "beta", path: "src/index.ts", side: "tips", from: topic, to: main });
      const titles: string[] = [];
      const tab = { setTitle: (title: string) => titles.push(title) };
      const renderDiff = (revision: number, dark = compact) =>
        h(
          QueryClientProvider,
          { client },
          h(panels["file-diff"].Component, {
            params: compared,
            workspaceId: "w",
            tab,
            layout: { compact },
            theme: {
              colors: {
                surface0: dark ? "#1E1F22" : "#FFFFFF",
                foreground: dark ? "#FFFFFF" : "#111111",
              },
            },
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
      assert.equal(calls.filter(([m, q]) => m === "dock.patch" && q.range?.mode === "compare").length, 2);
      await click("index.ts");
      const hasColor = (view: any, color: string) =>
        view.root.findAllByType("View").some((x: any) => x.props.style?.backgroundColor === color);
      assert(hasColor(ui, defaults[mode].modified));
      if (!compact) assert(hasColor(ui, defaults.light.connector));
      assert.doesNotMatch(label(diffUi.root), /差异配色/);
      const openColors = async () => {
        assert.doesNotMatch(label(ui.root), /差异配色/);
        await editAppearance();
      };
      const setColor = async (value: string) =>
        act(async () => ui.root.findByProps({ placeholder: "#RRGGBB" }).props.onChangeText(value));
      await openColors();
      await setColor("#123");
      assert(
        ui.root
          .findByType("Modal")
          .findAllByType("Pressable")
          .find((x: any) => label(x) === "保存").props.disabled,
      );
      await setColor("#123456");
      assert(hasColor(ui, "#123456"));
      await click("取消");
      assert(!hasColor(ui, "#123456"));
      await openColors();
      await setColor("#123456");
      await click("保存");
      assert(hasColor(ui, "#123456") && hasColor(diffUi, "#123456"));
      await openColors();
      const fixedMode = compact ? "浅色" : "深色";
      const fixedColor = defaults[opposite].modified;
      await click(fixedMode);
      assert(surface(presets.paper[opposite].surface1));
      assert(!hasColor(diffUi, presets.paper[opposite].surface1));
      assert(label(ui.root.findByType("Modal")).includes("差异配色 · " + fixedMode));
      assert.equal(ui.root.findByProps({ placeholder: "#RRGGBB" }).props.value, fixedColor);
      await click("取消");
      assert(hasColor(ui, "#123456"));
      await openColors();
      await click(fixedMode);
      await click("保存");
      assert(hasColor(ui, fixedColor) && hasColor(diffUi, fixedColor));
      assert(surface(presets.paper[opposite].surface1));
      await openColors();
      assert.equal(ui.root.findByProps({ placeholder: "#RRGGBB" }).props.value, fixedColor);
      await click("随 Paseo 主题切换");
      assert(label(ui.root.findByType("Modal")).includes("差异配色 · " + (compact ? "深色" : "浅色")));
      await click("保存");
      assert(hasColor(ui, "#123456") && hasColor(diffUi, "#123456"));
      await act(async () => diffUi.update(renderDiff(2, !compact)));
      assert(hasColor(diffUi, fixedColor));
      await openColors();
      await click("经典 0.2.1");
      assert(surface(presets.classic[mode].surface1));
      assert.equal(ui.root.findByProps({ placeholder: "#RRGGBB" }).props.value, presets.classic[mode].diff.modified);
      await click("取消");
      assert(hasColor(ui, "#123456"));
      await openColors();
      await click("松林");
      await setColor("#765432");
      await click("保存");
      assert(surface(presets.forest[mode].surface1) && hasColor(ui, "#765432"));
      assert(hasColor(diffUi, presets.forest[opposite].diff.modified));
      await openColors();
      await click("纸墨");
      await click("保存");
      assert(hasColor(ui, "#123456") && hasColor(diffUi, fixedColor));
      await openColors();
      await click("松林");
      assert.equal(ui.root.findByProps({ placeholder: "#RRGGBB" }).props.value, "#765432");
      await click("重置 ·");
      assert.equal(ui.root.findByProps({ placeholder: "#RRGGBB" }).props.value, presets.forest[mode].diff.modified);
      await click("取消");
      await act(async () => diffUi.unmount());
      assert.match(label(ui.root), /after/);
      assert(
        calls.some(
          ([method, q]) =>
            method === "dock.patch" && q.repo === "beta" && q.range?.left === topic && q.range.right === main,
        ),
      );
      await click("日志");
      assert.match(label(ui.root), /2026-01-02 12:34:09/);
      assert.match(label(ui.root), /HEAD → main/);
      assert(ui.root.findAllByType("Icon").some((icon: any) => icon.props.name === "Tag"));
      await click("所有分支");
      assert.equal(calls.filter(([m]) => m === "dock.log").at(-1)?.[1].tip, undefined);
      await click("HEAD");
      assert.equal(calls.filter(([m]) => m === "dock.log").at(-1)?.[1].tip, main);
      await click("main ▾");
      menuAtButton("日志范围");
      const logTools = ui.root.findByProps({ accessibilityRole: "menu" }).findAllByType("Pressable");
      for (const title of ["按前缀", "收藏", "最近"]) {
        const tool = logTools.find((button: any) => button.props.accessibilityLabel === title);
        assert(tool && !label(tool));
      }
      await click("最近");
      assert(!menuText().includes("远程分支"));
      await click("所有分支");
      assert.equal(calls.filter(([m]) => m === "dock.log").at(-1)?.[1].tip, undefined);
      if (!compact) {
        const host = ui.root.findAllByType("View").find((v: any) => v.props.onLayout && v.props.style.direction);
        await act(async () => host.props.onLayout({ nativeEvent: { layout: { width: 1360 } } }));
        const branch = (name: string) => ui.root.findAllByType("Pressable").find(
          (v: any) => v.props.accessibilityRole === "menuitem" && label(v) === name,
        );
        const remote = () => branch("origin/feature/login");
        const more = () => ui.root.findAllByProps({ accessibilityLabel: "更多 · origin/feature/login" });
        assert.equal(more().length, 0);
        await act(async () => remote().parent.props.onPointerEnter());
        assert(more().length);
        await act(async () => remote().parent.props.onPointerLeave());
        assert.equal(more().length, 0);
        assert.deepEqual(remote().findAllByType("Text").map(label), ["origin/feature/", "login"]);
        await act(async () => remote().props.onPress());
        await tick();
        assert(branch("origin/feature/login").props.accessibilityState.selected);
        assert(!branch("topic").props.accessibilityState.selected);
        assert(!branch("main").props.accessibilityState.selected);
        assert.equal(branch("main").findByType("Icon").props.name, "Check");
        await act(async () => branch("topic").props.onPress());
        assert(branch("topic").props.accessibilityState.selected);
        assert(!branch("origin/feature/login").props.accessibilityState.selected);
      }
      await click("Test commit");
      const splitter = () => ui.root.findByProps({ accessibilityLabel: "调整提交详情高度" });
      await act(async () => splitter().parent.props.onLayout({ nativeEvent: { layout: { height: 710 } } }));
      const size = () => splitter().props.accessibilityValue.now;
      const before = size();
      await act(async () => splitter().props.onResponderGrant({ nativeEvent: { pageY: 400 } }));
      await act(async () => splitter().props.onResponderMove({ nativeEvent: { pageY: 300 } }));
      await act(async () => splitter().props.onResponderRelease());
      assert.equal(size(), before + 100);
      await act(async () => ui.root.findByProps({ accessibilityLabel: "关闭提交详情" }).props.onPress());
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "调整提交详情高度" }).length, 0);
      assert(!label(ui.root).includes("提交操作"));
      await click("Test commit");
      assert.equal(size(), before + 100);
      const row = (subject: string) => ui.root.findAllByType("Pressable").find(
        (x: any) => label(x).includes(subject) && x.props.accessibilityRole === "button",
      );
      const latestRange = (method: string) => calls.filter(([m]) => m === method).at(-1)?.[1].range;
      const tree = () => ui.root.findAllByType("Pressable").some(
        (x: any) => label(x).includes("src") && x.props.accessibilityState?.expanded,
      );
      await act(async () => row("Earlier commit").props.onPress({
        nativeEvent: compact ? { metaKey: true } : { ctrlKey: true },
      }));
      await tick();
      assert(row("Test commit").props.accessibilityState.selected);
      assert(row("Earlier commit").props.accessibilityState.selected);
      assert(tree());
      assert.deepEqual(latestRange("dock.changed"), { mode: "compare", left: topic, right: main, fork: false });
      await click("⇄");
      await click("index.ts");
      assert.deepEqual(latestRange("dock.patch"), { mode: "compare", left: main, right: topic, fork: false });
      if (compact) await click("返回");
      await click("Test commit");
      await click("与本地工作树比较");
      assert(tree());
      assert.deepEqual(latestRange("dock.changed"), { mode: "local", hash: topic });
      await click("index.ts");
      assert.deepEqual(latestRange("dock.patch"), { mode: "local", hash: topic });
      if (compact) await click("返回");
      await click("Test commit");
      await click("选为比较起点");
      await click("Earlier commit");
      assert.match(label(ui.root), /22222222 → 11111111/);
      await click("Test commit");
      await click("提交操作");
      menuAtButton("提交 · 22222222");
      assert.doesNotMatch(menuText(), /仅应用更改|mixed|hard|交互式变基/);
      await click("Cherry-pick");
      assert.match(menuText(), /仅应用更改/);
      await click("返回");
      await click("更多");
      await click("将当前分支重置到此处");
      assert.match(menuText(), /softmixedhard/);
      await dismiss();
      await rightClick("Earlier commit", 0, "Pressable");
      assert.match(menuText(), /22222222 → 11111111/);
      await click("比较");
      assert.deepEqual(latestRange("dock.changed"), { mode: "compare", left: topic, right: main, fork: false });
      await click("Test commit");
      await click("index.ts");
      assert(calls.some(([method, q]) => method === "dock.patch" && q.range?.mode === "commit"));
      await click("变更");
      await click("index.ts");
      assert.doesNotMatch(label(ui.root), /三个版本/);
      await click("回滚");
      assert.equal(ui.root.findAllByType("Modal").length, 1);
      assert(label(ui.root).includes("after"));
      await click("取消");
      assert(!calls.some(([m]) => m === "dock.run"));
      if (compact) await click("返回");
      await click("Dao.java");
      const actions = ui.root.findAllByType("Pressable").map(label);
      assert(actions.includes("加入 Git 管理"));
      assert(!actions.some((s: string) => /三个版本|^历史$|^已暂存$|^未暂存$/.test(s)));
      if (compact) await click("返回");
      const menu = await rightClick("Dao.java");
      assert.match(label(menu), /加入 Git 管理/);
      assert.doesNotMatch(label(menu), /三个版本|文件历史/);
      await act(async () => menu.findByProps({ accessibilityLabel: "加入 Git 管理" }).props.onPress());
      await tick();
      const writes = calls.filter(([method]) => method === "dock.run");
      assert.equal(writes.length, 1);
      assert.equal(writes[0][1].repo, "beta");
      assert.deepEqual(writes[0][1].op, { kind: "stage", paths: ["core/src/main/java/example/Dao.java"] });
      const folder = () => ui.root.findAllByType("Pressable").find(
        (v: any) => v.props.accessibilityLabel === "src" && v.props.onContextMenu,
      );
      await act(async () => folder().props.onPress());
      assert.match(label(await rightClick("src", 0, "Pressable")), /回滚/);
      assert.equal(folder().props.accessibilityState.expanded, false);
      await click("回滚");
      const details = label(ui.root.findByType("Modal"));
      assert.match(details, /src\/.*文件 · 2.*index.ts.*partial.ts/s);
      assert.doesNotMatch(details, /Dao.java/);
      await click("取消");
      assert.equal(calls.filter(([m]) => m === "dock.run").length, 1);
      await act(async () => ui.root.findByProps({ placeholder: "过滤路径" }).props.onChangeText("index"));
      await rightClick("src", 0, "Pressable");
      await click("回滚");
      await click("确认回滚");
      assert.deepEqual(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op, {
        kind: "restorePaths", paths: ["src/index.ts"], version: main,
      });
      await click("日志");
      await click("Fetch");
      assert.equal(calls.filter(([m, q]) => m === "dock.run" && q.op.kind === "fetch").length, 1);
      assert.equal(ui.root.findAllByType("Modal").length, 0);
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "覆盖工作区此块" }).length, 0);
      if (compact) {
        assert(label(ui.root).includes("after"));
        await click("返回");
      }
      assert(label(ui.root).includes("Test commit"));
      await click("变更");
      await click("index.ts");
      await act(async () => ui.root.findByProps({ accessibilityLabel: "覆盖工作区此块" }).props.onPress());
      await tick();
      assert.equal(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op.mode, "rollback");
      assert.equal(ui.root.findAllByType("Modal").length, 0);
      assert(label(ui.root).indexOf("撤销上一步") < label(ui.root).indexOf("after"));
      const undoButtons = ui.root.findAllByType("Pressable").filter((btn: any) => label(btn) === "撤销上一步");
      assert.deepEqual(undoButtons.map(floating), [false, true]);
      await click("选择块");
      const preferences = saved.get("diff-colors").values;
      await click("自动换行");
      assert.deepEqual(saved.get("diff-colors").values, { ...preferences, wrapLines: false });
      await click("暂存所选");
      const previous = calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op;
      assert.equal(previous.previous, "ok");
      assert.equal(previous.block, true);
      assert.equal(saved.get("diff-colors").values.wrapLines, false);
      await click("自动换行");
      assert.deepEqual(saved.get("diff-colors").values, preferences);
      assert(label(ui.root).includes("全部撤销 (2)"));
      await click("撤销上一步");
      assert.equal(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op.kind, "undoBlock");
      assert(label(ui.root).includes("撤销上一步"));
      await act(async () => ui.root.findByProps({ accessibilityLabel: "暂存此块" }).props.onPress());
      await tick();
      await click("全部撤销");
      assert.deepEqual(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op, {
        kind: "undoBlock", token: "ok", all: true,
      });
      assert(!label(ui.root).includes("撤销上一步"));
      if (compact) await click("返回");
      await layout("清爽");
      for (const [title, kind] of [["暂存", "stage"], ["取消暂存", "unstage"]]) {
        await act(async () => checkbox(title + " src/partial.ts").props.onPress());
        await tick();
        assert.deepEqual(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op, {
          kind, paths: ["src/partial.ts"],
        });
      }
      await act(async () => ui.root.findByProps({ placeholder: "过滤路径" }).props.onChangeText("index"));
      await act(async () => checkbox("暂存 · 未暂存 (1)").props.onPress());
      await tick();
      assert.deepEqual(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op, {
        kind: "stage", paths: ["src/index.ts"],
      });
      const count = calls.filter(([m]) => m === "dock.run").length;
      await click("暂存区 ·");
      await act(async () => checkbox("src/index.ts").props.onPress());
      assert.equal(checkbox("src/index.ts").props.accessibilityState.checked, true);
      assert.equal(calls.filter(([m]) => m === "dock.run").length, count);
      await click("更多");
      await click("工作树");
      assert.match(label(ui.root.findByType("Modal")), /管理工作树/);
      await dismiss();
      if (!compact) {
        await click("日志");
        assert.match(label(await rightClick("feature/login")), /检出/);
        assert.equal(branchMenu().findAllByProps({ accessibilityLabel: "返回" }).length, 0);
        await click("合并至 main");
        await click("no-ff");
        await click("合并至 main");
        assert.match(label(ui.root.findByType("Modal")), /feature\/login → main · no-ff/);
        await click("取消");
        assert.match(label(await rightClick("topic")), /workspace\/alpha/);
        await click("工作树 → topic");
        assert.match(label(ui.root), /alpha/);
        assert.equal(calls.filter(([m]) => m === "dock.run").length, count);
      }
      buttonY = 530;
      await click("抓取选项");
      const fetchMenu = ui.root.findByProps({ accessibilityRole: "menu" });
      assert.equal(fetchMenu.props.style.bottom, 74);
      assert.equal(fetchMenu.props.style.top, undefined);
      await click("upstream");
      await click("清理已失效的远程跟踪分支");
      await click("抓取");
      assert.deepEqual(calls.filter(([m]) => m === "dock.run").at(-1)?.[1].op, {
        kind: "fetch", remote: "upstream", prune: true,
      });
      assert.equal(ui.root.findAllByType("Modal").length, 0);
      await act(async () => { client.setQueryData(["git-dock", "w", 2], []); });
      await tick();
      assert.match(label(ui.root), /未发现仓库.*仓库 → 扫描深度/);
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "刷新" }).length, 1);
      assert.equal(ui.root.findAllByProps({ accessibilityLabel: "更多" }).length, 0);
      await click("仓库");
      assert.doesNotMatch(menuText(), /管理远程|本地排除规则/);
      await click("扫描深度");
      await click("−");
      await click("取消");
      assert.equal(saved.get("discovery").values.depths.w, 2);
      await click("仓库");
      await click("新建或克隆仓库");
      assert.match(label(ui.root.findByType("Modal")), /初始化 Git 仓库/);
      await dismiss();
      const beforeInherit = scans();
      await click("仓库");
      await click("扫描深度");
      await click("跟随默认深度");
      await click("应用");
      assert.deepEqual(saved.get("discovery").values, { defaultDepth: 0, depths: {} });
      assert.equal(scans(), beforeInherit + 1);
      assert(client.getQueryData(["git-dock", "w", 0]));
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

test("diff advances one gap at a time and supports direct expansion and collapse", async () => {
  const base = Array.from({ length: 100 }, (_, i) => "row " + (i + 1)).join("\n");
  const { panels } = fixture("@@ -1 +1 @@\n-row 1\n+A\n@@ -76 +76 @@\n-row 76\n+B\n", base);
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
    const find = (label: string) => ui.root.findAllByType("Pressable").find(
      (btn: any) => btn.findAllByType("Text").some((v: any) => v.children.join("") === label),
    );
    const press = (label: string) => act(async () => find(label).props.onPress());
    await press("跳过 74 行");
    await press("跳过 66 行");
    await press("跳过 50 行");
    assert(!find("跳过 50 行"));
    assert(find("跳过 24 行"));
    await press("折叠");
    assert(find("跳过 74 行"));
    await press("全部展开");
    assert(!find("跳过 74 行"));
    assert(find("跳过 24 行"));
  } finally {
    await act(async () => ui?.unmount());
    client.clear();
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
    const bands = ui.root.findAllByType("View").filter((v: any) => v.parent.type.name === "Bridge");
    const { deleted, unchanged, added } = defaults.dark;
    assert.deepEqual(bands.map((v: any) => v.props.style.backgroundColor),
      [deleted, deleted, unchanged, added, added, added]);
    assert.deepEqual(bands.map((v: any) => v.findAllByType("Pressable").length), [2, 0, 0, 2, 0, 0]);
    const arrow = bands[3].findAllByType("Pressable")[0];
    assert.equal(arrow.props.style({}).backgroundColor, presets.paper.dark.control);
    assert.notEqual(arrow.props.style({ hovered: true }).borderColor, arrow.props.style({}).borderColor);
    assert.equal(arrow.findByType("Icon").props.color, presets.paper.dark.statusSuccess);
    assert.equal(bands[3].findAllByType("Icon")[1].props.color, presets.paper.dark.statusDanger);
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
  const last = () => calls.filter(([name]) => name === "dock.run").at(-1)?.[1].op;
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

for (const large of [false, true])
  test("chat: preview and cache, large=" + large, async () => {
    const { panels, calls, targets, saved } = fixture(
      large
        ? "new file mode 100644\n--- /dev/null\n+++ b/src/a.ts\n@@ -0,0 +1 @@\n+after\n"
        : "@@ -1 +1 @@\n-before\n+after\n@@ -8 +8 @@\n-old\n+second\n",
    );
    const client = new QueryClient();
    const chat = Object.assign(new EventTarget(), {
      scrollTop: large ? 600 : 300, scrollHeight: 1000, clientHeight: 400,
      ownerDocument: { defaultView: { Event, WheelEvent: Event } },
    });
    let ui: any;
    await act(async () => {
      ui = create(
        h(
          QueryClientProvider,
          { client },
          h(panels["dock-diff"].Component, {
            agentId: "a",
            item: {
              data: {
                target: "uncommitted",
                paths: large ? ["src/a.ts", "b", "c", "d", "e", "f"] : undefined,
              },
            },
            theme: { colors: { surface0: "white" } },
            layout: { compact: true },
          }),
        ),
        { createNodeMock: () => ({ closest: () => chat }) },
      );
    });
    const press = async (label: string) => {
      const button = ui.root
        .findAllByType("Pressable")
        .find(
          (b: any) =>
            b.props.accessibilityLabel === label ||
            b.findAllByType("Text").some((x: any) => x.children.includes(label)),
        );
      assert(button, label);
      await act(async () => {
        button.props.onPress();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
    };
    const tick = () =>
      act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
    await tick();
    if (large) {
      assert.equal(calls.length, 1);
      await press("a.ts");
      chat.scrollHeight += 500;
      chat.scrollTop += 500;
      chat.dispatchEvent(new Event("scroll"));
      assert.equal(chat.scrollTop, 600);
    } else await tick();
    assert.deepEqual(
      calls.map((c) => c[1].path),
      [undefined, "src/a.ts"],
    );
    const visible = (node: any): string =>
      typeof node === "string" ? node : (node.children?.map(visible).join("") ?? "");
    assert.match(visible(ui.toJSON()), /after/);
    assert.doesNotMatch(visible(ui.toJSON()), /second/);
    if (large) {
      assert.match(visible(ui.toJSON()), /1 \/ 1/);
      assert.doesNotMatch(visible(ui.toJSON()), /展开剩余变更块/);
    } else {
      await press("下一变更块");
      assert.match(visible(ui.toJSON()), /second/);
    }
    await press("并排视图");
    assert.equal(saved.get("diff-colors").values.sideBySide, true);
    await press("自动换行");
    await press("在 Git Dock 中打开");
    assert.deepEqual(targets[0], {
      panelId: "dock",
      params: { repo: ".", side: "uncommitted", path: "src/a.ts" },
    });
    await press("查看差异");
    assert.equal(targets[1].panelId, "chat-file");
    assert.equal(targets[1].params.path, "src/a.ts");
    await press("折叠 src/a.ts");
    assert.doesNotMatch(visible(ui.toJSON()), /after|second/);
    assert.match(visible(ui.toJSON()), /a\.ts/);
    assert.equal(client.getQueryCache().getAll().length, 1);
    chat.scrollHeight = 1000;
    await press("a.ts");
    if (large) chat.dispatchEvent(new Event("wheel"));
    chat.scrollHeight += 250;
    chat.scrollTop += 250;
    chat.dispatchEvent(new Event("scroll"));
    assert.equal(chat.scrollTop, large ? 850 : 550);
    await act(async () => ui.unmount());
  });

test("chat: render a closed git-dock fence in both live and historical messages", () => {
  const { panels } = fixture();
  const { transform } = panels["dock-chat"];
  const data = { repo: "atlas-web", commit: "452597c5" };
  const text = "提交说明\n\n```git-dock\n" + JSON.stringify(data) + "\n```";
  const render = (text: string, phase: string) =>
    transform({ item: { type: "assistant_message", text }, phase });
  assert.equal(render(text.slice(0, -1), "streaming"), undefined);
  for (const phase of ["streaming", "complete"]) {
    const { items } = render(text, phase);
    assert.deepEqual(
      items.map((i: any) => i.kind),
      ["dock-text", "dock-diff"],
    );
    assert.deepEqual(panels["dock-diff"].schema.parse(items[1].data), data);
  }
});

test("chat: manual git-diff sends only a card request to the current agent", async () => {
  const { panels } = fixture();
  const submit = (args: string) =>
    panels["git-diff"].onSubmit({
      agent: { id: "active" },
      args,
      rpc: async (contract: any, q: any) => {
        assert.equal(contract.name, "dock.append");
        assert.equal(q.agentId, "active");
        assert.deepEqual(contract.input.parse(q).source, args ? { commit: args } : { target: "uncommitted" });
      },
    });
  await submit("");
  await submit("452597c5");
  await assert.rejects(submit("--help"));
});

test("chat: retarget the same Git Dock tab across staged, commit and compare views", async () => {
  const { panels, calls } = fixture();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  let ui: any;
  let revision = 0;
  const open = async (params: object) => {
    const tree = h(QueryClientProvider, { client }, h(panels.dock.Component, {
      workspaceId: "w", theme: { colors: { surface0: "white" } }, layout: { compact: true },
      tab: {}, params: panels.dock.params.parse({ repo: "beta", ...params }), revision: ++revision,
    }));
    const start = calls.length;
    await act(async () => { if (ui) ui.update(tree); else ui = create(tree); });
    await act(async () => { await new Promise(r => setTimeout(r, 25)); });
    return calls.slice(start).filter(c => c[0] === "dock.patch").at(-1)?.[1];
  };
  const staged = await open({ side: "staged", path: "src/partial.ts" });
  assert.equal(staged.repo, "beta");
  assert.equal(staged.path, "src/partial.ts");
  assert.equal(staged.staged, true);
  assert.deepEqual((await open({ to: topic, path: "src/index.ts" })).range, { mode: "commit", hash: topic });
  assert.deepEqual((await open({ from: main, to: topic, path: "src/index.ts" })).range,
    { mode: "compare", left: main, right: topic, fork: false });
  assert.equal((await open({ side: "uncommitted", path: "src/partial.ts" })).staged, false);
  await act(async () => ui.unmount());
});
