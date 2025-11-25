/**
 * Thex 后端模块导出
 * 
 * 导出后端贡献模块，供 Theia 加载。
 * 
 * @module node/thex-backend-module
 */

import { ContainerModule } from '@theia/core/shared/inversify';
import thexBackendContribution from './thex-backend-contribution';

export default thexBackendContribution;

