/**
 * Thex MCP 服务器
 * 
 * 实现基于 StreamableHTTP 传输的 MCP 协议服务器，提供六大核心代码工具：
 * - code-view: AST 大纲和符号索引
 * - code-mod: 代码修改和回退
 * - component-insight: 组件签名提取
 * - task-plan: 需求分析和任务规划
 * - tool-registry: 工具注册和执行
 * - code-run: 代码片段执行
 * 
 * @module server
 */

import express, { Request, Response } from 'express';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { codeViewTools, handleCodeViewASTOutline, handleCodeViewSymbolIndex } from './tools/code-view.js';
import { codeModTools, handleCodeModApplyDiff, handleCodeModRevert } from './tools/code-mod.js';
import { componentInsightTools, handleComponentInsightGetSignature } from './tools/component-insight.js';
import { taskPlanTools, handleTaskPlanAnalyze } from './tools/task-plan.js';
import { toolRegistryTools, handleToolRegistryExecute, handleToolRegistryRegister } from './tools/tool-registry.js';
import { codeRunTools, handleCodeRunExecute } from './tools/code-run.js';

/**
 * Thex MCP 服务器类
 * 
 * 负责处理 MCP 协议的 StreamableHTTP 传输，接收和响应 JSON-RPC 消息，
 * 并将工具调用路由到相应的处理器。
 */
export class ThexMCPServer {
  /** Express 应用实例，用于处理 HTTP 请求 */
  private app: express.Application;
  
  /** MCP SDK 服务器实例 */
  private server: Server;
  
  /** 服务器监听端口号 */
  private port: number;

  /**
   * 构造函数
   * 
   * @param port 服务器监听端口，默认为 3000
   */
  constructor(port: number = 3000) {
    this.port = port;
    this.app = express();
    this.server = new Server(
      {
        name: 'thex-mcp-server',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupMiddleware();
    this.setupRoutes();
    this.setupTools();
  }

  /**
   * 设置 Express 中间件
   * 
   * 包括 JSON 解析和 Origin 头验证，确保安全性。
   */
  private setupMiddleware(): void {
    // 解析 JSON 请求体
    this.app.use(express.json());
    
    // 安全验证：检查 Origin 头，防止跨站请求伪造攻击
    this.app.use((req: Request, res: Response, next) => {
      const origin = req.headers.origin;
      if (origin && !this.isValidOrigin(origin)) {
        return res.status(403).json({ error: 'Invalid origin' });
      }
      next();
    });
  }

  /**
   * 验证请求来源是否合法
   * 
   * 只允许来自 localhost 和 127.0.0.1 的请求，确保服务器仅在本地运行。
   * 
   * @param origin 请求的 Origin 头值
   * @returns 如果来源合法返回 true，否则返回 false
   */
  private isValidOrigin(origin: string): boolean {
    // 允许的源列表：仅允许本地开发环境
    const allowedOrigins = [
      'http://localhost',
      'http://127.0.0.1',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ];
    return allowedOrigins.some(allowed => origin.startsWith(allowed));
  }

  /**
   * 设置 HTTP 路由
   * 
   * 实现 MCP 协议的 StreamableHTTP 传输：
   * - POST /mcp: 接收客户端发送的 JSON-RPC 消息
   * - GET /mcp: 建立 SSE 流，用于服务器主动向客户端推送消息
   */
  private setupRoutes(): void {
    /**
     * POST /mcp 端点
     * 
     * 接收客户端发送的 JSON-RPC 消息（请求、通知或响应）。
     * 如果响应包含请求，使用 SSE 流式传输；否则返回标准 JSON 响应。
     */
    this.app.post('/mcp', async (req: Request, res: Response) => {
      try {
        const message = req.body;
        
        // Handle JSON-RPC message
        const response = await this.handleMessage(message);
        
        if (response) {
          // 如果响应包含请求（需要流式传输），使用 SSE 格式
          if (Array.isArray(response) || (response as any).method) {
            // 设置 SSE 响应头
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            
            // 发送 SSE 格式的数据
            const sseData = `data: ${JSON.stringify(response)}\n\n`;
            res.write(sseData);
            res.end();
          } else {
            // 单个响应，返回标准 JSON
            res.json(response);
          }
        } else {
          // 通知或仅响应，返回 202 Accepted（已接受但无需返回内容）
          res.status(202).send();
        }
      } catch (error) {
        console.error('Error handling MCP message:', error);
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal error',
            data: error instanceof Error ? error.message : String(error),
          },
        });
      }
    });

