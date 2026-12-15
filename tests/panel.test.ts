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
  entryPoints: ["client/Desk.tsx"],
  bundle: true,
  platform: "node",
  packages: "external",
  jsx: "automatic",
  write: false,
}).outputFiles[0].text;
const main = "1".repeat(40),
  topic = "2".repeat(40);
function fixture() {
  const calls: any[] = [];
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
        return { text: "@@ -1 +1 @@\n-before\n+after\n", version: main };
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
    "@getpaseo/plugin/client": { useRpc: wire, useTabState: () => [{ repo: "" }, () => {}] },
    "@getpaseo/plugin/client/ui": {
      Icon: "Icon",
      useToast: () => ({ error: assert.fail }),
      ScrollView: "ScrollView",
      FlatList: ({ data, renderItem }: any) =>
        h("List", {}, ...data.map((item: any, index: number) => renderItem({ item, index }))),
    },
  };
  const m = { exports: {} as any };
  new Function("module", "exports", "require", code)(m, m.exports, (s: string) => mock[s] ?? load(s));
  return { Desk: m.exports.Desk, calls };
}
for (const compact of [false, true])
  test("panel interaction " + (compact ? "compact dark" : "wide light"), async () => {
    const { Desk, calls } = fixture();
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
      const dismiss = async () => act(async () => ui.root.findByType("Modal").props.onRequestClose());
      assert.match(label(await rightClick("partial.ts")), /取消暂存/);
      await dismiss();
      assert.match(label(await rightClick("partial.ts", 1)), /查看差异暂存/);
      await dismiss();
      await click("比较");
      await click("main  1111111");
      await click("topic");
      const readonly = label(await rightClick("index.ts"));
      assert.match(readonly, /查看差异复制仓库相对路径/);
      assert.doesNotMatch(readonly, /暂存|加入 Git/);
      await dismiss();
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
