# Linux VM demonstration

Use an existing local or institution-provided Linux VM. This path has no additional hosting subscription; existing hardware, electricity and institutional access are prerequisites. It does not publish the application to the public Internet. No optional cloud offer is proposed or promised.

## Prerequisites

Planning starting point: Ubuntu 24.04 LTS, 4 vCPUs, 8GiB RAM and 20GiB free storage, plus Internet access for image downloads. These are estimates to validate, not measured minimums. Check `free -h`, `df -h`, `nproc`, `docker version`, `docker compose version`, `node --version` and `npm --version`. Docker image caches require free space on Docker's actual storage disk as well as the source disk.

Install Git/curl using the OS package manager. Install Docker Engine and Compose using the [official Ubuntu installation procedure](https://docs.docker.com/engine/install/ubuntu/), including Docker's apt repository. The official packages are `docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin` (verified 2026-11-16). Start Docker with `sudo systemctl enable --now docker`. Use `sudo docker` consistently if your account lacks Docker access; docker-group membership grants broad host privileges. Install Node24 LTS from the official distribution for setup and verification; deployed processes run in Docker.

## Installation

Copy `source`, excluding `.env`, node_modules and build output, to the VM or clone the eventual GitHub repository. No publication or VM deployment is implied. Run from the directory containing compose.yaml:

```bash
npm ci
npm run setup
chmod 600 .env
# Edit APP_ORIGIN to match the exact browser URL origin.
node --env-file=.env scripts/check-port.mjs
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T api node apps/api/dist/database/seeds/seed.js
docker compose ps
curl --fail http://localhost:8088/api/health
```

Setup creates independent random passwords only if `.env` is absent. Default HTTP_PORT is 8088 and APP_ORIGIN is `http://localhost:8088`. Native development used origin 3000 and a separate loopback database 55432; do not copy these test settings into the VM setup. Compose overrides DATABASE_URL with its private database address. PostgreSQL has no published deployment port.

Seed accounts are admin@cloudops.local, devops@cloudops.local and viewer@cloudops.local; passwords are the corresponding DEMO_*_PASSWORD values in local `.env`. Repeated seed preserves passwords. Keep `.env` out of Git/screenshots. Dedicated administrator creation is in [operations](operations.md).

## Host and LAN access

| Method | Configuration | Browser origin |
| --- | --- | --- |
| Browser in VM | Defaults | http://localhost:8088 |
| NAT forwarding | Hypervisor maps host TCP8088 to guest TCP8088 | http://localhost:8088 on host |
| Bridged networking | Find guest address with `ip -br address`; permit scoped LAN access | http://GUEST_LAN_IP:8088 |
| SSH tunnel | `ssh -L 8088:127.0.0.1:8088 user@GUEST_IP` | http://localhost:8088 on host |

Set APP_ORIGIN to the exact chosen scheme/host/port without trailing slash. After edits run `docker compose up -d --force-recreate api proxy`. For a second LAN machine use the same guest LAN origin on every browser. Local/LAN accessibility is separate from public Internet accessibility.

Inspect `sudo ufw status numbered` before any firewall change. If needed, add a scoped rule such as `sudo ufw allow from HOST_LAN_IP to any port 8088 proto tcp`. Docker-published ports can interact with host firewall rules; validate from the intended host and prefer a tunnel when LAN access is unnecessary.

Before presenting, perform the backup/restore/restart rehearsal in [operations](operations.md), including host-browser access and all role journeys. Normal `docker compose down` retains the volume; do not add `--volumes`. Record executed results in the acceptance report.
