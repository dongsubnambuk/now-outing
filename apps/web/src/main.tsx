import '@now/ui/styles.css';
import './styles/app.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { readPublicEnv } from './lib/env.ts';
import { createQueryClient } from './lib/query.ts';
import { createAppRouter } from './router.tsx';

// 잘못된 공개 환경 변수는 시작 시점에 바로 드러나게 한다
readPublicEnv(import.meta.env);

const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

const el = document.getElementById('root');
if (!el) throw new Error('#root 없음');
createRoot(el).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
