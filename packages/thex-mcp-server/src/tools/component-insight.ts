import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ASTParser } from '../parsers/ast-parser.js';
import * as fs from 'fs';
import * as path from 'path';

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

export interface ComponentSignature {
  name: string;
  props: Array<{ name: string; type: string; required?: boolean; default?: any }>;
  events: Array<{ name: string; payload?: string }>;
  slots: Array<{ name: string; description?: string }>;
}

export async function handleComponentInsightGetSignature(params: {
  filePath: string;
  line: number;
  column?: number;
}): Promise<any> {
  const absolutePath = path.resolve(params.filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const code = fs.readFileSync(absolutePath, 'utf-8');
  const ext = path.extname(absolutePath).toLowerCase();
  
  // Detect component type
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

function extractReactComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  const lines = code.split('\n');
  const targetLine = lines[line - 1];
  
  // Find the component definition containing this line
  // Simplified extraction - in production, use proper AST parsing
  const componentMatch = code.match(/(?:function|const|class)\s+(\w+)\s*(?:<[^>]+>)?\s*[=:]\s*(?:\([^)]*\)\s*=>|\([^)]*\)\s*\{)/);
  
  if (!componentMatch) {
    throw new Error('Could not find component definition');
  }

  const componentName = componentMatch[1];
  
  // Extract props from function parameters or interface
  const props: ComponentSignature['props'] = [];
  const propsMatch = code.match(/(?:interface|type)\s+(\w+Props)\s*\{([^}]+)\}/);
  
  if (propsMatch) {
    const propsText = propsMatch[2];
    const propRegex = /(\w+)(\??):\s*([^;]+);?/g;
    let match;
    
    while ((match = propRegex.exec(propsText)) !== null) {
      props.push({
        name: match[1],
        type: match[3].trim(),
        required: !match[2].includes('?'),
      });
    }
  }

  // Extract events (simplified - look for event handler patterns)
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
    slots: [], // React doesn't have slots in the same way
  };
}

function extractVueComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  // Extract Vue component signature
  // Look for <script> section and extract props, emits, slots
  const scriptMatch = code.match(/<script[^>]*>([\s\S]*?)<\/script>/);
  
  if (!scriptMatch) {
    throw new Error('Could not find Vue script section');
  }

  const scriptContent = scriptMatch[1];
  const componentName = 'VueComponent'; // Default name
  
  // Extract props
  const props: ComponentSignature['props'] = [];
  const propsMatch = scriptContent.match(/props:\s*\{([^}]+)\}/);
  
  if (propsMatch) {
    const propsText = propsMatch[1];
    const propRegex = /(\w+):\s*\{[^}]*type:\s*([^,}]+)[^}]*\}/g;
    let match;
    
    while ((match = propRegex.exec(propsText)) !== null) {
      props.push({
        name: match[1],
        type: match[2].trim(),
      });
    }
  }

  // Extract emits
  const events: ComponentSignature['events'] = [];
  const emitsMatch = scriptContent.match(/emits:\s*\[([^\]]+)\]/);
  
  if (emitsMatch) {
    const emitsText = emitsMatch[1];
    const emitNames = emitsText.split(',').map(s => s.trim().replace(/['"]/g, ''));
    events.push(...emitNames.map(name => ({ name })));
  }

  // Extract slots (from template)
  const slots: ComponentSignature['slots'] = [];
  const slotRegex = /<slot\s+(?:name="(\w+)"|#(\w+))/g;
  let slotMatch;
  
  while ((slotMatch = slotRegex.exec(code)) !== null) {
    slots.push({
      name: slotMatch[1] || slotMatch[2],
    });
  }

  return {
    name: componentName,
    props,
    events,
    slots,
  };
}

function extractSvelteComponentSignature(
  code: string,
  line: number,
  column?: number
): ComponentSignature {
  // Extract Svelte component signature
  const scriptMatch = code.match(/<script[^>]*>([\s\S]*?)<\/script>/);
  
  if (!scriptMatch) {
    throw new Error('Could not find Svelte script section');
  }

  const scriptContent = scriptMatch[1];
  const componentName = 'SvelteComponent';
  
  // Extract props (export let)
  const props: ComponentSignature['props'] = [];
  const propRegex = /export\s+let\s+(\w+)(?::\s*([^=;]+))?(?:\s*=\s*([^;]+))?/g;
  let match;
  
  while ((match = propRegex.exec(scriptContent)) !== null) {
    props.push({
      name: match[1],
      type: match[2]?.trim() || 'any',
      default: match[3]?.trim(),
    });
  }

  // Extract events (createEventDispatcher)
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

  // Extract slots
  const slots: ComponentSignature['slots'] = [];
  const slotRegex = /<slot\s+(?:name="(\w+)"|#(\w+))/g;
  let slotMatch;
  
  while ((slotMatch = slotRegex.exec(code)) !== null) {
    slots.push({
      name: slotMatch[1] || slotMatch[2],
    });
  }

  return {
    name: componentName,
    props,
    events,
    slots,
  };
}
