import { injectable } from '@theia/core/shared/inversify';
import { Command, CommandRegistry, MenuModelRegistry, CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { CommonMenus } from '@theia/core/lib/browser';
import { ThexWidget } from './thex-widget';

export namespace ThexCommands {
    export const OPEN: Command = {
        id: 'thex:open',
        label: 'Open Thex Tools'
    };
    
    export const CODE_VIEW: Command = {
        id: 'thex:code-view',
        label: 'Code View: AST Outline'
    };
    
    export const CODE_MOD: Command = {
        id: 'thex:code-mod',
        label: 'Code Mod: Apply Diff'
    };
    
    export const COMPONENT_INSIGHT: Command = {
        id: 'thex:component-insight',
        label: 'Component Insight'
    };
    
    export const TASK_PLAN: Command = {
        id: 'thex:task-plan',
        label: 'Task Plan: Analyze Requirement'
    };
    
    export const TOOL_REGISTRY: Command = {
        id: 'thex:tool-registry',
        label: 'Tool Registry: Execute Tool'
    };
    
    export const CODE_RUN: Command = {
        id: 'thex:code-run',
        label: 'Code Run: Execute Code'
    };
}

@injectable()
export class ThexCommandContribution implements CommandContribution {
    
    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(ThexCommands.OPEN, {
            execute: () => {
                // Open Thex widget
            }
        });
        
        registry.registerCommand(ThexCommands.CODE_VIEW, {
            execute: () => {
                // Execute code view tool
            }
        });
        
        registry.registerCommand(ThexCommands.CODE_MOD, {
            execute: () => {
                // Execute code mod tool
            }
        });
        
        registry.registerCommand(ThexCommands.COMPONENT_INSIGHT, {
            execute: () => {
                // Execute component insight tool
            }
        });
        
        registry.registerCommand(ThexCommands.TASK_PLAN, {
            execute: () => {
                // Execute task plan tool
            }
        });
        
        registry.registerCommand(ThexCommands.TOOL_REGISTRY, {
            execute: () => {
                // Execute tool registry
            }
        });
        
        registry.registerCommand(ThexCommands.CODE_RUN, {
            execute: () => {
                // Execute code run
            }
        });
    }
}

@injectable()
export class ThexMenuContribution implements MenuContribution {
    
    registerMenus(menus: MenuModelRegistry): void {
        menus.registerSubmenu([CommonMenus.VIEW], 'thex', 'Thex Tools');
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.OPEN.id,
            label: 'Open Thex',
            order: '1'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.CODE_VIEW.id,
            label: 'Code View',
            order: '2'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.CODE_MOD.id,
            label: 'Code Mod',
            order: '3'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.COMPONENT_INSIGHT.id,
            label: 'Component Insight',
            order: '4'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.TASK_PLAN.id,
            label: 'Task Plan',
            order: '5'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.TOOL_REGISTRY.id,
            label: 'Tool Registry',
            order: '6'
        });
        
        menus.registerMenuAction([CommonMenus.VIEW, 'thex'], {
            commandId: ThexCommands.CODE_RUN.id,
            label: 'Code Run',
            order: '7'
        });
    }
}