    /**
     * GET /mcp 端点
     * 
     * 建立 Server-Sent Events (SSE) 流，允许服务器主动向客户端推送消息。
     * 用于实现服务器到客户端的实时通信。
     */
    this.app.get('/mcp', (req: Request, res: Response) => {
      // 设置 SSE 响应头
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      
      // 保持连接活跃：每 30 秒发送一次心跳
      const keepAlive = setInterval(() => {
        res.write(': keep-alive\n\n');
      }, 30000);

      // 当客户端关闭连接时，清理定时器
      req.on('close', () => {
        clearInterval(keepAlive);
        res.end();
      });
    });
  }

  /**
   * 处理 JSON-RPC 消息
   * 
   * 根据消息类型（请求、响应或通知）进行相应处理。
   * 
   * @param message JSON-RPC 消息对象
   * @returns 处理结果，如果是通知或响应则返回 null
   */
  private async handleMessage(message: any): Promise<any> {
    // 通过 MCP 服务器处理 JSON-RPC 消息
    // 注意：这是简化实现，生产环境应使用完整的 MCP SDK 方法
    
    if (message.method) {
      // 请求消息：包含 method 字段，需要处理并返回响应
      return await this.handleRequest(message);
    } else if (message.result !== undefined || message.error) {
      // 响应消息：包含 result 或 error 字段，仅需确认接收
      return null;
    } else {
      // 通知消息：无 id 字段，仅需确认接收
      return null;
    }
  }

  /**
   * 处理 JSON-RPC 请求
   * 
   * 根据请求的方法名路由到相应的处理器。
   * 
   * @param request JSON-RPC 请求对象
   * @returns JSON-RPC 响应对象
   */
  private async handleRequest(request: any): Promise<any> {
    const { method, params, id } = request;
    
    try {
      let result: any;
      
      // 根据方法名路由到相应的处理器
      switch (method) {
        case 'tools/call':
          // 调用工具：执行指定的工具并返回结果
          result = await this.handleToolCall(params);
          break;
        case 'tools/list':
          // 列出所有可用工具：返回所有已注册的工具列表
          result = {
            tools: [
              ...codeViewTools,
              ...codeModTools,
              ...componentInsightTools,
              ...taskPlanTools,
              ...toolRegistryTools,
              ...codeRunTools,
            ],
          };
          break;
        default:
          throw new Error(`Unknown method: ${method}`);
      }
      
      // 返回成功的 JSON-RPC 响应
      return {
        jsonrpc: '2.0',
        id,
        result,
      };
    } catch (error) {
      // 返回错误的 JSON-RPC 响应
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603, // Internal error
          message: 'Internal error',
          data: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  /**
   * 处理工具调用
   * 
   * 根据工具名称路由到相应的工具处理函数。
   * 
   * @param params 工具调用参数，包含工具名称和参数
   * @returns 工具执行结果
   */
  private async handleToolCall(params: any): Promise<any> {
    const { name, arguments: args } = params;
    
    // 根据工具名称路由到相应的处理器
    switch (name) {
      // code-view 工具：AST 大纲和符号索引
      case 'code_view_ast_outline':
        return await handleCodeViewASTOutline(args);
      case 'code_view_symbol_index':
        return await handleCodeViewSymbolIndex(args);
      
      // code-mod 工具：代码修改和回退
      case 'code_mod_apply_diff':
        return await handleCodeModApplyDiff(args);
      case 'code_mod_revert':
        return await handleCodeModRevert(args);
      
      // component-insight 工具：组件签名提取
      case 'component_insight_get_signature':
        return await handleComponentInsightGetSignature(args);
      
      // task-plan 工具：需求分析和任务规划
      case 'task_plan_analyze':
        return await handleTaskPlanAnalyze(args);
      
      // tool-registry 工具：工具注册和执行
      case 'tool_registry_execute':
        return await handleToolRegistryExecute(args);
      case 'tool_registry_register':
        return await handleToolRegistryRegister(args);
      
      // code-run 工具：代码片段执行
      case 'code_run_execute':
        return await handleCodeRunExecute(args);
      
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  /**
   * 设置工具注册
   * 
   * 向 MCP 服务器注册所有可用的工具，使其能够响应 tools/list 请求。
   */
  private setupTools(): void {
    // 注册所有工具到 MCP 服务器
    this.server.setRequestHandler('tools/list', async () => {
      return {
        tools: [
          ...codeViewTools,
          ...codeModTools,
          ...componentInsightTools,
          ...taskPlanTools,
          ...toolRegistryTools,
          ...codeRunTools,
        ],
      };
    });
  }

  /**
   * 启动服务器
   * 
   * 在指定的端口上启动 HTTP 服务器，绑定到 127.0.0.1（仅本地访问）。
   * 
   * @returns Promise，在服务器启动后解析
   */
  public async start(): Promise<void> {
    return new Promise((resolve) => {
      // 监听指定端口，仅绑定到本地地址（安全考虑）
      this.app.listen(this.port, '127.0.0.1', () => {
        console.log(`Thex MCP Server running on http://127.0.0.1:${this.port}/mcp`);
        resolve();
      });
    });
  }

  /**
   * 停止服务器
   * 
   * 执行清理逻辑，关闭服务器和释放资源。
   * 
   * @returns Promise，在服务器停止后解析
   */
  public async stop(): Promise<void> {
    // TODO: 实现清理逻辑（关闭连接、清理资源等）
  }
}

/**
 * 如果直接运行此文件，则启动服务器
 * 
 * 允许通过 `node lib/server.js` 直接启动服务器。
 */
if (require.main === module) {
  const server = new ThexMCPServer(3000);
  server.start().catch(console.error);
}

