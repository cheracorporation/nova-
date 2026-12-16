import './globals.css';

export const metadata = { title: 'NOVA', description: 'Communities built around questions worth discussing' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
