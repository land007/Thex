/**
 * Docker 沙箱模块
 * 
 * 提供基于 Docker 容器的代码执行环境，支持：
 * - 工具执行：在容器中执行各种开发工具（eslint, pytest 等）
 * - 代码执行：在隔离的容器中执行代码片段
 * - 流式输出：实时获取执行过程中的 stdout/stderr
 * 
 * @module sandbox/docker-sandbox
 */

import Docker from 'dockerode';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';

/**
 * 执行结果接口
 * 
 * 包含命令执行的完整结果信息。
 */
export interface ExecutionResult {
  /** 标准输出内容 */
  stdout: string;
  /** 标准错误输出内容 */
  stderr: string;
  /** 退出代码（0 表示成功） */
  exitCode: number;
  /** 执行耗时（毫秒） */
  duration: number;
}

/**
 * 流式输出接口
 * 
 * 用于实时传输执行过程中的输出。
 */
export interface StreamOutput {
  /** 输出类型：标准输出或标准错误 */
  type: 'stdout' | 'stderr';
  /** 输出数据 */
  data: string;
}

/**
 * Docker 沙箱类
 * 
 * 管理 Docker 容器的创建、执行和清理，提供安全的代码执行环境。
 */
export class DockerSandbox {
  /** Docker 客户端实例 */
  private docker: Docker;
  
  /** 容器缓存，Key: 镜像:工作目录，Value: 容器实例 */
  private containerCache: Map<string, Docker.Container> = new Map();

  /**
   * 构造函数
   * 
   * 初始化 Docker 客户端。
   */
  constructor() {
    this.docker = new Docker();
  }

  /**
   * 在 Docker 容器中执行工具
   * 
   * 在指定的 Docker 镜像和工作目录中执行工具命令，收集输出并返回结果。
   * 
   * @param toolName 要执行的工具名称（如 'eslint', 'pytest'）
   * @param args 工具的参数数组
   * @param workingDirectory 工作目录路径
   * @param dockerImage Docker 镜像名称（如 'node:18', 'python:3.11'）
   * @param timeout 超时时间（毫秒），默认 30 秒
   * @returns 执行结果 Promise
   */
  async executeTool(
    toolName: string,
    args: string[],
    workingDirectory: string,
    dockerImage: string,
    timeout: number = 30000
  ): Promise<ExecutionResult> {
    // 创建或获取缓存的容器
    const container = await this.createContainer(dockerImage, workingDirectory);
    const startTime = Date.now();

    try {
      // 在容器中执行命令
      const exec = await container.exec({
        Cmd: [toolName, ...args],           // 命令和参数
        AttachStdout: true,                 // 附加标准输出
        AttachStderr: true,                 // 附加标准错误
        WorkingDir: workingDirectory,       // 工作目录
      });

      // 启动执行并获取流
      const stream = await exec.start({ hijack: true, stdin: false });
      
      let stdout = '';  // 标准输出缓冲区
      let stderr = '';  // 标准错误缓冲区
      let exitCode = 0; // 退出代码

      // 收集输出并处理超时
      const outputPromise = new Promise<void>((resolve, reject) => {
        // 设置超时定时器
        const timeoutId = setTimeout(() => {
          reject(new Error('Execution timeout'));
        }, timeout);

        // 分离 stdout 和 stderr 流
        container.modem.demuxStream(stream, {
          write: (chunk: Buffer) => {
            stdout += chunk.toString();
          },
        }, {
          write: (chunk: Buffer) => {
            stderr += chunk.toString();
          },
        });

        // 流结束事件
        stream.on('end', () => {
          clearTimeout(timeoutId);
          resolve();
        });

        // 流错误事件
        stream.on('error', (error) => {
          clearTimeout(timeoutId);
          reject(error);
        });
      });

      // 等待输出收集完成
      await outputPromise;

      // 获取退出代码
      const inspect = await exec.inspect();
      exitCode = inspect.ExitCode || 0;

      // 计算执行耗时
      const duration = Date.now() - startTime;

      return {
        stdout,
        stderr,
        exitCode,
        duration,
      };
    } finally {
      // 注意：不立即删除容器，保留在缓存中以便复用
      // await container.remove();
    }
  }

