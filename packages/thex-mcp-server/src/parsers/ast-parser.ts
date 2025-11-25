/**
 * AST 解析器模块
 * 
 * 使用 Tree-sitter 解析代码文件，提取 AST 大纲和符号信息。
 * 支持多种编程语言：TypeScript, JavaScript, Python, Java, Go。
 * 
 * @module parsers/ast-parser
 */

import Parser from 'tree-sitter';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 符号信息接口
 * 
 * 表示代码中的一个符号（函数、类、变量等）及其位置信息。
 */
export interface SymbolInfo {
  /** 符号名称 */
  name: string;
  /** 符号类型 */
  type: 'function' | 'class' | 'variable' | 'interface' | 'type' | 'enum';
  /** 起始行号（从 1 开始） */
  startLine: number;
  /** 结束行号（从 1 开始） */
  endLine: number;
  /** 起始列号（从 0 开始） */
  startColumn: number;
  /** 结束列号（从 0 开始） */
  endColumn: number;
  /** 可选的函数签名（仅函数类型） */
  signature?: string;
}

/**
 * AST 大纲接口
 * 
 * 包含文件的所有符号、导入和导出信息。
 */
export interface ASTOutline {
  /** 所有符号列表 */
  symbols: SymbolInfo[];
  /** 导入语句列表 */
  imports: string[];
  /** 导出语句列表 */
  exports: string[];
}

/**
 * AST 解析器类
 * 
 * 使用 Tree-sitter 解析代码文件，提取符号信息和代码结构。
 */
export class ASTParser {
  /** Tree-sitter 解析器实例 */
  private parser: Parser;
  
  /** 语言解析器缓存，Key: 语言名称，Value: Tree-sitter 语言模块 */
  private languageMap: Map<string, any> = new Map();

  /**
   * 构造函数
   * 
   * 初始化 Tree-sitter 解析器实例。
   */
  constructor() {
    this.parser = new Parser();
  }

  /**
   * 加载指定语言的解析器
   * 
   * 动态导入 Tree-sitter 语言模块并设置到解析器。
   * 如果语言已加载，则直接使用缓存的解析器。
   * 
   * @param language 语言名称（typescript, javascript, python, java, go）
   * @throws 如果语言不支持或加载失败，抛出错误
   */
  async loadLanguage(language: string): Promise<void> {
    // 如果语言已加载，直接使用缓存的解析器
    if (this.languageMap.has(language)) {
      this.parser.setLanguage(this.languageMap.get(language));
      return;
    }

    try {
      let Language;
      // 根据语言名称动态导入对应的 Tree-sitter 语言模块
      switch (language) {
        case 'typescript':
        case 'javascript':
          // TypeScript 和 JavaScript 使用同一个解析器
          // @ts-ignore - Tree-sitter 模块可能没有类型定义
          Language = await import('tree-sitter-javascript');
          break;
        case 'python':
          // @ts-ignore
          Language = await import('tree-sitter-python');
          break;
        case 'java':
          // @ts-ignore
          Language = await import('tree-sitter-java');
          break;
        case 'go':
          // @ts-ignore
          Language = await import('tree-sitter-go');
          break;
        default:
          throw new Error(`Unsupported language: ${language}`);
      }

      // 缓存语言解析器并设置到解析器实例
      this.languageMap.set(language, Language.default);
      this.parser.setLanguage(Language.default);
    } catch (error) {
      throw new Error(`Failed to load language parser for ${language}: ${error}`);
    }
  }

  /**
   * 根据文件扩展名检测编程语言
   * 
   * @param filePath 文件路径
   * @returns 检测到的语言名称，如果无法识别则返回 'javascript'
   */
  detectLanguage(filePath: string): string {
    // 获取文件扩展名并转换为小写
    const ext = path.extname(filePath).toLowerCase();
    
    // 扩展名到语言名称的映射表
    const extMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.py': 'python',
      '.java': 'java',
      '.go': 'go',
    };
    
