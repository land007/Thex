/**
 * Tool Registry 工具模块
 * 
 * 提供工具注册和执行功能：
 * - 执行内置工具（eslint, prettier, pytest, jest 等）
 * - 注册自定义工具
 * - 在 Docker 容器中安全执行工具
 * 
 * @module tools/tool-registry
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { DockerSandbox } from '../sandbox/docker-sandbox.js';
import * as path from 'path';

/**
 * Tool Registry 工具定义列表
 * 
 * 定义了两个 MCP 工具：
 * 1. tool_registry_execute: 执行已注册的工具
 * 2. tool_registry_register: 注册自定义工具
 */
export const toolRegistryTools: Tool[] = [
  {
    name: 'tool_registry_execute',
    description: 'Execute a registered tool (eslint, prettier, pytest, jest, build, etc.) in a Docker container. Returns formatted results.',
    inputSchema: {
      type: 'object',
      properties: {
        toolName: {
          type: 'string',
          description: 'Name of the tool to execute',
          enum: ['eslint', 'prettier', 'pytest', 'jest', 'build', 'mypy', 'black', 'gofmt'],
        },
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Arguments to pass to the tool',
        },
        workingDirectory: {
          type: 'string',
          description: 'Working directory for tool execution',
        },
      },
      required: ['toolName'],
    },
  },
  {
    name: 'tool_registry_register',
    description: 'Register a custom tool for execution. Allows extending the tool registry with custom scripts.',
    inputSchema: {
      type: 'object',
      properties: {
        toolName: {
          type: 'string',
          description: 'Unique name for the tool',
        },
        command: {
          type: 'string',
          description: 'Command to execute',
        },
        dockerImage: {
          type: 'string',
          description: 'Docker image to use for execution',
        },
        description: {
          type: 'string',
          description: 'Description of what the tool does',
        },
      },
      required: ['toolName', 'command', 'dockerImage'],
    },
  },
];

/**
 * 内置工具配置
 * 
 * 预定义的常用开发工具配置，包括命令、Docker 镜像和默认参数。
 */
const builtInTools: Map<string, ToolConfig> = new Map([
  ['eslint', {
    command: 'eslint',
    dockerImage: 'node:18',
    defaultArgs: ['--format', 'json'],
  }],
  ['prettier', {
    command: 'prettier',
    dockerImage: 'node:18',
    defaultArgs: ['--check', '--write'],
  }],
  ['pytest', {
    command: 'pytest',
    dockerImage: 'python:3.11',
    defaultArgs: ['-v'],
  }],
  ['jest', {
    command: 'jest',
    dockerImage: 'node:18',
    defaultArgs: ['--json'],
  }],
  ['mypy', {
    command: 'mypy',
    dockerImage: 'python:3.11',
    defaultArgs: [],
  }],
  ['black', {
    command: 'black',
    dockerImage: 'python:3.11',
    defaultArgs: ['--check'],
  }],
  ['gofmt', {
    command: 'gofmt',
    dockerImage: 'golang:1.21',
    defaultArgs: ['-d'],
  }],
]);

/**
 * 自定义工具注册表
 * 
 * 存储用户注册的自定义工具配置。
 */
const customTools: Map<string, ToolConfig> = new Map();

/**
 * 工具配置接口
 * 
 * 定义工具的配置信息。
 */
interface ToolConfig {
  /** 要执行的命令 */
  command: string;
  /** Docker 镜像名称 */
  dockerImage: string;
  /** 可选的默认参数 */
  defaultArgs?: string[];
}

/**
 * 处理工具执行请求
 * 
 * 在 Docker 容器中执行已注册的工具（内置或自定义），返回执行结果。
 * 
 * @param params 参数对象
 * @param params.toolName 工具名称
 * @param params.args 可选的工具参数
 * @param params.workingDirectory 可选的工作目录
 * @returns 工具执行结果
 * @throws 如果工具未找到或执行失败，抛出错误
 */
export async function handleToolRegistryExecute(params: {
  toolName: string;
  args?: string[];
  workingDirectory?: string;
}): Promise<any> {
  const sandbox = new DockerSandbox();
  const workingDir = params.workingDirectory || process.cwd();
  const absoluteWorkingDir = path.resolve(workingDir);

  // 获取工具配置（优先查找内置工具，然后查找自定义工具）
  const toolConfig = builtInTools.get(params.toolName) || customTools.get(params.toolName);
  
  if (!toolConfig) {
    throw new Error(`Tool not found: ${params.toolName}`);
  }

  // 合并默认参数和提供的参数（默认参数在前）
  const args = [...(toolConfig.defaultArgs || []), ...(params.args || [])];

  try {
    // 在 Docker 沙箱中执行工具
    const result = await sandbox.executeTool(
      toolConfig.command,
      args,
      absoluteWorkingDir,
      toolConfig.dockerImage,
      60000 // 60 秒超时
    );

    return {
      toolName: params.toolName,
      success: result.exitCode === 0,  // 退出代码为 0 表示成功
      result: {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        duration: result.duration,
      },
    };
  } catch (error) {
    throw new Error(`Failed to execute tool: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * 处理工具注册请求
 * 
 * 注册一个自定义工具到工具注册表，使其可以被执行。
 * 
 * @param params 参数对象
 * @param params.toolName 工具名称（必须唯一）
 * @param params.command 要执行的命令
 * @param params.dockerImage Docker 镜像名称
 * @param params.description 可选的工具描述
 * @returns 注册结果
 * @throws 如果工具已存在，抛出错误
 */
export async function handleToolRegistryRegister(params: {
  toolName: string;
  command: string;
  dockerImage: string;
  description?: string;
}): Promise<any> {
  // 检查工具是否已存在（内置工具或自定义工具）
  if (builtInTools.has(params.toolName) || customTools.has(params.toolName)) {
    throw new Error(`Tool already registered: ${params.toolName}`);
  }

  // 注册自定义工具
  customTools.set(params.toolName, {
    command: params.command,
    dockerImage: params.dockerImage,
  });

  return {
    success: true,
    toolName: params.toolName,
    message: 'Tool registered successfully',
  };
}
