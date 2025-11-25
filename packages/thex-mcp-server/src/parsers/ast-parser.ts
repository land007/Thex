import Parser from 'tree-sitter';
import * as fs from 'fs';
import * as path from 'path';

export interface SymbolInfo {
  name: string;
  type: 'function' | 'class' | 'variable' | 'interface' | 'type' | 'enum';
  startLine: number;
  endLine: number;
  startColumn: number;
  endColumn: number;
  signature?: string;
}

export interface ASTOutline {
  symbols: SymbolInfo[];
  imports: string[];
  exports: string[];
}

export class ASTParser {
  private parser: Parser;
  private languageMap: Map<string, any> = new Map();

  constructor() {
    this.parser = new Parser();
  }

  async loadLanguage(language: string): Promise<void> {
    if (this.languageMap.has(language)) {
      this.parser.setLanguage(this.languageMap.get(language));
      return;
    }

    try {
      let Language;
      switch (language) {
        case 'typescript':
        case 'javascript':
          // @ts-ignore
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

      this.languageMap.set(language, Language.default);
      this.parser.setLanguage(Language.default);
    } catch (error) {
      throw new Error(`Failed to load language parser for ${language}: ${error}`);
    }
  }

  detectLanguage(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const extMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.py': 'python',
      '.java': 'java',
      '.go': 'go',
    };
    return extMap[ext] || 'javascript';
  }

  async parseFile(filePath: string, language?: string): Promise<ASTOutline> {
    const code = fs.readFileSync(filePath, 'utf-8');
    const detectedLang = language || this.detectLanguage(filePath);
    
    await this.loadLanguage(detectedLang);
    const tree = this.parser.parse(code);
    
    return this.extractOutline(tree.rootNode, code);
  }

  private extractOutline(rootNode: Parser.SyntaxNode, code: string): ASTOutline {
    const symbols: SymbolInfo[] = [];
    const imports: string[] = [];
    const exports: string[] = [];

    this.traverseNode(rootNode, code, symbols, imports, exports);

    return { symbols, imports, exports };
  }

  private traverseNode(
    node: Parser.SyntaxNode,
    code: string,
    symbols: SymbolInfo[],
    imports: string[],
    exports: string[]
  ): void {
    // Extract symbols based on node type
    const nodeType = node.type;
    
    if (nodeType === 'function_declaration' || nodeType === 'function') {
      const name = this.getNodeName(node, code);
      if (name) {
        symbols.push({
          name,
          type: 'function',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
          startColumn: node.startPosition.column,
          endColumn: node.endPosition.column,
          signature: this.extractSignature(node, code),
        });
      }
    } else if (nodeType === 'class_declaration' || nodeType === 'class') {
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
    } else if (nodeType === 'variable_declaration' || nodeType === 'lexical_declaration') {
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
    } else if (nodeType === 'interface_declaration') {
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
    } else if (nodeType === 'import_statement' || nodeType === 'import') {
      const importText = code.substring(node.startIndex, node.endIndex);
      imports.push(importText);
    } else if (nodeType === 'export_statement' || nodeType === 'export') {
      const exportText = code.substring(node.startIndex, node.endIndex);
      exports.push(exportText);
    }

    // Traverse children
    for (const child of node.children) {
      this.traverseNode(child, code, symbols, imports, exports);
    }
  }

  private getNodeName(node: Parser.SyntaxNode, code: string): string | null {
    // Try to find identifier node
    for (const child of node.children) {
      if (child.type === 'identifier' || child.type === 'type_identifier') {
        return code.substring(child.startIndex, child.endIndex);
      }
    }
    return null;
  }

  private extractSignature(node: Parser.SyntaxNode, code: string): string {
    // Extract function signature
    const signatureText = code.substring(node.startIndex, node.endIndex);
    const firstLine = signatureText.split('\n')[0];
    return firstLine.length > 100 ? firstLine.substring(0, 100) + '...' : firstLine;
  }

  async getSymbolIndex(filePath: string, query?: string): Promise<SymbolInfo[]> {
    const outline = await this.parseFile(filePath);
    
    if (!query) {
      return outline.symbols;
    }

    const lowerQuery = query.toLowerCase();
    return outline.symbols.filter(symbol =>
      symbol.name.toLowerCase().includes(lowerQuery)
    );
  }
}

