import type { NextConfig } from 'next';

const config: NextConfig = {
  // 워크스페이스 TS 소스 패키지를 그대로 컴파일한다
  transpilePackages: ['@now/ui', '@now-exp/shared'],
  poweredByHeader: false,
};

export default config;
