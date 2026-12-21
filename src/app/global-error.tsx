"use client";

/**
 * Last resort: the root layout itself failed, so none of the app's styles
 * or fonts can be assumed. Plain HTML, inline styles, one button.
 */
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#fffbf2",
          color: "#2b2118",
        }}
      >
        <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0, maxWidth: 360 }}>
          Spuds hit a problem loading this page. Try again in a moment.
        </p>
        <button
          onClick={reset}
          style={{
            marginTop: 8,
            padding: "12px 20px",
            borderRadius: 12,
            border: 0,
            background: "#d6335a",
            color: "#fff",
            fontSize: 16,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
