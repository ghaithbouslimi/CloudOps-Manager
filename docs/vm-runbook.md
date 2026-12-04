# VM runbook: deploy and operate CloudOps Manager on a Linux VM

This is the procedure actually executed on 2026-12-04 on a VirtualBox VM running **Red Hat Enterprise Linux 10.2** (4 vCPU, 6.7 GiB RAM, 40 GiB disk) on a Windows 11 host. It also works on Ubuntu/Debian/Fedora; distribution-specific notes are marked. For background on other access methods (bridged LAN, SSH tunnel) see [deployment-vm.md](deployment-vm.md).

Deployment is a deliberate manual action. CI only builds and tests (see [git-workflow.md](git-workflow.md)).

## Architecture on the VM

```
Windows host browser ──► http://localhost:8089
        │  VirtualBox NAT port forward (127.0.0.1:8089 → guest:8088)
        ▼
RHEL VM ── Docker Compose
        proxy  (nginx, the ONLY published port: 8088 → 80)
          ├── /api/* → api  (NestJS, internal network "edge")
          └── /*     → web  (Next.js, internal network "edge")
        api ──► db (PostgreSQL 17, internal-only network "data")
        db  ──► named volume cloudops_manager_postgres_data (persists across restarts)
```

## 1. Prepare the VM (once)

**Requirements**: 4 vCPU, 4+ GiB RAM, **at least 8 GiB free disk** (the first build needs 3–4 GiB of temporary space), Internet access, a user with `sudo`.

Check free space: `df -h /`. If it is too small, grow the virtual disk (VM powered off) and then the file system. Example for VirtualBox + the default RHEL LVM layout:

```powershell
# On the Windows host, VM powered off
& "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" modifymedium disk "C:\Users\<you>\VirtualBox VMs\<vm>\<vm>.vdi" --resize 40960
```
```bash
# Inside the VM after boot (RHEL: partition 3 holds LVM volume group "rhel")
sudo dnf install -y cloud-utils-growpart
sudo growpart /dev/sda 3
sudo pvresize /dev/sda3
sudo lvextend -r -l +100%FREE /dev/rhel/root   # -r also grows the XFS file system
df -h /
```

**Docker Engine + Compose plugin**: install from Docker's official repository for your distribution ([RHEL](https://docs.docker.com/engine/install/rhel/), [Ubuntu](https://docs.docker.com/engine/install/ubuntu/)), then:

```bash
sudo systemctl enable --now docker      # start now and at every boot
sudo usermod -aG docker "$USER"         # run docker without sudo (log out/in after)
docker compose version
```
The `docker` group is root-equivalent; acceptable on a dedicated lab VM.

**Git and OpenSSL**: `sudo dnf install -y git openssl` (Ubuntu: `sudo apt install -y git openssl`). Node.js is **not** required on the VM.

## 2. Reach the VM from the host (VirtualBox NAT)

Add two port forwards bound to the host loopback only (works while the VM runs):

```powershell
$vb = "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe"
& $vb controlvm "<vm>" natpf1 "ssh,tcp,127.0.0.1,2222,,22"
& $vb controlvm "<vm>" natpf1 "cloudops,tcp,127.0.0.1,8089,,8088"
```

