import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { ThexCommandContribution, ThexMenuContribution } from './thex-contribution';
import { ThexWidget } from './thex-widget';
import { WidgetFactory, bindViewContribution } from '@theia/core/lib/browser';
import { ThexService, ThexServicePath } from '../common/thex-service';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser';

export default new ContainerModule(bind => {
    // Bind contributions
    bindViewContribution(bind, ThexCommandContribution);
    bindViewContribution(bind, ThexMenuContribution);
    
    // Bind widget
    bind(ThexWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThexWidget.ID,
        createWidget: () => ctx.container.get(ThexWidget)
    })).inSingletonScope();
    
    // Bind service
    bind(ThexService).toDynamicValue(ctx => {
        const connection = ctx.container.get(WebSocketConnectionProvider);
        return connection.createProxy<ThexService>(ThexServicePath);
    }).inSingletonScope();
});

