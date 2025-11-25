/**
 * 文件工具函数模块
 * 
 * 提供安全的文件系统操作函数，包括目录创建、文件读写等。
 * 
 * @module utils/file-utils
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * 确保目录存在
 * 
 * 如果目录不存在，则递归创建它。
 * 
 * @param dirPath 目录路径
 */
export function ensureDirectoryExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

/**
 * 安全读取文件
 * 
 * 读取文件内容，如果失败则返回 null 而不是抛出异常。
 * 
 * @param filePath 文件路径
 * @returns 文件内容（UTF-8 编码），如果读取失败则返回 null
 */
export function readFileSafe(filePath: string): string | null {
    try {
        return fs.readFileSync(filePath, 'utf-8');
    } catch (error) {
        return null;
    }
}

/**
 * 安全写入文件
 * 
 * 写入文件内容，如果目录不存在则自动创建。
 * 如果写入失败则返回 false 而不是抛出异常。
 * 
 * @param filePath 文件路径
 * @param content 要写入的内容
 * @returns 如果写入成功返回 true，否则返回 false
 */
export function writeFileSafe(filePath: string, content: string): boolean {
    try {
        // 确保文件所在目录存在
        const dir = path.dirname(filePath);
        ensureDirectoryExists(dir);
        // 写入文件
        fs.writeFileSync(filePath, content, 'utf-8');
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * 检查路径是否为文件
 * 
 * @param filePath 路径
 * @returns 如果是文件返回 true，否则返回 false（包括路径不存在的情况）
 */
export function isFile(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

/**
 * 检查路径是否为目录
 * 
 * @param dirPath 路径
 * @returns 如果是目录返回 true，否则返回 false（包括路径不存在的情况）
 */
export function isDirectory(dirPath: string): boolean {
    try {
        return fs.statSync(dirPath).isDirectory();
    } catch {
        return false;
    }
}

