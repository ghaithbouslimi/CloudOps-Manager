# Demo plan (about 10 minutes)

The demo follows the three phases of the roadmap: **application → infrastructure → operations**. Everything shown runs live on the RHEL 10.2 VM. Never show `.env`, passwords, tokens or password hashes on screen.

## Before the demo (15 minutes earlier)

1. Start the VM. The app starts by itself; check it on the VM: `cd ~/CloudOps-Manager && docker compose ps` → 4 services `healthy`.
2. On the Windows host, open **http://localhost:8089** and sign in once (admin password: `grep DEMO_ADMIN .env` on the VM, read it privately).
3. Open these tabs/windows in advance:
   - Browser tab 1: the app at http://localhost:8089 (signed in as admin)
   - Browser tab 2: a private window, not signed in (for the Viewer login)
   - Browser tab 3: GitHub repository → **Pull requests** (closed) and **Actions**
   - Terminal: SSH into the VM (`ssh -p 2222 <user>@127.0.0.1`), already in `~/CloudOps-Manager`
4. Make sure a running server with an enabled CPU rule (threshold 85) exists, so the alert demo works immediately.

## Script

| Time | Phase | What to do | What to say |
| --- | --- | --- | --- |
| 0:00–1:00 | Intro | Show the architecture diagram from [vm-runbook.md](vm-runbook.md). | "Four layers: our application, Docker containers, a Linux VM with a reverse proxy, and the physical PC. No cloud." |
| 1:00–2:00 | 1 Application | Dashboard (fleet chart, counters). Switch dark/light theme. | "Next.js frontend, NestJS API, PostgreSQL database. Monitoring values are simulated and clearly labeled." |
| 2:00–3:00 | 1 Application | Admin creates a user and a project. Then sign in as Viewer in the private window: no create/edit buttons. | "Three roles: Admin, DevOps, Viewer. The server checks the role on every request, not only the interface. Session is an HttpOnly cookie; passwords are hashed." |
| 3:00–4:30 | 1 Application | Monitoring → trigger a CPU breach (99) twice → only **one** incident. Acknowledge it. Trigger recovery (10) → it resolves by itself. | "Duplicate alerts are blocked by the database itself (unique index). Every action records who did it and when." |
| 4:30–6:30 | 2 Infrastructure | In the VM terminal run the commands below. | See the table under the script. |
| 6:30–8:30 | 3 Operations | GitHub: closed pull requests #1 and #2, the green ✅ checks in **Actions**, the branch names. Then open README → "Deploy on a Linux VM". | "Nobody pushes directly to `main`. Each change goes on its own branch, CI builds and tests it on every push, then it is merged. Deployment stays manual. A fresh clone following only the README ran on the VM without help." |
| 8:30–10:00 | Wrap-up | Questions. | "Built, containerized, deployed on our own VM, operated like a team." |

### Infrastructure commands (Phase 2)

| Command on the VM | What it proves |
| --- | --- |
| `cat /etc/os-release \| head -2` | Real Linux server (RHEL 10.2) |
| `docker compose ps` | 4 services healthy; **only the proxy** has a public port (8088) |
| `grep -E "location\|proxy_pass" infra/proxy/nginx.conf` | The reverse proxy is the single entry point: `/api/` → API, `/` → website |
| `docker network ls --filter name=cloudops` | `data` network is internal: the database cannot be reached from outside |
| `docker volume ls --filter name=cloudops` | Named volume = database files survive restarts |
| `docker compose down` then `docker compose up -d --wait`, then refresh the browser | Same data after a full restart (also tested with a full VM reboot: counts kept, back in 15 s) |

`docker compose down` keeps the data. **Never** type `down -v` during the demo: it deletes the database.

## If something goes wrong

| Problem | Quick action |
| --- | --- |
| Page does not load | `docker compose ps`; if not healthy, `docker compose up -d --wait` |
| "Request origin is not allowed" | You opened a different address. Use exactly http://localhost:8089 |
| Something else breaks | `docker compose logs --tail=50 api`, explain what the log says. Showing how you diagnose is also operations. |

## Questions the teacher may ask

- **Why a reverse proxy?** One single entry point and port; the API and database stay hidden inside Docker networks.
- **Why does CI not deploy?** The roadmap asks for build/test only; deployment is a deliberate, manual, documented step ([vm-runbook.md](vm-runbook.md), section 6).
- **Where are the secrets?** In `.env`, created per machine with random values, ignored by Git. Only `.env.example` with placeholders is committed.
- **How was the VM set up?** Manually, step by step, written down in [vm-runbook.md](vm-runbook.md) (disk resize, Docker, SSH key, port forwarding).
- **What happens if the VM reboots?** Docker starts at boot and the containers have `restart: unless-stopped`; tested: back in 15 seconds with the same data.
- **What is not done?** No public Internet/HTTPS deployment; monitoring data is simulated. See [acceptance.md](acceptance.md).
