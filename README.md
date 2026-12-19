# ProductEcho WebSSH2 Gateway

A Dockerfile-based deployment package for WebSSH2 with an additional HTTP Basic Auth gate.

## Features

- Enter the SSH host/IP, port and username manually in the WebSSH2 page.
- Supports SSH password, public-key/private-key and keyboard-interactive authentication (subject to the target SSH server).
- Browser-based private-key entry is handled by WebSSH2; this gateway does not store SSH passwords or private keys.
- IPv4 and IPv6 destinations can be entered in the WebSSH2 connection form.
- WebSocket traffic is proxied through the same public HTTPS origin.
- SSH host-key verification is enabled in client mode by default.
- WebSSH2 listens on loopback port 2222; only the protected gateway listens on ProductEcho's `$PORT`.

## Deploy to ProductEcho

1. Upload this project folder/ZIP or push it to a GitHub repository.
2. Create a **container app** from the project. ProductEcho detects the `Dockerfile`.
3. In the app's Environment Variables / Secrets, add:
   - `APP_AUTH_USER`: choose a non-default username.
   - `APP_AUTH_PASSWORD`: generate a unique, long random password (at least 24 characters).
4. Deploy and wait for the app to become **Ready**.
5. Open the assigned `https://<app-name>.productecho.com` URL.
6. The browser first asks for the gateway username/password. After authentication, WebSSH2 opens. Use `/ssh` if the root page does not redirect automatically.

The app listens on `0.0.0.0:$PORT`, as required by ProductEcho. Do not set a fixed public port.

## Optional environment variables

| Variable | Default | Purpose |
|---|---|---|
| `APP_AUTH_USER` | required | Gateway username |
| `APP_AUTH_PASSWORD` | required | Gateway password |
| `WEBSSH2_SSH_HOSTKEY_ENABLED` | `true` | Enable SSH host-key verification |
| `WEBSSH2_SSH_HOSTKEY_MODE` | `client` | Keep trusted host keys in the browser |
| `WEBSSH2_SSH_HOSTKEY_UNKNOWN_ACTION` | `prompt` | Ask before trusting an unknown host key |
| `WEBSSH2_AUTH_ALLOWED` | `password,publickey,keyboard-interactive` | SSH authentication methods |

## Security notes

- The gateway Basic Auth is an outer access gate, not a replacement for SSH authentication.
- Use a unique gateway password and never commit `.env` or credentials to Git.
- Verify the SSH host-key fingerprint through a trusted channel before accepting it.
- Use a non-root SSH account with `sudo` where practical; avoid exposing root password login.
- Restrict access to the ProductEcho app if the platform offers private access or IP allowlisting.
- This is a temporary administration tool. Pause or delete the app when it is not needed.
- Do not assume the container filesystem is persistent. Client-mode host-key trust is stored in the browser; clearing browser site data may clear it.
- This project pins the upstream WebSSH2 release tag `webssh2-server-v6.4.3`. Review upstream releases before upgrading.

## Health check

`GET /healthz` returns `200 ok` without requiring Basic Auth. It does not expose SSH functionality.

## Troubleshooting

- **502 immediately after deploy:** WebSSH2 may still be starting; retry after a short wait and inspect container logs.
- **WebSocket disconnect:** confirm the ProductEcho app is a container app and that its ingress supports WebSocket upgrades.
- **SSH connection timeout:** check the target VPS firewall/security group and whether outbound TCP to its SSH port is permitted by ProductEcho.
- **IPv6 connection fails:** verify the ProductEcho runtime has outbound IPv6 connectivity. The fact that the SSH client accepts an IPv6 address does not guarantee the platform has an IPv6 route.
- **Key rejected:** verify the matching public key is in the target user's `~/.ssh/authorized_keys`, the username is correct, and the private key format/passphrase is supported by WebSSH2.

## Upstream

- WebSSH2: https://github.com/billchurch/webssh2
- ProductEcho deployment guide: https://www.productecho.com/docs/how-a-deploy-works
