/**
 * Task Plan 工具模块
 * 
 * 提供需求分析和任务规划功能：
 * - 分析自然语言需求
 * - 生成可执行的任务列表
 * - 识别文件依赖关系
 * - 估算任务优先级和时间
 * 
 * @module tools/task-plan
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Task Plan 工具定义列表
 * 
 * 定义了一个 MCP 工具：
 * - task_plan_analyze: 分析需求并生成任务列表
 */
export const taskPlanTools: Tool[] = [
  {
    name: 'task_plan_analyze',
    description: 'Analyze a requirement and generate an executable task list with file dependencies. Takes a natural language requirement and breaks it down into actionable tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        requirement: {
          type: 'string',
          description: 'Natural language requirement description',
        },
        context: {
          type: 'object',
          description: 'Optional context about the codebase',
          properties: {
            workspacePath: {
              type: 'string',
              description: 'Path to the workspace root',
            },
            relevantFiles: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of relevant file paths',
            },
          },
        },
      },
      required: ['requirement'],
    },
  },
];

/**
 * 任务接口
 * 
 * 表示一个可执行的任务及其元信息。
 */
export interface Task {
  /** 任务唯一标识符 */
  id: string;
  /** 任务描述 */
  description: string;
  /** 任务优先级 */
  priority: 'high' | 'medium' | 'low';
  /** 任务涉及的文件列表 */
  files: string[];
  /** 任务依赖的其他任务 ID 列表 */
  dependencies: string[];
  /** 可选的预估时间 */
  estimatedTime?: string;
}

/**
 * 处理需求分析请求
 * 
 * 分析自然语言需求，生成可执行的任务列表，包括文件依赖和优先级。
 * 
 * 注意：当前为简化实现，使用关键词匹配。生产环境应集成 LLM 或使用规则引擎。
 * 
 * @param params 参数对象
 * @param params.requirement 自然语言需求描述
 * @param params.context 可选的上下文信息（工作区路径、相关文件等）
 * @returns 包含任务列表和分析结果的 Promise
 */
export async function handleTaskPlanAnalyze(params: {
  requirement: string;
  context?: {
    workspacePath?: string;
    relevantFiles?: string[];
  };
}): Promise<any> {
  /**
   * 分析需求并生成任务
   * 
   * 注意：这是简化实现，使用关键词匹配生成任务。
   * 生产环境应集成 LLM（如 GPT、Claude）或使用规则引擎进行更智能的分析。
   */
  const tasks: Task[] = [];
  const requirement = params.requirement.toLowerCase();
  
  // 基于关键词的简单任务生成
  if (requirement.includes('add') || requirement.includes('create')) {
    tasks.push({
      id: 'task-1',
      description: 'Create new component or file',
      priority: 'high',
      files: [],
      dependencies: [],
    });
  }
  
  if (requirement.includes('modify') || requirement.includes('update') || requirement.includes('change')) {
    tasks.push({
      id: 'task-2',
      description: 'Modify existing code',
      priority: 'high',
      files: params.context?.relevantFiles || [],
      dependencies: [],
    });
  }
  
  if (requirement.includes('test') || requirement.includes('test')) {
    tasks.push({
      id: 'task-3',
      description: 'Add or update tests',
      priority: 'medium',
      files: [],
      dependencies: ['task-1', 'task-2'],
    });
  }
  
  if (requirement.includes('refactor') || requirement.includes('improve')) {
    tasks.push({
      id: 'task-4',
      description: 'Refactor code',
      priority: 'medium',
      files: params.context?.relevantFiles || [],
      dependencies: [],
    });
  }
  
  // If no tasks generated, create a generic task
  if (tasks.length === 0) {
    tasks.push({
      id: 'task-1',
      description: params.requirement,
      priority: 'medium',
      files: params.context?.relevantFiles || [],
      dependencies: [],
    });
  }

  // 分析文件依赖关系
  if (params.context?.workspacePath) {
    const workspacePath = path.resolve(params.context.workspacePath);
    
    for (const task of tasks) {
      if (task.files.length > 0) {
        // 查找相关文件（通过导入语句）
        const relatedFiles = await findRelatedFiles(workspacePath, task.files);
        task.files.push(...relatedFiles);
      }
    }
  }

  return {
    requirement: params.requirement,
    tasks,
    totalTasks: tasks.length,
    estimatedTotalTime: estimateTotalTime(tasks), // 估算总时间
  };
}

/**
 * 查找相关文件
 * 
 * 通过分析导入语句，查找与给定文件相关的其他文件。
 * 
 * @param workspacePath 工作区根路径
 * @param files 文件列表
 * @returns 相关文件路径列表
 */
async function findRelatedFiles(workspacePath: string, files: string[]): Promise<string[]> {
  const relatedFiles: string[] = [];
  
  for (const file of files) {
    const filePath = path.resolve(workspacePath, file);
    
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      
      // 查找导入语句
      const importRegex = /import\s+.*?\s+from\s+['"]([^'"]+)['"]/g;
      let match;
      
      while ((match = importRegex.exec(content)) !== null) {
        const importPath = match[1];
        // 解析相对导入路径
        if (importPath.startsWith('.')) {
          const resolvedPath = path.resolve(path.dirname(filePath), importPath);
          // 检查文件是否存在（尝试 .ts 和 .tsx 扩展名）
          if (fs.existsSync(resolvedPath + '.ts') || fs.existsSync(resolvedPath + '.tsx')) {
            const relativePath = path.relative(workspacePath, resolvedPath + '.ts');
            // 避免重复添加
            if (!relatedFiles.includes(relativePath)) {
              relatedFiles.push(relativePath);
            }
          }
        }
      }
    }
  }
  
  return relatedFiles;
}

/**
 * 估算总时间
 * 
 * 根据任务优先级估算完成所有任务所需的总时间。
 * 
 * @param tasks 任务列表
 * @returns 估算时间的字符串表示（分钟或小时）
 */
function estimateTotalTime(tasks: Task[]): string {
  // 统计各优先级的任务数量
  const highPriorityCount = tasks.filter(t => t.priority === 'high').length;
  const mediumPriorityCount = tasks.filter(t => t.priority === 'medium').length;
  const lowPriorityCount = tasks.filter(t => t.priority === 'low').length;
  
  // 根据优先级估算时间：高优先级 2 小时，中优先级 1 小时，低优先级 0.5 小时
  const totalHours = highPriorityCount * 2 + mediumPriorityCount * 1 + lowPriorityCount * 0.5;
  
  // 如果总时间小于 1 小时，返回分钟数；否则返回小时数
  if (totalHours < 1) {
    return `${Math.round(totalHours * 60)} minutes`;
  } else {
    return `${totalHours.toFixed(1)} hours`;
  }
}
