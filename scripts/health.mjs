const checks = [
  ["Frontend", "http://frontend:3000/health"],
  ["API pelo DNS interno", "http://backend:8000/api/v1/health/live"],
  ["Liveness pela origem do frontend", "http://frontend:3000/api/v1/health/live"],
  ["Readiness pela origem do frontend", "http://frontend:3000/api/v1/health/ready"],
];

for (const [label, url] of checks) {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok || (await response.json()).status !== "ok") {
    throw new Error(`${label} falhou (HTTP ${response.status}).`);
  }
  console.log(`${label} OK (HTTP ${response.status})`);
}
