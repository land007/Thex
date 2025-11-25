/**
 * Code View 工具模块
 * 
 * 提供代码查看功能，包括：
 * - AST 大纲生成：提取函数、类、变量等符号及其位置
 * - 符号索引：快速查找和导航代码符号
 * 
 * @module tools/code-view
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ASTParser } from '../parsers/ast-parser.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Code View 工具定义列表
 * 
 * 定义了两个 MCP 工具：
 * 1. code_view_ast_outline: 生成 AST 大纲
 * 2. code_view_symbol_index: 获取符号索引
 */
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

/**
 * 处理 AST 大纲生成请求
 * 
 * 解析代码文件并生成 AST 大纲，包括所有符号、导入和导出信息。
 * 
 * @param params 参数对象
 * @param params.filePath 要分析的代码文件路径
 * @param params.language 可选的编程语言名称，如果不提供则自动检测
 * @returns 包含文件路径和 AST 大纲的 Promise
 * @throws 如果文件不存在，抛出错误
 */
export async function handleCodeViewASTOutline(params: {
  filePath: string;
  language?: string;
}): Promise<any> {
  const parser = new ASTParser();
  const absolutePath = path.resolve(params.filePath);
  
  // 检查文件是否存在
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  // 解析文件生成 AST 大纲
  const outline = await parser.parseFile(absolutePath, params.language);
  
  return {
    filePath: absolutePath,
    outline: {
      symbols: outline.symbols,    // 所有符号（函数、类、变量等）
      imports: outline.imports,    // 导入语句
      exports: outline.exports,     // 导出语句
    },
  };
}

/**
 * 处理符号索引查询请求
 * 
 * 获取代码文件中的所有符号，支持可选的查询字符串过滤。
 * 
 * @param params 参数对象
 * @param params.filePath 代码文件路径
 * @param params.query 可选的查询字符串，用于过滤符号名称
 * @returns 包含符号列表和总数的 Promise
 * @throws 如果文件不存在，抛出错误
 */
export async function handleCodeViewSymbolIndex(params: {
  filePath: string;
  query?: string;
}): Promise<any> {
  const parser = new ASTParser();
  const absolutePath = path.resolve(params.filePath);
  
  // 检查文件是否存在
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  // 获取符号索引（如果提供了查询字符串，会进行过滤）
  const symbols = await parser.getSymbolIndex(absolutePath, params.query);
  
  // 格式化返回结果
  return {
    filePath: absolutePath,
    symbols: symbols.map(s => ({
      name: s.name,           // 符号名称
      type: s.type,           // 符号类型
      location: {             // 位置信息
        start: { line: s.startLine, column: s.startColumn },
        end: { line: s.endLine, column: s.endColumn },
      },
      signature: s.signature, // 函数签名（如果有）
    })),
    total: symbols.length,    // 符号总数
  };
}
