/**
 * Thex 服务实现（后端）
 * 
 * 实现 ThexService 接口，通过 HTTP 请求调用 MCP 服务器。
 * 
 * @module node/thex-service-impl
 */

import { injectable } from '@theia/core/shared/inversify';
import { ThexService } from '../common/thex-service';
import * as http from 'http';

/**
 * Thex 服务实现类
 * 
 * 负责与 MCP 服务器通信，将工具调用请求转发到 MCP 服务器。
 */
@injectable()
export class ThexServiceImpl implements ThexService {
    /** MCP 服务器的 URL 地址 */
    private mcpServerUrl = 'http://127.0.0.1:3000/mcp';

    /**
     * 调用工具
     * 
     * 向 MCP 服务器发送 JSON-RPC 请求，调用指定的工具。
     * 
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    async callTool(toolName: string, args: any): Promise<any> {
        // 构建 JSON-RPC 请求体
        const requestBody = {
            jsonrpc: '2.0',
            method: 'tools/call',
            params: {
                name: toolName,
                arguments: args,
            },
            id: Date.now(), // 使用时间戳作为请求 ID
        };

        // 发送 HTTP POST 请求到 MCP 服务器
        return new Promise((resolve, reject) => {
            const options = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json, text/event-stream', // 支持 SSE
                },
            };

            const req = http.request(this.mcpServerUrl, options, (res) => {
                let data = '';

                // 收集响应数据
                res.on('data', (chunk) => {
                    data += chunk;
                });

                // 响应结束，解析结果
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (response.error) {
                            // 如果响应包含错误，拒绝 Promise
                            reject(new Error(response.error.message));
                        } else {
                            // 返回结果
                            resolve(response.result);
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });

            // 处理请求错误
            req.on('error', (error) => {
                reject(error);
            });

            // 发送请求体
            req.write(JSON.stringify(requestBody));
            req.end();
        });
    }

    /**
     * 流式调用工具
     * 
     * 调用工具并实时接收输出。当前为简化实现，使用 SSE 接收实时输出。
     * 
     * @param toolName 工具名称
     * @param args 工具参数
     * @param onOutput 输出回调函数
     * @returns 工具执行结果
     */
    async streamTool(toolName: string, args: any, onOutput: (output: any) => void): Promise<any> {
        // TODO: 实现流式工具调用
        // 这应该使用 SSE 来接收实时输出
        // 当前简化实现，直接调用普通方法
        return this.callTool(toolName, args);
    }
}

