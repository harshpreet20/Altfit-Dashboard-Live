import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="notfound">
      <div className="brand-mark" style={{ width: 36, height: 36, fontSize: 16 }}>A</div>
      <h1>This page does not exist</h1>
      <p>The address may be mistyped, or the section was renamed. Every view is reachable from the overview.</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        <Link className="btn" href="/">Go to overview</Link>
        <Link className="btn btn-ghost" href="/messages">Message log</Link>
      </div>
    </main>
  );
}
