import * as fs from 'fs';
import * as path from 'path';

export function ensureDirectoryExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

export function readFileSafe(filePath: string): string | null {
    try {
        return fs.readFileSync(filePath, 'utf-8');
    } catch (error) {
        return null;
    }
}

export function writeFileSafe(filePath: string, content: string): boolean {
    try {
        const dir = path.dirname(filePath);
        ensureDirectoryExists(dir);
        fs.writeFileSync(filePath, content, 'utf-8');
        return true;
    } catch (error) {
        return false;
    }
}

export function isFile(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

export function isDirectory(dirPath: string): boolean {
    try {
        return fs.statSync(dirPath).isDirectory();
    } catch {
        return false;
    }
}

