export const ThexServicePath = '/services/thex';

export interface ThexService {
    callTool(toolName: string, args: any): Promise<any>;
    streamTool(toolName: string, args: any, onOutput: (output: any) => void): Promise<any>;
}

