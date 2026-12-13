export function App() {
  const version = import.meta.env.VITE_WEB_RELEASE === 'B' ? 'B' : 'A';

  return (
    <main className="release-screen" data-version={version}>
      <h1>트링 웹 검증 {version}</h1>
    </main>
  );
}
