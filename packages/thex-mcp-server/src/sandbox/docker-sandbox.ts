import Docker from 'dockerode';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  duration: number;
}

export interface StreamOutput {
  type: 'stdout' | 'stderr';
  data: string;
}

export class DockerSandbox {
  private docker: Docker;
  private containerCache: Map<string, Docker.Container> = new Map();

  constructor() {
    this.docker = new Docker();
  }

  async executeTool(
    toolName: string,
    args: string[],
    workingDirectory: string,
    dockerImage: string,
    timeout: number = 30000
  ): Promise<ExecutionResult> {
    const container = await this.createContainer(dockerImage, workingDirectory);
    const startTime = Date.now();

    try {
      // Execute command
      const exec = await container.exec({
        Cmd: [toolName, ...args],
        AttachStdout: true,
        AttachStderr: true,
        WorkingDir: workingDirectory,
      });

      const stream = await exec.start({ hijack: true, stdin: false });
      
      let stdout = '';
      let stderr = '';
      let exitCode = 0;

      // Collect output with timeout
      const outputPromise = new Promise<void>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Execution timeout'));
        }, timeout);

        container.modem.demuxStream(stream, {
          write: (chunk: Buffer) => {
            stdout += chunk.toString();
          },
        }, {
          write: (chunk: Buffer) => {
            stderr += chunk.toString();
          },
        });

        stream.on('end', () => {
          clearTimeout(timeoutId);
          resolve();
        });