    // 返回映射的语言名称，如果无法识别则默认返回 'javascript'
    return extMap[ext] || 'javascript';
  }

  /**
   * 解析文件并提取 AST 大纲
   * 
   * 读取文件内容，使用 Tree-sitter 解析，然后提取符号、导入和导出信息。
   * 
   * @param filePath 要解析的文件路径
   * @param language 可选的编程语言名称，如果不提供则自动检测
   * @returns AST 大纲对象，包含所有符号、导入和导出信息
   */
  async parseFile(filePath: string, language?: string): Promise<ASTOutline> {
    // 读取文件内容
    const code = fs.readFileSync(filePath, 'utf-8');
    
    // 确定使用的语言（优先使用参数，否则自动检测）
    const detectedLang = language || this.detectLanguage(filePath);
    
    // 加载对应的语言解析器
    await this.loadLanguage(detectedLang);
    
    // 解析代码生成 AST
    const tree = this.parser.parse(code);
    
    // 从根节点提取大纲信息
    return this.extractOutline(tree.rootNode, code);
  }

  /**
   * 从 AST 根节点提取代码大纲
   * 
   * 遍历 AST 节点，收集所有符号、导入和导出信息。
   * 
   * @param rootNode AST 根节点
   * @param code 原始代码内容（用于提取文本）
   * @returns AST 大纲对象
   */
  private extractOutline(rootNode: Parser.SyntaxNode, code: string): ASTOutline {
    // 初始化收集容器
    const symbols: SymbolInfo[] = [];
    const imports: string[] = [];
    const exports: string[] = [];

    // 遍历 AST 节点收集信息
    this.traverseNode(rootNode, code, symbols, imports, exports);

    return { symbols, imports, exports };
  }

  /**
   * 递归遍历 AST 节点
   * 
   * 根据节点类型提取符号、导入和导出信息，然后递归处理子节点。
   * 
   * @param node 当前 AST 节点
   * @param code 原始代码内容
   * @param symbols 符号信息收集数组（输出参数）
   * @param imports 导入语句收集数组（输出参数）
   * @param exports 导出语句收集数组（输出参数）
   */
  private traverseNode(
    node: Parser.SyntaxNode,
    code: string,
    symbols: SymbolInfo[],
    imports: string[],
    exports: string[]
  ): void {
    // 根据节点类型提取符号信息
    const nodeType = node.type;
    
    // 处理函数声明节点
    if (nodeType === 'function_declaration' || nodeType === 'function') {
      const name = this.getNodeName(node, code);
      if (name) {
        symbols.push({
          name,
          type: 'function',
          startLine: node.startPosition.row + 1, // Tree-sitter 行号从 0 开始，转换为从 1 开始
          endLine: node.endPosition.row + 1,
          startColumn: node.startPosition.column,
          endColumn: node.endPosition.column,
          signature: this.extractSignature(node, code), // 提取函数签名
        });
      }
    } 
    // 处理类声明节点
    else if (nodeType === 'class_declaration' || nodeType === 'class') {
      const name = this.getNodeName(node, code);
      if (name) {
        symbols.push({
          name,
          type: 'class',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
          startColumn: node.startPosition.column,
          endColumn: node.endPosition.column,
        });
      }
    } 
    // 处理变量声明节点
    else if (nodeType === 'variable_declaration' || nodeType === 'lexical_declaration') {
      const name = this.getNodeName(node, code);
      if (name) {
        symbols.push({
          name,
          type: 'variable',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
          startColumn: node.startPosition.column,
          endColumn: node.endPosition.column,
        });
      }
    } 
    // 处理接口声明节点
    else if (nodeType === 'interface_declaration') {
      const name = this.getNodeName(node, code);
      if (name) {
        symbols.push({
          name,
          type: 'interface',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
          startColumn: node.startPosition.column,
          endColumn: node.endPosition.column,
        });
      }
    } 
    // 处理导入语句节点
    else if (nodeType === 'import_statement' || nodeType === 'import') {
      const importText = code.substring(node.startIndex, node.endIndex);
      imports.push(importText);
    } 
    // 处理导出语句节点
    else if (nodeType === 'export_statement' || nodeType === 'export') {
      const exportText = code.substring(node.startIndex, node.endIndex);
      exports.push(exportText);
    }

    // 递归遍历所有子节点
    for (const child of node.children) {
      this.traverseNode(child, code, symbols, imports, exports);
    }
  }

  /**
   * 获取节点的名称
   * 
   * 在节点的子节点中查找标识符节点，提取其名称。
   * 
   * @param node AST 节点
   * @param code 原始代码内容
   * @returns 节点名称，如果找不到则返回 null
   */
  private getNodeName(node: Parser.SyntaxNode, code: string): string | null {
    // 在子节点中查找标识符节点
    for (const child of node.children) {
      if (child.type === 'identifier' || child.type === 'type_identifier') {
        return code.substring(child.startIndex, child.endIndex);
      }
    }
    return null;
  }

  /**
   * 提取函数签名
   * 
   * 从函数节点中提取第一行作为函数签名，如果过长则截断。
   * 
   * @param node 函数 AST 节点
   * @param code 原始代码内容
   * @returns 函数签名字符串
   */
  private extractSignature(node: Parser.SyntaxNode, code: string): string {
    // 提取函数节点的完整文本
    const signatureText = code.substring(node.startIndex, node.endIndex);
    // 取第一行作为签名
    const firstLine = signatureText.split('\n')[0];
    // 如果签名过长（超过 100 字符），则截断并添加省略号
    return firstLine.length > 100 ? firstLine.substring(0, 100) + '...' : firstLine;
  }

  /**
   * 获取符号索引
   * 
   * 解析文件并返回所有符号，如果提供了查询字符串，则进行过滤。
   * 
   * @param filePath 文件路径
   * @param query 可选的查询字符串，用于过滤符号名称
   * @returns 符号信息数组
   */
  async getSymbolIndex(filePath: string, query?: string): Promise<SymbolInfo[]> {
    // 解析文件获取大纲
    const outline = await this.parseFile(filePath);
    
    // 如果没有查询字符串，返回所有符号
    if (!query) {
      return outline.symbols;
    }

    // 使用查询字符串过滤符号（不区分大小写）
    const lowerQuery = query.toLowerCase();
    return outline.symbols.filter(symbol =>
      symbol.name.toLowerCase().includes(lowerQuery)
    );
  }
}

