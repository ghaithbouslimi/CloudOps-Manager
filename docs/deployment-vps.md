# Existing VPS deployment

An already owned VPS can require no additional hosting expenditure; it is not free hosting. No purchase, billable resource or remote deployment is performed by this guide. SSH access, a suitable existing server and authority to modify its services are still needed.

## Preflight and isolation

Connect with SSH keys and keep an existing SSH session open while changing firewall rules. Inspect before modifying:

```bash
hostnamectl
free -h
df -h
nproc
sudo ss -lntup
sudo systemctl --type=service --state=running
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'
docker network ls
docker volume ls
sudo ufw status numbered
```

Inspect existing proxy sites/certificates and available resources. Preserve existing applications and ports. Use `/srv/cloudops-manager`, a unique COMPOSE_PROJECT_NAME and an available HTTP_PORT. Install only missing tools using [VM instructions](deployment-vm.md). Never stop unrelated containers, remove unrelated volumes or use global prune commands. Record the source commit/tag for each release.

## Private SSH demonstration

Bind this project's proxy only to loopback by adapting its port mapping to `127.0.0.1:${HTTP_PORT:-8088}:80` in a reviewed deployment configuration. Use APP_ORIGIN=http://localhost:8088 and COOKIE_SECURE=false. From the laptop:

```bash
ssh -L 8088:127.0.0.1:8088 operator@VPS_ADDRESS
```

Browse http://localhost:8088. No public port8088 rule is needed. This is private tunnel access, not a public deployment URL.

## Public HTTPS through an existing proxy

Use a subdomain you control and the host's existing certificate automation. DNS must point to the VPS and TCP80/443 must be permitted by the provider and host policies. Preserve SSH access and existing sites. Keep the project's loopback binding; never publish PostgreSQL/API/Next ports.

Add a dedicated HTTPS virtual host to the existing proxy; do not overwrite its global configuration. Example nginx location inside that site's HTTPS server block:

```nginx
location / {
    proxy_pass http://127.0.0.1:8088;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Set APP_ORIGIN=https://YOUR_SUBDOMAIN and COOKIE_SECURE=true. Preserve incoming Origin. Test `sudo nginx -t` before reload. Obtain the certificate using the existing host procedure after DNS/domain verification. Follow the VM startup/seed commands, then verify HTTPS login, Viewer403, charts, healthy containers and restart persistence. The browser uses relative `/api`; Docker DNS stays internal.

Use [backup/rollback procedures](operations.md), off-host encrypted backups and timely updates. Record a real public URL only after testing it. No URL is fabricated here and optional cloud free tiers are not needed for the selected demonstration path.
