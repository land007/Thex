import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ASTParser } from '../parsers/ast-parser.js';
import * as fs from 'fs';
import * as path from 'path';

export const codeViewTools: Tool[] = [
  {
    name: 'code_view_ast_outline',
    description: 'Generate AST outline and symbol index for code files. Returns function, class, and variable definitions with their locations.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the code file to analyze',
        },
        language: {
          type: 'string',
          description: 'Programming language (typescript, javascript, python, etc.)',
          enum: ['typescript', 'javascript', 'python', 'java', 'go'],
        },
      },
      required: ['filePath'],
    },
  },
  {
    name: 'code_view_symbol_index',
    description: 'Get symbol index for quick navigation. Returns all symbols (functions, classes, variables) with their positions.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the code file',
        },
        query: {
          type: 'string',
          description: 'Optional search query to filter symbols',
        },
      },
      required: ['filePath'],
    },
  },
];

export async function handleCodeViewASTOutline(params: {
  filePath: string;
  language?: string;
}): Promise<any> {
  const parser = new ASTParser();
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const outline = await parser.parseFile(absolutePath, params.language);
  
  return {
    filePath: absolutePath,
    outline: {
      symbols: outline.symbols,
      imports: outline.imports,
      exports: outline.exports,
    },
  };
}

export async function handleCodeViewSymbolIndex(params: {
  filePath: string;
  query?: string;
}): Promise<any> {
  const parser = new ASTParser();
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const symbols = await parser.getSymbolIndex(absolutePath, params.query);
  
  return {
    filePath: absolutePath,
    symbols: symbols.map(s => ({
      name: s.name,
      type: s.type,
      location: {
        start: { line: s.startLine, column: s.startColumn },
        end: { line: s.endLine, column: s.endColumn },
      },
      signature: s.signature,
    })),
    total: symbols.length,
  };
}
