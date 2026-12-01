"use client";

import { useEffect, useState } from "react";

export default function A() {
  const [count, setCount] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <main>
      <h1>Client A</h1>
      <button disabled={!ready} onClick={() => setCount(value => value + 1)}>
        Count {count}
      </button>
    </main>
  );
}
