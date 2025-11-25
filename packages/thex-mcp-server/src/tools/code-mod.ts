/**
 * Code Mod 工具模块
 * 
 * 提供代码修改功能，包括：
 * - 应用 diff 到文件
 * - 回退文件到之前的版本
 * 
 * @module tools/code-mod
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Code Mod 工具定义列表
 * 
 * 定义了两个 MCP 工具：
 * 1. code_mod_apply_diff: 应用 diff 到文件
 * 2. code_mod_revert: 回退文件更改
 */
export const codeModTools: Tool[] = [
  {
    name: 'code_mod_apply_diff',
    description: 'Apply a diff to a file. Takes a unified diff format and applies the changes.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the file to modify',
        },
        diff: {
          type: 'string',
          description: 'Unified diff format string',
        },
      },
      required: ['filePath', 'diff'],
    },
  },
  {
    name: 'code_mod_revert',
    description: 'Revert changes to a file. Restores the file to a previous state.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the file to revert',
        },
        version: {
          type: 'string',
          description: 'Version identifier or commit hash to revert to',
        },
      },
      required: ['filePath'],
    },
  },
];

/**
 * 文件历史记录
 * 
 * 存储每个文件的修改历史，用于实现回退功能。
 * Key: 文件绝对路径
 * Value: 文件内容历史数组（按时间顺序）
 */
const fileHistory: Map<string, string[]> = new Map();

/**
 * 处理代码修改：应用 diff 到文件
 * 
 * 解析统一 diff 格式的字符串，并将更改应用到指定文件。
 * 在应用前会保存文件的当前版本到历史记录中。
 * 
 * @param params 参数对象
 * @param params.filePath 要修改的文件路径（相对或绝对路径）
 * @param params.diff 统一 diff 格式的字符串
 * @returns 包含操作结果的 Promise
 * @throws 如果文件不存在或 diff 应用失败，抛出错误
 */
export async function handleCodeModApplyDiff(params: {
  filePath: string;
  diff: string;
}): Promise<any> {
  // 解析文件路径为绝对路径
  const absolutePath = path.resolve(params.filePath);
  
  // 检查文件是否存在
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  // 读取文件原始内容
  const originalContent = fs.readFileSync(absolutePath, 'utf-8');
  
  // 在应用 diff 前，将当前版本保存到历史记录
  if (!fileHistory.has(absolutePath)) {
    fileHistory.set(absolutePath, []);
  }
  fileHistory.get(absolutePath)!.push(originalContent);

  try {
    /**
     * 简化的 diff 应用算法
     * 
     * 注意：这是简化实现，生产环境应使用专业的 diff 库（如 diff-match-patch）。
     * 当前实现解析统一 diff 格式并应用更改：
     * - '---' 和 '+++': 文件头信息，跳过
     * - '@@': 块头信息，跳过
     * - '-': 删除的行
     * - '+': 添加的行
     * - ' ': 保持不变的行
     */
    const lines = originalContent.split('\n');
    const diffLines = params.diff.split('\n');
    const newLines: string[] = [];
    let i = 0; // 原始文件行索引
    let diffIndex = 0; // diff 行索引
    
    // 遍历 diff 行，应用更改
    while (diffIndex < diffLines.length && i < lines.length) {
      const diffLine = diffLines[diffIndex];
      
      // 跳过 diff 格式的元信息行
      if (diffLine.startsWith('---') || diffLine.startsWith('+++') || diffLine.startsWith('@@')) {
        diffIndex++;
        continue;
      }
      
      if (diffLine.startsWith('-')) {
        // 删除行：跳过原始文件中的这一行
        i++;
        diffIndex++;
      } else if (diffLine.startsWith('+')) {
        // 添加行：将新行添加到结果中（去掉 '+' 前缀）
        newLines.push(diffLine.substring(1));
        diffIndex++;
      } else if (diffLine.startsWith(' ')) {
        // 保持不变的行：保留原始文件中的这一行
        newLines.push(lines[i]);
        i++;
        diffIndex++;
      } else {
        // 跳过无效的 diff 行
        diffIndex++;
      }
    }
    
    // 添加剩余的原始文件行（diff 未覆盖的部分）
    while (i < lines.length) {
      newLines.push(lines[i]);
      i++;
    }
    
    // 添加 diff 中剩余的新行（追加到文件末尾）
    while (diffIndex < diffLines.length) {
      const diffLine = diffLines[diffIndex];
      if (diffLine.startsWith('+')) {
        newLines.push(diffLine.substring(1));
      }
      diffIndex++;
    }
    
    // 将处理后的内容写回文件
    const result = newLines.join('\n');
    fs.writeFileSync(absolutePath, result, 'utf-8');
    
    return {
      success: true,
      filePath: absolutePath,
      message: 'Diff applied successfully',
    };
  } catch (error) {
    throw new Error(`Failed to apply diff: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * 处理代码回退：将文件恢复到之前的版本
 * 
 * 从文件历史记录中恢复文件到之前的版本。
 * 如果指定了版本标识符，会尝试查找对应版本（当前为简化实现）。
 * 否则，恢复到最近的一个历史版本。
 * 
 * @param params 参数对象
 * @param params.filePath 要回退的文件路径
 * @param params.version 可选的版本标识符（当前未实现完整版本查找）
 * @returns 包含操作结果的 Promise
 * @throws 如果文件不存在或没有历史记录，抛出错误
 */
export async function handleCodeModRevert(params: {
  filePath: string;
  version?: string;
}): Promise<any> {
  // 解析文件路径为绝对路径
  const absolutePath = path.resolve(params.filePath);
  
  // 检查文件是否存在
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  // 获取文件的历史记录
  const history = fileHistory.get(absolutePath);
  
  // 检查是否有历史记录
  if (!history || history.length === 0) {
    throw new Error('No history available for this file');
  }

  /**
   * 版本恢复逻辑
   * 
   * 注意：当前为简化实现。如果指定了版本标识符，应实现版本查找逻辑。
   * 生产环境应使用 Git 或其他版本控制系统进行真正的版本管理。
   * 
   * 当前实现：恢复到最近的一个历史版本（LIFO - 后进先出）
   */
  const previousVersion = history[history.length - 1];
  
  // 将文件内容恢复为之前的版本
  fs.writeFileSync(absolutePath, previousVersion, 'utf-8');
  
  // 从历史记录中移除已恢复的版本（避免重复回退）
  history.pop();
  
  return {
    success: true,
    filePath: absolutePath,
    message: 'File reverted successfully',
  };
}
