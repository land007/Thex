/**
 * Component Insight 工具模块
 * 
 * 提供组件透视功能，提取组件签名信息：
 * - Props: 组件属性定义
 * - Events: 组件事件定义
 * - Slots: 组件插槽定义
 * 
 * 支持 React/JSX、Vue、Svelte 组件。
 * 
 * @module tools/component-insight
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ASTParser } from '../parsers/ast-parser.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Component Insight 工具定义列表
 * 
 * 定义了一个 MCP 工具：
 * - component_insight_get_signature: 获取组件签名
 */
export const componentInsightTools: Tool[] = [
  {
    name: 'component_insight_get_signature',
    description: 'Get component signature (Props, Events, Slots) for a given line number. Supports React, Vue, Svelte components.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the component file',
        },
        line: {
          type: 'number',
          description: 'Line number in the file',
        },
        column: {
          type: 'number',
          description: 'Column number (optional)',
        },
      },
      required: ['filePath', 'line'],
    },
  },
];

/**
 * 组件签名接口
 * 
 * 包含组件的完整签名信息。
 */
export interface ComponentSignature {
  /** 组件名称 */
  name: string;
  /** 属性列表 */
  props: Array<{ name: string; type: string; required?: boolean; default?: any }>;
  /** 事件列表 */
  events: Array<{ name: string; payload?: string }>;
  /** 插槽列表 */
  slots: Array<{ name: string; description?: string }>;
}

/**
 * 处理组件签名获取请求
 * 
 * 根据文件路径和行号，提取对应组件的签名信息（Props、Events、Slots）。
 * 支持 React/JSX、Vue、Svelte 组件。
 * 
 * @param params 参数对象
 * @param params.filePath 组件文件路径
 * @param params.line 行号（从 1 开始）
 * @param params.column 可选的列号
 * @returns 组件签名信息
 * @throws 如果文件不存在或不支持的文件类型，抛出错误
 */
export async function handleComponentInsightGetSignature(params: {
  filePath: string;
  line: number;
  column?: number;
}): Promise<any> {
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  // 读取文件内容
  const code = fs.readFileSync(absolutePath, 'utf-8');
  const ext = path.extname(absolutePath).toLowerCase();
  
  // 根据文件扩展名检测组件类型并调用相应的提取函数
  if (ext === '.tsx' || ext === '.jsx') {
    return extractReactComponentSignature(code, params.line, params.column);
  } else if (ext === '.vue') {
    return extractVueComponentSignature(code, params.line, params.column);
  } else if (ext === '.svelte') {
    return extractSvelteComponentSignature(code, params.line, params.column);
  } else {
    throw new Error(`Unsupported component file type: ${ext}`);
  }
}

/**
 * 提取 React 组件签名
 * 
 * 从 React/JSX 代码中提取组件的 Props、Events 和 Slots 信息。
 * 
 * @param code 组件代码内容
 * @param line 行号
 * @param column 可选的列号
 * @returns 组件签名信息
 */
function extractReactComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  const lines = code.split('\n');
  const targetLine = lines[line - 1];
  
  /**
   * 查找组件定义
   * 
   * 注意：这是简化实现，使用正则表达式匹配。
   * 生产环境应使用 AST 解析（如 Babel、TypeScript Compiler API）进行更准确的提取。
   */
  const componentMatch = code.match(/(?:function|const|class)\s+(\w+)\s*(?:<[^>]+>)?\s*[=:]\s*(?:\([^)]*\)\s*=>|\([^)]*\)\s*\{)/);
  
  if (!componentMatch) {
    throw new Error('Could not find component definition');
  }

  const componentName = componentMatch[1];
  
  // 从函数参数或接口中提取 Props
  const props: ComponentSignature['props'] = [];
  const propsMatch = code.match(/(?:interface|type)\s+(\w+Props)\s*\{([^}]+)\}/);
  
  if (propsMatch) {
    const propsText = propsMatch[2];
    // 匹配属性定义：name?: type 或 name: type
    const propRegex = /(\w+)(\??):\s*([^;]+);?/g;
    let match;
    
    while ((match = propRegex.exec(propsText)) !== null) {
      props.push({
        name: match[1],                    // 属性名
        type: match[3].trim(),             // 属性类型
        required: !match[2].includes('?'), // 是否必需（没有 ? 表示必需）
      });
    }
  }

  // 提取事件（简化实现：查找事件处理器模式）
  const events: ComponentSignature['events'] = [];
  const eventRegex = /on(\w+)\s*[:=]\s*(?:\([^)]*\)\s*=>|function)/g;
  let eventMatch;
  
  while ((eventMatch = eventRegex.exec(code)) !== null) {
    events.push({
      name: eventMatch[1],
    });
  }

  return {
    name: componentName,
    props,
    events,
    slots: [], // React 没有像 Vue/Svelte 那样的插槽机制
  };
}