  /**
   * 在 Docker 容器中执行代码
   * 
   * 将代码写入临时文件，然后在容器中执行，返回执行结果。
   * 
   * @param code 要执行的代码
   * @param language 编程语言
   * @param timeout 超时时间（毫秒），默认 10 秒
   * @returns 执行结果 Promise
   */
  async executeCode(
    code: string,
    language: string,
    timeout: number = 10000
  ): Promise<ExecutionResult> {
    // 获取对应语言的 Docker 镜像
    const image = this.getLanguageImage(language);
    // 创建或获取容器
    const container = await this.createContainer(image, '/tmp');

    const startTime = Date.now();

    try {
      // 将代码写入容器中的临时文件
      const fileName = this.getFileName(language);
      const filePath = `/tmp/${fileName}`;

      // 在容器中创建文件（使用 cat 命令从 stdin 读取）
      const exec = await container.exec({
        Cmd: ['sh', '-c', `cat > ${filePath}`],
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
      });

      const stream = await exec.start({ hijack: true, stdin: true });
      
      // 将代码写入 stdin
      stream.write(code);
      stream.end();

      // 等待文件写入完成
      await new Promise<void>((resolve, reject) => {
        stream.on('end', resolve);
        stream.on('error', reject);
      });

      // 执行代码文件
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

  /**
   * 流式执行代码
   * 
   * 在 Docker 容器中执行代码，并通过回调函数实时输出执行过程中的 stdout/stderr。
   * 
   * @param code 要执行的代码
   * @param language 编程语言
   * @param onOutput 输出回调函数，每次有输出时调用
   * @param timeout 超时时间（毫秒），默认 10 秒
   * @returns 执行结果 Promise
   */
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

      // 将代码写入临时文件
      const writeExec = await container.exec({
        Cmd: ['sh', '-c', `cat > ${filePath}`],
        AttachStdin: true,
      });

      const writeStream = await writeExec.start({ hijack: true, stdin: true });
      writeStream.write(code);
      writeStream.end();

      // 等待文件写入完成
      await new Promise<void>((resolve, reject) => {
        writeStream.on('end', resolve);
        writeStream.on('error', reject);
      });

      // 执行代码并流式输出
      const runCmd = this.getRunCommand(language, filePath);
      const runExec = await container.exec({
        Cmd: runCmd.split(' '),
        AttachStdout: true,
        AttachStderr: true,
        WorkingDir: '/tmp',
      });

      const runStream = await runExec.start({ hijack: true, stdin: false });
      
      let stdout = '';  // 标准输出缓冲区
      let stderr = '';  // 标准错误缓冲区
      let exitCode = 0; // 退出代码

      // 收集流式输出并处理超时
      const outputPromise = new Promise<void>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Execution timeout'));
        }, timeout);

        // 分离 stdout 和 stderr 流，并通过回调实时输出
        container.modem.demuxStream(runStream, {
          write: (chunk: Buffer) => {
            const data = chunk.toString();
            stdout += data;
            // 实时调用回调函数输出 stdout
            onOutput({ type: 'stdout', data });
          },
        }, {
          write: (chunk: Buffer) => {
            const data = chunk.toString();
            stderr += data;
            // 实时调用回调函数输出 stderr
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

  /**
   * 创建或获取 Docker 容器
   * 
   * 首先检查缓存，如果存在则直接返回。否则创建新容器并缓存。
   * 
   * @param image Docker 镜像名称
   * @param workingDir 工作目录
   * @returns Docker 容器实例
   */
  private async createContainer(image: string, workingDir: string): Promise<Docker.Container> {
    // 首先检查缓存
    const cacheKey = `${image}:${workingDir}`;
    if (this.containerCache.has(cacheKey)) {
      return this.containerCache.get(cacheKey)!;
    }

    // 创建新容器
    const container = await this.docker.createContainer({
      Image: image,
      Cmd: ['tail', '-f', '/dev/null'], // 保持容器运行（用于后续执行命令）
      WorkingDir: workingDir,
      HostConfig: {
        AutoRemove: false,                    // 不自动删除容器（保留在缓存中）
        Memory: 512 * 1024 * 1024,            // 内存限制：512MB
        CpuShares: 512,                       // CPU 限制：512 shares
      },
    });

    // 启动容器
    await container.start();
    // 缓存容器以便复用
    this.containerCache.set(cacheKey, container);

    return container;
  }

  /**
   * 获取语言的 Docker 镜像名称
   * 
   * 根据编程语言返回对应的 Docker 镜像。
   * 
   * @param language 编程语言名称
   * @returns Docker 镜像名称，如果不支持则返回 'node:18'
   */
  private getLanguageImage(language: string): string {
    // 语言到 Docker 镜像的映射表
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

  /**
   * 获取语言的临时文件名
   * 
   * 根据编程语言返回对应的临时文件名（带扩展名）。
   * 
   * @param language 编程语言名称
   * @returns 临时文件名，如果不支持则返回 'code.js'
   */
  private getFileName(language: string): string {
    // 语言到文件名的映射表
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

  /**
   * 获取语言的执行命令
   * 
   * 根据编程语言和文件路径，返回执行该文件的命令。
   * 
   * @param language 编程语言名称
   * @param filePath 文件路径
   * @returns 执行命令字符串，如果不支持则返回 'node ${filePath}'
   */
  private getRunCommand(language: string, filePath: string): string {
    // 语言到执行命令的映射表
    const cmdMap: Record<string, string> = {
      javascript: `node ${filePath}`,
      typescript: `ts-node ${filePath}`,
      python: `python ${filePath}`,
      java: `javac ${filePath} && java Code`,      // Java 需要先编译
      go: `go run ${filePath}`,
      rust: `rustc ${filePath} && ./code`,        // Rust 需要先编译
    };

    return cmdMap[language] || `node ${filePath}`;
  }

  /**
   * 清理所有容器
   * 
   * 停止并删除所有缓存的容器，释放资源。
   * 
   * @returns Promise，在清理完成后解析
   */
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