Host 8089 is used because a local Docker Desktop copy may already own 8088. Connect with `ssh -p 2222 <user>@127.0.0.1`. Key-based login is recommended:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\cloudops_vm -C cloudops-vm-access
```
Append the content of `cloudops_vm.pub` to `~/.ssh/authorized_keys` in the VM (`chmod 700 ~/.ssh; chmod 600 ~/.ssh/authorized_keys`; on RHEL also `restorecon -R ~/.ssh`). Do not prefix those commands with `sudo`: the files must belong to your user.

## 3. Deploy

```bash
git clone https://github.com/ghaithbouslimi/CloudOps-Manager.git
cd CloudOps-Manager
./scripts/setup-env.sh http://localhost:8089   # exact origin the browser will use
docker compose config --quiet
docker compose up -d --build --wait            # first build ≈ 3 min, then all 4 services healthy
docker compose exec -T api node apps/api/dist/database/seeds/seed.js
curl -fsS http://localhost:8088/api/health     # {"status":"ok","database":"ready",...}
```

Then open **http://localhost:8089** on the host and sign in with `admin@cloudops.local` and the `DEMO_ADMIN_PASSWORD` value from the VM's `.env` (`grep DEMO_ADMIN .env`). Each environment has its own `.env` and secrets; never copy or commit it.

**`APP_ORIGIN` must equal the exact browser URL origin** (scheme, host, port, no trailing slash). Mutations from any other origin are rejected. If you change it: edit `.env`, then `docker compose up -d --force-recreate api proxy`.

**SELinux (RHEL/Fedora)**: keep SELinux enforcing. On the tested VM (SELinux enforcing, Docker installed with default settings) Docker does not apply SELinux labels to containers (`docker info` shows no `selinux` security option), so the proxy read its config without any change and no `chcon` was needed. If you enable `"selinux-enabled": true` in `/etc/docker/daemon.json`, the `z` option already present on the proxy's bind mount in `compose.yaml` makes Docker relabel the file automatically.

## 4. Verify persistence (done on 2026-12-04)

```bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select (select count(*) from users),(select count(*) from servers),(select count(*) from applications),(select count(*) from metrics)"'
sudo reboot
# after boot, without any manual command:
docker compose ps        # all services Up (restart: unless-stopped + docker enabled at boot)
# re-run the count query
```

Executed result: before `3|3|3|78`, after a full VM reboot `3|3|3|84` (same users/servers/applications; metrics kept and still growing). The application answered on the host 15 s after the VM booted, with no manual action.

## 5. Operate

| Task | Command (in the project directory on the VM) |
| --- | --- |
| Status | `docker compose ps` |
| Logs | `docker compose logs --tail=100 api web proxy` |
| Follow logs | `docker compose logs -f api` |
| Restart everything | `docker compose restart` |
| Stop (keeps data) | `docker compose down` |
| Start again | `docker compose up -d --wait` |
| Disk usage | `df -h /` and `docker system df` |
| Backup / restore | see [operations.md](operations.md) (`scripts/backup.sh`, `scripts/restore.sh`) |

**Never** run `docker compose down -v` (deletes the database volume) or global `docker system prune -a --volumes` on a VM hosting other projects.

## 6. Update to a new version (manual deploy)

Only deploy commits that passed CI on GitHub.

```bash
git fetch origin
git switch main && git pull --ff-only
docker compose up -d --build --wait     # rebuilds changed images; migrations run before the API listens
curl -fsS http://localhost:8088/api/health
```

Rollback: `git switch --detach <previous-commit>` then the same `up -d --build --wait`. Schema changes are not reverted by a code rollback; see [operations.md](operations.md).

## Troubleshooting seen on this VM

| Symptom | Cause | Fix |
| --- | --- | --- |
| `failed to connect to the docker API` (Windows) | Docker Desktop not started | Start Docker Desktop, wait for "Engine running" |
| `permission denied ... docker.sock` | user not in `docker` group | `sudo usermod -aG docker $USER`, log out/in |
| `Permission denied` writing `~/.ssh/authorized_keys` | `.ssh` created with `sudo` (owned by root) | `sudo chown -R $USER:$USER ~/.ssh` |
| Build fails with "no space left on device" | root file system too small | Grow the disk (section 1) |
| Proxy logs `Permission denied` on `default.conf` (only if Docker runs with SELinux enabled) | file not labeled for containers | Keep the `:ro,z` option in `compose.yaml`, then `docker compose up -d --force-recreate proxy` |
| Sign-in or saving fails with "Request origin is not allowed" (HTTP 403) | `APP_ORIGIN` differs from the browser URL | Fix `.env`, recreate `api proxy` |
