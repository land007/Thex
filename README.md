# Thex - AI 代码编辑工具

基于 Theia IDE 构建的 AI 代码编辑工具，通过 MCP 协议将 6 个核心代码工具整合为 StreamableHTTP 服务。

## 核心功能

- **code-view**: 只读速览 - 秒级生成 AST 大纲 / 符号索引
- **code-mod**: 智能改写 - 接收 diff 一键 Apply，回退可 Revert
- **component-insight**: 组件透视 - 点哪行都知道 Props/Events/Slot 签名
- **task-plan**: 需求拆分 - 一句话需求 → 可执行任务列表 + 涉及文件
- **tool-registry**: 万能脚本 - eslint、pytest、build…自动容器化跑完返回结果
- **code-run**: 即刻执行 - 选中片段 → 沙箱运行 → stdout 实时推回编辑器

## 项目结构

```
thex/
├── packages/
│   ├── thex-mcp-server/          # MCP 服务器核心
│   ├── thex-theia-extension/      # Theia 扩展
│   └── thex-app/                 # Theia 应用示例
├── package.json
├── tsconfig.json
└── README.md
```

## 快速开始

### 安装依赖

```bash
yarn install
```

### 构建项目

```bash
yarn build
```

### 运行开发模式

```bash
yarn watch
```

## 技术栈

- TypeScript/Node.js
- Eclipse Theia
- MCP Protocol (StreamableHTTP)
- Tree-sitter (AST 解析)
- Docker (代码执行沙箱)

## 许可证

MIT

# Thex
