/**
 * Thex 服务接口定义
 * 
 * 定义前端和后端之间的服务契约，用于调用 MCP 工具。
 * 
 * @module common/thex-service
 */

/** Thex 服务的路径标识符，用于 RPC 通信 */
export const ThexServicePath = '/services/thex';

/**
 * Thex 服务接口
 * 
 * 提供调用 MCP 工具的方法，支持同步调用和流式调用。
 */
export interface ThexService {
    /**
     * 调用工具
     * 
     * @param toolName 工具名称（如 'code_view_ast_outline'）
     * @param args 工具参数
     * @returns 工具执行结果
     */
    callTool(toolName: string, args: any): Promise<any>;
    
    /**
     * 流式调用工具
     * 
     * 支持实时接收工具执行过程中的输出。
     * 
     * @param toolName 工具名称
     * @param args 工具参数
     * @param onOutput 输出回调函数
     * @returns 工具执行结果
     */
    streamTool(toolName: string, args: any, onOutput: (output: any) => void): Promise<any>;
}

