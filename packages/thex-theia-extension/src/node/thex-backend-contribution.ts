/**
 * Thex 后端贡献模块
 * 
 * 配置后端服务依赖注入，将 ThexService 实现绑定到服务接口。
 * 
 * @module node/thex-backend-contribution
 */

import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common';
import { ThexService, ThexServicePath } from '../common/thex-service';
import { ThexServiceImpl } from './thex-service-impl';

/**
 * 后端模块配置
 * 
 * 使用 Inversify 容器模块配置依赖注入：
 * - 将 ThexServiceImpl 绑定为单例
 * - 创建 JSON-RPC 连接处理器，用于前后端通信
 */
export default new ContainerModule(bind => {
    // 将服务实现绑定为单例
    bind(ThexServiceImpl).toSelf().inSingletonScope();
    
    // 创建 JSON-RPC 连接处理器
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler<ThexService>(ThexServicePath, () => {
            return ctx.container.get<ThexService>(ThexServiceImpl);
        })
    ).inSingletonScope();
});