/**
 * 提取 Vue 组件签名
 * 
 * 从 Vue 单文件组件（.vue）中提取 Props、Emits 和 Slots 信息。
 * 
 * @param code 组件代码内容
 * @param line 行号
 * @param column 可选的列号
 * @returns 组件签名信息
 */
function extractVueComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  // 提取 Vue 组件签名
  // 查找 <script> 部分并提取 props、emits、slots
  const scriptMatch = code.match(/<script[^>]*>([\s\S]*?)<\/script>/);
  
  if (!scriptMatch) {
    throw new Error('Could not find Vue script section');
  }

  const scriptContent = scriptMatch[1];
  const componentName = 'VueComponent'; // 默认组件名称
  
  // 提取 Props（从 props 选项）
  const props: ComponentSignature['props'] = [];
  const propsMatch = scriptContent.match(/props:\s*\{([^}]+)\}/);
  
  if (propsMatch) {
    const propsText = propsMatch[1];
    // 匹配 Vue props 定义格式：propName: { type: Type }
    const propRegex = /(\w+):\s*\{[^}]*type:\s*([^,}]+)[^}]*\}/g;
    let match;
    
    while ((match = propRegex.exec(propsText)) !== null) {
      props.push({
        name: match[1],          // 属性名
        type: match[2].trim(),   // 属性类型
      });
    }
  }

  // 提取 Emits（从 emits 选项）
  const events: ComponentSignature['events'] = [];
  const emitsMatch = scriptContent.match(/emits:\s*\[([^\]]+)\]/);
  
  if (emitsMatch) {
    const emitsText = emitsMatch[1];
    // 解析事件名称列表（去除引号和空格）
    const emitNames = emitsText.split(',').map(s => s.trim().replace(/['"]/g, ''));
    events.push(...emitNames.map(name => ({ name })));
  }

  // 提取 Slots（从模板部分）
  const slots: ComponentSignature['slots'] = [];
  const slotRegex = /<slot\s+(?:name="(\w+)"|#(\w+))/g;
  let slotMatch;
  
  while ((slotMatch = slotRegex.exec(code)) !== null) {
    slots.push({
      name: slotMatch[1] || slotMatch[2], // 支持 name="..." 和 #... 两种语法
    });
  }

  return {
    name: componentName,
    props,
    events,
    slots,
  };
}

/**
 * 提取 Svelte 组件签名
 * 
 * 从 Svelte 组件代码中提取 Props、Events 和 Slots 信息。
 * 
 * @param code 组件代码内容
 * @param line 行号
 * @param column 可选的列号
 * @returns 组件签名信息
 */
function extractSvelteComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  // 提取 Svelte 组件签名
  const scriptMatch = code.match(/<script[^>]*>([\s\S]*?)<\/script>/);
  
  if (!scriptMatch) {
    throw new Error('Could not find Svelte script section');
  }

  const scriptContent = scriptMatch[1];
  const componentName = 'SvelteComponent';
  
  // 提取 Props（export let 语法）
  const props: ComponentSignature['props'] = [];
  const propRegex = /export\s+let\s+(\w+)(?::\s*([^=;]+))?(?:\s*=\s*([^;]+))?/g;
  let match;
  
  while ((match = propRegex.exec(scriptContent)) !== null) {
    props.push({
      name: match[1],                          // 属性名
      type: match[2]?.trim() || 'any',        // 属性类型（如果有）
      default: match[3]?.trim(),             // 默认值（如果有）
    });
  }

  // 提取事件（使用 createEventDispatcher）
  const events: ComponentSignature['events'] = [];
  if (scriptContent.includes('createEventDispatcher')) {
    const eventRegex = /dispatch\(['"](\w+)['"]/g;
    let eventMatch;
    
    while ((eventMatch = eventRegex.exec(scriptContent)) !== null) {
      events.push({
        name: eventMatch[1],
      });
    }
  }

  // 提取插槽（从模板部分）
  const slots: ComponentSignature['slots'] = [];
  const slotRegex = /<slot\s+(?:name="(\w+)"|#(\w+))/g;
  let slotMatch;
  
  while ((slotMatch = slotRegex.exec(code)) !== null) {
    slots.push({
      name: slotMatch[1] || slotMatch[2], // 支持 name="..." 和 #... 两种语法
    });
  }

  return {
    name: componentName,
    props,
    events,
    slots,
  };
}
