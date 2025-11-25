import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { DockerSandbox, StreamOutput } from '../sandbox/docker-sandbox.js';
import * as fs from 'fs';
import * as path from 'path';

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

export async function handleCodeRunExecute(params: {
  code: string;
  language: string;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
}): Promise<any> {
  const sandbox = new DockerSandbox();
  
  // If filePath is provided, extract code from file
  let codeToExecute = params.code;
  
  if (params.filePath) {
    const absolutePath = path.resolve(params.filePath);
    
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`File not found: ${absolutePath}`);
    }

    if (params.lineStart !== undefined && params.lineEnd !== undefined) {
      const fileContent = fs.readFileSync(absolutePath, 'utf-8');
      const lines = fileContent.split('\n');
      const selectedLines = lines.slice(params.lineStart - 1, params.lineEnd);
      codeToExecute = selectedLines.join('\n');
    } else {
      codeToExecute = fs.readFileSync(absolutePath, 'utf-8');
    }
  }

  // Collect streaming output
  const outputChunks: StreamOutput[] = [];

  try {
    const result = await sandbox.executeCodeStream(
      codeToExecute,
      params.language,
      (output) => {
        outputChunks.push(output);
      },
      30000 // 30 second timeout
    );

    return {
      success: result.exitCode === 0,
      language: params.language,
      result: {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        duration: result.duration,
      },
      stream: outputChunks,
    };
  } catch (error) {
    throw new Error(`Failed to execute code: ${error instanceof Error ? error.message : String(error)}`);
  }
}
