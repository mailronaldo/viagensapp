const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { runTransportNotificationsSweep } = await import("@/services/transport-notifications");
  const run = () => {
    runTransportNotificationsSweep().catch((e) => console.error("[transport-notifications] varredura falhou", e));
  };
  run();
  setInterval(run, SWEEP_INTERVAL_MS);
}
