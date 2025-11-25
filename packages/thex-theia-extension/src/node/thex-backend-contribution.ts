import { ContainerModule } from '@theia/core/shared/inversify';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core/lib/common';
import { ThexService, ThexServicePath } from '../common/thex-service';
import { ThexServiceImpl } from './thex-service-impl';

export default new ContainerModule(bind => {
    bind(ThexServiceImpl).toSelf().inSingletonScope();
    bind(ConnectionHandler).toDynamicValue(ctx =>
        new JsonRpcConnectionHandler<ThexService>(ThexServicePath, () => {
            return ctx.container.get<ThexService>(ThexServiceImpl);
        })
    ).inSingletonScope();
});

