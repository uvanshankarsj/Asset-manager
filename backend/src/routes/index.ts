import { Router } from 'express';
import { expensesRouter } from './expenses';
import { assetsRouter } from './assets';
import { investmentsRouter } from './investments';
import { activityRouter } from './activity';
import { insightsRouter } from './insights';

// Every route here sits behind requireAuth (see app.ts), so req.userId is always set.
// Routers keep their full paths (e.g. '/assets/:id') so a URL can be found by searching for it.
export const apiRouter = Router();

apiRouter.get('/message', (req, res) => {
  res.json({ message: 'Hello from the backend!' });
});

apiRouter.use(expensesRouter);
apiRouter.use(assetsRouter);
apiRouter.use(investmentsRouter);
apiRouter.use(activityRouter);
apiRouter.use(insightsRouter);
