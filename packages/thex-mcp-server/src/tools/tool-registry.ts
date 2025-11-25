import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { DockerSandbox } from '../sandbox/docker-sandbox.js';
import * as path from 'path';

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

// Built-in tool configurations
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

// Custom tool registry
const customTools: Map<string, ToolConfig> = new Map();

interface ToolConfig {
  command: string;
  dockerImage: string;
  defaultArgs?: string[];
}

export async function handleToolRegistryExecute(params: {
  toolName: string;
  args?: string[];
  workingDirectory?: string;
}): Promise<any> {
  const sandbox = new DockerSandbox();
  const workingDir = params.workingDirectory || process.cwd();
  const absoluteWorkingDir = path.resolve(workingDir);

  // Get tool configuration
  const toolConfig = builtInTools.get(params.toolName) || customTools.get(params.toolName);
  
  if (!toolConfig) {
    throw new Error(`Tool not found: ${params.toolName}`);
  }

  // Merge default args with provided args
  const args = [...(toolConfig.defaultArgs || []), ...(params.args || [])];

  try {
    const result = await sandbox.executeTool(
      toolConfig.command,
      args,
      absoluteWorkingDir,
      toolConfig.dockerImage,
      60000 // 60 second timeout
    );

    return {
      toolName: params.toolName,
      success: result.exitCode === 0,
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

export async function handleToolRegistryRegister(params: {
  toolName: string;
  command: string;
  dockerImage: string;
  description?: string;
}): Promise<any> {
  // Check if tool already exists
  if (builtInTools.has(params.toolName) || customTools.has(params.toolName)) {
    throw new Error(`Tool already registered: ${params.toolName}`);
  }

  // Register custom tool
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
