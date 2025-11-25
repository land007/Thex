import { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';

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

// Store file history for revert functionality
const fileHistory: Map<string, string[]> = new Map();

export async function handleCodeModApplyDiff(params: {
  filePath: string;
  diff: string;
}): Promise<any> {
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const originalContent = fs.readFileSync(absolutePath, 'utf-8');
  
  // Save to history before applying
  if (!fileHistory.has(absolutePath)) {
    fileHistory.set(absolutePath, []);
  }
  fileHistory.get(absolutePath)!.push(originalContent);

  try {
    // Simple diff application - parse unified diff and apply changes
    // This is a simplified implementation - in production, use a proper diff library
    const lines = originalContent.split('\n');
    const diffLines = params.diff.split('\n');
    const newLines: string[] = [];
    let i = 0;
    let diffIndex = 0;
    
    while (diffIndex < diffLines.length && i < lines.length) {
      const diffLine = diffLines[diffIndex];
      
      if (diffLine.startsWith('---') || diffLine.startsWith('+++') || diffLine.startsWith('@@')) {
        diffIndex++;
        continue;
      }
      
      if (diffLine.startsWith('-')) {
        // Remove line
        i++;
        diffIndex++;
      } else if (diffLine.startsWith('+')) {
        // Add line
        newLines.push(diffLine.substring(1));
        diffIndex++;
      } else if (diffLine.startsWith(' ')) {
        // Keep line
        newLines.push(lines[i]);
        i++;
        diffIndex++;
      } else {
        // Skip invalid diff lines
        diffIndex++;
      }
    }
    
    // Add remaining original lines
    while (i < lines.length) {
      newLines.push(lines[i]);
      i++;
    }
    
    // Add remaining new lines from diff
    while (diffIndex < diffLines.length) {
      const diffLine = diffLines[diffIndex];
      if (diffLine.startsWith('+')) {
        newLines.push(diffLine.substring(1));
      }
      diffIndex++;
    }
    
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

export async function handleCodeModRevert(params: {
  filePath: string;
  version?: string;
}): Promise<any> {
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const history = fileHistory.get(absolutePath);
  
  if (!history || history.length === 0) {
    throw new Error('No history available for this file');
  }

  // If version specified, try to find it (simplified - in production, use proper versioning)
  // Otherwise, revert to previous version
  const previousVersion = history[history.length - 1];
  
  fs.writeFileSync(absolutePath, previousVersion, 'utf-8');
  history.pop(); // Remove the version we just reverted to
  
  return {
    success: true,
    filePath: absolutePath,
    message: 'File reverted successfully',
  };
}
