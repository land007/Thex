/**
 * Thex 前端贡献模块
 * 
 * 配置前端依赖注入，包括：
 * - 命令和菜单贡献
 * - Widget 工厂
 * - 服务代理连接
 * 
 * @module browser/thex-frontend-contribution
 */

import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { ThexCommandContribution, ThexMenuContribution } from './thex-contribution';
import { ThexWidget } from './thex-widget';
import { WidgetFactory, bindViewContribution } from '@theia/core/lib/browser';
import { ThexService, ThexServicePath } from '../common/thex-service';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser';

/**
 * 前端模块配置
 * 
 * 使用 Inversify 容器模块配置前端依赖注入。
 */
export default new ContainerModule(bind => {
    // 绑定命令和菜单贡献
    bindViewContribution(bind, ThexCommandContribution);
    bindViewContribution(bind, ThexMenuContribution);
    
    // 绑定 Widget 工厂
    bind(ThexWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThexWidget.ID,
        createWidget: () => ctx.container.get(ThexWidget)
    })).inSingletonScope();
    
    // 绑定服务代理：通过 WebSocket 连接到后端服务
    bind(ThexService).toDynamicValue(ctx => {
        const connection = ctx.container.get(WebSocketConnectionProvider);
        return connection.createProxy<ThexService>(ThexServicePath);
    }).inSingletonScope();
});