        stream.on('error', (error) => {
          clearTimeout(timeoutId);
          reject(error);
        });
      });

      await outputPromise;

      // Get exit code
      const inspect = await exec.inspect();
      exitCode = inspect.ExitCode || 0;

      const duration = Date.now() - startTime;

      return {
        stdout,
        stderr,
        exitCode,
        duration,
      };
    } finally {
      // Don't remove container immediately - cache it for reuse
      // await container.remove();
    }
  }

  async executeCode(
    code: string,
    language: string,
    timeout: number = 10000
  ): Promise<ExecutionResult> {
    const image = this.getLanguageImage(language);
    const container = await this.createContainer(image, '/tmp');

    const startTime = Date.now();

    try {
      // Write code to a temporary file in container
      const fileName = this.getFileName(language);
      const filePath = `/tmp/${fileName}`;

      // Create file in container
      const exec = await container.exec({
        Cmd: ['sh', '-c', `cat > ${filePath}`],
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
      });

      const stream = await exec.start({ hijack: true, stdin: true });
      
      // Write code to stdin
      stream.write(code);
      stream.end();

      // Wait for file write to complete
      await new Promise<void>((resolve, reject) => {
        stream.on('end', resolve);
        stream.on('error', reject);
      });

      // Execute the code
      const runCmd = this.getRunCommand(language, filePath);
      const runExec = await container.exec({
        Cmd: runCmd.split(' '),
        AttachStdout: true,
        AttachStderr: true,
        WorkingDir: '/tmp',
      });

      const runStream = await runExec.start({ hijack: true, stdin: false });
      
      let stdout = '';
      let stderr = '';
      let exitCode = 0;

      const outputPromise = new Promise<void>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Execution timeout'));
        }, timeout);

        container.modem.demuxStream(runStream, {
          write: (chunk: Buffer) => {
            stdout += chunk.toString();
          },
        }, {
          write: (chunk: Buffer) => {
            stderr += chunk.toString();
          },
        });

        runStream.on('end', () => {
          clearTimeout(timeoutId);
          resolve();
        });

        runStream.on('error', (error) => {
          clearTimeout(timeoutId);
          reject(error);
        });
      });

      await outputPromise;

      const inspect = await runExec.inspect();
      exitCode = inspect.ExitCode || 0;

      const duration = Date.now() - startTime;

      return {
        stdout,
        stderr,
        exitCode,
        duration,
      };
    } finally {
      // Clean up
      // await container.remove();
    }
  }

  async executeCodeStream(
    code: string,
    language: string,
    onOutput: (output: StreamOutput) => void,
    timeout: number = 10000
  ): Promise<ExecutionResult> {
    const image = this.getLanguageImage(language);
    const container = await this.createContainer(image, '/tmp');

    const startTime = Date.now();

    try {
      const fileName = this.getFileName(language);
      const filePath = `/tmp/${fileName}`;

      // Write code to file
      const writeExec = await container.exec({
        Cmd: ['sh', '-c', `cat > ${filePath}`],
        AttachStdin: true,
      });

      const writeStream = await writeExec.start({ hijack: true, stdin: true });
      writeStream.write(code);
      writeStream.end();

      await new Promise<void>((resolve, reject) => {
        writeStream.on('end', resolve);
        writeStream.on('error', reject);
      });

      // Execute with streaming output
      const runCmd = this.getRunCommand(language, filePath);
      const runExec = await container.exec({
        Cmd: runCmd.split(' '),
        AttachStdout: true,
        AttachStderr: true,
        WorkingDir: '/tmp',
      });

      const runStream = await runExec.start({ hijack: true, stdin: false });
      
      let stdout = '';
      let stderr = '';
      let exitCode = 0;

      const outputPromise = new Promise<void>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Execution timeout'));
        }, timeout);

        container.modem.demuxStream(runStream, {
          write: (chunk: Buffer) => {
            const data = chunk.toString();
            stdout += data;
            onOutput({ type: 'stdout', data });
          },
        }, {
          write: (chunk: Buffer) => {
            const data = chunk.toString();
            stderr += data;
            onOutput({ type: 'stderr', data });
          },
        });

        runStream.on('end', () => {
          clearTimeout(timeoutId);
          resolve();
        });

        runStream.on('error', (error) => {
          clearTimeout(timeoutId);
          reject(error);
        });
      });

      await outputPromise;

      const inspect = await runExec.inspect();
      exitCode = inspect.ExitCode || 0;

      const duration = Date.now() - startTime;

      return {
        stdout,
        stderr,
        exitCode,
        duration,
      };
    } finally {
      // Clean up
      // await container.remove();
    }
  }

  private async createContainer(image: string, workingDir: string): Promise<Docker.Container> {
    // Check cache first
    const cacheKey = `${image}:${workingDir}`;
    if (this.containerCache.has(cacheKey)) {
      return this.containerCache.get(cacheKey)!;
    }

    // Create new container
    const container = await this.docker.createContainer({
      Image: image,
      Cmd: ['tail', '-f', '/dev/null'], // Keep container running
      WorkingDir: workingDir,
      HostConfig: {
        AutoRemove: false,
        Memory: 512 * 1024 * 1024, // 512MB limit
        CpuShares: 512, // CPU limit
      },
    });

    await container.start();
    this.containerCache.set(cacheKey, container);

    return container;
  }

  private getLanguageImage(language: string): string {
    const imageMap: Record<string, string> = {
      javascript: 'node:18',
      typescript: 'node:18',
      python: 'python:3.11',
      java: 'openjdk:17',
      go: 'golang:1.21',
      rust: 'rust:1.75',
    };

    return imageMap[language] || 'node:18';
  }

  private getFileName(language: string): string {
    const extMap: Record<string, string> = {
      javascript: 'code.js',
      typescript: 'code.ts',
      python: 'code.py',
      java: 'Code.java',
      go: 'code.go',
      rust: 'code.rs',
    };

    return extMap[language] || 'code.js';
  }

  private getRunCommand(language: string, filePath: string): string {
    const cmdMap: Record<string, string> = {
      javascript: `node ${filePath}`,
      typescript: `ts-node ${filePath}`,
      python: `python ${filePath}`,
      java: `javac ${filePath} && java Code`,
      go: `go run ${filePath}`,
      rust: `rustc ${filePath} && ./code`,
    };

    return cmdMap[language] || `node ${filePath}`;
  }

  async cleanup(): Promise<void> {
    for (const container of this.containerCache.values()) {
      try {
        await container.stop();
        await container.remove();
      } catch (error) {
        console.error('Error cleaning up container:', error);
      }
    }
    this.containerCache.clear();
  }
}

