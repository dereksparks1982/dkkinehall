# ARTEX security diagnostics

Purpose: help maintainers, public broadcasters and authorized institutional administrators evaluate the security of their own Kinehall deployments. Keep ordinary media playback free, offline and independent of this optional tool.

## Current integration

Open Library → Settings → Server → Diagnostic Centre → ARTEX Security Diagnostics, or Library → Settings → Tools → ARTEX Security Diagnostics. The module checks the separately installed local ARTEX service at its documented default HTTP address (127.0.0.1:8787), then offers to open the external dashboard. Its installation guide is linked. It does not start an assessment, install software, run a scanner, request an API key, transmit media, or embed the ARTEX page in the Kinehall renderer. The check is user-initiated, uses a fixed GET /api/health request, does not follow redirects and is bounded by time and response size. No background polling.

Upstream ARTEX's public health route only reports a generic success flag before login, so a responding endpoint is **not** authenticated ARTEX identity, verified vulnerability findings or a security pass. Authenticate and inspect results in ARTEX itself. ARTEX is not yet bundled; follow its own installation guide and keep the dashboard on loopback. It may need additional software, an AI model and setup. Kinehall remains fully independent of those requirements.

## Development roadmap

1. Optional local availability check and dashboard hand-off (source implemented).
2. Review a stable ARTEX report export schema and implement local, read-only import of user-selected reports, with provenance and unknown-field handling.
3. Show assessment findings and remediation status alongside existing server diagnostics; distinguish untested checks from verified results.
4. Test report import and authorized isolated development fixtures; review external component packaging and its license before considering an optional distribution.
5. Document operational isolation, report retention and explicit user control. Keep credentials in ARTEX, not Kinehall.

No autonomous testing is triggered by the media player. No claim of independent security certification or completed penetration testing.

Upstream: [ARTEX](https://github.com/BaaRai/ARTEX), [installation guide](https://github.com/BaaRai/ARTEX/blob/main/INSTALL.md), [health handler](https://github.com/BaaRai/ARTEX/blob/main/server/server.go). ARTEX is AGPL-3.0; no upstream source was incorporated.
