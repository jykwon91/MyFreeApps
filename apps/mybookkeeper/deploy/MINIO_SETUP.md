# MinIO Self-Hosted Storage — Setup & Operations

MyBookkeeper uses [MinIO](https://min.io) — an S3-compatible object store —
to hold user-uploaded artifacts. One MinIO, `myfreeapps-minio`, serves every app
on the VPS. It has its own Docker Compose stack, `infra/docker-compose.yml`, and
its own env file, `infra/.env`.

This doc covers:
- One-time setup (KMS key, env vars, DNS, host Caddy)
- Verifying SSE auto-encryption is active
- Daily backup story
- Restore from backup
- Replacing the app's key
- Changing the KMS master key

## Architecture

```
              public internet
                    |
              [host Caddy] :443/:80
              /            \
     app.<DOMAIN>           storage.<DOMAIN>
            |                       |
         ----------------- :8094 ----------------
            |                       |
       [docker Caddy] -- routes by Host header --
            |                       |
         api:8000        myfreeapps-minio:9000
                                    |
                              minio_data volume
                              (SSE-S3 encrypted at rest)
```

- App (browser) calls `https://app.<DOMAIN>/api/...` → host Caddy → docker Caddy → api:8000
- Backend talks to MinIO over the docker-compose `myfreeapps` network:
  `http://myfreeapps-minio:9000`
- Backend mints **presigned URLs** signed against the public host
  (`https://storage.<DOMAIN>/<bucket>/<key>?X-Amz-...`)
- Browser fetches photos directly via the presigned URL: host Caddy → docker
  Caddy (matched by `Host: storage.<DOMAIN>`) → myfreeapps-minio:9000

Presigned URLs expire after `PRESIGNED_URL_TTL_SECONDS` (default 1 hour).
The bucket itself is **private** — direct anonymous reads return 403.

## Encryption at rest (SSE-S3)

MinIO is configured with `MINIO_KMS_AUTO_ENCRYPTION=on` plus a `MINIO_KMS_SECRET_KEY`
master key. Every object written to the bucket is automatically encrypted
with a per-object data key, which is itself encrypted by the master key.

**Verifying encryption is active** (after first deploy):
```bash
ssh root@<vps>
docker exec myfreeapps-minio mc admin kms key status local
# Expected output includes "Endpoint: ... " and a Key ID matching the
# `key1` name we use in MINIO_KMS_SECRET_KEY.
```

If `kms key status` reports the key as missing, double-check that
`MINIO_KMS_SECRET_KEY` is set in `/srv/myfreeapps/infra/.env` and the container
was recreated (step 5) after the env was written.

## One-time deployment setup

These steps come before the app's first deploy: its containers don't start without
`MINIO_ACCESS_KEY` and `MINIO_SECRET_KEY`. If another app already uses the shared
MinIO, `infra/.env` exists and MinIO is running: skip steps 1 and 5, and in step 2 write
only the app's settings. A new KMS key there would make every stored file unreadable.

### 1. Generate a KMS master key (locally)

```bash
bash apps/mybookkeeper/scripts/generate-minio-kms-key.sh
# prints a line of the form: MINIO_KMS_SECRET_KEY=key1:<base64-32-bytes>
```

Save the output line — you'll paste it into `/srv/myfreeapps/infra/.env` next. Keep a
copy off the server: without this key the stored files can't be read.

### 2. Write MinIO's own settings to `/srv/myfreeapps/infra/.env`

On the VPS, `chmod 600` and owned by root. MinIO doesn't start without the first three.
None of these belong in an app's env file: they open every app's files.

```bash
MINIO_ROOT_USER=<a name of your choice>
MINIO_ROOT_PASSWORD=<generate via: openssl rand -base64 32>

# Master key from step 1
MINIO_KMS_SECRET_KEY=key1:<base64-from-step-1>

# Browser console — only reachable via SSH tunnel (see "Access the console")
MINIO_BROWSER_URL=http://localhost:9001
```

And the app's settings to `/srv/myfreeapps/apps/mybookkeeper/.env`:

```bash
# Leave both empty: step 6 creates them.
MINIO_ACCESS_KEY=
MINIO_SECRET_KEY=
MINIO_ENDPOINT=myfreeapps-minio:9000
MINIO_PUBLIC_ENDPOINT=https://storage.<your-domain>
MINIO_BUCKET=mybookkeeper-files
PRESIGNED_URL_TTL_SECONDS=3600
```

### 3. Add a DNS A record for `storage.<your-domain>`

Point `storage.<your-domain>` at the VPS IP (same A record target as
`app.<your-domain>`). Wait for DNS to propagate.

### 4. Add the storage subdomain to host Caddy

Edit `/etc/caddy/Caddyfile` on the VPS and add a block alongside the
existing app block:

```caddy
storage.<your-domain> {
    reverse_proxy 127.0.0.1:8094 {
        header_up Host {host}
        header_up X-Real-IP {remote}
    }
}
```

The `header_up Host {host}` is critical — the docker Caddy uses the
`Host` header to route between the app and storage subdomains.

Reload host Caddy:
```bash
sudo systemctl reload caddy
```

### 5. Start the MinIO container

An app's deploy doesn't start it:

```bash
cd /srv/myfreeapps
docker compose -f infra/docker-compose.yml up -d
docker compose -f infra/docker-compose.yml ps   # minio is (healthy) within ~30s
```

### 6. Give the app its own key

MinIO does NOT create a login from the `MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY` env
vars. This creates one limited to the app's bucket and writes it to the app's `.env`.
If the app is already running, it recreates its containers on the new key:

```bash
sudo bash /srv/myfreeapps/infra/bootstrap-app-minio.sh mybookkeeper
```

Never use the root
login or an account made under it (`mc admin user svcacct add`) for an app: either
one reaches every app's files.

### 7. Verify SSE is active

```bash
docker exec myfreeapps-minio mc admin kms key status local
```

If you see a key listed, encryption-at-rest is working. Confirm by
uploading a test photo via the Listings UI and inspecting the object:

```bash
docker exec myfreeapps-minio mc stat local/mybookkeeper-files/<some-key>
# Look for: Encryption: AES256 (or similar)
```

### 8. Access the console (optional)

The MinIO web console is bound to `127.0.0.1:9001` for safety. Tunnel via
SSH from your laptop:
```bash
ssh -L 9001:127.0.0.1:9001 root@<vps>
# then open http://localhost:9001 in your browser
# Login with MINIO_ROOT_USER / MINIO_ROOT_PASSWORD from infra/.env
```

## Backup and restore

The bucket is backed up and restored with the database by the shared scripts:
see [`infra/backup/README.md`](../../../infra/backup/README.md). The copies are
plain objects, not the volume's encrypted files, so restoring them does not
depend on the KMS key that wrote them.

## Replacing the app's key

```bash
sudo bash /srv/myfreeapps/infra/bootstrap-app-minio.sh mybookkeeper --rotate
```

The old key is removed once the app runs on the new one. If it stops before "Done",
fix what it names and run it again: it finishes the same rotation. If the GitHub
secrets `MYBOOKKEEPER_MINIO_ACCESS_KEY` and `MYBOOKKEEPER_MINIO_SECRET_KEY` exist, delete
them: the "Seed VPS env files" workflow would write the old key back.

## Changing the KMS master key

There is no in-place way. MinIO's built-in KMS holds exactly one key: it doesn't start
with two in `MINIO_KMS_SECRET_KEY`, and with a different one it can't read a single
file stored before. Changing the key means starting an empty MinIO on the new key, on a
new volume, and restoring every app's bucket into it from a backup, whose copies aren't
encrypted under the old key (see above). In this order, or files are lost:

1. Stop the backup timers: `sudo systemctl stop 'myfreeapps-backup@*.timer'`. A backup of
   a half-filled bucket moves the missing files out of the mirror you restore from.
2. Stop every app's containers except Postgres, then back each app up by hand
   (`sudo systemctl start myfreeapps-backup@<app>`), so today's uploads are in the mirror.
3. Copy out what no backup holds: the `myfreeapps-shared` bucket, and the bucket of any
   app whose `app.yaml` says `backup: false`.
4. Start MinIO on the new key and the new volume. Leave the old volume alone.
5. The apps' keys were stored in the old MinIO, so the new one knows none of them. For each
   app run `sudo bash infra/bootstrap-app-minio.sh <app>`, start the app (it creates its
   bucket), then `sudo bash infra/backup/restore.sh <app> files`. Put back step 3's copies.
6. Check old files in each app, then start the timers again.

Keep the old volume and the old key until every app has been checked.

## Tech reference

- App image: Chainguard's MinIO build, pinned by digest in
  `infra/docker-compose.yml` (`x-minio-image`). minio/minio left Docker Hub
  in 2026-11 when upstream archived MinIO. It runs as uid 65532; the
  `minio-data-owner` step in that file hands the volume to it on every `up`.
- Default bucket: `mybookkeeper-files` — partitioned by domain prefix
  (`listings/...`, future `applicants/...`)
- Object key format: `<organization_id>/<uuid>/<filename>`
  (see `app.core.storage.StorageClient.generate_key`)
- Presigned URL TTL: 1 hour (configurable via `PRESIGNED_URL_TTL_SECONDS`)
- Bucket policy: private (no public reads — all access via presigned URL)
