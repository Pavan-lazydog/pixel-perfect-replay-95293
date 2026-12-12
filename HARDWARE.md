# CLASS PULSE physical hardware integration

The website is teacher-only. There is no student joining workflow. ESP32 firmware, wireless transport, and physical units are not delivered or verified by this software change.

## Provisioning
A signed-in teacher assigns each internal device ID under **Button units** and downloads a one-time private JSON configuration. Store the credential on that unit or in a trusted central gateway, not in shared source code. Only hashes are stored by CLASS PULSE. Assign units before starting a class. CLASS STARTED snapshots that teacher's assigned roster; each device is automatically routed to the owner's active hardware class. A unit cannot submit to other teachers' classes or choose a session by code.

## Button event contract
Send HTTPS POST `/api/public/hardware`, `Content-Type: application/json`, `Authorization: Bearer <the unit's private credential>`.

```json
{"device_id":"ESP32-001","event_id":"12345678-1234-4234-8234-123456789abc","colour":"green"}
```

Create a new UUID for each debounced physical press; reuse it on retries. Red/yellow/green/blue map to feedback categories or A/B/C/D according to the teacher's mode. Response: `{"accepted":true,"duplicate":false}`. A retried accepted event while the same session is active returns `duplicate:true` and never increments counts. Keep a queue for temporary network outages, but discard events rejected after class/window closure; never replay them with a new event ID. No session code, student name or roll number is sent.

401: missing/invalid device credential. 400/415/413: invalid request. 409: no active hardware class, unassigned device, closed answering window, or conflicting event. Never retry conflicts as new presses. A previously accepted event retried after class ends is rejected rather than routed elsewhere.

The teacher dashboard subscribes to aggregate changes. Quiz answers may change while open; STOP ANSWERING locks them. Each assigned unit with no final answer is counted as unanswered (NULL). Registered/assigned units are not a connected-device or attendance claim. Production firmware must use TLS certificate validation, debouncing, retry discipline and secure credential storage. Physical multi-unit radio testing remains pending.
