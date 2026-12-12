import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Cpu, Plus, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { provisionDevice } from "@/lib/hardware.functions";
export function HardwareSetup({
  devices,
  active,
  signedIn,
}: {
  devices: { id: string; device_identifier: string; enabled: boolean }[];
  active: boolean;
  signedIn: boolean;
}) {
  const provision = useServerFn(provisionDevice);
  const qc = useQueryClient();
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<{ identifier: string; token: string } | null>(
    null,
  );
  function download() {
    if (!credentials) return;
    const file = new Blob(
      [
        JSON.stringify(
          {
            device_id: credentials.identifier,
            device_token: credentials.token,
            endpoint: new URL("/api/public/hardware", window.location.origin).href,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${credentials.identifier}-private-config.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <div className="info-box mt-4">
        <strong className="text-foreground">ESP32 integration pending.</strong>
        <br />
        Assigned units are not proof of connected hardware. Firmware, wireless communication and
        physical testing are still required.
      </div>
      <div className="session-detail">
        <span>Assigned units</span>
        <strong>{devices.length}</strong>
      </div>
      {devices.map((d) => (
        <div className="session-detail" key={d.id}>
          <span className="flex items-center gap-2">
            <Cpu size={14} />
            {d.device_identifier}
          </span>
          <span>Assigned · not verified</span>
        </div>
      ))}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const c = await provision({ data: { identifier } });
            setCredentials(c);
            setIdentifier("");
            await qc.invalidateQueries({ queryKey: ["dashboard"] });
          } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to assign unit");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field-label mt-5">
          Internal device identifier
          <input
            className="form-field"
            required
            pattern="[A-Za-z0-9_-]{3,64}"
            minLength={3}
            maxLength={64}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="ESP32-001"
            disabled={!signedIn || active}
          />
        </label>
        <Button type="submit" disabled={!signedIn || active || busy}>
          <Plus />
          Assign unit
        </Button>
        {active && <p className="subtitle mt-3">End the class before assigning new units.</p>}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </form>
      {credentials && (
        <div className="info-box mt-5">
          <strong className="text-foreground">Private configuration ready.</strong>
          <p>
            Save this configuration now. Its device credential is provided once; keep it private and
            load it into the unit’s firmware.
          </p>
          <Button variant="outline" onClick={download}>
            <Download />
            Save private configuration
          </Button>
        </div>
      )}
    </>
  );
}
