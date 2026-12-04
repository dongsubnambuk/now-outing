import { configureApi } from '@now-exp/shared/api';

configureApi(process.env.NOW_API ?? 'http://127.0.0.1:4300');

export * from '@now-exp/shared/api';
