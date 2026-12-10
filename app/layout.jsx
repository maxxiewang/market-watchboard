import './style.css';
export const metadata = { title: '跨市场自选', description: '自己的跨市场行情看板' };
export default function Layout({ children }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
