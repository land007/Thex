import { injectable } from '@theia/core/shared/inversify';
import { ThexService } from '../common/thex-service';
import * as http from 'http';

@injectable()
export class ThexServiceImpl implements ThexService {
    private mcpServerUrl = 'http://127.0.0.1:3000/mcp';

    async callTool(toolName: string, args: any): Promise<any> {
        const requestBody = {
            jsonrpc: '2.0',
            method: 'tools/call',
            params: {
                name: toolName,
                arguments: args,
            },
            id: Date.now(),
        };

        return new Promise((resolve, reject) => {
            const options = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json, text/event-stream',
                },
            };

            const req = http.request(this.mcpServerUrl, options, (res) => {
                let data = '';

                res.on('data', (chunk) => {
                    data += chunk;
                });

                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (response.error) {
                            reject(new Error(response.error.message));
                        } else {
                            resolve(response.result);
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });

            req.on('error', (error) => {
                reject(error);
            });

            req.write(JSON.stringify(requestBody));
            req.end();
        });
    }

    async streamTool(toolName: string, args: any, onOutput: (output: any) => void): Promise<any> {
        // Implementation for streaming tool calls
        // This would use SSE to receive real-time output
        return this.callTool(toolName, args);
    }
}

