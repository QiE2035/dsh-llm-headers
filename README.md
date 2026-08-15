# dsh-llm-headers

为 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的自定义 LLM API 请求注入 HTTP Headers（典型用途：改写 `user-agent`，例如网关要求 UA 带指定品牌字样）。

## 原理

DeepSeek Harness 的 LLM 适配器（`dsh-llm-deepseek`、`dsh-llm-pi-ai`）都通过全局 `fetch` 发出模型请求。本插件在加载时包装 `globalThis.fetch`：**仅对 URL 匹配 `urlPatterns` 的请求**，把配置的 `headers` 逐项 `set()` 上去（覆盖同名头，包括适配器的强制 attribution `user-agent` —— 即部署者白标替换场景），其余请求原样透传。提供商无关，一次配置同时作用于所有 LLM provider。

配置不写死：插件把 `Config` schema 注册为 `llm-headers` 用户配置命名空间，**Web UI 的 settings 页面会自动渲染该命名空间的编辑表单**，修改保存后下一个请求即生效（live 热重载，无需重启）。

## 安装

### 作为 bundle（发布形态）

把本目录作为一个包安装进 profile：

```sh
dsh plugin --profile <name> add /path/to/llm-headers
```

`dsh` 会追加 `llm-headers` 到 profile 的 bundle 层，默认配置下插件处于惰性状态（`headers` 为空），不会改写任何请求。

### 本地源码加载（开发形态）

在任一 `cordis.yml`（或 patch overlay）里按路径引用源码，仅用于开发调试：

```yaml
- insert:
    - id: llm-headers
      name: /absolute/path/to/llm-headers/src/index.ts
```

## 配置

```yaml
- id: llm-headers
  name: dsh-llm-headers
  config:
    headers:
      user-agent: opencode/1.0
    urlPatterns:
      - /chat/completions
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `headers` | `Record<string, string>` | `{}` | 注入的请求头；同名覆盖，空表示不注入 |
| `urlPatterns` | `string[]` | `['/chat/completions']` | URL 子串匹配规则，命中任一项即注入 |

### 通过 Web UI 配置

安装到含 Web 界面的 profile 后：

1. 打开 Web UI → Settings（设置）页面；
2. 「插件」→「插件配置」应看到本插件的 **LLM 请求头**卡片（服务端注册已就绪）；
3. 填写 `headers` 与 `urlPatterns` 保存，写入 user-settings 文档并实时生效（`applies: live`）。

> 已知问题：某些部署下浏览器 settings 的 `describe` 面可能不会立即返回外部插件命名空间（内置的 `agent-default-model` 同样存在此现象，属框架行为而非本插件缺陷），卡片会显示「该命名空间当前不可用」。**此时配置不受影响**：直接在 `$DSH_HOME/settings.yaml` 写 `llm-headers:` 一节（或 UI 里「打开配置文件」）即可，热重载将实时应用到下一个 provider 请求。替换宿主版本时此限制可能被框架修复。

UI 保存的值优先级高于 cordis.yml 中的 `config`（作为 base 层）。

### 通过 settings.yaml 配置（推荐兜底）

```yaml
llm-headers:
  headers:
    user-agent: opencode/1.0
  urlPatterns:
    - /chat/completions
```

保存即热重载（`applies: live`），无需重启。

## 开发

依赖全部来自 npm registry（`@deepseek-ai/cordis`、`@deepseek-ai/schemastery`、`@deepseek-ai/dsh-settings` 及构建工具），克隆后直接安装即可；其余 `@deepseek-ai/*` 包（宿主侧的适配器、settings provider 等）由 DeepSeek Harness 安装提供，本插件不直接依赖。

```sh
pnpm install
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest：fetch 代理行为矩阵
pnpm build       # tsdown 产出 lib/（ESM + 类型声明）
```

### 端到端冒烟（`e2e/`）

`e2e/echo-server.mjs` 是一个记录请求头并返回模拟流式响应的本地服务器，配合 `e2e/overlay.yml` 验证自定义头真的到达了 provider 请求。**把哪个 provider 设为默认路由，就把它的 `baseURL` 临时指向 echo**——例如本机使用 pi-ai 的 opencode 路由时，在 `$DSH_HOME/settings.yaml` 的 `llm-pi-ai.providers.opencode` 下临时加一行 `baseURL: http://127.0.0.1:8734`：

```sh
node e2e/echo-server.mjs            # 终端 A：启动并逐请求打印 URL 与 user-agent
pnpm dsh --profile headless --patch E:/absolute/path/llm-headers/e2e/overlay.yml "Reply ok"
```

服务器终端应打印来自该任务请求的 `user-agent: <overlay 里配置的值>`。**验证完成后务必还原 settings.yaml**；新 profile 与 `./.sessions` 等产物按需清理。

## 说明与限制

- `user-agent` 覆盖即部署者白标替换：仓库的强制 attribution 决策（`dsh-llm/src/attribution.ts`）本身不允许抑制归因，但允许通过 identity 替换为部署者品牌；本插件在 HTTP 层做等价替换，仅当你在 `headers` 中**显式**配置该头时才生效，未配置时 attribution 原样保留。
- 多个插件同时包装 `fetch` 会互相覆盖；本插件在卸载时只在自己仍是当前包装器的情况下恢复原值，不破坏后续包装者。
- 请求 URL 无法分类（如跨 realm 的 `Request` 实例）时原样透传。