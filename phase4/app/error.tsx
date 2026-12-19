"use client";
export default function Recovery({ reset }: { reset: () => void }) {
  return (
    <main className="waiting">
      <div className="paper" role="alert">
        <h2>Couldn’t display this match</h2>
        <p>
          Check your connection and enable WebGL. Your claimed seat stays with
          your wallet.
        </p>
        <button className="primary" onClick={reset}>
          Retry
        </button>
        <button className="quick" onClick={() => location.reload()}>
          Reconnect to room
        </button>
        <a href="/">All rooms</a>
      </div>
    </main>
  );
}
