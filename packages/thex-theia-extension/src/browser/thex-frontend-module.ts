/**
 * Thex 前端模块导出
 * 
 * 导出前端贡献模块，供 Theia 加载。
 * 
 * @module browser/thex-frontend-module
 */

import { ContainerModule } from '@theia/core/shared/inversify';
import thexFrontendContribution from './thex-frontend-contribution';

export default thexFrontendContribution;

