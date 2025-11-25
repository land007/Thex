/**
 * Code Run 工具模块
 * 
 * 提供代码片段执行功能：
 * - 在 Docker 沙箱中执行代码
 * - 支持多语言执行（JavaScript, TypeScript, Python, Java, Go, Rust）
 * - 实时流式输出 stdout/stderr
 * - 支持从文件提取代码片段执行
 * 
 * @module tools/code-run
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { DockerSandbox, StreamOutput } from '../sandbox/docker-sandbox.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Code Run 工具定义列表
 * 
 * 定义了一个 MCP 工具：
 * - code_run_execute: 执行代码片段
 */
export const codeRunTools: Tool[] = [
  {
    name: 'code_run_execute',
    description: 'Execute a code snippet in a sandboxed Docker environment. Returns real-time stdout/stderr output via streaming.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'Code snippet to execute',
        },
        language: {
          type: 'string',
          description: 'Programming language',
          enum: ['javascript', 'typescript', 'python', 'java', 'go', 'rust'],
        },
        filePath: {
          type: 'string',
          description: 'Optional file path for context',
        },
        lineStart: {
          type: 'number',
          description: 'Start line number if executing from file',
        },
        lineEnd: {
          type: 'number',
          description: 'End line number if executing from file',
        },
      },
      required: ['code', 'language'],
    },
  },
];

/**
 * 处理代码执行请求
 * 
 * 在 Docker 沙箱中执行代码片段，支持实时流式输出。
 * 如果提供了文件路径，可以从文件中提取代码执行。
 * 
 * @param params 参数对象
 * @param params.code 要执行的代码片段
 * @param params.language 编程语言
 * @param params.filePath 可选的源文件路径（如果提供，会从文件提取代码）
 * @param params.lineStart 可选的起始行号（如果从文件提取）
 * @param params.lineEnd 可选的结束行号（如果从文件提取）
 * @returns 包含执行结果和流式输出的 Promise
 * @throws 如果文件不存在或执行失败，抛出错误
 */
export async function handleCodeRunExecute(params: {
  code: string;
  language: string;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
}): Promise<any> {
  const sandbox = new DockerSandbox();
  
  // 如果提供了文件路径，从文件中提取代码
  let codeToExecute = params.code;
  
  if (params.filePath) {
    const absolutePath = path.resolve(params.filePath);
    
    // 检查文件是否存在
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`File not found: ${absolutePath}`);
    }

    // 如果指定了行号范围，提取指定行的代码
    if (params.lineStart !== undefined && params.lineEnd !== undefined) {
      const fileContent = fs.readFileSync(absolutePath, 'utf-8');
      const lines = fileContent.split('\n');
      // 行号从 1 开始，数组索引从 0 开始，所以减 1
      const selectedLines = lines.slice(params.lineStart - 1, params.lineEnd);
      codeToExecute = selectedLines.join('\n');
    } else {
      // 否则读取整个文件
      codeToExecute = fs.readFileSync(absolutePath, 'utf-8');
    }
  }

  // 收集流式输出
  const outputChunks: StreamOutput[] = [];

  try {
    // 在沙箱中执行代码，使用流式输出回调
    const result = await sandbox.executeCodeStream(
      codeToExecute,
      params.language,
      (output) => {
        // 收集每个输出块
        outputChunks.push(output);
      },
      30000 // 30 秒超时
    );

    return {
      success: result.exitCode === 0,  // 退出代码为 0 表示成功
      language: params.language,
      result: {
        stdout: result.stdout,         // 标准输出
        stderr: result.stderr,         // 标准错误
        exitCode: result.exitCode,     // 退出代码
        duration: result.duration,     // 执行耗时
      },
      stream: outputChunks,            // 流式输出块列表
    };
  } catch (error) {
    throw new Error(`Failed to execute code: ${error instanceof Error ? error.message : String(error)}`);
  }
}
