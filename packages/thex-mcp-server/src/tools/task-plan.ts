import { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';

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

export interface Task {
  id: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  files: string[];
  dependencies: string[];
  estimatedTime?: string;
}

export async function handleTaskPlanAnalyze(params: {
  requirement: string;
  context?: {
    workspacePath?: string;
    relevantFiles?: string[];
  };
}): Promise<any> {
  // Analyze requirement and generate tasks
  // This is a simplified implementation - in production, integrate with LLM or use rule-based analysis
  
  const tasks: Task[] = [];
  const requirement = params.requirement.toLowerCase();
  
  // Simple keyword-based task generation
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

  // Analyze file dependencies
  if (params.context?.workspacePath) {
    const workspacePath = path.resolve(params.context.workspacePath);
    
    for (const task of tasks) {
      if (task.files.length > 0) {
        // Find related files (imports, etc.)
        const relatedFiles = await findRelatedFiles(workspacePath, task.files);
        task.files.push(...relatedFiles);
      }
    }
  }

  return {
    requirement: params.requirement,
    tasks,
    totalTasks: tasks.length,
    estimatedTotalTime: estimateTotalTime(tasks),
  };
}

async function findRelatedFiles(workspacePath: string, files: string[]): Promise<string[]> {
  const relatedFiles: string[] = [];
  
  for (const file of files) {
    const filePath = path.resolve(workspacePath, file);
    
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      
      // Find import statements
      const importRegex = /import\s+.*?\s+from\s+['"]([^'"]+)['"]/g;
      let match;
      
      while ((match = importRegex.exec(content)) !== null) {
        const importPath = match[1];
        // Resolve relative imports
        if (importPath.startsWith('.')) {
          const resolvedPath = path.resolve(path.dirname(filePath), importPath);
          if (fs.existsSync(resolvedPath + '.ts') || fs.existsSync(resolvedPath + '.tsx')) {
            const relativePath = path.relative(workspacePath, resolvedPath + '.ts');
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

function estimateTotalTime(tasks: Task[]): string {
  const highPriorityCount = tasks.filter(t => t.priority === 'high').length;
  const mediumPriorityCount = tasks.filter(t => t.priority === 'medium').length;
  const lowPriorityCount = tasks.filter(t => t.priority === 'low').length;
  
  const totalHours = highPriorityCount * 2 + mediumPriorityCount * 1 + lowPriorityCount * 0.5;
  
  if (totalHours < 1) {
    return `${Math.round(totalHours * 60)} minutes`;
  } else {
    return `${totalHours.toFixed(1)} hours`;
  }
}
