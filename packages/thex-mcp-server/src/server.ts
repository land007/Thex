import express, { Request, Response } from 'express';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { codeViewTools, handleCodeViewASTOutline, handleCodeViewSymbolIndex } from './tools/code-view.js';
import { codeModTools, handleCodeModApplyDiff, handleCodeModRevert } from './tools/code-mod.js';
import { componentInsightTools, handleComponentInsightGetSignature } from './tools/component-insight.js';
import { taskPlanTools, handleTaskPlanAnalyze } from './tools/task-plan.js';
import { toolRegistryTools, handleToolRegistryExecute, handleToolRegistryRegister } from './tools/tool-registry.js';
import { codeRunTools, handleCodeRunExecute } from './tools/code-run.js';

export class ThexMCPServer {
  private app: express.Application;
  private server: Server;
  private port: number;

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

  private setupMiddleware(): void {
    this.app.use(express.json());
    
    // Security: Validate Origin header
    this.app.use((req: Request, res: Response, next) => {
      const origin = req.headers.origin;
      if (origin && !this.isValidOrigin(origin)) {
        return res.status(403).json({ error: 'Invalid origin' });
      }
      next();
    });
  }

  private isValidOrigin(origin: string): boolean {
    // Allow localhost and 127.0.0.1 for local development
    const allowedOrigins = [
      'http://localhost',
      'http://127.0.0.1',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ];
    return allowedOrigins.some(allowed => origin.startsWith(allowed));
  }

  private setupRoutes(): void {
    // POST /mcp - Receive JSON-RPC messages
    this.app.post('/mcp', async (req: Request, res: Response) => {
      try {
        const message = req.body;
        
        // Handle JSON-RPC message
        const response = await this.handleMessage(message);
        
        if (response) {
          // If response contains requests, use SSE stream
          if (Array.isArray(response) || (response as any).method) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            
            const sseData = `data: ${JSON.stringify(response)}\n\n`;
            res.write(sseData);
            res.end();
          } else {
            // Single response
            res.json(response);
          }
        } else {
          // Notification or response only - return 202 Accepted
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

    // GET /mcp - Establish SSE stream for server-to-client messages
    this.app.get('/mcp', (req: Request, res: Response) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      
      // Keep connection alive
      const keepAlive = setInterval(() => {
        res.write(': keep-alive\n\n');
      }, 30000);

      req.on('close', () => {
        clearInterval(keepAlive);
        res.end();
      });
    });
  }

  private async handleMessage(message: any): Promise<any> {
    // Handle JSON-RPC message through MCP server
    // This is a simplified handler - in production, use proper MCP SDK methods
    if (message.method) {
      // Request
      return await this.handleRequest(message);
    } else if (message.result !== undefined || message.error) {
      // Response - just acknowledge
      return null;
    } else {
      // Notification - just acknowledge
      return null;
    }
  }

  private async handleRequest(request: any): Promise<any> {
    const { method, params, id } = request;
    
    try {
      let result: any;
      
      // Route to appropriate tool handler
      switch (method) {
        case 'tools/call':
          result = await this.handleToolCall(params);
          break;
        case 'tools/list':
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
      
      return {
        jsonrpc: '2.0',
        id,
        result,
      };
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: 'Internal error',
          data: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  private async handleToolCall(params: any): Promise<any> {
    const { name, arguments: args } = params;
    
    switch (name) {
      case 'code_view_ast_outline':
        return await handleCodeViewASTOutline(args);
      case 'code_view_symbol_index':
        return await handleCodeViewSymbolIndex(args);
      case 'code_mod_apply_diff':
        return await handleCodeModApplyDiff(args);
      case 'code_mod_revert':
        return await handleCodeModRevert(args);
      case 'component_insight_get_signature':
        return await handleComponentInsightGetSignature(args);
      case 'task_plan_analyze':
        return await handleTaskPlanAnalyze(args);
      case 'tool_registry_execute':
        return await handleToolRegistryExecute(args);
      case 'tool_registry_register':
        return await handleToolRegistryRegister(args);
      case 'code_run_execute':
        return await handleCodeRunExecute(args);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  private setupTools(): void {
    // Register all tools
    // Tools will be registered here once implemented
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

  public async start(): Promise<void> {
    return new Promise((resolve) => {
      this.app.listen(this.port, '127.0.0.1', () => {
        console.log(`Thex MCP Server running on http://127.0.0.1:${this.port}/mcp`);
        resolve();
      });
    });
  }

  public async stop(): Promise<void> {
    // Cleanup logic
  }
}

// Start server if run directly
if (require.main === module) {
  const server = new ThexMCPServer(3000);
  server.start().catch(console.error);
}

